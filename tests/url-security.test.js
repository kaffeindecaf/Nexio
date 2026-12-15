'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { isAllowedWebviewUrl, isAllowedTabUrl, isAllowedExternalUrl } = require('../lib/url-security');

test('isAllowedWebviewUrl allows safe webview schemes and blocks dangerous ones', () => {
  assert.equal(isAllowedWebviewUrl(''), true);
  assert.equal(isAllowedWebviewUrl('about:blank'), true);
  assert.equal(isAllowedWebviewUrl('https://example.com/path'), true);
  assert.equal(isAllowedWebviewUrl('http://localhost:3000'), true);
  assert.equal(isAllowedWebviewUrl('file:///tmp/doc.pdf'), true);
  assert.equal(isAllowedWebviewUrl('view-source:https://example.com'), true);

  assert.equal(isAllowedWebviewUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedWebviewUrl('vbscript:msgbox(1)'), false);
  assert.equal(isAllowedWebviewUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isAllowedWebviewUrl('chrome://settings'), false);
  assert.equal(isAllowedWebviewUrl('view-source:file:///etc/passwd'), false);
  assert.equal(isAllowedWebviewUrl('chrome-extension://abcdef/popup.html'), false);
  assert.equal(isAllowedWebviewUrl('chrome-extension://abcdef/popup.html', { allowExtension: true }), true);
  assert.equal(isAllowedWebviewUrl('https://example.com/\nfoo'), false);
});

test('isAllowedTabUrl allows internal emi:// and standard web schemes', () => {
  assert.equal(isAllowedTabUrl('emi://newtab'), true);
  assert.equal(isAllowedTabUrl('https://example.com'), true);
  assert.equal(isAllowedTabUrl('javascript:void(0)'), false);
  assert.equal(isAllowedTabUrl(''), false);
});

test('isAllowedExternalUrl only allowlists clean mailto: links', () => {
  assert.equal(isAllowedExternalUrl('mailto:user@example.com?subject=Hi'), true);
  assert.equal(isAllowedExternalUrl('mailto:?subject=Hello&body=https%3A%2F%2Fexample.com'), true);
  assert.equal(isAllowedExternalUrl('file:///bin/sh'), false);
  assert.equal(isAllowedExternalUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedExternalUrl('ms-msdt:/id'), false);
  assert.equal(isAllowedExternalUrl('mailto:test@example.com\r\nBcc:evil@example.com'), false);
});
