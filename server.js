// Static file server for playing on your own network. No dependencies.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { hostname, networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import qrcode from './vendor/qrcode.cjs';

const ROOT = fileURLToPath(new URL('./public', import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

/** A QR code as text: each character is two squares, one above the other. */
function qrText(text) {
  const qr = qrcode(0, 'L');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const margin = 4; // scanners need a blank border
  const dark = (y, x) => y >= 0 && x >= 0 && y < n && x < n && qr.isDark(y, x);
  let out = '';
  for (let y = -margin; y < n + margin; y += 2) {
    let row = '';
    for (let x = -margin; x < n + margin; x++) {
      const [top, bottom] = [dark(y, x), dark(y + 1, x)];
      row += top ? (bottom ? '█' : '▀') : bottom ? '▄' : ' ';
    }
    // Black on white whatever the terminal theme, or phones may not read it.
    out += `  \x1b[38;5;16;48;5;231m${row}\x1b[0m\n`;
  }
  return out;
}

const greeted = new Set();

/** Say so the first time another device gets through, so it's clear the network works. */
function greet({ remoteAddress, localAddress }) {
  if (!remoteAddress || remoteAddress === localAddress || greeted.has(remoteAddress)) return;
  greeted.add(remoteAddress);
  console.log(`  Connected: a device at ${remoteAddress.replace('::ffff:', '')}`);
}

const server = createServer(async (req, res) => {
  greet(req.socket);
  const fail = (code, text) => res.writeHead(code, { 'Content-Type': 'text/plain' }).end(text);
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'Method not allowed');

  let path;
  try {
    path = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    return fail(400, 'Bad request');
  }
  const file = normalize(join(ROOT, path === '/' ? 'index.html' : path));
  if (!file.startsWith(ROOT + sep)) return fail(404, 'Not found');

  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Content-Length': body.length,
      // Always revalidate, so edits to the word lists show up on the next refresh.
      'Cache-Control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    fail(404, 'Not found');
  }
});

server.on('error', (err) => {
  if (err.code !== 'EADDRINUSE') throw err;
  console.error(`Port ${PORT} is already in use. Try another one: PORT=${PORT + 1} npm start`);
  process.exit(1);
});

/** Addresses a phone on the same network can open, best first. */
function phoneUrls() {
  const all = Object.entries(networkInterfaces())
    .filter(([name]) => !/^(utun|tun|tap|tailscale|docker|bridge|vmnet|veth)/.test(name))
    .flatMap(([, addresses]) => addresses)
    .filter((a) => !a.internal);
  // 169.254.x means no real network. 192.0.0.x is a stand-in that IPv6-only
  // networks, such as many phone hotspots, give the laptop for its own use.
  const v4 = all.filter((a) => a.family === 'IPv4' && !/^(169\.254|192\.0\.0)\./.test(a.address));
  if (v4.length) return { urls: v4.map((a) => `http://${a.address}:${PORT}`) };

  const v6 = all.find((a) => a.family === 'IPv6' && !a.address.startsWith('fe80'));
  if (!v6) return { urls: [] };
  const urls = [`http://[${v6.address}]:${PORT}`];
  if (hostname().endsWith('.local')) urls.unshift(`http://${hostname().toLowerCase()}:${PORT}`);
  return { urls, shaky: true };
}

// No host given: listens on IPv4 and IPv6.
server.listen(PORT, () => {
  const { urls, shaky } = phoneUrls();
  console.log('\n  Ye Dowr-e Dige! is running\n');
  console.log(`  On this laptop   http://localhost:${PORT}`);
  for (const url of urls) console.log(`  On your phone    ${url}`);
  if (!urls.length) {
    console.log('\n  No network found. Connect to Wi-Fi and restart to play on a phone.\n');
    return;
  }
  if (process.stdout.isTTY) console.log(`\n${qrText(urls[0])}\n  Scan to open ${urls[0]}`);
  if (shaky) {
    console.log('\n  Heads up: this network (often a phone hotspot) gives the laptop no normal');
    console.log('  local address, so phones may not get through. Regular Wi-Fi is more reliable.');
  }
  console.log('\n  The phone must be on the same Wi-Fi. Press Ctrl+C to stop.');
  console.log('  When a phone gets through, it says "Connected" here.\n');
});
