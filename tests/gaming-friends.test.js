'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  createGamingFriends,
  validateUsername,
  createJoinInvite,
  parseJoinInvite,
  INVITE_PREFIX
} = require('../lib/gaming-friends');

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexio-gaming-friends-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('validateUsername accepts valid Minecraft/Eaglercraft usernames and rejects invalid ones', () => {
  assert.deepEqual(validateUsername('Steve'), { ok: true, username: 'Steve' });
  assert.deepEqual(validateUsername('  Alex_123  '), { ok: true, username: 'Alex_123' });
  assert.deepEqual(validateUsername('a_b'), { ok: true, username: 'a_b' });
  assert.deepEqual(validateUsername('A'.repeat(16)), { ok: true, username: 'A'.repeat(16) });

  assert.equal(validateUsername('').ok, false);
  assert.equal(validateUsername('ab').ok, false);
  assert.equal(validateUsername('A'.repeat(17)).ok, false);
  assert.equal(validateUsername('bad name').ok, false);
  assert.equal(validateUsername('bad-name').ok, false);
  assert.equal(validateUsername('evil<script>').ok, false);
  assert.equal(validateUsername(null).ok, false);
  assert.match(validateUsername('ab').error, /3 and 16/i);
  assert.match(validateUsername('bad!name').error, /letters, numbers, and underscores/i);
});

