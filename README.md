# Chrome to Safari Extension Converter

A comprehensive toolkit for converting Chrome extensions to Safari extensions, with automated analysis, conversion, and Xcode project generation.

## 🚀 Quick Start

```bash
# Analyze a Chrome extension for Safari compatibility
npx chrome-to-safari analyze ./path/to/chrome-extension

# Convert Chrome extension to Safari
npx chrome-to-safari convert ./path/to/chrome-extension --output ./my-safari-extension

# Convert with Xcode project generation
npx chrome-to-safari convert ./path/to/chrome-extension --output ./my-safari-extension --xcode
```

## 📦 Installation

### Multiple Installation Methods

```bash
# NPM (recommended for CLI usage)
npm install -g chrome-to-safari-converter

# NPX (one-time usage)
npx chrome-to-safari convert ./extension

# UV (Python package manager)
uv tool install chrome-to-safari-converter

# Homebrew (coming soon)
brew install chrome-to-safari-converter
```

## 🔧 Features

### Automated Analysis
- **Compatibility Assessment**: Identifies Safari compatibility issues
- **API Usage Analysis**: Scans JavaScript files for Chrome API usage
- **Difficulty Rating**: Rates conversion complexity (Easy → Very Hard)
- **Detailed Reporting**: Generates comprehensive analysis reports

### Smart Conversion
- **Manifest Conversion**: Chrome Manifest v3 → Safari Manifest v2
- **API Mapping**: `chrome.*` → `browser.*` with fallback strategies
- **Permission Handling**: Merges `host_permissions` with `permissions`
- **Background Scripts**: Service worker → Background scripts conversion
- **Content Security Policy**: Automatic CSP adjustment

### Safari Compatibility
- **Unsupported API Detection**: Identifies APIs not available in Safari
- **Alternative Suggestions**: Provides workarounds for missing functionality
- **Edge Case Handling**: Manages Safari-specific requirements

## 📊 Example Output

### Analysis Results
```
Extension: Skipper - Tab Management v99
Compatibility: ⚠️ Issues Detected (Very Hard)
Issues:
  - Side panel usage (HIGH): Not supported in Safari
  - Tab groups API (HIGH): Not supported in Safari
Recommendations:
  - Replace side panel with popup
  - Implement custom tab grouping logic
```

### Conversion Summary
```
✅ Manifest converted (v3 → v2)
✅ Background script converted (service worker → scripts)  
✅ Action API mapped (chrome.action → browser.browserAction)
⚠️  5 compatibility warnings generated
📖 See CONVERSION_REPORT.md for details
```

## 🛠️ CLI Commands

### `analyze`
Analyze Chrome extension without converting:
```bash
chrome-to-safari analyze ./chrome-extension [options]
```

### `convert`
Convert Chrome extension to Safari:
```bash
chrome-to-safari convert ./chrome-extension [options]

Options:
  -o, --output <dir>     Output directory (default: ./safari-extension)
  --xcode               Generate Xcode project
  --bundle-id <id>      macOS bundle identifier
  --team-id <id>        Apple Developer Team ID
  --dry-run             Show conversion preview without changes
```

## 🔄 API Compatibility Matrix

| Chrome API | Safari Support | Conversion |
|------------|----------------|------------|
| `chrome.tabs` | ✅ Full | Direct mapping |
| `chrome.storage` | ✅ Full | Direct mapping |
| `chrome.action` | ✅ Limited | → `browser.browserAction` |
| `chrome.sidePanel` | ❌ None | Alternative needed |
| `chrome.tabGroups` | ❌ None | Custom implementation |
| `chrome.scripting` | ✅ Full | Direct mapping |

## 📁 Project Structure

```
chrome-to-safari-converter/
├── cli/                    # Command-line interface
├── lib/                    # Core conversion libraries
│   ├── analyzer.js         # Extension analysis
│   ├── api-mappings.js     # Chrome ↔ Safari API maps
│   ├── manifest-converter.js # Manifest transformation
│   └── converter.js        # Main conversion logic
├── templates/              # Xcode project templates
├── examples/               # Example conversions
│   └── skipper-safari/     # Converted Skipper extension
├── tests/                  # Test suite
└── docs/                   # Documentation
```

## 🧪 Example: Skipper Extension Conversion

The Skipper Chrome extension serves as our reference implementation:

**Original Chrome Extension:**
- Manifest v3 with service worker
- Side panel interface
- Tab groups API usage
- Complex ADHD-focused tab management

**Conversion Challenges:**
- Side panel → Popup redesign needed
- Tab groups → Custom grouping logic required
- Service worker → Background script conversion
- Difficulty: "Very Hard" (Score: 26/30)

**Generated Files:**
- `manifest.json` - Safari-compatible manifest v2
- `CONVERSION_REPORT.md` - Detailed analysis and next steps
- All original assets and scripts (with compatibility warnings)

## 📱 Installing Converted Extensions in Safari

After conversion, you need to load the extension into Safari:

### Method 1: Safari Web Extension Converter (Easiest)

1. **Enable Safari Developer Menu**:
   - Safari → Preferences → Advanced
   - Check "Show Develop menu in menu bar"

2. **Load Extension**:
   - Develop → Web Extension Converter → Load Extension...
   - Navigate to your converted extension folder
   - Select the folder containing `manifest.json`

3. **Enable in Safari**:
   - Safari → Preferences → Extensions
   - Find your extension and enable it

### Method 2: Xcode Project (Recommended for Distribution)

```bash
# Generate Xcode project during conversion
chrome-to-safari convert ./chrome-extension --output ./safari-extension --xcode

# Then in Xcode:
# 1. Open the generated .xcodeproj file
# 2. Build and run the project
# 3. Enable the extension in Safari Preferences
```

**Note**: Converted extensions may have compatibility issues that require code changes. Always review the generated `CONVERSION_REPORT.md` for specific issues and required modifications.

## 🏗️ Development

### Prerequisites
- Node.js 16+
- npm/yarn
- Xcode (for macOS app generation)

### Setup
```bash
git clone https://github.com/miqcie/chrome-to-safari-converter
cd chrome-to-safari-converter
npm install
npm run build
```

### Testing
```bash
# Run tests
npm test

# Test with example extension
npm run dev -- analyze ./examples/skipper

# Test conversion
npm run dev -- convert ./examples/skipper --output ./test-output --dry-run
```

## 📈 Roadmap

- [x] Core conversion framework
- [x] CLI tool with analysis and conversion
- [x] API mapping system
- [x] Compatibility analysis
- [ ] Xcode project generation
- [ ] JavaScript code transformation (AST-based)
- [ ] .crx file extraction support
- [ ] Homebrew formula
- [ ] VS Code extension
- [ ] Web-based converter UI

## 🤝 Contributing

This project aims to make Safari extension development more accessible. Contributions welcome!

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

## 📝 License

MIT License - see [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Skipper extension team for providing a complex real-world test case
- Safari WebExtensions documentation
- Chrome Extensions API documentation

---

**Made with ❤️ for the Safari extension ecosystem**