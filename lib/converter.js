/**
 * Main Chrome to Safari / Firefox Extension Converter
 */

const fs = require('fs-extra');
const os = require('os');
const path = require('path');
const AdmZip = require('adm-zip');
const {
  convertManifest, convertManifestFirefox, generateConversionWarnings, validateSafariManifest
} = require('./manifest-converter');
const { analyzeCompatibility } = require('./api-mappings');
const { crxToZip, fetchCrx } = require('./fetch-crx');

const TEMPLATES = path.join(__dirname, '..', 'templates');

/**
 * Resolve any supported input (directory, .crx, .zip, Web Store URL) to an
 * unpacked extension directory. Returns { dir, cleanup }.
 */
async function resolveInput(input) {
  if (/^https?:\/\//.test(input) || /^[a-p]{32}$/.test(input)) {
    const { zip } = await fetchCrx(input);
    return unzipToTemp(zip);
  }
  if (!fs.existsSync(input)) throw new Error(`Input path does not exist: ${input}`);
  if (fs.statSync(input).isDirectory()) return { dir: input, cleanup: async () => {} };
  const ext = path.extname(input).toLowerCase();
  if (ext === '.crx') return unzipToTemp(crxToZip(await fs.readFile(input)));
  if (ext === '.zip') return unzipToTemp(await fs.readFile(input));
  throw new Error('Input must be an extension directory, a .crx, a .zip, or a Chrome Web Store link');
}

async function unzipToTemp(zipBuffer) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'crx-'));
  new AdmZip(zipBuffer).extractAllTo(tmp, true);
  // Some zips wrap the extension in a single top-level folder
  let dir = tmp;
  if (!fs.existsSync(path.join(dir, 'manifest.json'))) {
    const entries = (await fs.readdir(dir)).filter(e => !e.startsWith('.'));
    if (entries.length === 1 && fs.existsSync(path.join(dir, entries[0], 'manifest.json'))) {
      dir = path.join(dir, entries[0]);
    }
  }
  return { dir, cleanup: () => fs.remove(tmp) };
}

/**
 * Convert Chrome extension to Safari (default) or Firefox.
 *
 * options.target: 'safari' | 'firefox'
 * Returns { success, outputPath, manifest, compatibility, conversionWarnings }.
 * success is false when the extension has high-severity compatibility issues;
 * output is still written so the caller can inspect it.
 */
