'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {
  SLOP_SITES, slopSiteFor, slopSiteName, slopSiteTemplates, slopFillTemplate, slopGoogleSearchUrl, slopReadGoogleCorrection
} = require('../src/slop-sites');

test('sites match their subdomains, and narrower hosts win', () => {
  assert.equal(slopSiteFor('www.youtube.com').id, 'video');
  assert.equal(slopSiteFor('music.youtube.com').id, 'music');
  assert.equal(slopSiteFor('gist.github.com').id, 'code');
  assert.equal(slopSiteFor('www.amazon.co.jp').id, 'shopping');
  assert.equal(slopSiteFor('example.com'), null);
  assert.equal(slopSiteFor(''), null);
  assert.equal(slopSiteFor('notyoutube.com'), null);
});

test('AI chats only count over https', () => {
  assert.equal(slopSiteFor('claude.ai', 'https:').id, 'ai');
  assert.equal(slopSiteFor('claude.ai', 'http:'), null);
});

test('website messages use recognizable names and safely substitute repeated placeholders', () => {
  assert.equal(slopSiteName('www.youtube.com'), 'YouTube');
  assert.equal(slopSiteName('music.youtube.com'), 'YouTube Music');
  assert.equal(slopSiteName('gist.github.com'), 'GitHub');
  assert.equal(slopSiteName('www.example.org'), 'example.org');
  assert.deepEqual(slopSiteTemplates('  {site} is cool.\r\n\r\n hi, {site}! '), ['{site} is cool.', 'hi, {site}!']);
  assert.equal(slopFillTemplate('{suggestion}? did you mean {suggestion}?', { suggestion: '$& <concrete>' }),
    '$& <concrete>? did you mean $& <concrete>?');
});

test('spelling checks are limited to Google Search and reject spoofed URLs', () => {
  assert.ok(slopGoogleSearchUrl('https://www.google.com/search?q=concerete'));
  assert.ok(slopGoogleSearchUrl('https://www.google.de/search?q=concerete'));
  for (const url of ['https://google.com.example.org/search?q=foo', 'https://accounts.google.com/search?q=foo',
    'http://www.google.com/search?q=foo', 'https://www.google.com/search?q=', 'https://www.google.com/?q=foo']) {
    assert.equal(slopGoogleSearchUrl(url), null);
  }
});

test('spelling notices use the offered Google query and ignore the original or off-site links', () => {
  const page = 'https://www.google.com/search?q=concerete';
  const suggestion = { href: '/search?q=concrete&spell=1' };
  const original = { href: '/search?q=concerete&nfpr=1' };
  const unrelated = { href: 'https://example.org/search?q=other' };
  const doc = { querySelectorAll: selector => selector.includes('nfpr=1') ? [] : [unrelated, original, suggestion] };
  assert.equal(slopReadGoogleCorrection(doc, page), 'concrete');
  const notice = { querySelectorAll: () => [original, { href: '/search?q=concrete' }] };
  original.parentElement = { parentElement: notice };
  const auto = { querySelectorAll: selector => selector.includes('nfpr=1') ? [original] : [] };
  assert.equal(slopReadGoogleCorrection(auto, page), 'concrete');
  assert.equal(slopReadGoogleCorrection({ querySelectorAll: () => [unrelated] }, page), '');
});

test('every site has a pose that exists and something to say', () => {
  const slop = fs.readFileSync(path.join(__dirname, '..', 'src', 'slop.js'), 'utf8');
  const poses = new Set([...slop.slice(slop.indexOf('const SLOP_POSES'), slop.indexOf('};', slop.indexOf('const SLOP_POSES'))).matchAll(/^\s+(\w+): \['/gm)].map(m => m[1]));
  for (const site of SLOP_SITES) {
    assert.ok(poses.has(site.pose), `${site.id}: pose ${site.pose} is not in SLOP_POSES`);
    assert.ok(site.lines.length > 0 && site.every > 0, site.id);
  }
});

test('every sprite strip is a whole number of 240px frames and matches SLOP_POSES', () => {
  const slop = fs.readFileSync(path.join(__dirname, '..', 'src', 'slop.js'), 'utf8');
  const dir = path.join(__dirname, '..', 'src', 'assets', 'slop');
  for (const [, name, file, frames] of slop.matchAll(/^\s+(\w+): \['([\w-]+\.png)', (\d+), \d+\]/gm)) {
    const png = fs.readFileSync(path.join(dir, file));
    const w = png.readUInt32BE(16), h = png.readUInt32BE(20); // IHDR
    assert.equal(h, 240, `${name}: height`);
    assert.equal(w, 240 * +frames, `${name}: ${w / 240} frames in the file, ${frames} in SLOP_POSES`);
  }
});
