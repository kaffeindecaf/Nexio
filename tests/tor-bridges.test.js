'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { torAttempts } = require('../lib/tor-bridges');

const webtunnel = 'webtunnel [2001:db8::1]:443 ' + 'A'.repeat(40) +
  ' url=https://bridge.example.test/path ver=0.0.1';

test('tries custom bridges before built-ins and preserves the explicit connection modes', () => {
  const ids = (mode, bridges) => torAttempts(mode, bridges).map(attempt => attempt.id);
  assert.deepEqual(ids('auto', webtunnel), ['direct', 'webtunnel', 'snowflake', 'obfs4', 'meek_lite']);
  assert.deepEqual(ids('bridges', webtunnel), ['webtunnel', 'snowflake', 'obfs4', 'meek_lite']);
  assert.deepEqual(ids('direct', ''), ['direct']);
  assert.deepEqual(ids('bridge', ''), ['snowflake']);
  assert.deepEqual(ids('obfs4', ''), ['obfs4']);
  assert.deepEqual(ids('meek_lite', ''), ['meek_lite']);
  assert.deepEqual(ids('custom', webtunnel), ['webtunnel']);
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
