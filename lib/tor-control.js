'use strict';

const crypto = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const net = require('node:net');

const SERVER_KEY = 'Tor safe cookie authentication server-to-controller hash';
const CLIENT_KEY = 'Tor safe cookie authentication controller-to-server hash';

async function readTorStatus(portFile, cookieFile) {
  const [listener, cookie] = await Promise.all([fs.readFile(portFile, 'ascii'), fs.readFile(cookieFile)]);
  const match = /^PORT=127\.0\.0\.1:(\d{1,5})\r?\n?$/.exec(listener);
  const port = Number(match?.[1]);
  if (!(port > 0 && port <= 65535) || cookie.length !== 32) throw new Error('Invalid Tor control files');

  const socket = net.connect({ host: '127.0.0.1', port });
  socket.setTimeout(3000, () => socket.destroy(new Error('Tor control timed out')));
  let pending;
  let buffer = '';
  function fail(error) {
    const request = pending;
    pending = undefined;
    request?.reject(error);
  }
  socket.on('error', fail);
  socket.on('close', () => fail(new Error('Tor control closed')));
  socket.setEncoding('ascii');
  socket.on('data', chunk => {
    buffer += chunk;
    if (buffer.length > 16 * 1024) return socket.destroy(new Error('Tor control reply is too large'));
    let end;
    while ((end = buffer.indexOf('\r\n')) !== -1) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const match = /^250([- ])(.*)$/.exec(line);
      if (!pending || !match || pending.lines.length >= 8) {
        socket.destroy(new Error('Invalid Tor control reply'));
        return;
      }
      pending.lines.push(match[2]);
      if (match[1] === ' ') {
        const request = pending;
        pending = undefined;
        request.resolve(request.lines);
      }
    }
  });

  const command = line => new Promise((resolve, reject) => {
    if (socket.destroyed) return reject(new Error('Tor control closed'));
    pending = { resolve, reject, lines: [] };
    socket.write(line + '\r\n');
  });

  try {
    await once(socket, 'connect');
    const nonce = crypto.randomBytes(32);
    const [challenge] = await command('AUTHCHALLENGE SAFECOOKIE ' + nonce.toString('hex'));
    const proof = /^AUTHCHALLENGE SERVERHASH=([0-9a-f]{64}) SERVERNONCE=([0-9a-f]{64})$/i.exec(challenge);
    if (!proof) throw new Error('Invalid Tor control challenge');
    const serverNonce = Buffer.from(proof[2], 'hex');
    const hmac = key => crypto.createHmac('sha256', key).update(cookie).update(nonce).update(serverNonce).digest();
    if (!crypto.timingSafeEqual(Buffer.from(proof[1], 'hex'), hmac(SERVER_KEY))) {
      throw new Error('Tor control identity could not be verified');
    }
    await command('AUTHENTICATE ' + hmac(CLIENT_KEY).toString('hex'));
    const info = await command('GETINFO status/bootstrap-phase net/listeners/socks');
    const phase = info.find(line => line.startsWith('status/bootstrap-phase='));
    const socks = info.find(line => line.startsWith('net/listeners/socks='));
    const progress = Number(/(?:^| )PROGRESS=(\d{1,3})(?: |$)/.exec(phase || '')?.[1]);
    const listeners = socks?.slice('net/listeners/socks='.length).split(' ') || [];
    const socksPorts = listeners.map(listener => Number(/^"127\.0\.0\.1:(\d{1,5})"$/.exec(listener)?.[1]));
    if (!Number.isInteger(progress) || progress > 100 || !socksPorts.length ||
        socksPorts.some(port => !(port > 0 && port <= 65535)) || new Set(socksPorts).size !== socksPorts.length) {
      throw new Error('Invalid Tor bootstrap or SOCKS status');
    }
    return { progress, socksPorts };
  } finally {
    socket.destroy();
  }
}

module.exports = { readTorStatus };
