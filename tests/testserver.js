// made by ur local weird furry tech dude — coded by kaffein (fork changes)
// Local fixtures for the UI tours.
const http = require('http');
const port = Number(process.env.NEXIO_TOUR_PORT || 47123);
const LOGIN = `<!doctype html><title>Test Login</title><style>body{font:16px system-ui;background:#f4f4f7;display:grid;place-items:center;height:100vh;margin:0}form{background:#fff;padding:30px;border-radius:14px;box-shadow:0 10px 30px #0002;display:grid;gap:12px;width:300px}input{padding:10px;border:1px solid #ccc;border-radius:8px}button{padding:10px;border:0;border-radius:8px;background:#4f46e5;color:#fff}</style>
<form method="post" action="/done"><h2>Sign in to TestSite</h2><input name="email" type="email" placeholder="Email" autocomplete="username"><input name="password" type="password" placeholder="Password" autocomplete="current-password"><button id="go">Sign in</button></form>`;

function samplePdf() {
  const stream = 'BT /F1 24 Tf 40 140 Td (Nexio PDF test) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  let pdf = '%PDF-1.4\n';
  const entries = ['0000000000 65535 f \n'];
  objects.forEach((object, index) => {
    entries.push(`${String(pdf.length).padStart(10, '0')} 00000 n \n`);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  return Buffer.from(pdf + `xref\n0 ${entries.length}\n${entries.join('')}trailer\n<< /Size ${entries.length} /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`);
}

http.createServer((req, res) => {
  if (req.url === '/proxy-route') return res.end('direct');
  if (req.url.startsWith('/http-login/')) {
    const signedIn = req.headers.authorization === 'Basic ' + Buffer.from('local-user:local-password').toString('base64');
    if (!signedIn) res.setHeader('WWW-Authenticate', 'Basic realm="Local test account"');
    res.writeHead(signedIn ? 200 : 401, { 'Content-Type': 'text/html' });
    return res.end(`<!doctype html><title>${signedIn ? 'HTTP login complete' : 'HTTP login required'}</title>`);
  }
  if (req.url === '/document') {
    const pdf = samplePdf();
    res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': pdf.length });
    return res.end(pdf);
  }
  if (req.url === '/private-download') {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="private-fixture.txt"' });
    return res.end('Nexio private download test');
  }
  if (req.url === '/active-download') {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="active-fixture.exe"' });
    return res.end('Inert fixture for the download confirmation');
  }
  if (req.url.startsWith('/api/json')) {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ name: 'nexio', version: '2.9.0', pet: { name: 'slop', species: 'cat', likes: ['cookies', 'blocked ads'] }, links: { repo: 'https://github.com/kaffeindecaf/Nexio' }, items: Array.from({ length: 450 }, (_, i) => ({ id: i, ok: i % 3 !== 0, score: i / 7 })), nothing: null }));
  }
  if (req.url === '/login-popup-callback') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(`<!doctype html><title>Login callback</title><script>window.opener?.postMessage("login-complete", "http://127.0.0.1:${port}"); window.close();</script>`);
  }
  if (req.url === '/login-form-callback') {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      const received = req.method === 'POST' && new URLSearchParams(body).get('ticket') === 'test-ticket';
      res.end(`<!doctype html><title>${received ? 'Login submitted' : 'Missing login submission'}</title>`);
    });
    return;
  }
  if (req.url.startsWith('/login')) { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(LOGIN); }
  if (req.url.startsWith('/article')) {
    const p = 'Neon lights flicker across the bay as the sun dips below the horizon, painting the water in shades of pink and gold. ';
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(`<!doctype html><title>Test Article</title><style>body{font-family:Arial;display:flex;gap:20px}nav,aside{width:200px;background:#eee;padding:10px}</style><nav>Menu Home About Contact Shop</nav><article><h1>The Sunset Coast: A Night Drive</h1>${Array.from({ length: 12 }, (_, i) => `<p>${p.repeat(3)} Paragraph ${i + 1}.</p>${i === 3 ? '<h2>Into the city</h2>' : ''}`).join('')}</article><aside>Ad: buy stuff now!</aside>`);
  }
  if (req.url.startsWith('/done')) { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>Welcome</title><h1 style="font-family:system-ui">Signed in!</h1>'); }
  if (req.url.startsWith('/file')) {
    const total = 24 * 1024 * 1024;
    res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': total, 'Content-Disposition': 'attachment; filename="Super Long Test Download Name (Demo Build 2026) [Windows x64].zip"' });
    let sent = 0;
    const chunk = Buffer.alloc(256 * 1024, 7);
    const iv = setInterval(() => { if (sent >= total) { clearInterval(iv); return res.end(); } res.write(chunk); sent += chunk.length; }, 60);
    req.on('close', () => clearInterval(iv));
    return;
  }
  res.writeHead(404); res.end();
}).listen(port, '127.0.0.1', () => console.log('test server ready'));

// The fixture never forwards traffic.
const proxy = http.createServer((req, res) => {
  if (req.url === 'http://127.0.0.1:' + port + '/proxy-route') return res.end('proxied');
  if (req.url === 'http://127.0.0.1:' + port + '/stop-proxy') {
    res.setHeader('Connection', 'close');
    res.end('closing');
    proxy.close();
    return;
  }
  res.writeHead(502);
  res.end();
});
proxy.listen(port + 1, '127.0.0.1');
