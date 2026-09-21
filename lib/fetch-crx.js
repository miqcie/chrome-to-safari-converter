/**
 * Fetch a Chrome extension from the Chrome Web Store as a zip buffer.
 */

const CRX_MAGIC = 'Cr24';

/**
 * Pull the 32-char extension id out of a Web Store URL or bare id.
 */
function extensionIdFromUrl(input) {
  const match = String(input).match(/[a-p]{32}/);
  if (!match) throw new Error('No Chrome extension id found in that link');
  return match[0];
}

/**
 * Strip the CRX2/CRX3 header, returning the embedded zip.
 */
function crxToZip(buf) {
  if (buf.slice(0, 4).toString() !== CRX_MAGIC) {
    // Some servers return a bare zip
    if (buf.slice(0, 2).toString() === 'PK') return buf;
    throw new Error('Not a CRX file');
  }
  const version = buf.readUInt32LE(4);
  if (version === 2) {
    const pubKeyLen = buf.readUInt32LE(8);
    const sigLen = buf.readUInt32LE(12);
    return buf.subarray(16 + pubKeyLen + sigLen);
  }
  if (version === 3) {
    const headerLen = buf.readUInt32LE(8);
    return buf.subarray(12 + headerLen);
  }
  throw new Error(`Unsupported CRX version ${version}`);
}

async function fetchCrx(urlOrId) {
  const id = extensionIdFromUrl(urlOrId);
  const url = 'https://clients2.google.com/service/update2/crx?response=redirect' +
    '&prodversion=130.0.0.0&acceptformat=crx2,crx3&x=' + encodeURIComponent(`id=${id}&uc`);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`Web Store download failed (${res.status}) for ${id}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 16) throw new Error(`Web Store returned an empty file for ${id}; is the extension still listed?`);
  return { id, zip: crxToZip(buf) };
}

module.exports = { fetchCrx, crxToZip, extensionIdFromUrl };
