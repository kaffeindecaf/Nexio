'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { readStudyCards, editStudyCards } = require('../lib/study-cards');

const START = Date.UTC(2026, 11, 4);
const DAY = 86_400_000;
const clip = { id: 'clip', url: 'https://example.test/lesson', title: 'Lesson', quote: 'Example passage.' };
const draft = { clipId: clip.id, deck: 'Ecology', question: 'What did the lesson cover?', answer: 'Wetlands.' };

test('creates cards from saved clip snapshots and groups case variants of a deck', () => {
  const cards = [];
  assert.ok(editStudyCards(cards, 'add', { ...draft, clipId: 'missing' }, [], START).error);
  const result = editStudyCards(cards, 'add', { ...draft, source: { url: 'https://other.test/' } }, [clip], START);
  assert.equal(result.card.source.url, clip.url);
  assert.equal(result.card.source.quote, clip.quote);
  assert.equal(result.card.dueAt, START);
  assert.ok(editStudyCards(cards, 'add', { ...draft, deck: '  ecology  ', question: 'Why do wetlands matter?' }, [clip], START).ok);
  assert.deepEqual(cards.map(card => card.deck), ['Ecology', 'Ecology']);
  const restored = readStudyCards(JSON.parse(JSON.stringify(cards)));
  assert.deepEqual(restored, cards);
  assert.equal(readStudyCards([{ ...cards[0], source: { ...cards[0].source, url: 'file:///private' } }]).length, 0);
});

test('grows review intervals, reschedules misses, and rejects stale or early reviews', () => {
  const cards = [];
  const { card } = editStudyCards(cards, 'add', draft, [clip], START);
  const mark = (snapshot, grade, time) => editStudyCards(cards, 'review', { ...snapshot, grade }, [], time);
  assert.ok(mark(card, 'remembered', START).ok);
  assert.equal(cards[0].dueAt, START + DAY);
  assert.equal(cards[0].stage, 1);
  assert.ok(mark(card, 'again', START).conflict);
  assert.ok(mark(cards[0], 'remembered', START + 1).error);
  assert.ok(mark(cards[0], 'remembered', START + DAY).ok);
  assert.equal(cards[0].dueAt, START + 4 * DAY);
  assert.ok(mark(cards[0], 'again', START + 4 * DAY).ok);
  assert.equal(cards[0].dueAt, START + 4 * DAY + 600_000);
  assert.equal(cards[0].stage, 0);
});

test('editing the study prompt resets the schedule while moving decks keeps it', () => {
  const cards = [];
  const { card } = editStudyCards(cards, 'add', draft, [clip], START);
  assert.ok(editStudyCards(cards, 'review', { ...card, grade: 'remembered' }, [], START).ok);
  assert.ok(editStudyCards(cards, 'save', { ...cards[0], deck: 'Biology' }, [], START + 1).ok);
  assert.equal(cards[0].dueAt, START + DAY);
  assert.ok(editStudyCards(cards, 'save', { ...cards[0], answer: 'Wetlands filter runoff.' }, [], START + 2).ok);
  assert.equal(cards[0].dueAt, START + 2);
  assert.equal(cards[0].stage, 0);
  assert.equal(cards[0].source.quote, clip.quote);
});
