// Shows the built arcade on this computer: node scripts/preview.mjs, with PORT for another port.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { root } from './games.mjs';

const site = normalize(root + 'dist/site/'), port = +process.env.PORT || 8080;
const types = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = normalize(join(site, path.endsWith('/') ? path + 'index.html' : path));
    if (!file.startsWith(site)) throw new Error('outside');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`The arcade is at http://localhost:${port}`));
