'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { proxyEndpoint, matchesProxyChallenge, setFixedProxy } = require('../lib/proxy-settings');

test('accepts one proxy endpoint with an explicit port', () => {
  assert.deepEqual(proxyEndpoint('socks5', '2001:0db8::1', '01080'), {
    rules: 'socks5://[2001:db8::1]:1080',
    route: 'SOCKS5 [2001:db8::1]:1080'
  });
  assert.equal(proxyEndpoint('https', 'Proxy.Example.', 443).route, 'HTTPS proxy.example.:443');
  assert.equal(proxyEndpoint('socks4', '[::1]', 80).route, 'SOCKS [::1]:80');
  for (const host of ['', '.', 'proxy..example', 'proxy.example;direct://', 'proxy.example:80', '127.1', 'fe80::1%eth0']) {
    assert.equal(proxyEndpoint('http', host, 80), null);
  }
  assert.equal(proxyEndpoint('direct', 'proxy.example', 80), null);
  assert.equal(proxyEndpoint('http', 'proxy.example', 65536), null);
});

test('checks every session before its explicit bypass can take effect', async () => {
  const endpoint = proxyEndpoint('http', '127.0.0.1', 8080);
  const ports = [];
  const sessions = Array.from({ length: 4 }, () => {
    const events = [];
    ports.push(events);
    return {
      async setProxy(config) { events.push(config.proxyBypassRules); },
      async resolveProxy(url) { events.push(url); return endpoint.route; },
      async closeAllConnections() { events.push('close'); }
    };
  });
  await setFixedProxy(sessions, endpoint, '127.0.0.1');
  for (const events of ports) {
    assert.deepEqual(events, [
      '<-loopback>', 'http://127.0.0.1/', 'https://[::1]/', 'https://nexio-proxy-check.invalid/',
      '<-loopback>;127.0.0.1', 'close'
    ]);
  }
});

test('proxy credentials are scoped to a matching HTTP or HTTPS proxy challenge', () => {
  const endpoint = proxyEndpoint('https', '[::1]', 8443);
  const challenge = { isProxy: true, host: '0:0:0:0:0:0:0:1', port: 8443 };
  assert.equal(matchesProxyChallenge(endpoint, challenge), true);
  assert.equal(matchesProxyChallenge(endpoint, { ...challenge, isProxy: false }), false);
  assert.equal(matchesProxyChallenge(endpoint, { ...challenge, host: 'example.com' }), false);
  assert.equal(matchesProxyChallenge(endpoint, { ...challenge, port: 8444 }), false);
  assert.equal(matchesProxyChallenge(proxyEndpoint('socks5', '::1', 8443), challenge), false);
});

test('rejects direct or unexpected routes before applying a bypass', async () => {
  const endpoint = proxyEndpoint('socks5', '127.0.0.1', 1080);
  for (const route of ['DIRECT', endpoint.route + '; DIRECT', 'SOCKS5 127.0.0.1:1081', '']) {
    let writes = 0;
    const session = {
      async setProxy() { writes++; },
      async resolveProxy() { return route; }
    };
    await assert.rejects(setFixedProxy([session], endpoint, '*'), /did not apply/);
    assert.equal(writes, 1);
  }
});
