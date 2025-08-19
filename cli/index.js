#!/usr/bin/env node

const { Command } = require('commander');
const { convert } = require('../lib/converter');
const { version } = require('../package.json');

const program = new Command();

program
  .name('chrome-to-safari')
  .description('Convert Chrome extensions to Safari extensions')
  .version(version);

program
  .command('convert')
  .description('Convert a Chrome extension to Safari')
  .argument('<input>', 'Path to Chrome extension directory or .crx file')
  .option('-o, --output <dir>', 'Output directory', './safari-extension')
  .option('--xcode', 'Generate Xcode project', false)
  .option('--bundle-id <id>', 'macOS bundle identifier')
  .option('--team-id <id>', 'Apple Developer Team ID')
  .option('--dry-run', 'Show what would be converted without making changes', false)
  .action(async (input, options) => {
    try {
      console.log(`🚀 Converting Chrome extension: ${input}`);
      await convert(input, options);
      console.log('✅ Conversion complete!');
    } catch (error) {
      console.error('❌ Conversion failed:', error.message);
      process.exit(1);
    }
  });

program
  .command('analyze')
  .description('Analyze Chrome extension for Safari compatibility')
  .argument('<input>', 'Path to Chrome extension directory')
  .action(async (input) => {
    const { analyze } = require('../lib/analyzer');
    try {
      const analysis = await analyze(input);
      console.log('📊 Extension Analysis:\n', JSON.stringify(analysis, null, 2));
    } catch (error) {
      console.error('❌ Analysis failed:', error.message);
      process.exit(1);
    }
  });

program.parse();