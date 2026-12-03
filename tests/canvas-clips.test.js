'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { addClip, clipQuote, editClip, readClips } = require('../lib/canvas-clips');

test('clips preserve a web source and deduplicate normalized excerpts', () => {
  const clips = [];
  const capture = { title: 'Field notes', url: 'https://example.test/guide#results', quote: 'Same\n   selected passage' };
  const { clip } = addClip(clips, capture);
  assert.equal(clip.quote, 'Same selected passage');
  assert.equal(clip.url, capture.url);
  assert.deepEqual(addClip(clips, { ...capture, quote: ' Same selected passage ' }), { clip, duplicate: true });
  assert.equal(clips.length, 1);
  assert.equal(clipQuote('x'.repeat(701)), '');
  assert.ok(addClip(clips, { ...capture, url: 'file:///local.html' }).error);
  assert.ok(addClip(clips, { ...capture, url: 'https://user:password@example.test/' }).error);
});

test('notes round trip and stale edits preserve the current clip', () => {
  const clips = [];
  const { clip } = addClip(clips, { title: 'Guide', url: 'https://example.test/', quote: 'Selected passage' });
  const original = { id: clip.id, revision: clip.revision };
  assert.ok(editClip(clips, 'note', { ...original, note: 'x'.repeat(2001) }).error);
  assert.ok(editClip(clips, 'note', { ...original, note: 'My research\nFollow-up' }).ok);
  assert.ok(editClip(clips, 'delete', original).error);
  const restored = readClips(JSON.parse(JSON.stringify([...clips, { ...clip, url: 'javascript:alert(1)' }])));
  assert.deepEqual(restored, clips);
  assert.ok(editClip(restored, 'delete', { id: clip.id, revision: clip.revision }).ok);
  assert.deepEqual(restored, []);
});
