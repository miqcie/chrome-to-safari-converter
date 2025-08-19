/**
 * Chrome Extension Analyzer
 * 
 * Analyzes Chrome extensions for Safari compatibility without converting
 */

const fs = require('fs-extra');
const path = require('path');
const { analyzeCompatibility } = require('./api-mappings');

/**
 * Analyze Chrome extension for Safari compatibility
 */
async function analyze(inputPath) {
  console.log(`🔍 Analyzing Chrome extension at: ${inputPath}`);

  // Validate input path
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input path does not exist: ${inputPath}`);
  }

  const stats = fs.statSync(inputPath);
  if (!stats.isDirectory()) {
    throw new Error('Input must be a directory containing an unpacked Chrome extension');
  }

  // Read Chrome manifest
  const chromeManifestPath = path.join(inputPath, 'manifest.json');
  if (!fs.existsSync(chromeManifestPath)) {
    throw new Error('No manifest.json found in the input directory');
  }

  const chromeManifest = fs.readJsonSync(chromeManifestPath);
  console.log(`📋 Extension: ${chromeManifest.name} v${chromeManifest.version}`);

  // Find JavaScript files to analyze
  const jsFiles = [];
  await findJavaScriptFiles(inputPath, jsFiles);

  // Analyze API usage in JavaScript files
  const apiUsage = await analyzeAPIUsage(jsFiles);

  // Run compatibility analysis
  const compatibility = analyzeCompatibility(chromeManifest, jsFiles);

  // Calculate conversion difficulty
  const difficulty = calculateConversionDifficulty(compatibility, apiUsage);

  const analysis = {
    extension: {
      name: chromeManifest.name,
      version: chromeManifest.version,
      description: chromeManifest.description,
      manifestVersion: chromeManifest.manifest_version
    },
    files: {
      total: jsFiles.length,
      background: chromeManifest.background ? 1 : 0,
      contentScripts: chromeManifest.content_scripts ? chromeManifest.content_scripts.length : 0,
      popup: chromeManifest.action && chromeManifest.action.default_popup ? 1 : 0,
      options: chromeManifest.options_page || chromeManifest.options_ui ? 1 : 0
    },
    permissions: {
      total: (chromeManifest.permissions || []).length + (chromeManifest.host_permissions || []).length,
      permissions: chromeManifest.permissions || [],
      hostPermissions: chromeManifest.host_permissions || []
    },
    apiUsage,
    compatibility,
    difficulty,
    recommendations: generateRecommendations(compatibility, apiUsage, difficulty)
  };

  return analysis;
}

/**
 * Find all JavaScript files in the extension
 */
async function findJavaScriptFiles(dir, files = [], basePath = dir) {
  const items = await fs.readdir(dir);
  
  for (const item of items) {
    const fullPath = path.join(dir, item);
    const stat = await fs.stat(fullPath);
    
    if (stat.isDirectory() && !item.startsWith('.') && item !== 'node_modules') {
      await findJavaScriptFiles(fullPath, files, basePath);
    } else if (stat.isFile() && path.extname(item) === '.js') {
      files.push({
        path: fullPath,
        relativePath: path.relative(basePath, fullPath)
      });
    }
  }
  
  return files;
}

/**
 * Analyze Chrome API usage in JavaScript files
 */
async function analyzeAPIUsage(jsFiles) {
  const apiUsage = {
    chromeAPIs: new Set(),
    browserAPIs: new Set(),
    unsupportedAPIs: new Set(),
    problematicPatterns: []
  };

  const chromeAPIRegex = /chrome\.(\w+)\.(\w+)/g;
  const browserAPIRegex = /browser\.(\w+)\.(\w+)/g;
  
  // Known unsupported APIs
  const unsupportedAPIs = ['sidePanel', 'tabGroups', 'offscreen'];

  for (const file of jsFiles) {
    try {
      const content = await fs.readFile(file.path, 'utf-8');
      
      // Find chrome.* API calls
      let match;
      while ((match = chromeAPIRegex.exec(content)) !== null) {
        const api = `chrome.${match[1]}`;
        const method = `${api}.${match[2]}`;
        apiUsage.chromeAPIs.add(method);
        
        if (unsupportedAPIs.includes(match[1])) {
          apiUsage.unsupportedAPIs.add(method);
        }
      }
      
      // Find browser.* API calls (already Safari compatible)
      chromeAPIRegex.lastIndex = 0; // Reset regex
      while ((match = browserAPIRegex.exec(content)) !== null) {
        const method = `browser.${match[1]}.${match[2]}`;
        apiUsage.browserAPIs.add(method);
      }

      // Look for problematic patterns
      if (content.includes('chrome.sidePanel')) {
        apiUsage.problematicPatterns.push({
          file: file.relativePath,
          pattern: 'chrome.sidePanel usage detected',
          severity: 'high'
        });
      }

      if (content.includes('chrome.tabGroups')) {
        apiUsage.problematicPatterns.push({
          file: file.relativePath,
          pattern: 'chrome.tabGroups usage detected',
          severity: 'high'
        });
      }

      if (content.includes('service_worker') || content.includes('importScripts')) {
        apiUsage.problematicPatterns.push({
          file: file.relativePath,
          pattern: 'Service worker patterns detected',
          severity: 'medium'
        });
      }

    } catch (error) {
      console.warn(`⚠️ Could not analyze ${file.relativePath}: ${error.message}`);
    }
  }

  // Convert Sets to Arrays for JSON serialization
  return {
    chromeAPIs: Array.from(apiUsage.chromeAPIs),
    browserAPIs: Array.from(apiUsage.browserAPIs),
    unsupportedAPIs: Array.from(apiUsage.unsupportedAPIs),
    problematicPatterns: apiUsage.problematicPatterns
  };
}

/**
 * Calculate conversion difficulty
 */
function calculateConversionDifficulty(compatibility, apiUsage) {
  let score = 0;
  let factors = [];

  // High severity compatibility issues
  const highSeverityIssues = compatibility.issues.filter(i => i.severity === 'high').length;
  if (highSeverityIssues > 0) {
    score += highSeverityIssues * 3;
    factors.push(`${highSeverityIssues} high-severity compatibility issues`);
  }

  // Medium severity issues
  const mediumSeverityIssues = compatibility.issues.filter(i => i.severity === 'medium').length;
  if (mediumSeverityIssues > 0) {
    score += mediumSeverityIssues * 2;
    factors.push(`${mediumSeverityIssues} medium-severity compatibility issues`);
  }

  // Unsupported API usage
  if (apiUsage.unsupportedAPIs.length > 0) {
    score += apiUsage.unsupportedAPIs.length * 2;
    factors.push(`${apiUsage.unsupportedAPIs.length} unsupported API calls`);
  }

  // Complex patterns
  const highSeverityPatterns = apiUsage.problematicPatterns.filter(p => p.severity === 'high').length;
  if (highSeverityPatterns > 0) {
    score += highSeverityPatterns * 2;
    factors.push(`${highSeverityPatterns} complex patterns requiring refactoring`);
  }

  let difficulty;
  if (score === 0) {
    difficulty = 'Easy';
  } else if (score <= 3) {
    difficulty = 'Moderate';
  } else if (score <= 8) {
    difficulty = 'Hard';
  } else {
    difficulty = 'Very Hard';
  }

  return {
    score,
    level: difficulty,
    factors
  };
}

/**
 * Generate recommendations for conversion
 */
function generateRecommendations(compatibility, apiUsage, difficulty) {
  const recommendations = [];

  if (difficulty.level === 'Easy') {
    recommendations.push('✅ This extension should convert easily to Safari with minimal changes.');
  }

  if (apiUsage.unsupportedAPIs.includes('chrome.sidePanel.open')) {
    recommendations.push('🔄 Replace side panel with a popup or dedicated page.');
  }

  if (apiUsage.unsupportedAPIs.includes('chrome.tabGroups.create')) {
    recommendations.push('🔄 Implement custom tab management using chrome.tabs API.');
  }

  if (apiUsage.chromeAPIs.length > 0 && apiUsage.browserAPIs.length === 0) {
    recommendations.push('🔄 Update all chrome.* API calls to browser.* equivalents.');
  }

  if (compatibility.issues.some(i => i.type === 'side_panel')) {
    recommendations.push('🎨 Consider redesigning the side panel as a popup with larger dimensions.');
  }

  if (difficulty.level === 'Very Hard') {
    recommendations.push('⚠️ This extension may require significant architectural changes for Safari compatibility.');
    recommendations.push('💡 Consider creating a Safari-specific version with reduced functionality.');
  }

  return recommendations;
}

module.exports = {
  analyze
};