/**
 * Minimal web UI: paste a Chrome Web Store link or drop a .crx/.zip,
 * get back a converted Safari folder (zip) or Firefox .xpi.
 *
 * Plain node:http on purpose; no framework needed for two routes.
 */

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { convertToZip } = require('../lib/converter');

const MAX_UPLOAD = 50 * 1024 * 1024; // 50 MB
const INDEX = path.join(__dirname, 'index.html');

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > MAX_UPLOAD) { reject(new Error('Upload larger than 50 MB')); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function handleConvert(req, res) {
  const url = new URL(req.url, 'http://x');
  const target = url.searchParams.get('target') === 'firefox' ? 'firefox' : 'safari';
  const body = await readBody(req);

  let input;
  let tmpFile;
  if ((req.headers['content-type'] || '').startsWith('application/json')) {
    input = JSON.parse(body.toString()).url;
    if (!input) throw new Error('Missing "url"');
  } else {
    const name = String(req.headers['x-filename'] || 'upload.zip');
    const ext = path.extname(name).toLowerCase() === '.crx' ? '.crx' : '.zip';
    tmpFile = path.join(os.tmpdir(), `up-${process.pid}-${Date.now()}${ext}`);
    fs.writeFileSync(tmpFile, body);
    input = tmpFile;
  }

  try {
    const logs = [];
    const { zip, result } = await convertToZip(input, { target, log: m => logs.push(m) });
    const slug = String(result.manifest.name || 'extension').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const filename = target === 'firefox' ? `${slug}.xpi` : `${slug}-safari.zip`;
    const summary = {
      name: result.manifest.name,
      version: result.manifest.version,
      compatible: result.success,
      issues: result.compatibility.issues.map(i => `${i.severity}: ${i.message}`),
      warnings: result.conversionWarnings.map(w => `${w.severity}: ${w.message}`)
    };
    res.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'X-Conversion': encodeURIComponent(JSON.stringify(summary))
    });
    res.end(zip);
  } finally {
    if (tmpFile) fs.rmSync(tmpFile, { force: true });
  }
}

function start(port = 3000) {
  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'GET' && req.url === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return fs.createReadStream(INDEX).pipe(res);
      }
      if (req.method === 'POST' && req.url.startsWith('/convert')) {
        return await handleConvert(req, res);
      }
      res.writeHead(404); res.end('Not found');
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(err.message);
    }
  });
  server.listen(port, () => console.log(`Converter UI: http://localhost:${port}`));
  return server;
}

if (require.main === module) start(Number(process.env.PORT) || 3000);

module.exports = { start };
