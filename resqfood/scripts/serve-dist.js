/**
 * Serves the web build in ./dist on http://localhost:8900 as a single-page
 * app: any path that is not a file gets index.html, so deep links like
 * /auth/login work on refresh.
 *
 * It serves ./dist directly — never a copy. Serving a copy is how screenshots
 * of a stale build got "verified" more than once.
 *
 *   npm run web:preview      build + serve
 *   npm run web:serve        serve the existing build
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT) || 8900;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
};

if (!fs.existsSync(path.join(ROOT, 'index.html'))) {
  console.error('No build in ./dist. Run `npm run web:build` first.');
  process.exit(1);
}

http
  .createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    let file = path.join(ROOT, urlPath);
    // Never serve anything outside dist, and fall back to the SPA shell.
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(ROOT, 'index.html');
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, () => console.log(`Serving ./dist on http://localhost:${PORT}`));
