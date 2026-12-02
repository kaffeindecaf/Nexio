'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { trimReferrer, isDetailedUAHint } = require('../lib/browsing-privacy');

test('identifies detailed User-Agent client hints without changing the basic set', () => {
  for (const header of ['Sec-CH-UA-Full-Version-List', 'SEC-CH-UA-Platform-Version', 'sec-ch-ua-model', 'sec-ch-ua-arch']) {
    assert.equal(isDetailedUAHint(header), true);
  }
  for (const header of ['Sec-CH-UA', 'Sec-CH-UA-Platform', 'Sec-CH-UA-Mobile', 'User-Agent', 'Cookie']) {
    assert.equal(isDetailedUAHint(header), false);
  }
});

test('Tor mode keeps same-origin referrers and strips cross-origin referrers', () => {
  const ref = 'https://example.test/secret';
  assert.equal(trimReferrer(ref, 'https://example.test/article', true), ref);
  assert.equal(trimReferrer(ref, 'https://other.example.test/article', true), '');
});

const referrer = 'https://site.example/private?token=123';

test('keeps the browser-supplied referrer for same-origin requests', () => {
  assert.equal(trimReferrer(referrer, 'https://site.example/next'), referrer);
});

test('keeps only the origin across hosts and ports', () => {
  assert.equal(trimReferrer(referrer, 'https://other.example/next'), 'https://site.example/');
  assert.equal(trimReferrer(referrer, 'https://site.example:8443/next'), 'https://site.example/');
});

test('drops secure referrers on downgrade and ignores empty or non-web sources', () => {
  assert.equal(trimReferrer(referrer, 'http://site.example/next'), '');
  assert.equal(trimReferrer(referrer, 'ws://site.example/socket'), '');
  assert.equal(trimReferrer('', 'https://site.example/next'), '');
  assert.equal(trimReferrer('file:///profile/data', 'https://site.example/next'), '');
});
