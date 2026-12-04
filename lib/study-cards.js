'use strict';

const { randomUUID } = require('node:crypto');
const { noteLink } = require('./notebook');
const { clipQuote } = require('./canvas-clips');

const MAX_CARDS = 300;
const DAY = 86_400_000;
const INTERVALS = [1, 3, 7, 14, 30, 60, 120];
const validId = id => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id);
const bounded = (value, limit) => typeof value === 'string' && value.length <= limit ? value.trim() : '';

function readStudyCards(raw) {
  if (!Array.isArray(raw)) return [];
  const cards = new Map();
  for (const card of raw.slice(0, MAX_CARDS)) {
    const url = noteLink(card?.source?.url);
    const quote = clipQuote(card?.source?.quote);
    const deck = bounded(card?.deck, 60);
    const question = bounded(card?.question, 300);
    const answer = bounded(card?.answer, 1600);
    if (!url || !quote || !deck || !question || !answer || !validId(card.id) || cards.has(card.id) ||
        !Number.isSafeInteger(card.revision) || card.revision < 1) continue;
    cards.set(card.id, {
      id: card.id, revision: card.revision, deck, question, answer,
      source: { url, quote, title: bounded(card.source.title, 180) },
      dueAt: Number.isSafeInteger(card.dueAt) && card.dueAt >= 0 && card.dueAt <= 8.64e15 ? card.dueAt : 0,
      stage: Number.isInteger(card.stage) && card.stage >= 0 && card.stage <= INTERVALS.length ? card.stage : 0
    });
  }
  return [...cards.values()];
}

function editStudyCards(cards, action, change, clips, now = Date.now()) {
  const adding = action === 'add';
  const index = cards.findIndex(card => card.id === change?.id);
  const current = cards[index];
  if (!adding && (!current || current.revision !== change.revision)) {
    return { error: 'This card changed in another window. Reopen it for the latest version.', conflict: true };
  }

  if (action === 'delete') {
    cards.splice(index, 1);
    return { ok: true };
  }
  if (action === 'review') {
    if (!['again', 'remembered'].includes(change.grade) || current.dueAt > now) {
      return { error: 'This card is unavailable for review.' };
    }
    const remembered = change.grade === 'remembered';
    const interval = INTERVALS[Math.min(current.stage, INTERVALS.length - 1)];
    cards[index] = {
      ...current, revision: current.revision + 1,
      stage: remembered ? Math.min(current.stage + 1, INTERVALS.length) : 0,
      dueAt: now + (remembered ? interval * DAY : 10 * 60_000)
    };
    return { ok: true };
  }
  if (!adding && action !== 'save') return { error: 'Invalid card change.' };
  if (adding && cards.length >= MAX_CARDS) return { error: 'Study Cards holds up to 300 cards.' };

  const deck = bounded(change?.deck, 60);
  const question = bounded(change?.question, 300);
  const answer = bounded(change?.answer, 1600);
  if (!deck || !question || !answer) return { error: 'Enter a deck, question, and answer within the field limits.' };
  const clip = adding ? clips.find(item => item.id === change?.clipId) : current.source;
  if (!clip) return { error: 'This clip was removed. Select a saved passage to make a card.' };
  const { url, quote, title } = clip;
  const matchingDeck = cards.find(card => card.deck.toLowerCase() === deck.toLowerCase());
  const reset = adding || current.question !== question || current.answer !== answer;
  const card = {
    id: current?.id ?? randomUUID(),
    revision: (current?.revision ?? 0) + 1,
    deck: matchingDeck?.deck ?? deck, question, answer, source: { url, quote, title },
    dueAt: reset ? now : current.dueAt, stage: reset ? 0 : current.stage
  };
  if (adding) cards.push(card);
  else cards[index] = card;
  return { ok: true, card };
}

module.exports = { readStudyCards, editStudyCards };
