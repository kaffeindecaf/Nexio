'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { newNotebook, readNotebook, noteLink, editNotebook } = require('../lib/notebook');
const { highlightNote } = require('../lib/note-highlight');

test('stores formatted text, web links, separate tabs, and a bounded opacity', () => {
  const book = newNotebook();
  const first = editNotebook(book, 'add', { title: ' Links ', runs: [
    { text: 'Nexio\n', bold: true, underline: true, href: 'https://example.com' },
    { text: '<img src=x>', href: 'javascript:alert(1)', script: true }
  ] }).note;
  const second = editNotebook(book, 'add', { title: 'Second', runs: [] }).note;
  assert.notEqual(first.id, second.id);
  assert.equal(first.title, 'Links');
  assert.deepEqual(first.runs, [{ text: 'Nexio\n', bold: true, underline: true, href: 'https://example.com/' }, { text: '<img src=x>' }]);
  assert.equal(noteLink('https://user:pass@example.com/'), '');
  assert.equal(noteLink('file:///C:/test'), '');
  assert.deepEqual(editNotebook(book, 'opacity', { opacity: 12 }), { ok: true });
  assert.equal(book.opacity, 48);
});

test('rejects stale changes and oversize drafts without replacing existing notes', () => {
  const book = newNotebook();
  const initial = editNotebook(book, 'add', { title: 'First', runs: [] }).note;
  const next = editNotebook(book, 'save', { ...initial, title: 'New title' }).note;
  assert.equal(next.revision, 2);
  assert.equal(editNotebook(book, 'delete', initial).conflict, true);
  assert.match(editNotebook(book, 'save', { ...next, runs: [{ text: 'A'.repeat(24_001) }] }).error, /too long/);
  assert.equal(book.notes[0], next);
  assert.equal(editNotebook(book, 'delete', next).ok, true);
  assert.equal(book.notes.length, 0);
});

test('preserves note languages and opens existing notes in plain text', () => {
  const book = newNotebook();
  const note = editNotebook(book, 'add', { title: 'Python', language: 'python', runs: [{ text: 'return True' }] }).note;
  assert.equal(readNotebook(book).notes[0].language, 'python');
  assert.equal(readNotebook({ notes: [{ ...note, language: undefined }] }).notes[0].language, 'plain');
  const saved = editNotebook(book, 'save', { ...note, language: 'plain' }).note;
  assert.equal(saved.language, 'plain');
  assert.deepEqual(saved.runs, note.runs);
});

test('lexes code according to the selected language and rejects unsupported modes', async () => {
  const tokens = await highlightNote('python', 'def f():\n    return "<tag>"');
  assert.equal(tokens[0].properties.className[0], 'hljs-keyword');
  assert.equal(tokens[0].children[0].value, 'def');
  const markup = await highlightNote('xml', '<b>example</b>');
  assert.equal(markup[0].properties.className[0], 'hljs-tag');
  assert.equal(await highlightNote('plain', 'def f():'), null);
  assert.equal(await highlightNote('constructor', 'def f():'), null);
});
