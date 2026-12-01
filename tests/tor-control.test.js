'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const { test } = require('node:test');
const { readTorStatus } = require('../lib/tor-control');

async function fakeController(t, valid) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nexio-tor-control-'));
  const portFile = path.join(dir, 'port');
  const cookieFile = path.join(dir, 'cookie');
  const cookie = crypto.randomBytes(32);
  const serverNonce = crypto.randomBytes(32);
  let authenticated = false;
  const sockets = new Set();
  const server = net.createServer(socket => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
    const lines = readline.createInterface({ input: socket });
    let clientProof = null;
    lines.on('line', line => {
      if (line.startsWith('AUTHCHALLENGE SAFECOOKIE ')) {
        const nonce = Buffer.from(line.split(' ')[2], 'hex');
        const proof = role => crypto.createHmac('sha256', 'Tor safe cookie authentication ' + role + ' hash')
          .update(cookie).update(nonce).update(serverNonce).digest('hex');
        clientProof = proof('controller-to-server');
        const serverProof = valid ? proof('server-to-controller') : '00'.repeat(32);
        socket.write('250 AUTHCHALLENGE SERVERHASH=' + serverProof + ' SERVERNONCE=' + serverNonce.toString('hex') + '\r\n');
      } else if (clientProof && line === 'AUTHENTICATE ' + clientProof) {
        authenticated = true;
        socket.write('250 OK\r\n');
      } else if (authenticated && line === 'GETINFO status/bootstrap-phase net/listeners/socks') {
        socket.write('250-status/bootstrap-phase=NOTICE BOOTSTRAP PROGRESS=100 TAG=done\r\n' +
          '250-net/listeners/socks="127.0.0.1:44099" "127.0.0.1:44100"\r\n250 OK\r\n');
      } else {
        socket.end('515 Bad authentication\r\n');
      }
    });
  });
  t.after(async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise(resolve => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  await Promise.all([
    fs.writeFile(portFile, 'PORT=127.0.0.1:' + server.address().port + '\n'),
    fs.writeFile(cookieFile, cookie)
  ]);
  return { read: () => readTorStatus(portFile, cookieFile), authenticated: () => authenticated };
}

test('Tor readiness uses the authenticated control port and reported SOCKS listeners', async t => {
  const control = await fakeController(t, true);
  assert.deepEqual(await control.read(), { progress: 100, socksPorts: [44099, 44100] });
  assert.equal(control.authenticated(), true);
});

test('Tor refuses to authenticate to a controller without the process cookie', async t => {
  const control = await fakeController(t, false);
  await assert.rejects(control.read(), /identity could not be verified/);
  assert.equal(control.authenticated(), false);
});
