# Chrome to Safari / Firefox Extension Converter

Give it a Chrome Web Store link, a `.crx`, a `.zip`, or an unpacked folder. Get back a Safari WebExtension folder or a Firefox `.xpi`, plus a report of what will not port.

## Web UI

```bash
npm install
npm start          # http://localhost:3000
```

Paste the Web Store link, pick Safari or Firefox, click Convert. The download starts and the page lists compatibility issues. Nothing is stored on the server.

## CLI

```bash
# Safari (default). Input can be a folder, .crx, .zip, or Web Store URL.
npx chrome-to-safari convert https://chromewebstore.google.com/detail/xxx/<id> -o ./out

# Firefox
npx chrome-to-safari convert ./my-extension --target firefox -o ./out-firefox

# Print the converted manifest, write nothing
npx chrome-to-safari convert ./my-extension --dry-run

# Compatibility analysis of an unpacked folder
npx chrome-to-safari analyze ./my-extension
```

Exit codes: `0` converted, `2` converted with high-severity issues, `1` failed.

## What it does

| Chrome (MV2 or MV3) | Safari (MV2) | Firefox (MV3) |
|---|---|---|
| `action` | `browser_action` | unchanged |
| `background.service_worker` | `background.scripts`, non-persistent | `background.scripts` |
| `host_permissions` | merged into `permissions` | unchanged |
| `sidePanel`, `tabGroups`, `offscreen` permissions | removed, warned | removed; `side_panel` becomes `sidebar_action` |
| `web_accessible_resources` objects | flattened to a string list, warned when origin-scoped | unchanged |
| `content_security_policy` object | `extension_pages` string, `object-src` added | unchanged |
| `key`, `update_url`, `minimum_chrome_version` | removed | removed |
| everything else | passed through | passed through, plus `browser_specific_settings.gecko.id` |

JavaScript is not rewritten. Safari and Firefox both expose the `chrome.*` namespace, so most code runs as is. Check `CONVERSION_REPORT.md` in the output for the APIs that have no equivalent.

## Installing the result

**Firefox.** `about:debugging` → This Firefox → Load Temporary Add-on → pick the `.xpi`. For a permanent install, submit the `.xpi` to addons.mozilla.org for signing.

**Safari.** Safari extensions must be wrapped in a macOS app, which only Xcode can build. Two paths:

1. On a Mac with Xcode: enable Safari → Develop → Allow Unsigned Extensions, then run `xcrun safari-web-extension-converter ./out` and press Run in Xcode.
2. Without Xcode: push the output folder to a GitHub repository. The included `.github/workflows/build-safari-app.yml` builds the app on GitHub's macOS runners. Download it from the Actions tab.

Either way the app is unsigned. Only the extension's author can publish a signed build with their Apple Developer account.

**Edge, Brave, Opera, Arc, Vivaldi.** They run Chrome extensions unchanged. No conversion needed.

## Deploying the web UI

The server is plain Node (`node:http`), no framework. Any host that runs Node 18+ works: Fly, Railway, Render, a VPS. It does not run on Cloudflare Workers or Val Town because it uses the filesystem to unpack extensions. Uploads are capped at 50 MB.

## Development

```bash
npm install
npm test           # node --test, no framework
npm run dev        # server with --watch
```

Files:

- `lib/manifest-converter.js` manifest transforms for Safari and Firefox
- `lib/fetch-crx.js` Web Store download and CRX header stripping
- `lib/converter.js` input resolution, copy, report, zip
- `lib/api-mappings.js`, `lib/analyzer.js` compatibility analysis
- `web/` server and single-page UI
- `templates/build-safari-app.yml` GitHub Actions workflow copied into Safari output

## License

MIT
