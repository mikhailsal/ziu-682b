// A static server for the end-to-end and smoke tests: dist/ under /ziu-682b/ (the site works from a
// subdirectory) and dist-test/ under /test/; / answers «ok» for the readiness probe, whichever build
// exists. Usage: node tools/serve.mjs <port>. Node built-ins only.
import { createReadStream, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { pipeline } from 'node:stream';
import { extname, join, normalize, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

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
 * The file inside a build, through links that stay in it, or null.
 * @param {string} dir the build
 * @param {string} file
 * @returns {{ real: string, directory: boolean } | null}
 */
function inside(dir, file) {
  if (file !== dir && !file.startsWith(dir + sep)) return null;
  try {
    // a symbolic link in the build may not lead out of it
    const real = realpathSync(file);
    const top = realpathSync(dir);
    if (real !== top && !real.startsWith(top + sep)) return null;
    const stat = statSync(real);
    if (stat.isFile()) return { real, directory: false };
    return stat.isDirectory() ? { real, directory: true } : null;
  } catch {
    return null;
  }
}

/**
 * As static hosting answers: a file, a directory by its index.html, and an address of a directory
 * without the closing slash (the mount itself too) moved to the one with it.
 * @param {string} url
 * @param {Record<string, string>} [mounts]
 * @returns {{ file: string } | { redirect: string } | null} null for 404 (a malformed address too)
 */
export function locate(url, mounts = MOUNTS) {
  let encoded;
  let path;
  try {
    encoded = new URL(url, 'http://localhost').pathname;
    path = decodeURIComponent(encoded);
  } catch {
    return null;
  }
  if (path.includes('\0')) return null;
  for (const [prefix, dir] of Object.entries(mounts)) {
    if (path === prefix.slice(0, -1)) return { redirect: prefix };
    if (!path.startsWith(prefix)) continue;
    const found = inside(dir, normalize(join(dir, path.slice(prefix.length))));
    if (found === null) return null;
    if (!found.directory) return { file: found.real };
    if (!path.endsWith('/')) return { redirect: `${encoded}/` };
    const index = inside(dir, join(found.real, 'index.html'));
    return index === null || index.directory ? null : { file: index.real };
  }
  return null;
}

/**
 * @param {string} url
 * @param {Record<string, string>} [mounts]
 * @returns {string | null} the file to send, or null when there is none
 */
export function resolveFile(url, mounts = MOUNTS) {
  const found = locate(url, mounts);
  return found !== null && 'file' in found ? found.file : null;
}

/**
 * @param {import('node:http').ServerResponse} response
 * @param {number} code
 * @param {string} text
 */
function sendText(response, code, text) {
  response.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' });
  response.end(text);
}

/** @param {Record<string, string>} [mounts] */
export function createStaticServer(mounts = MOUNTS) {
  return createServer((request, response) => {
    if (request.url === '/') {
      sendText(response, 200, 'ok');
      return;
    }
    const found = locate(request.url ?? '/', mounts);
    if (found === null) {
      sendText(response, 404, 'not found');
      return;
    }
    if ('redirect' in found) {
      response.writeHead(301, { location: found.redirect });
      response.end();
      return;
    }
    const file = found.file;
    const type =
      /** @type {Record<string, string>} */ (TYPES)[extname(file)] ?? 'application/octet-stream';
    const stream = createReadStream(file);
    stream.on('error', () => {
      if (response.headersSent) response.destroy();
      else sendText(response, 500, 'read error');
    });
    stream.on('open', () => {
      response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
      // pipeline closes the file when the browser drops the connection; pipe() would keep it open
      pipeline(stream, response, (error) => {
        if (error) response.destroy();
      });
    });
  });
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2] ?? '4319');
  createStaticServer().listen(port, '127.0.0.1', () => {
    process.stdout.write(`serve: http://127.0.0.1:${String(port)}/ziu-682b/ и /test/\n`);
  });
}
