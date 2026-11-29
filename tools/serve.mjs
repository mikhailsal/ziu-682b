// A static server for the end-to-end and smoke tests: dist/ under /ziu-682b/ (the site works from a
// subdirectory) and dist-test/ under /test/. Usage: node tools/serve.mjs <port>. Node built-ins only.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const MOUNTS = { '/ziu-682b/': join(ROOT, 'dist'), '/test/': join(ROOT, 'dist-test') };
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

/**
 * @param {string} url
 * @returns {string | null} the file to send, or null for 404
 */
function resolveFile(url) {
  const path = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  for (const [prefix, dir] of Object.entries(MOUNTS)) {
    if (!path.startsWith(prefix)) continue;
    const rest = path.slice(prefix.length) || 'index.html';
    const file = normalize(join(dir, rest));
    if (!file.startsWith(dir + sep)) return null;
    try {
      return statSync(file).isFile() ? file : null;
    } catch {
      return null;
    }
  }
  return null;
}

const port = Number(process.argv[2] ?? '4319');
createServer((request, response) => {
  const file = resolveFile(request.url ?? '/');
  if (file === null) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('not found');
    return;
  }
  const type =
    /** @type {Record<string, string>} */ (TYPES)[extname(file)] ?? 'application/octet-stream';
  response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
  createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1', () => {
  process.stdout.write(`serve: http://127.0.0.1:${String(port)}/ziu-682b/ и /test/\n`);
});
