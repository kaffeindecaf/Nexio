'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { newGraph, newContext, recordVisit, recordSplit, graphView, editGraph } = require('../lib/site-graph');

const START = Date.UTC(2026, 10, 30);
const MINUTE = 60_000;

test('makes high-usage nodes bigger and applies filters without changing learned data', () => {
  const graph = newGraph();
  const now = START + 10 * 1440 * MINUTE;
  graph.sites['frequent.example'] = { url: 'https://frequent.example/', visits: 40, last: now, topics: {} };
  graph.sites['occasional.example'] = { url: 'https://occasional.example/', visits: 3, last: now, topics: {} };
  graph.sites['old.example'] = { url: 'https://old.example/', visits: 20, last: START, topics: {} };
  const before = JSON.stringify(graph);
  const view = graphView(graph, '', now, { days: 2, orphans: true });
  assert.deepEqual(view.nodes.map(node => node.id), ['frequent.example', 'occasional.example']);
  assert.ok(view.nodes[0].size > view.nodes[1].size);
  assert.equal(graphView(graph, '', now, { orphans: false }).nodes.length, 0);
  assert.equal(JSON.stringify(graph), before);
});

test('projects nested bookmark folders, duplicate addresses in different folders and local files', () => {
  const graph = newGraph();
  const library = { folders: [{ id: 'work', name: 'Work', parentId: '' }, { id: 'docs', name: 'Docs', parentId: 'work' }], entries: [
    { id: 'one', title: 'Reference', url: 'https://example.com/ref', parentId: 'work' },
    { id: 'two', title: 'Reference copy', url: 'https://example.com/ref', parentId: 'docs' },
    { id: 'three', title: 'Local brief', url: 'file:///C:/brief.pdf', parentId: 'docs' }
  ] };
  const view = graphView(graph, 'bm:work', START, { learned: false }, library);
  assert.equal(view.kind, 'bookmarks');
  assert.equal(view.shownBookmarks, 3);
  assert.equal(view.totalBookmarks, 3);
  assert.deepEqual(new Set(view.nodes.map(node => node.id)), new Set(['f:work', 'f:docs', 'b:one', 'b:two', 'b:three']));
  assert.equal(view.links.length, 4);
  assert.ok(view.links.every(link => link.kind === 'tree'));
  assert.equal(graphView(graph, 'bm:missing', START, {}, library).boardId, 'bm:');
  const legacy = graphView(graph, 'bm:legacy-folder-0', START, {}, [{ url: 'https://example.com/', folder: 'Old folder' }]);
  assert.deepEqual(legacy.nodes.map(node => node.id), ['f:legacy-folder-0', 'b:legacy-bookmark-0']);
});

test('uses bookmark folders as optional evidence and projects learned links across folders', () => {
  const graph = newGraph(), context = newContext();
  const a = 'https://alpha.example/', b = 'https://beta.example/';
  const folders = [{ id: 'one', name: 'Reading', parentId: '' }, { id: 'two', name: 'Course', parentId: '' }];
  const entries = [{ id: 'first', url: a, parentId: 'one' }, { id: 'second', url: b, parentId: 'one' }];
  recordVisit(graph, newContext(), a, '', 'open', START);
  recordVisit(graph, newContext(), b, '', 'open', START);
  assert.match(graphView(graph, '', START, {}, { folders, entries }).links[0].reason, /Reading/);
  assert.equal(graphView(graph, '', START, { bookmarks: false }, { folders, entries }).links.length, 0);
  entries[1].parentId = 'two';
  for (let i = 0; i < 3; i++) recordVisit(graph, context, i % 2 ? a : b, '', 'active', START + i * 31_000, 'same-tab');
  const view = graphView(graph, 'bm:', START + 70_000, {}, { folders, entries });
  assert.match(view.links.find(link => link.kind === 'learned').reason, /2 same-tab moves/);
  assert.ok(graphView(graph, 'bm:', START + 70_000, { minStrength: 1 }, { folders, entries }).links.every(link => link.kind === 'tree'));
});

