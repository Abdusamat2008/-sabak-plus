// Локальный сервер, который отдаёт файлы с теми же заголовками, что и Vercel (vercel.json). Нужен, чтобы проверить CSP до выкладки.
// Запуск: node scripts/serve-headers.js 8766
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), cfg = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4', '.ico': 'image/x-icon' };
const rx = s => new RegExp('^' + s.replace(/\(\.\*\)/g, '.*').replace(/:[a-z]+/g, '[^/]+') + '$');
http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  for (const r of cfg.rewrites || []) if (rx(r.source).test(p)) { p = r.destination; break; }
  let f = path.join(root, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
  const ok = fs.existsSync(f) && fs.statSync(f).isFile();
  if (!ok) f = path.join(root, '404.html');
  for (const h of cfg.headers || []) if (rx(h.source).test(req.url.split('?')[0])) for (const x of h.headers) res.setHeader(x.key, x.value);
  res.statusCode = ok ? 200 : 404; res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
}).listen(+process.argv[2] || 8766);
