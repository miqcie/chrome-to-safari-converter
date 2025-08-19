/**
 * Chrome to Safari API Mappings
 * 
 * This module defines how Chrome extension APIs map to Safari equivalents,
 * including compatibility notes and fallback strategies.
 */

const API_MAPPINGS = {
  // Direct API mappings (chrome.* -> browser.*)
  direct: {
    'chrome.tabs': 'browser.tabs',
    'chrome.storage': 'browser.storage', 
    'chrome.history': 'browser.history',
    'chrome.alarms': 'browser.alarms',
    'chrome.scripting': 'browser.scripting',
    'chrome.runtime': 'browser.runtime',
    'chrome.contextMenus': 'browser.contextMenus',
    'chrome.cookies': 'browser.cookies',
    'chrome.bookmarks': 'browser.bookmarks',
    'chrome.windows': 'browser.windows',
    'chrome.notifications': 'browser.notifications',
    'chrome.webNavigation': 'browser.webNavigation'
  },

  // APIs with limited or different functionality
  limited: {
    'chrome.action': {
      safari: 'browser.browserAction',
      note: 'Safari uses browserAction instead of action',
      changes: {
        'chrome.action.setPopup': 'browser.browserAction.setPopup',
        'chrome.action.setBadgeText': 'browser.browserAction.setBadgeText',
        'chrome.action.setIcon': 'browser.browserAction.setIcon'
      }
    },
    'chrome.declarativeNetRequest': {
      safari: 'browser.webRequest',
      note: 'Safari has limited declarativeNetRequest support, fallback to webRequest',
      compatibility: 'partial'
    }
  },

  // APIs not supported in Safari
  unsupported: {
    'chrome.sidePanel': {
      note: 'Safari does not support side panels',
      alternatives: ['Use popup with larger dimensions', 'Create dedicated tab page'],
      severity: 'high'
    },
    'chrome.tabGroups': {
      note: 'Safari does not support tab groups API',
      alternatives: ['Use browser.tabs for basic tab management', 'Implement custom grouping logic'],
      severity: 'high'
    },
    'chrome.offscreen': {
      note: 'Safari does not support offscreen documents',
      alternatives: ['Use background scripts', 'Content scripts'],
      severity: 'medium'
    },
    'chrome.commands': {
      note: 'Safari has limited keyboard shortcuts support',
      alternatives: ['Use content script key listeners'],
      severity: 'low'
    }
  },

  // Manifest key mappings (v3 -> v2)
  manifest: {
    'manifest_version': {
      chrome: 3,
      safari: 2,
      required: true
    },
    'action': {
      chrome: 'action',
      safari: 'browser_action',
      transform: (chromeAction) => {
        return {
          default_popup: chromeAction.default_popup,
          default_icon: chromeAction.default_icon,
          default_title: chromeAction.default_title
        };
      }
    },
    'background': {
      chrome: { service_worker: 'background.js' },
      safari: { scripts: ['background.js'], persistent: false },
      transform: (chromeBackground) => {
        if (chromeBackground.service_worker) {
          return {
            scripts: [chromeBackground.service_worker],
            persistent: false
          };
        }
        return chromeBackground;
      }
    },
    'host_permissions': {
      chrome: 'host_permissions',
      safari: 'permissions',
      transform: (chromeHostPerms) => {
        // Merge with existing permissions
        return chromeHostPerms;
      }
    }
  }
};

/**
 * Get the Safari equivalent for a Chrome API
 */
function getSafariAPI(chromeAPI) {
  // Check direct mappings first
  if (API_MAPPINGS.direct[chromeAPI]) {
    return {
      safari: API_MAPPINGS.direct[chromeAPI],
      compatibility: 'full',
      changes: []
    };
  }

  // Check limited support APIs
  if (API_MAPPINGS.limited[chromeAPI]) {
    return {
      ...API_MAPPINGS.limited[chromeAPI],
      compatibility: API_MAPPINGS.limited[chromeAPI].compatibility || 'limited'
    };
  }

  // Check unsupported APIs
  if (API_MAPPINGS.unsupported[chromeAPI]) {
    return {
      safari: null,
      compatibility: 'none',
      ...API_MAPPINGS.unsupported[chromeAPI]
    };
  }

  // Unknown API
  return {
    safari: null,
    compatibility: 'unknown',
    note: `Unknown Chrome API: ${chromeAPI}`,
    severity: 'medium'
  };
}

/**
 * Analyze Chrome extension for Safari compatibility
 */
function analyzeCompatibility(chromeManifest, contentScripts = []) {
  const issues = [];
  const warnings = [];
  const suggestions = [];

  // Check manifest version
  if (chromeManifest.manifest_version !== 3) {
    warnings.push({
      type: 'manifest_version',
      message: `Manifest version ${chromeManifest.manifest_version} detected. Safari supports v2.`,
      severity: 'low'
    });
  }

  // Check permissions for unsupported APIs
  if (chromeManifest.permissions) {
    chromeManifest.permissions.forEach(permission => {
      const mapping = getSafariAPI(`chrome.${permission}`);
      if (mapping.compatibility === 'none') {
        issues.push({
          type: 'unsupported_permission',
          permission,
          message: mapping.note,
          alternatives: mapping.alternatives,
          severity: mapping.severity
        });
      }
    });
  }

  // Check for side panel usage
  if (chromeManifest.side_panel) {
    issues.push({
      type: 'side_panel',
      message: 'Safari does not support side panels',
      suggestions: ['Convert to popup with larger dimensions', 'Create dedicated options page'],
      severity: 'high'
    });
  }

  // Check for tab groups
  if (chromeManifest.permissions && chromeManifest.permissions.includes('tabGroups')) {
    issues.push({
      type: 'tab_groups',
      message: 'Safari does not support tab groups API',
      suggestions: ['Use basic tabs API for tab management'],
      severity: 'high'
    });
  }

  return {
    compatible: issues.filter(i => i.severity === 'high').length === 0,
    issues,
    warnings,
    suggestions: suggestions.concat(issues.flatMap(i => i.suggestions || []))
  };
}

module.exports = {
  API_MAPPINGS,
  getSafariAPI,
  analyzeCompatibility
};