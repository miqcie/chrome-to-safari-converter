const test = require('node:test');
const assert = require('node:assert/strict');
const { convertManifest, convertManifestFirefox } = require('../lib/manifest-converter');
const { crxToZip, extensionIdFromUrl } = require('../lib/fetch-crx');

const mv3 = {
  manifest_version: 3,
  name: 'Demo', version: '1.0', default_locale: 'en',
  action: { default_popup: 'popup.html' },
  background: { service_worker: 'bg.js', type: 'module' },
  permissions: ['storage', 'sidePanel', 'tabGroups'],
  host_permissions: ['https://example.com/*'],
  content_scripts: [{ matches: ['<all_urls>'], exclude_matches: ['*://*.bank.com/*'], js: ['cs.js'] }],
  web_accessible_resources: [{ resources: ['a.png'], matches: ['https://example.com/*'] }],
  content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'" },
  side_panel: { default_path: 'panel.html' },
  chrome_url_overrides: { newtab: 'newtab.html' },
  key: 'abc', update_url: 'https://clients2.google.com/service/update2/crx'
};

test('MV3 → Safari MV2 keeps passthrough keys and transforms the rest', () => {
  const m = convertManifest(mv3);
  assert.equal(m.manifest_version, 2);
  assert.equal(m.default_locale, 'en');
  assert.deepEqual(m.chrome_url_overrides, { newtab: 'newtab.html' });
  assert.deepEqual(m.browser_action, { default_popup: 'popup.html' });
  assert.equal(m.action, undefined);
  assert.deepEqual(m.background, { scripts: ['bg.js'], persistent: false });
  assert.deepEqual(m.permissions, ['storage', 'https://example.com/*']);
  assert.equal(m.host_permissions, undefined);
  assert.deepEqual(m.content_scripts[0].exclude_matches, ['*://*.bank.com/*']);
  assert.deepEqual(m.web_accessible_resources, ['a.png']);
  assert.equal(m.content_security_policy, "script-src 'self'; object-src 'self'");
  for (const k of ['side_panel', 'key', 'update_url']) assert.equal(m[k], undefined);
});

test('MV2 input keeps browser_action and persistent default', () => {
  const m = convertManifest({ manifest_version: 2, name: 'Old', version: '1', browser_action: { default_title: 't' }, background: { scripts: ['bg.js'] } });
  assert.deepEqual(m.browser_action, { default_title: 't' });
  assert.equal(m.background.persistent, true);
});

test('Firefox keeps MV3, swaps service_worker for scripts, adds gecko id', () => {
  const m = convertManifestFirefox(mv3);
  assert.equal(m.manifest_version, 3);
  assert.deepEqual(m.background, { type: 'module', scripts: ['bg.js'] });
  assert.equal(m.browser_specific_settings.gecko.id, 'demo@converted.local');
  assert.deepEqual(m.permissions, ['storage']);
  assert.equal(m.sidebar_action.default_panel, 'panel.html');
  assert.equal(m.side_panel, undefined);
});

test('crx3 header is stripped down to the zip', () => {
  const header = Buffer.alloc(5, 0xaa);
  const zip = Buffer.from('PK\x03\x04rest');
  const crx = Buffer.concat([Buffer.from('Cr24'), Buffer.from([3, 0, 0, 0]), Buffer.from([5, 0, 0, 0]), header, zip]);
  assert.deepEqual(crxToZip(crx), zip);
  assert.equal(extensionIdFromUrl('https://chromewebstore.google.com/detail/foo/abcdefghijklmnopabcdefghijklmnop?hl=en'), 'abcdefghijklmnopabcdefghijklmnop');
  assert.throws(() => extensionIdFromUrl('https://example.com'));
});
