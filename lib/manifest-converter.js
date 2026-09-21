/**
 * Chrome to Safari Manifest Converter
 *
 * Converts a Chrome extension manifest.json (v2 or v3) to a Safari-compatible
 * manifest.json (v2). Keys the converter does not know about are passed through
 * unchanged; only MV3-specific and Chrome-only keys are transformed or dropped.
 */

const { getSafariAPI } = require('./api-mappings');

// Chrome-only manifest keys with no Safari equivalent.
const CHROME_ONLY_KEYS = [
  'key', 'update_url', 'minimum_chrome_version', 'differential_fingerprint',
  'side_panel', 'chrome_settings_overrides', 'oauth2'
];

const DEFAULT_CSP = "script-src 'self'; object-src 'self'";

/**
 * Convert Chrome manifest to Safari manifest
 */
function convertManifest(chromeManifest) {
  const m = { ...chromeManifest, manifest_version: 2 };
  for (const key of CHROME_ONLY_KEYS) delete m[key];

  // MV3 action -> MV2 browser_action (page_action / browser_action pass through)
  if (m.action) {
    m.browser_action = m.action;
    delete m.action;
  }

  // Service worker -> background scripts
  if (m.background && m.background.service_worker) {
    m.background = { scripts: [m.background.service_worker], persistent: false };
  } else if (m.background && m.background.scripts) {
    // MV2 default for persistent is true; keep whatever the author chose.
    m.background = { ...m.background, persistent: m.background.persistent !== false };
  }

  // Merge host_permissions into permissions, drop permissions Safari lacks
  const perms = [...(m.permissions || []), ...(m.host_permissions || [])]
    .filter(p => getSafariAPI(`chrome.${p}`).compatibility !== 'none');
  if (perms.length) m.permissions = [...new Set(perms)];
  else delete m.permissions;
  delete m.host_permissions;

  const optional = [...(m.optional_permissions || []), ...(m.optional_host_permissions || [])];
  if (optional.length) m.optional_permissions = [...new Set(optional)];
  delete m.optional_host_permissions;

  // options_ui is fine in MV2 Safari; options_page also passes through.

  // MV3 web_accessible_resources objects -> MV2 string list
  if (Array.isArray(m.web_accessible_resources)) {
    const resources = m.web_accessible_resources.flatMap(r =>
      typeof r === 'string' ? [r] : (r.resources || []));
    if (resources.length) m.web_accessible_resources = [...new Set(resources)];
    else delete m.web_accessible_resources;
  }

  // MV3 CSP object -> MV2 string. MV2 requires object-src.
  let csp = m.content_security_policy;
  if (csp && typeof csp === 'object') csp = csp.extension_pages;
  csp = (csp || DEFAULT_CSP).replace(/\s*'wasm-unsafe-eval'/g, '');
  if (!/object-src/.test(csp)) csp = csp.replace(/;?\s*$/, "; object-src 'self'");
  m.content_security_policy = csp;

  return m;
}

/**
 * Convert Chrome manifest to a Firefox manifest.
 * Firefox supports MV3 but needs background.scripts (no service_worker) and
 * a gecko id for MV3 installs.
 */
function convertManifestFirefox(chromeManifest, geckoId) {
  const m = { ...chromeManifest };
  for (const key of ['key', 'update_url', 'minimum_chrome_version', 'differential_fingerprint', 'side_panel']) delete m[key];

  if (m.background && m.background.service_worker) {
    const { service_worker, ...rest } = m.background;
    m.background = { ...rest, scripts: [service_worker] };
  }
  const drop = new Set(['sidePanel', 'tabGroups', 'offscreen', 'declarativeNetRequestFeedback']);
  if (m.permissions) m.permissions = m.permissions.filter(p => !drop.has(p));

  // Firefox uses sidebar_action instead of side_panel
  if (chromeManifest.side_panel && chromeManifest.side_panel.default_path) {
    m.sidebar_action = {
      default_panel: chromeManifest.side_panel.default_path,
      default_title: m.name,
      default_icon: m.icons
    };
  }

  const bss = m.browser_specific_settings || m.applications || {};
  const slug = String(m.name || 'extension').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  m.browser_specific_settings = {
    ...bss,
    gecko: { id: geckoId || `${slug}@converted.local`, ...(bss.gecko || {}) }
  };
  delete m.applications;
  return m;
}

/**
 * Generate conversion warnings for unsupported features
 */
function generateConversionWarnings(chromeManifest) {
  const warnings = [];
  const perms = chromeManifest.permissions || [];

  if (chromeManifest.side_panel) {
    warnings.push({
      type: 'side_panel',
      message: 'Safari does not support side panels. Consider using a popup with larger dimensions.',
      severity: 'high'
    });
  }

  for (const p of perms) {
    const mapping = getSafariAPI(`chrome.${p}`);
    if (mapping.compatibility === 'none') {
      warnings.push({
        type: `${p}_permission`,
        message: `"${p}" permission removed: ${mapping.note}`,
        severity: mapping.severity || 'medium'
      });
    }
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

  const war = chromeManifest.web_accessible_resources || [];
  if (war.some(r => typeof r === 'object' && (r.matches || r.extension_ids))) {
    warnings.push({
      type: 'web_accessible_resources',
      message: 'MV2 cannot scope web_accessible_resources to origins; listed resources are now reachable from any page.',
      severity: 'medium'
    });
  }

  return warnings;
}

/**
 * Validate converted manifest
 */
function validateSafariManifest(safariManifest) {
  const errors = [];

  if (safariManifest.manifest_version !== 2) {
    errors.push('manifest_version must be 2 for Safari');
  }
  if (!safariManifest.name) errors.push('name is required');
  if (!safariManifest.version) errors.push('version is required');

  if (safariManifest.background && safariManifest.background.scripts) {
    if (!Array.isArray(safariManifest.background.scripts)) {
      errors.push('background.scripts must be an array');
    }
  }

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

  return { valid: errors.length === 0, errors };
}

module.exports = {
  convertManifest,
  convertManifestFirefox,
  generateConversionWarnings,
  validateSafariManifest
};
