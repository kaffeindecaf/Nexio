'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { torAttempts } = require('../lib/tor-bridges');

const webtunnel = 'webtunnel [2001:db8::1]:443 ' + 'A'.repeat(40) +
  ' url=https://bridge.example.test/path ver=0.0.1';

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
