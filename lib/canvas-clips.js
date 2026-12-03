'use strict';

const { randomUUID } = require('node:crypto');
const { noteLink } = require('./notebook');

const MAX_CLIPS = 200;
const MAX_QUOTE = 700;
const MAX_NOTE = 2000;

function clipQuote(value) {
  if (typeof value !== 'string' || value.length > MAX_QUOTE * 4) return '';
  const quote = value.replace(/\s+/gu, ' ').trim();
  return quote.length <= MAX_QUOTE ? quote : '';
}

function readClips(raw) {
  if (!Array.isArray(raw)) return [];
  const clips = new Map();
  for (const clip of raw.slice(0, MAX_CLIPS)) {
    const url = noteLink(clip?.url);
    const quote = clipQuote(clip?.quote);
    if (!url || !quote || typeof clip.id !== 'string' || !/^[a-f0-9-]{36}$/.test(clip.id) ||
        clips.has(clip.id) || !Number.isSafeInteger(clip.revision) || clip.revision < 1) continue;
    clips.set(clip.id, { id: clip.id, url, quote, title: typeof clip.title === 'string' ? clip.title.slice(0, 180) : '',
      note: typeof clip.note === 'string' ? clip.note.slice(0, MAX_NOTE) : '', revision: clip.revision });
  }
  return [...clips.values()];
}

function addClip(clips, capture) {
  const url = noteLink(capture.url);
  const quote = clipQuote(capture.quote);
  if (!url || !quote) return { error: 'Select up to 700 characters on a web page.' };
  const existing = clips.find(clip => clip.url === url && clip.quote === quote);
  if (existing) return { clip: existing, duplicate: true };
  if (clips.length >= MAX_CLIPS) return { error: 'Canvas Clips holds up to 200 passages.' };
  const clip = { id: randomUUID(), url, quote, title: capture.title.slice(0, 180), note: '', revision: 1 };
  clips.unshift(clip);
  return { clip };
}

function editClip(clips, action, change) {
  const index = clips.findIndex(clip => clip.id === change?.id);
  const clip = clips[index];
  if (!clip || clip.revision !== change.revision) return { error: 'This clip changed in another window.' };
  if (action === 'delete') {
    clips.splice(index, 1);
    return { ok: true };
  }
  if (action !== 'note' || typeof change.note !== 'string' || change.note.length > MAX_NOTE) {
    return { error: 'A clip note can have up to 2,000 characters.' };
  }
  clip.note = change.note.trim();
  clip.revision++;
  return { ok: true, clip };
}

module.exports = { clipQuote, readClips, addClip, editClip };
