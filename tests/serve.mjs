/* ---------- serve: tiny static server for development and tests ---------- */
// Serves the repository folder at http://localhost:8300 with no extra packages.
// Files are sent with "no-store" so the browser always loads your latest edit.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8300;
const HOST = process.env.HOST || 'localhost';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.md': 'text/plain; charset=utf-8',
};

const notFound = res => res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');

http
  .createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, 'http://localhost');
      let file = path.join(ROOT, decodeURIComponent(pathname));
      const relative = path.relative(ROOT, file);
      // Refuse anything outside the repo, and hidden folders such as .git
      if (relative.startsWith('..') || path.isAbsolute(relative)) return notFound(res);
      if (relative.split(path.sep).some(part => part.startsWith('.'))) return notFound(res);
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      const body = await readFile(file);
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(body);
    } catch {
      notFound(res);
    }
  })
  .listen(PORT, HOST, () => console.log(`Padhai is running at http://localhost:${PORT}`));
