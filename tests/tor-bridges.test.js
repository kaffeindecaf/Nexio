'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { torAttempts, bootstrapBudget } = require('../lib/tor-bridges');

const webtunnel = 'webtunnel [2001:db8::1]:443 ' + 'A'.repeat(40) +
  ' url=https://bridge.example.test/path ver=0.0.1';

test('restricted mode ignores remembered direct and Snowflake routes and limits obfs4 ports', () => {
  const routes = torAttempts('restricted', '', 'direct');
  assert.deepEqual(routes.map(r => r.id), ['meek_lite', 'obfs4']);
  assert.ok(routes[1].bridges.length && routes[1].bridges.every(line => /^obfs4 \S+:443 /.test(line)));
  const bridge = 'obfs4 192.0.2.1:443 ' + 'F'.repeat(40) + ' cert=' + 'A'.repeat(70) + ' iat-mode=0';
  const other = bridge.replace(':443', ':8443');
  const custom = torAttempts('restricted', [other, bridge, webtunnel].join('\n'), 'snowflake');
  assert.deepEqual(custom.map(route => route.key), ['custom-webtunnel', 'custom-obfs4-443', 'meek_lite', 'obfs4-443']);
  assert.deepEqual(custom[1].bridges, [bridge]);
  assert.throws(() => torAttempts('restricted', other), /port 443/);
});

test('stalled handshakes advance while slow bootstraps and final attempts keep their budget', () => {
  const [direct] = torAttempts('auto', '');
  const [bridge] = torAttempts('restricted', '');
  assert.match(bootstrapBudget(direct, true, 10, 8000).hint, /handshake.*Next route in 4s/);
  assert.equal(bootstrapBudget(direct, true, 10, 12000).remaining, 0);
  assert.equal(bootstrapBudget(direct, true, 15, 12000).remaining, 18000);
  assert.equal(bootstrapBudget(bridge, true, 14, 35000).remaining, 0);
  assert.equal(bootstrapBudget(bridge, false, 10, 35000).remaining, bridge.timeout - 35000);
  assert.equal(bootstrapBudget(bridge, true, 40, 35000).remaining, bridge.timeout - 35000);
});

test('tries custom bridges before built-ins and preserves the explicit connection modes', () => {
  const ids = (mode, bridges) => torAttempts(mode, bridges).map(attempt => attempt.key);
  assert.deepEqual(ids('auto', webtunnel), ['direct', 'custom-webtunnel', 'snowflake', 'snowflake-alt', 'obfs4', 'meek_lite']);
  assert.deepEqual(ids('bridges', webtunnel), ['custom-webtunnel', 'snowflake', 'snowflake-alt', 'obfs4', 'meek_lite']);
  assert.deepEqual(ids('direct', ''), ['direct']);
  assert.deepEqual(ids('bridge', ''), ['snowflake', 'snowflake-alt']);
  assert.deepEqual(ids('obfs4', ''), ['obfs4']);
  assert.deepEqual(ids('meek_lite', ''), ['meek_lite']);
  assert.deepEqual(ids('webtunnel', webtunnel), ['custom-webtunnel']);
  assert.deepEqual(ids('custom', webtunnel), ['custom-webtunnel']);
});

test('prefers a working route within the selected mode and probes direct Tor faster in Auto', () => {
  const automatic = torAttempts('auto', '', 'snowflake-alt');
  assert.equal(automatic[0].key, 'snowflake-alt');
  assert.equal(automatic[0].id, 'snowflake');
  assert.notDeepEqual(automatic[0].bridges, automatic[2].bridges);
  assert.equal(automatic[1].timeout, 15000);
  assert.equal(torAttempts('direct', '', 'snowflake-alt')[0].timeout, 30000);
  assert.equal(torAttempts('bridge', '', 'obfs4')[0].key, 'snowflake');
  assert.ok(torAttempts('bridges', '', 'direct').every(route => route.bridges));
  assert.throws(() => torAttempts('webtunnel', ''), /Paste a WebTunnel bridge/);
});

test('validates custom bridge lines before starting any route', () => {
  const [route] = torAttempts('custom', 'Bridge ' + webtunnel + '\r\nBridge ' + webtunnel);
  assert.deepEqual(route.bridges, [webtunnel]);
  assert.throws(() => torAttempts('custom', ''), /Paste a custom Tor bridge/);
  for (const bad of [webtunnel.replace('https:', 'http:'), webtunnel.replace(':443 ', ':0 '),
    webtunnel + '\nSocksPort 0', webtunnel + ' url=https://other.example.test']) {
    assert.throws(() => torAttempts('auto', bad), /Invalid bridge/);
  }
});
