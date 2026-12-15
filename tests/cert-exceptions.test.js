'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createCertExceptions, canBypassCertificate } = require('../lib/cert-exceptions');

test('certificate exceptions require exact host and fingerprint match', () => {
  const store = createCertExceptions();
  assert.equal(store.isAllowed('https://self-signed.local/page', 'sha256/abc', 'net::ERR_CERT_AUTHORITY_INVALID'), false);

  assert.equal(store.allow('https://Self-Signed.Local./page', 'sha256/abc', 'net::ERR_CERT_AUTHORITY_INVALID'), true);
  assert.equal(store.isAllowed('https://self-signed.local/other', 'sha256/abc', 'net::ERR_CERT_AUTHORITY_INVALID'), true);
  assert.equal(store.isAllowed('https://self-signed.local/other', 'sha256/different', 'net::ERR_CERT_AUTHORITY_INVALID'), false);
  assert.equal(store.isAllowed('https://other.local/', 'sha256/abc', 'net::ERR_CERT_AUTHORITY_INVALID'), false);
  assert.equal(store.isAllowed('http://self-signed.local/', 'sha256/abc', 'net::ERR_CERT_AUTHORITY_INVALID'), false);
});

test('certificate exceptions reject invalid inputs and clear cleanly', () => {
  const store = createCertExceptions();
  assert.equal(store.allow('', 'sha256/abc', 'ERR'), false);
  assert.equal(store.allow('https://example.com', '', 'ERR'), false);
  assert.equal(store.allow('javascript:alert(1)', 'sha256/abc', 'ERR'), false);
  assert.equal(store.allow('https://example.com', 'sha256/abc', 'ERR'), true);
  assert.equal(store.size(), 1);
  store.clear();
  assert.equal(store.size(), 0);
  assert.equal(store.isAllowed('https://example.com', 'sha256/abc', 'ERR'), false);
});

test('certificate bypass is disabled for private, Tor, and Google sessions', () => {
  assert.equal(canBypassCertificate({ privateSession: false, google: false, tor: false }), true);
  assert.equal(canBypassCertificate({ privateSession: true }), false);
  assert.equal(canBypassCertificate({ google: true }), false);
  assert.equal(canBypassCertificate({ tor: true }), false);
});