async function convert(inputPath, options = {}) {
  const {
    output = './safari-extension',
    target = 'safari',
    dryRun = false,
    log = console.log
  } = options;

  log(`📂 Reading Chrome extension: ${inputPath}`);
  const { dir: extensionDir, cleanup } = await resolveInput(inputPath);
  try {
    const chromeManifestPath = path.join(extensionDir, 'manifest.json');
    if (!fs.existsSync(chromeManifestPath)) {
      throw new Error('No manifest.json found in the extension');
    }
    const chromeManifest = await fs.readJson(chromeManifestPath);
    log(`✅ Chrome manifest loaded: ${chromeManifest.name} v${chromeManifest.version}`);

    const compatibility = analyzeCompatibility(chromeManifest);
    for (const issue of compatibility.issues) {
      log(`  ${issue.severity.toUpperCase()}: ${issue.message}`);
    }

    let manifest;
    let conversionWarnings = [];
    if (target === 'firefox') {
      manifest = convertManifestFirefox(chromeManifest, options.geckoId);
    } else {
      manifest = convertManifest(chromeManifest);
      conversionWarnings = generateConversionWarnings(chromeManifest);
      const validation = validateSafariManifest(manifest);
      if (!validation.valid) {
        throw new Error(`Manifest conversion failed validation: ${validation.errors.join('; ')}`);
      }
    }
    for (const w of conversionWarnings) log(`  ${w.severity.toUpperCase()}: ${w.message}`);

    if (dryRun) {
      return { success: compatibility.compatible, manifest, compatibility, conversionWarnings };
    }

    const resolvedOut = path.resolve(output);
    const resolvedIn = path.resolve(extensionDir);
    if (resolvedOut === resolvedIn || resolvedOut.startsWith(resolvedIn + path.sep)) {
      throw new Error('Output directory must not be inside the input extension');
    }

    log(`📁 Writing ${target} extension to: ${output}`);
    await fs.ensureDir(output);
    await fs.copy(extensionDir, output, {
      filter: (src) => {
        const rel = path.relative(extensionDir, src);
        return rel !== 'manifest.json' && !rel.startsWith('_metadata');
      }
    });
    await fs.writeJson(path.join(output, 'manifest.json'), manifest, { spaces: 2 });

    const reportPath = path.join(output, 'CONVERSION_REPORT.md');
    await fs.writeFile(reportPath, generateConversionReport(chromeManifest, manifest, compatibility, conversionWarnings, target));

    if (target === 'safari') {
      // Workflow that builds the .app on GitHub's macOS runners, so no local Xcode is needed.
      const wfDir = path.join(output, '.github', 'workflows');
      await fs.ensureDir(wfDir);
      await fs.copy(path.join(TEMPLATES, 'build-safari-app.yml'), path.join(wfDir, 'build-safari-app.yml'));
    }

    log(`✅ Conversion complete. See ${reportPath}`);
    return { success: compatibility.compatible, outputPath: output, manifest, compatibility, conversionWarnings };
  } finally {
    await cleanup();
  }
}

/**
 * Convert to a zip buffer (used by the web UI). Returns { zip, result }.
 */
async function convertToZip(inputPath, options = {}) {
  const output = await fs.mkdtemp(path.join(os.tmpdir(), 'out-'));
  try {
    const result = await convert(inputPath, { ...options, output });
    const zip = new AdmZip();
    zip.addLocalFolder(output);
    return { zip: zip.toBuffer(), result };
  } finally {
    await fs.remove(output);
  }
}

function generateConversionReport(chromeManifest, manifest, compatibility, warnings, target) {
  const list = (items, fmt, empty) => items.length ? items.map(fmt).join('\n') : empty;
  const nextSteps = target === 'firefox'
    ? `1. Zip this folder (or use the .xpi from the web UI).
2. Test: about:debugging → This Firefox → Load Temporary Add-on → pick manifest.json.
3. To install permanently, submit to addons.mozilla.org for signing.`
    : `1. Test locally: Safari → Develop → Allow Unsigned Extensions, then
   \`xcrun safari-web-extension-converter .\` and Run in Xcode.
2. No Mac or Xcode? Push this folder to a GitHub repo; \`.github/workflows/build-safari-app.yml\`
   builds the app on GitHub's macOS runners. Download it from the Actions tab.
3. To distribute, sign with your Apple Developer ID or submit to the App Store.`;

  return `# Chrome to ${target === 'firefox' ? 'Firefox' : 'Safari'} Extension Conversion Report

## Extension
- **Name**: ${chromeManifest.name}
- **Version**: ${chromeManifest.version}
- **Description**: ${chromeManifest.description || '(none)'}
- **Manifest version**: ${chromeManifest.manifest_version} → ${manifest.manifest_version}
- **Compatibility**: ${compatibility.compatible ? '✅ No blocking issues' : '⚠️ High-severity issues detected'}

## Issues
${list(compatibility.issues, i => `- **${i.type}** (${i.severity}): ${i.message}${i.alternatives ? `\n  Alternatives: ${i.alternatives.join(', ')}` : ''}`, 'None.')}

## Manifest changes
${list(warnings, w => `- **${w.type}** (${w.severity}): ${w.message}`, 'No lossy changes.')}

## Next steps
${nextSteps}

---
Generated by chrome-to-safari-converter
`;
}

module.exports = { convert, convertToZip, resolveInput };
