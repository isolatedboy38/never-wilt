// Tiny local web server, no packages needed:  npm start
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
};

export const serve = (port) =>
  new Promise((ok, fail) => {
    const server = http.createServer((req, res) => {
      let file;
      try {
        file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      } catch {
        return res.writeHead(400).end();
      }
      if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return res.writeHead(403).end();
      if (file.endsWith(path.sep) || file === ROOT) file = path.join(file, 'index.html');
      fs.stat(file, (err, st) => {
        if (err || !st.isFile()) return res.writeHead(404).end('Not found');
        const head = {
          'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
          'Cache-Control': 'no-cache',
          'Accept-Ranges': 'bytes',
        };
        const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''); // Safari needs ranges for audio
        if (range && +range[1] < st.size) {
          const start = +range[1],
            end = Math.min(range[2] ? +range[2] : st.size - 1, st.size - 1);
          res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
          return fs.createReadStream(file, { start, end }).pipe(res);
        }
        res.writeHead(200, { ...head, 'Content-Length': st.size });
        fs.createReadStream(file).pipe(res);
      });
    });
    server.on('error', fail);
    server.listen(port, '127.0.0.1', () => ok(server));
  });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = +process.env.PORT || 3000;
  try {
    await serve(port);
    console.log(`\n  Open this in your browser:  http://localhost:${port}\n  (Ctrl+C to stop)\n`);
  } catch (e) {
    console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: PORT=3001 npm start` : e.message);
    process.exit(1);
  }
}
