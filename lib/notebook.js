'use strict';

const { randomUUID } = require('node:crypto');
const NOTE_LANGUAGES = require('./note-languages');
const noteLanguage = value => typeof value === 'string' && Object.hasOwn(NOTE_LANGUAGES, value) ? value : 'plain';

function newNotebook() {
  return { opacity: 88, notes: [] };
}

function noteLink(raw) {
  if (typeof raw !== 'string' || raw.length > 2048) return '';
  const url = URL.canParse(raw) ? new URL(raw) : null;
  return url && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && url.href.length <= 2048 ? url.href : '';
}

function noteRuns(raw) {
  if (!Array.isArray(raw) || raw.length > 512) return null;
  const runs = [];
  let length = 0;
  for (const run of raw) {
    if (typeof run?.text !== 'string') return null;
    if (!run.text) continue;
    const href = noteLink(run.href);
    length += run.text.length + href.length;
    if (length > 24_000) return null;
    runs.push({ text: run.text, ...(run.bold === true ? { bold: true } : {}),
      ...(run.underline === true ? { underline: true } : {}), ...(href ? { href } : {}) });
  }
  return runs;
}

function readNotebook(value) {
  const book = newNotebook();
  if (!Array.isArray(value?.notes)) return book;
  if (Number.isFinite(value.opacity)) book.opacity = Math.round(Math.max(48, Math.min(100, value.opacity)));
  const ids = new Set();
  for (const note of value.notes.slice(0, 24)) {
    if (typeof note?.id !== 'string' || !/^[0-9a-f-]{36}$/.test(note.id) || ids.has(note.id) ||
        !Number.isSafeInteger(note.revision) || note.revision < 1 || typeof note.title !== 'string') continue;
    const runs = noteRuns(note.runs);
    if (!runs) continue;
    book.notes.push({ id: note.id, revision: note.revision, title: note.title.slice(0, 60), language: noteLanguage(note.language), runs });
    ids.add(note.id);
  }
  return book;
}

function editNotebook(book, action, change) {
  if (!change || typeof change !== 'object' || Array.isArray(change)) return { error: 'Invalid note change.' };
  if (action === 'opacity') {
    if (!Number.isFinite(change.opacity)) return { error: 'Invalid opacity.' };
    book.opacity = Math.round(Math.max(48, Math.min(100, change.opacity)));
    return { ok: true };
  }
  const index = book.notes.findIndex(note => note.id === change.id);
  const previous = book.notes[index];
  if (action !== 'add' && (!previous || previous.revision !== change.revision)) {
    return { error: 'This note changed in another window.', conflict: true };
  }
  if (action === 'delete') {
    book.notes.splice(index, 1);
    return { ok: true };
  }
  if (action !== 'add' && action !== 'save') return { error: 'Invalid note change.' };
  if (action === 'add' && book.notes.length >= 24) return { error: 'The notepad holds up to 24 notes.' };
  const runs = noteRuns(change.runs);
  if (!runs || typeof change.title !== 'string') return { error: 'This note is too long to save. Move some text to another note.' };
  const note = { id: action === 'add' ? randomUUID() : previous.id, revision: action === 'add' ? 1 : previous.revision + 1,
    title: change.title.trim().slice(0, 60), language: noteLanguage(change.language ?? previous?.language), runs };
  if (action === 'add') book.notes.push(note);
  else book.notes[index] = note;
  return { ok: true, note };
}

module.exports = { newNotebook, readNotebook, noteLink, noteLanguage, editNotebook };