test('account setup generates stable accountId and friendCode and persists across reload', () => {
  withTempDir(dir => {
    const storePath = path.join(dir, 'gaming-friends.json');
    const a = createGamingFriends({ storePath });
    const initial = a.getAccount();
    assert.equal(initial.isConfigured, false);
    assert.equal(initial.username, '');
    assert.match(initial.friendCode, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    assert.ok(initial.accountId.length > 8);

    const bad = a.setUsername('no');
    assert.equal(bad.ok, false);
    assert.equal(a.getAccount().username, '');

    const ok = a.setUsername('PlayerOne');
    assert.equal(ok.ok, true);
    assert.equal(ok.account.username, 'PlayerOne');
    assert.equal(ok.account.isConfigured, true);
    assert.equal(ok.account.friendCode, initial.friendCode);
    assert.equal(ok.account.accountId, initial.accountId);

    // Reload from disk via userDataPath
    const b = createGamingFriends({ userDataPath: dir });
    const reloaded = b.getAccount();
    assert.equal(reloaded.username, 'PlayerOne');
    assert.equal(reloaded.friendCode, initial.friendCode);
    assert.equal(reloaded.accountId, initial.accountId);
    assert.equal(reloaded.isConfigured, true);
  });
});

test('sendFriendRequest validates local account, self-request, duplicates, and case-insensitive dedup', () => {
  withTempDir(dir => {
    const store = createGamingFriends({ dir });

    const beforeSetup = store.sendFriendRequest('Alex');
    assert.equal(beforeSetup.ok, false);
    assert.match(beforeSetup.error, /username first/i);

    store.setUsername('Steve');

    const selfReq = store.sendFriendRequest('steve');
    assert.equal(selfReq.ok, false);
    assert.match(selfReq.error, /yourself/i);

    const invalidTarget = store.sendFriendRequest('x');
    assert.equal(invalidTarget.ok, false);

    const first = store.sendFriendRequest('Alex', { peerId: 'peer-1', deliveryStatus: 'sent' });
    assert.equal(first.ok, true);
    assert.equal(first.request.toUsername, 'Alex');
    assert.equal(first.request.deliveryStatus, 'sent');

    const dup = store.sendFriendRequest('ALEX', { message: 'join me' });
    assert.equal(dup.ok, true);
    assert.equal(dup.duplicate, true);
    assert.equal(store.getState().outgoingRequests.length, 1);
    assert.equal(store.getState().outgoingRequests[0].message, 'join me');

    const cancelled = store.cancelFriendRequest('alex');
    assert.equal(cancelled.ok, true);
    assert.equal(store.getState().outgoingRequests.length, 0);
  });
});

test('incoming request accept/decline/remove and mutual auto-accept persist cleanly', () => {
  withTempDir(dir => {
    const storePath = path.join(dir, 'gaming-friends.json');
    const store = createGamingFriends({ storePath });
    store.setUsername('Steve');

    const inc1 = store.receiveFriendRequest({ fromUsername: 'Herobrine', fromPeerId: 'p-hb' });
    assert.equal(inc1.ok, true);
    assert.equal(store.getState().incomingRequests.length, 1);

    // Duplicate incoming request (case-insensitive)
    const incDup = store.receiveFriendRequest({ fromUsername: 'herobrine', message: 'hi' });
    assert.equal(incDup.ok, true);
    assert.equal(incDup.duplicate, true);
    assert.equal(store.getState().incomingRequests.length, 1);

    // Decline by username
    const dec = store.declineFriendRequest('HEROBRINE');
    assert.equal(dec.ok, true);
    assert.equal(store.getState().incomingRequests.length, 0);

    // Receive and accept by id
    const inc2 = store.receiveFriendRequest({
      fromUsername: 'Alex',
      fromAccountId: 'acc-alex',
      fromFriendCode: 'ABCD-2345'
    });
    assert.equal(inc2.ok, true);
    const acc = store.acceptFriendRequest(inc2.request.id);
    assert.equal(acc.ok, true);
    assert.equal(acc.friend.username, 'Alex');
    assert.equal(store.getState().incomingRequests.length, 0);
    assert.equal(store.listFriends().length, 1);

    // Already friends rejection
    const reqFriend = store.sendFriendRequest('alex');
    assert.equal(reqFriend.ok, false);
    assert.match(reqFriend.error, /already in your friends/i);

    // Mutual request auto-accept: outgoing first, then incoming
    store.sendFriendRequest('Notch');
    const mutual = store.receiveFriendRequest({ fromUsername: 'notch' });
    assert.equal(mutual.ok, true);
    assert.equal(mutual.autoAccepted, true);
    assert.equal(store.getState().outgoingRequests.length, 0);
    assert.equal(store.listFriends().length, 2);

    // Reload from disk and verify persistence
    const reloaded = createGamingFriends({ storePath });
    assert.equal(reloaded.listFriends().length, 2);

    // Remove friend case-insensitively
    const rem = reloaded.removeFriend('NOTCH');
    assert.equal(rem.ok, true);
    assert.equal(reloaded.listFriends().length, 1);
    assert.equal(reloaded.listFriends()[0].username, 'Alex');
  });
});

test('receiveFriendResponse handles accepted and declined outgoing requests', () => {
  withTempDir(dir => {
    const store = createGamingFriends({ dir });
    store.setUsername('Steve');

    const r1 = store.sendFriendRequest('Bob');
    const res1 = store.receiveFriendResponse({
      requestId: r1.request.id,
      fromUsername: 'Bob',
      accepted: true,
      fromFriendCode: 'WXYZ-6789'
    });
    assert.equal(res1.ok, true);
    assert.equal(res1.accepted, true);
    assert.equal(store.listFriends().length, 1);
    assert.equal(store.listFriends()[0].username, 'Bob');
    assert.equal(store.getState().outgoingRequests.length, 0);

    store.sendFriendRequest('Eve');
    const res2 = store.receiveFriendResponse({ fromUsername: 'eve', accepted: false });
    assert.equal(res2.ok, true);
    assert.equal(res2.accepted, false);
    assert.equal(store.getState().outgoingRequests.length, 0);
    assert.equal(store.listFriends().length, 1);

    // Unsolicited accepted response without matching outgoing request must be rejected
    const spoof = store.receiveFriendResponse({
      requestId: 'forged-id-1234',
      fromUsername: 'Mallory',
      accepted: true
    });
    assert.equal(spoof.ok, false);
    assert.equal(store.listFriends().length, 1);
  });
});

test('mergeLanPresence hydrates live status, sorts hosting > online > offline, and ignores self', () => {
  withTempDir(dir => {
    const events = [];
    const store = createGamingFriends({
      dir,
      onChange: (st) => events.push(st.counts)
    });
    store.setUsername('Steve');

    for (const name of ['Zoe', 'Alex', 'Mia']) {
      const inc = store.receiveFriendRequest({ fromUsername: name });
      store.acceptFriendRequest(inc.request.id);
    }

    const beforeEvents = events.length;
    const friends = store.mergeLanPresence([
      { peerId: 'self', player: 'steve', status: 'hosting', worldName: 'My World', relayUrl: 'wss://relay.deev.is/' },
      { peerId: 'p-zoe', player: 'zoe', status: 'hosting', worldName: 'Skyblock', relayUrl: 'wss://relay.deev.is/', joinCode: 'ABC123', version: '1.8.8', address: '192.168.1.20' },
      { peerId: 'p-mia', username: 'Mia', status: 'online', address: '192.168.1.21' },
      { peerId: 'p-stranger', username: 'Stranger', status: 'hosting', worldName: 'Other' }
    ]);

    assert.equal(friends.length, 3);
    assert.equal(friends[0].username, 'Zoe');
    assert.equal(friends[0].hosting, true);
    assert.equal(friends[0].online, true);
    assert.equal(friends[0].worldName, 'Skyblock');
    assert.equal(friends[0].relayUrl, 'wss://relay.deev.is/');
    assert.equal(friends[0].joinCode, 'ABC123');
    assert.equal(friends[0].canJoin, true);

    assert.equal(friends[1].username, 'Mia');
    assert.equal(friends[1].hosting, false);
    assert.equal(friends[1].online, true);
    assert.equal(friends[1].canJoin, true);

    assert.equal(friends[2].username, 'Alex');
    assert.equal(friends[2].online, false);
    assert.equal(friends[2].canJoin, false);

    assert.equal(store.getState().counts.online, 2);
    assert.equal(store.getState().counts.hosting, 1);
    assert.ok(events.length > beforeEvents);

    // Same presence again should not emit a duplicate onChange
    const countAfterFirst = events.length;
    store.mergeLanPresence([
      { peerId: 'p-zoe', player: 'zoe', status: 'hosting', worldName: 'Skyblock', relayUrl: 'wss://relay.deev.is/', joinCode: 'ABC123', version: '1.8.8', address: '192.168.1.20' },
      { peerId: 'p-mia', username: 'Mia', status: 'online', address: '192.168.1.21' }
    ]);
    assert.equal(events.length, countAfterFirst);

    // Clearing peers marks everyone offline
    const afterClear = store.mergeLanPresence([]);
    assert.equal(afterClear.every(f => !f.online && !f.hosting), true);
  });
});

test('createJoinInvite and parseJoinInvite round-trip and reject unsafe/invalid payloads', () => {
  const created = createJoinInvite({
    hostUsername: 'Alex',
    worldName: 'Survival Base',
    relayUrl: 'wss://relay.deev.is/',
    joinCode: 'JOIN-42',
    version: '1.8.8'
  });
  assert.equal(created.ok, true);
  assert.ok(created.invite.startsWith(INVITE_PREFIX));

  const parsed = parseJoinInvite(created.invite);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.invite.hostUsername, 'Alex');
  assert.equal(parsed.invite.worldName, 'Survival Base');
  assert.equal(parsed.invite.relayUrl, 'wss://relay.deev.is/');
  assert.equal(parsed.invite.joinCode, 'JOIN-42');
  assert.equal(parsed.invite.version, '1.8.8');

  assert.equal(createJoinInvite({ worldName: 'No target' }).ok, false);
  assert.equal(createJoinInvite({ relayUrl: 'ws://evil.example.com/' }).ok, false);
  assert.equal(parseJoinInvite('not-an-invite').ok, false);
  assert.equal(parseJoinInvite(INVITE_PREFIX + '!!!invalid!!!').ok, false);
});

test('corrupt JSON on disk degrades gracefully to default state', () => {
  withTempDir(dir => {
    const storePath = path.join(dir, 'gaming-friends.json');
    fs.writeFileSync(storePath, '{not valid json', 'utf8');
    const logs = [];
    const store = createGamingFriends({ storePath, log: (m) => logs.push(m) });
    assert.equal(store.getAccount().isConfigured, false);
    assert.equal(store.listFriends().length, 0);
    assert.ok(logs.length > 0);
  });
});