test('links two independent foreground co-use windows and ignores background opens and local addresses', () => {
  const graph = newGraph();
  for (let i = 0; i < 2; i++) {
    const context = newContext();
    const at = START + i * 7 * MINUTE;
    recordVisit(graph, context, 'https://alpha.example/path?token=secret', 'UniqueSecretTitle', 'active', at);
    recordVisit(graph, context, 'https://beta.example/', 'Other title', 'active', at + 1_000);
    recordVisit(graph, context, 'https://background.example/', 'Background', 'open', at + 2_000);
    recordVisit(graph, context, 'http://127.0.0.1:5000/', 'Local', 'open', at + 4_000);
    recordVisit(graph, context, 'http://host.home.arpa./', 'Local host', 'open', at + 4_000);
    const view = graphView(graph, '', at + 5_000);
    assert.equal(view.links.length, i);
  }
  assert.deepEqual(Object.keys(graph.sites), ['alpha.example', 'beta.example', 'background.example']);
  assert.doesNotMatch(JSON.stringify(graph), /secret|UniqueSecretTitle|\/path/);
});

test('counts switches between tabs, ignores rapid repeats and does not count same-tab navigation', () => {
  const graph = newGraph();
  const state = newContext();
  const a = 'https://alpha.example', b = 'https://beta.example';
  for (let i = 0; i < 6; i++) recordVisit(graph, state, i % 2 ? a : b, '', 'active', START + i * 1000, i % 2);
  assert.equal(graphView(graph, '', START + 6_000).links.length, 0);
  recordVisit(graph, state, b, '', 'active', START + 16_000, 1);
  recordVisit(graph, state, a, '', 'active', START + 23_000, 1);
  assert.equal(graphView(graph, '', START + 24_000).links.length, 0);
  recordVisit(graph, state, b, '', 'active', START + 26_000, 0);
  recordVisit(graph, state, a, '', 'active', START + 43_000, 1);
  assert.match(graphView(graph, '', START + 44_000).links[0].reason, /2 tab switches/);
});

test('recognizes strong topics on first use and labels a five-site cluster', () => {
  const graph = newGraph();
  const sites = ['coursera', 'quizlet', 'ankiweb', 'khanacademy', 'moodle'];
  sites.forEach((host, j) => recordVisit(graph, newContext(), `https://${host}.example`, '', 'open', START + j * MINUTE));
  const now = START + 5 * MINUTE;
  const view = graphView(graph, '', now);
  assert.equal(view.links.length, 10);
  assert.equal(view.groups.length, 1);
  assert.equal(view.groups[0].title, 'Studying');
  assert.ok(view.links.every(link => link.reason === 'Similar topics'));
  const hidden = view.links[0];
  assert.equal(editGraph(graph, '', 'remove-link', { id: hidden.id }), '');
  assert.equal(graphView(graph, '', now).links.length, 9);
  assert.equal(editGraph(graph, '', 'add-link', { id: hidden.a, target: hidden.b }), '');
  assert.ok(graphView(graph, '', now).links.some(link => link.reason === 'Manual link'));
  assert.equal(editGraph(graph, '', 'label-group', { id: hidden.a, title: 'Coursework', color: 'blue' }), '');
  assert.deepEqual(graphView(graph, '', now).groups.map(group => [group.title, group.color]), [['Coursework', 'blue']]);
  assert.equal(graphView(graph, '', now + 70 * 1440 * MINUTE).links.length, 0);
});

