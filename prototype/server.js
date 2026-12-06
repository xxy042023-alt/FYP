/* Local preview and shared sample state for a classroom phone + laptop demo. */
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { networkInterfaces } = require('node:os');
const { seed, apply } = require('./model.js');

const state = seed();
const port = Number(process.env.PORT || 4173);
const lan = process.argv.includes('--lan');
const host = lan ? '0.0.0.0' : '127.0.0.1';
const assets = new Set([
  'index.html', 'styles.css', 'model.js', 'app.js', 'vendor/qrcode.js', 'vendor/jsQR.js', 'assets/campus-entry.webp'
]);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' };

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readInput(req) {
  let data = '';
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 8000) throw new Error('Demo request is too large.');
  }
  return JSON.parse(data);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/state' && req.method === 'GET') return json(res, 200, { state });
  if (url.pathname === '/api/action' && req.method === 'POST') {
    if (req.headers['content-type'] !== 'application/json') return json(res, 415, { error: 'JSON is required.' });
    try {
      const { action, input } = await readInput(req);
      if (action === 'scan' && input?.scenario === 'timeout') {
        await new Promise((resolve) => setTimeout(resolve, state.policy.timeout * 1000));
      }
      return json(res, 200, { result: apply(state, action, input), state });
    } catch (err) {
      return json(res, 400, { error: err.message });
    }
  }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!['GET', 'HEAD'].includes(req.method) || !assets.has(file)) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const body = await fs.readFile(path.join(__dirname, file));
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)], 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

server.listen(port, host, () => {
  console.log(`Gatehouse demo: http://127.0.0.1:${port}/`);
  if (lan) for (const list of Object.values(networkInterfaces())) {
    for (const item of list) if (item.family === 'IPv4' && !item.internal) {
      console.log(`Phone on the same Wi-Fi: http://${item.address}:${port}/#mobile`);
    }
  }
});
