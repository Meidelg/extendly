import { createServer } from 'node:https';
import { readFileSync, rmSync } from 'node:fs';
import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';

const root = fileURLToPath(new URL('.', import.meta.url));
const options = {};
for (let i = 2; i < process.argv.length; i++) {
  const arg = process.argv[i];
  if (!arg.startsWith('--')) { console.error(`Лишний аргумент: ${arg}`); process.exit(2); }
  const key = arg.slice(2), value = process.argv[i + 1];
  if (value && !value.startsWith('--')) { options[key] = value; i++; }
  else options[key] = 'true';
}
const bind = options.bind ?? '127.0.0.1';
const name = options.name;
const port = Number(options.port ?? 8443);
const validDns = name && name.length <= 253 && name.split('.').every(label => /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/.test(label));
if (!name || !(isIP(name) || validDns) || !(isIP(bind) || bind === 'localhost') || bind === '0.0.0.0' || bind === '::' || !options.key || !options.cert || !options.profile || !Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Использование: node server.mjs --name <LAN-IP-или-DNS> --bind <IP-интерфейса> --key <путь> --cert <путь> --profile <путь> [--port 8443]');
  process.exit(2);
}
const tempDir = dirname(resolve(options.key));
const tempRoot = resolve(tmpdir()).toLowerCase() + sep;
if (!tempDir.toLowerCase().startsWith(tempRoot) || !tempDir.slice(tempRoot.length).startsWith('extendly-pwa-lan-') || [options.cert, options.profile].some(path => dirname(resolve(path)) !== tempDir)) {
  console.error('Ключ, сертификат и профиль должны находиться в созданном start.ps1 временном каталоге.');
  process.exit(2);
}
function cleanupTemp() { rmSync(tempDir, { recursive: true, force: true }); }

const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const paths = new Map([['/', 'index.html'], ['/index.html', 'index.html'], ['/app.js', 'app.js'], ['/style.css', 'style.css'], ['/manifest.webmanifest', 'manifest.webmanifest'], ['/sw.js', 'sw.js']]);
const server = createServer({ key: readFileSync(options.key), cert: readFileSync(options.cert) }, (req, res) => {
  const file = paths.get(new URL(req.url, 'https://localhost').pathname);
  if (!file) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': mime[file.slice(file.lastIndexOf('.'))], 'Cache-Control': 'no-store', 'Service-Worker-Allowed': '/', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" });
  res.end(readFileSync(join(root, file)));
});
function stop() {
  server.close(() => { cleanupTemp(); process.exit(0); });
  setTimeout(() => { cleanupTemp(); process.exit(1); }, 3000).unref();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('error', error => { console.error(error.message); cleanupTemp(); process.exit(1); });
server.listen(port, bind, () => {
  console.log(`HTTPS: https://${name}:${port}/ (интерфейс ${bind})`);
  console.log(`Временный профиль CA: ${options.profile}`);
  console.log(`SHA-256 CA: ${options.fingerprint}`);
  console.log('Остановка: Ctrl+C. После штатного завершения start.ps1 удалит временный каталог.');
});