test('uses saved workspace and reading groups without importing unvisited pages or notes', () => {
  const graph = newGraph();
  const a = 'https://alpha.example/path', b = 'https://beta.example/other';
  [a, b].forEach(url => recordVisit(graph, newContext(), url, '', 'open', START));
  const settings = { workspaces: [{ urls: [a, b, 'https://unvisited.example/'] }],
    readingList: [{ url: a, topic: 'Project', note: 'Private note' }, { url: b, topic: 'project' }] };
  const before = JSON.stringify(graph);
  const view = graphView(graph, '', START, {}, null, settings);
  assert.equal(view.links[0].reason, 'Same workspace · Same reading topic');
  assert.equal(view.nodes.length, 2);
  assert.doesNotMatch(JSON.stringify(view), /Private note|unvisited\.example/);
  assert.equal(graphView(graph, '', START, { collections: false }, null, settings).links.length, 0);
  assert.equal(JSON.stringify(graph), before);
});

test('infers subdued bridges through two separate split view neighbors and respects hidden links', () => {
  const graph = newGraph();
  const page = name => ({ url: `https://${name}.example/path?private=1`, title: 'Private title' });
  for (const neighbor of ['one', 'two']) {
    recordSplit(graph, page('alpha'), page(neighbor), START);
    recordSplit(graph, page('beta'), page(neighbor), START);
  }
  const view = graphView(graph, '', START);
  const bridge = view.links.find(link => link.kind === 'inferred' && link.id.includes('alpha'));
  assert.match(bridge.reason, /one\.example and two\.example/);
  assert.ok(bridge.strength < view.links.find(link => link.reason === 'Used in split view').strength);
  assert.doesNotMatch(JSON.stringify(graph), /Private title|private=1/);
  editGraph(graph, '', 'remove-link', { id: bridge.id });
  assert.ok(!graphView(graph, '', START).links.some(link => link.id === bridge.id));
  editGraph(graph, '', 'learning', { enabled: false });
  assert.equal(recordSplit(graph, page('alpha'), page('new'), START), false);
});

test('one fresh use does not restore the full weight of stale repeated evidence', () => {
  const graph = newGraph();
  const a = { url: 'https://alpha.example/' }, b = { url: 'https://beta.example/' };
  for (let i = 0; i < 5; i++) recordSplit(graph, a, b, START + i * 7 * MINUTE);
  const strong = graphView(graph, '', START + 30 * MINUTE).links[0].strength;
  const later = START + 45 * 1440 * MINUTE;
  assert.equal(graphView(graph, '', later).links.length, 0);
  recordSplit(graph, a, b, later);
  assert.ok(graphView(graph, '', later).links[0].strength < strong - .15);
});

test('manual graphs survive history clearing and reject invalid addresses, duplicate nodes and self-links', () => {
  const graph = newGraph();
  const id = editGraph(graph, '', 'new-board', { title: 'Coursework' });
  assert.ok(id);
  assert.equal(editGraph(graph, id, 'add-node', { url: 'javascript:void(0)' }), null);
  assert.equal(editGraph(graph, id, 'add-node', { url: 'https://user:secret@example.com/' }), null);
  assert.equal(editGraph(graph, id, 'add-node', { url: 'https://example.com/notes', title: 'Notes' }), id);
  assert.equal(editGraph(graph, id, 'add-node', { url: 'https://example.com/notes' }), null);
  assert.equal(editGraph(graph, id, 'add-node', { url: 'https://example.com/reading', title: 'Reading' }), id);
  const [a, b] = graphView(graph, id).nodes;
  assert.equal(editGraph(graph, id, 'add-link', { id: a.id, target: a.id }), null);
  assert.equal(editGraph(graph, id, 'add-link', { id: a.id, target: b.id }), id);
  assert.equal(editGraph(graph, id, 'position-node', { id: a.id, x: 30, y: -70 }), id);
  assert.deepEqual(graphView(graph, id).nodes[0].position, { x: 30, y: -70 });
  assert.equal(editGraph(graph, '', 'learning', { enabled: false }), '');
  assert.equal(recordVisit(graph, newContext(), 'https://learn.example', '', 'open', START), false);
  assert.equal(editGraph(graph, '', 'clear'), '');
  assert.equal(graphView(graph, id).links.length, 1);
  assert.equal(editGraph(graph, id, 'remove-node', { id: b.id }), id);
  assert.equal(graphView(graph, id).links.length, 0);
});
