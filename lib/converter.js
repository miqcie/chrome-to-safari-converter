/**
 * Main Chrome to Safari Extension Converter
 */

const fs = require('fs-extra');
const path = require('path');
const { convertManifest, generateConversionWarnings, validateSafariManifest } = require('./manifest-converter');
const { analyzeCompatibility } = require('./api-mappings');

/**
 * Convert Chrome extension to Safari extension
 */
async function convert(inputPath, options = {}) {
  const {
    output = './safari-extension',
    xcode = false,
    bundleId = 'com.example.safari-extension',
    teamId = null,
    dryRun = false
  } = options;

  console.log(`📂 Analyzing Chrome extension at: ${inputPath}`);

  // Validate input path
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input path does not exist: ${inputPath}`);
  }

  const stats = fs.statSync(inputPath);
  let extensionDir = inputPath;

  // If it's a .crx file, we'd need to extract it (TODO: implement .crx extraction)
  if (path.extname(inputPath) === '.crx') {
    throw new Error('.crx file extraction not yet implemented. Please provide an unpacked extension directory.');
  }

  if (!stats.isDirectory()) {
    throw new Error('Input must be a directory containing an unpacked Chrome extension');
  }

  // Read Chrome manifest
  const chromeManifestPath = path.join(extensionDir, 'manifest.json');
  if (!fs.existsSync(chromeManifestPath)) {
    throw new Error('No manifest.json found in the input directory');
  }

  const chromeManifest = fs.readJsonSync(chromeManifestPath);
  console.log(`✅ Chrome manifest loaded: ${chromeManifest.name} v${chromeManifest.version}`);

  // Analyze compatibility
  console.log('🔍 Analyzing Safari compatibility...');
  const compatibility = analyzeCompatibility(chromeManifest);
  
  if (compatibility.issues.length > 0) {
    console.log('\n⚠️  Compatibility Issues:');
    compatibility.issues.forEach(issue => {
      console.log(`  ${issue.severity.toUpperCase()}: ${issue.message}`);
      if (issue.alternatives) {
        console.log(`    Alternatives: ${issue.alternatives.join(', ')}`);
      }
    });
  }

  if (compatibility.warnings.length > 0) {
    console.log('\n💡 Warnings:');
    compatibility.warnings.forEach(warning => {
      console.log(`  ${warning.message}`);
    });
  }

  if (!compatibility.compatible) {
    console.log('\n❌ Extension has high-severity compatibility issues that must be addressed');
    if (dryRun) {
      return { success: false, compatibility };
    }
  }

  // Convert manifest
  console.log('🔄 Converting manifest...');
  const safariManifest = convertManifest(chromeManifest);
  const conversionWarnings = generateConversionWarnings(chromeManifest);
  
  // Validate converted manifest
  const validation = validateSafariManifest(safariManifest);
  if (!validation.valid) {
    console.log('\n❌ Converted manifest validation failed:');
    validation.errors.forEach(error => console.log(`  ${error}`));
    throw new Error('Manifest conversion failed validation');
  }

  if (dryRun) {
    console.log('\n🔍 Dry Run Results:');
    console.log('Converted Manifest:', JSON.stringify(safariManifest, null, 2));
    if (conversionWarnings.length > 0) {
      console.log('\nConversion Warnings:');
      conversionWarnings.forEach(warning => {
        console.log(`  ${warning.severity.toUpperCase()}: ${warning.message}`);
      });
    }
    return { 
      success: true, 
      safariManifest, 
      conversionWarnings, 
      compatibility 
    };
  }

  // Create output directory
  console.log(`📁 Creating Safari extension at: ${output}`);
  await fs.ensureDir(output);

  // Copy all files from Chrome extension
  await fs.copy(extensionDir, output, {
    filter: (src) => {
      const relativePath = path.relative(extensionDir, src);
      // Skip Chrome-specific files we'll replace
      if (relativePath === 'manifest.json') return false;
      if (relativePath.startsWith('_metadata')) return false;
      return true;
    }
  });

  // Write Safari manifest
  const safariManifestPath = path.join(output, 'manifest.json');
  await fs.writeJson(safariManifestPath, safariManifest, { spaces: 2 });

  // Create conversion report
  const reportPath = path.join(output, 'CONVERSION_REPORT.md');
  const report = generateConversionReport(chromeManifest, safariManifest, compatibility, conversionWarnings);
  await fs.writeFile(reportPath, report);

  console.log('✅ Basic conversion complete!');

  if (xcode) {
    console.log('🚀 Generating Xcode project...');
    const { generateXcodeProject } = require('./xcode-generator');
    await generateXcodeProject(output, {
      bundleId,
      teamId,
      extensionName: safariManifest.name
    });
  }

  // Print summary
  console.log('\n📋 Conversion Summary:');
  console.log(`  Input: ${inputPath}`);
  console.log(`  Output: ${output}`);
  console.log(`  Extension: ${safariManifest.name} v${safariManifest.version}`);
  console.log(`  Compatibility: ${compatibility.compatible ? '✅ Good' : '⚠️  Issues detected'}`);
  
  if (conversionWarnings.length > 0) {
    console.log(`  Warnings: ${conversionWarnings.length}`);
  }

  console.log(`\n📖 See ${reportPath} for detailed conversion information`);

  return {
    success: true,
    outputPath: output,
    safariManifest,
    compatibility,
    conversionWarnings
  };
}

/**
 * Generate a conversion report
 */
function generateConversionReport(chromeManifest, safariManifest, compatibility, warnings) {
  const report = `# Chrome to Safari Extension Conversion Report

## Extension Information
- **Name**: ${chromeManifest.name}
- **Version**: ${chromeManifest.version}
- **Description**: ${chromeManifest.description}

## Conversion Summary
- **Chrome Manifest Version**: ${chromeManifest.manifest_version}
- **Safari Manifest Version**: ${safariManifest.manifest_version}
- **Overall Compatibility**: ${compatibility.compatible ? '✅ Compatible' : '⚠️ Issues Detected'}

## Compatibility Analysis

### Issues
${compatibility.issues.length > 0 ? 
  compatibility.issues.map(issue => 
    `- **${issue.type}** (${issue.severity}): ${issue.message}\n  ${issue.alternatives ? 'Alternatives: ' + issue.alternatives.join(', ') : ''}`
  ).join('\n') : 
  'No major compatibility issues detected.'
}

### Warnings
${compatibility.warnings.length > 0 ? 
  compatibility.warnings.map(warning => 
    `- ${warning.message}`
  ).join('\n') : 
  'No warnings.'
}

## Conversion Changes

### Manifest Changes
${warnings.length > 0 ? 
  warnings.map(warning => 
    `- **${warning.type}**: ${warning.message}`
  ).join('\n') : 
  'No significant manifest changes required.'
}

### API Mappings Applied
- Background script: Service worker → Background scripts
- Action API: chrome.action → browser.browserAction
- Permissions: Combined host_permissions with permissions array

## Next Steps
1. Review compatibility issues and implement workarounds
2. Test the extension in Safari
3. Consider using Xcode project generation for app store distribution
4. Update any Chrome-specific API calls in JavaScript files

## Generated Files
- \`manifest.json\` - Converted Safari manifest
- \`CONVERSION_REPORT.md\` - This report

---
Generated by chrome-to-safari-converter
`;

  return report;
}

module.exports = {
  convert
};