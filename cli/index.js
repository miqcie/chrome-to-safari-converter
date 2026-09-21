#!/usr/bin/env node

const { Command } = require('commander');
const { convert } = require('../lib/converter');
const { version } = require('../package.json');

const program = new Command();

program
  .name('chrome-to-safari')
  .description('Convert Chrome extensions to Safari or Firefox extensions')
  .version(version);

program
  .command('convert')
  .description('Convert a Chrome extension (directory, .crx, .zip, or Chrome Web Store link)')
  .argument('<input>', 'Extension directory, .crx/.zip file, or Web Store URL')
  .option('-o, --output <dir>', 'Output directory', './safari-extension')
  .option('-t, --target <browser>', 'safari or firefox', 'safari')
  .option('--dry-run', 'Show what would be converted without writing files', false)
  .action(async (input, options) => {
    try {
      const result = await convert(input, options);
      if (options.dryRun) console.log(JSON.stringify(result.manifest, null, 2));
      if (!result.success) {
        console.error('⚠️  Converted with high-severity compatibility issues; see report.');
        process.exit(2);
      }
    } catch (error) {
      console.error('❌ Conversion failed:', error.message);
      process.exit(1);
    }
  });

program
  .command('analyze')
  .description('Analyze a Chrome extension directory for Safari compatibility')
  .argument('<input>', 'Path to Chrome extension directory')
  .action(async (input) => {
    const { analyze } = require('../lib/analyzer');
    try {
      const analysis = await analyze(input);
      console.log(JSON.stringify(analysis, null, 2));
    } catch (error) {
      console.error('❌ Analysis failed:', error.message);
      process.exit(1);
    }
  });

program
  .command('serve')
  .description('Run the web UI')
  .option('-p, --port <port>', 'Port', process.env.PORT || '3000')
  .action((options) => require('../web/server').start(Number(options.port)));

program.parse();
