/**
 * Chrome to Safari Manifest Converter
 * 
 * Converts Chrome extension manifest.json (v3) to Safari extension manifest.json (v2)
 */

const { API_MAPPINGS } = require('./api-mappings');

/**
 * Convert Chrome manifest to Safari manifest
 */
function convertManifest(chromeManifest) {
  const safariManifest = {};

  // Required fields
  safariManifest.manifest_version = 2;
  safariManifest.name = chromeManifest.name;
  safariManifest.version = chromeManifest.version;
  safariManifest.description = chromeManifest.description;

  // Icons - direct copy
  if (chromeManifest.icons) {
    safariManifest.icons = chromeManifest.icons;
  }

  // Convert action to browser_action
  if (chromeManifest.action) {
    safariManifest.browser_action = {
      default_popup: chromeManifest.action.default_popup,
      default_icon: chromeManifest.action.default_icon,
      default_title: chromeManifest.action.default_title
    };
  }

  // Convert background from service worker to scripts
  if (chromeManifest.background) {
    if (chromeManifest.background.service_worker) {
      safariManifest.background = {
        scripts: [chromeManifest.background.service_worker],
        persistent: false
      };
    } else if (chromeManifest.background.scripts) {
      safariManifest.background = {
        scripts: chromeManifest.background.scripts,
        persistent: chromeManifest.background.persistent || false
      };
    }
  }

  // Content scripts - mostly direct copy
  if (chromeManifest.content_scripts) {
    safariManifest.content_scripts = chromeManifest.content_scripts.map(script => ({
      matches: script.matches,
      js: script.js,
      css: script.css,
      run_at: script.run_at || 'document_idle',
      all_frames: script.all_frames || false
    }));
  }

  // Permissions - merge permissions and host_permissions
  const allPermissions = [];
  if (chromeManifest.permissions) {
    allPermissions.push(...chromeManifest.permissions);
  }
  if (chromeManifest.host_permissions) {
    allPermissions.push(...chromeManifest.host_permissions);
  }
  if (allPermissions.length > 0) {
    safariManifest.permissions = [...new Set(allPermissions)]; // Remove duplicates
  }

  // Options page
  if (chromeManifest.options_page) {
    safariManifest.options_page = chromeManifest.options_page;
  } else if (chromeManifest.options_ui && chromeManifest.options_ui.page) {
    safariManifest.options_page = chromeManifest.options_ui.page;
  }

  // Web accessible resources
  if (chromeManifest.web_accessible_resources) {
    // Chrome v3 format is array of objects, Safari v2 expects array of strings
    const resources = [];
    chromeManifest.web_accessible_resources.forEach(resource => {
      if (typeof resource === 'string') {
        resources.push(resource);
      } else if (resource.resources) {
        resources.push(...resource.resources);
      }
    });
    if (resources.length > 0) {
      safariManifest.web_accessible_resources = [...new Set(resources)];
    }
  }

  // Content security policy
  if (chromeManifest.content_security_policy) {
    if (typeof chromeManifest.content_security_policy === 'object') {
      // Chrome v3 format with extension_pages
      safariManifest.content_security_policy = 
        chromeManifest.content_security_policy.extension_pages ||
        "script-src 'self'; object-src 'self'";
    } else {
      // Already a string
      safariManifest.content_security_policy = chromeManifest.content_security_policy;
    }
  } else {
    // Default CSP for Safari
    safariManifest.content_security_policy = "script-src 'self'; object-src 'self'";
  }

  return safariManifest;
}

/**
 * Generate conversion warnings for unsupported features
 */
function generateConversionWarnings(chromeManifest) {
  const warnings = [];

  // Check for unsupported features
  if (chromeManifest.side_panel) {
    warnings.push({
      type: 'side_panel',
      message: 'Safari does not support side panels. Consider using a popup with larger dimensions.',
      severity: 'high'
    });
  }

  if (chromeManifest.permissions && chromeManifest.permissions.includes('tabGroups')) {
    warnings.push({
      type: 'tab_groups',
      message: 'Safari does not support tab groups. Tab grouping functionality will need alternative implementation.',
      severity: 'high'
    });
  }

  if (chromeManifest.permissions && chromeManifest.permissions.includes('sidePanel')) {
    warnings.push({
      type: 'side_panel_permission',
      message: 'sidePanel permission removed - not supported in Safari.',
      severity: 'medium'
    });
  }

  if (chromeManifest.background && chromeManifest.background.type === 'module') {
    warnings.push({
      type: 'module_background',
      message: 'Background script ES modules may need adjustment for Safari compatibility.',
      severity: 'medium'
    });
  }

  if (chromeManifest.externally_connectable) {
    warnings.push({
      type: 'externally_connectable',
      message: 'externally_connectable may have limited support in Safari.',
      severity: 'low'
    });
  }

  return warnings;
}

/**
 * Validate converted manifest
 */
function validateSafariManifest(safariManifest) {
  const errors = [];

  // Required fields
  if (!safariManifest.manifest_version || safariManifest.manifest_version !== 2) {
    errors.push('manifest_version must be 2 for Safari');
  }

  if (!safariManifest.name) {
    errors.push('name is required');
  }

  if (!safariManifest.version) {
    errors.push('version is required');
  }

  // Background scripts validation
  if (safariManifest.background && safariManifest.background.scripts) {
    if (!Array.isArray(safariManifest.background.scripts)) {
      errors.push('background.scripts must be an array');
    }
  }

  // Content scripts validation
  if (safariManifest.content_scripts) {
    if (!Array.isArray(safariManifest.content_scripts)) {
      errors.push('content_scripts must be an array');
    } else {
      safariManifest.content_scripts.forEach((script, index) => {
        if (!script.matches || !Array.isArray(script.matches)) {
          errors.push(`content_scripts[${index}].matches is required and must be an array`);
        }
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

module.exports = {
  convertManifest,
  generateConversionWarnings,
  validateSafariManifest
};