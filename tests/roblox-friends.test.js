'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  createRobloxFriends,
  PRESENCE_TYPES,
  robloxJoinUrl,
  sortFriends
} = require('../lib/roblox-friends');

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

test('PRESENCE_TYPES maps 0..3 to expected statuses', () => {
  assert.deepEqual(PRESENCE_TYPES, {
    0: 'offline',
    1: 'online',
    2: 'ingame',
    3: 'studio'
  });
});

test('robloxJoinUrl validates positive safe integers and numeric strings', () => {
  assert.equal(robloxJoinUrl(123456), 'https://www.roblox.com/games/123456');
  assert.equal(robloxJoinUrl('987654321'), 'https://www.roblox.com/games/987654321');
  assert.equal(robloxJoinUrl(' 42 ', 'game-guid'), 'https://www.roblox.com/games/42');

  for (const invalid of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '', '0', '0123', '-5', '12abc', null, undefined, {}]) {
    assert.equal(robloxJoinUrl(invalid), null);
  }
});

test('sortFriends orders by presence priority then displayName/name alphabetically without mutating input', () => {
  const input = [
    { id: 1, name: 'zoe', displayName: 'Zoe', status: 'offline' },
    { id: 2, name: 'bob', displayName: 'Bob', status: 'online' },
    { id: 3, name: 'charlie', displayName: '', status: 'ingame' },
    { id: 4, name: 'alice', displayName: 'Alice', status: 'ingame' },
    { id: 5, name: 'dave', displayName: 'Dave', status: 'studio' },
    { id: 6, name: 'aaron', displayName: 'Aaron', status: 'online' }
  ];
  const snapshot = input.map(f => f.id);
  const sorted = sortFriends(input);

  assert.deepEqual(input.map(f => f.id), snapshot);
  assert.deepEqual(
    sorted.map(f => [f.status, f.displayName || f.name]),
    [
      ['ingame', 'Alice'],
      ['ingame', 'charlie'],
      ['studio', 'Dave'],
      ['online', 'Aaron'],
      ['online', 'Bob'],
      ['offline', 'Zoe']
    ]
  );
});

test('returns signedIn: false with empty friends on 401/403', async () => {
  for (const status of [401, 403]) {
    const calls = [];
    const client = createRobloxFriends({
      fetchFn: async (url, init) => {
        calls.push({ url, init });
        return jsonResponse({ errors: [{ message: 'Unauthorized' }] }, status);
      }
    });

    const result = await client.getFriends();
    assert.equal(result.signedIn, false);
    assert.equal(result.user, null);
    assert.deepEqual(result.friends, []);
    assert.equal(typeof result.fetchedAt, 'number');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://users.roblox.com/v1/users/authenticated');
    assert.equal(calls[0].init.credentials, 'include');
  }
});

test('fetches signed-in friends, batches presence by 50, attaches https avatars, builds joinUrl, counts, and sorts', async () => {
  const presenceBatches = [];
  let thumbUrlSeen = null;

  // Create 54 friends so presence splits into 50 + 4
  const friendsData = [
    { id: 101, name: 'offline_user', displayName: 'Zara' },
    { id: 102, name: 'online_user', displayName: 'Ben' },
    { id: 103, name: 'ingame_user', displayName: 'Maya' },
    { id: 104, name: 'studio_user', displayName: 'Alex' }
  ];
  for (let i = 200; i < 250; i++) {
    friendsData.push({ id: i, name: `friend_${i}`, displayName: `Friend ${i}` });
  }

  const client = createRobloxFriends({
    fetchFn: async (url, init) => {
      assert.equal(init.credentials, 'include');
      if (url === 'https://users.roblox.com/v1/users/authenticated') {
        return jsonResponse({ id: 999, name: 'kaffein', displayName: 'Kaffein' });
      }
      if (url === 'https://friends.roblox.com/v1/users/999/friends') {
        return jsonResponse({ data: friendsData });
      }
      if (url === 'https://presence.roblox.com/v1/presence/users') {
        assert.equal(init.method, 'POST');
        const body = JSON.parse(init.body);
        presenceBatches.push(body.userIds);
        const userPresences = body.userIds.map(id => {
          if (id === 103) {
            return {
              userId: 103,
              userPresenceType: 2,
              lastLocation: 'Doors',
              placeId: 6516141723,
              rootPlaceId: 6516141723,
              gameId: 'abc-123'
            };
          }
          if (id === 104) {
            return {
              userId: 104,
              userPresenceType: 3,
              lastLocation: 'My Obby Project',
              placeId: null,
              rootPlaceId: 777888,
              gameId: null
            };
          }
          if (id === 102) {
            return {
              userId: 102,
              userPresenceType: 1,
              lastLocation: 'Website',
              placeId: null,
              rootPlaceId: null,
              gameId: null
            };
          }
          return {
            userId: id,
            userPresenceType: 0,
            lastLocation: 'Website',
            placeId: null,
            rootPlaceId: null,
            gameId: null
          };
        });
        return jsonResponse({ userPresences });
      }
      if (url.startsWith('https://thumbnails.roblox.com/v1/users/avatar-headshot?')) {
        thumbUrlSeen = url;
        return jsonResponse({
          data: [
            { targetId: 103, state: 'Completed', imageUrl: 'https://tr.rbxcdn.com/maya.png' },
            { targetId: 104, state: 'Completed', imageUrl: 'http://insecure.example/alex.png' },
            { targetId: 102, state: 'Completed', imageUrl: 'https://tr.rbxcdn.com/ben.png' }
          ]
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }
  });

  const result = await client.getFriends();
  assert.equal(result.signedIn, true);
  assert.deepEqual(result.user, { id: 999, name: 'kaffein', displayName: 'Kaffein' });
  assert.equal(result.warning, null);

  // Presence batching: 50 then 4
  assert.equal(presenceBatches.length, 2);
  assert.equal(presenceBatches[0].length, 50);
  assert.equal(presenceBatches[1].length, 4);

  // Avatar request only for non-offline friends (103, 104, 102)
  assert.ok(thumbUrlSeen.includes('userIds=103,104,102'));

  // Counts
  assert.deepEqual(result.counts, { ingame: 1, online: 1, studio: 1, total: 54 });

  // Sorting order: ingame -> studio -> online -> offline
  assert.equal(result.friends[0].id, 103);
  assert.equal(result.friends[0].status, 'ingame');
  assert.equal(result.friends[0].gameName, 'Doors');
  assert.equal(result.friends[0].placeId, 6516141723);
  assert.equal(result.friends[0].joinUrl, 'https://www.roblox.com/games/6516141723');
  assert.equal(result.friends[0].avatar, 'https://tr.rbxcdn.com/maya.png');

  assert.equal(result.friends[1].id, 104);
  assert.equal(result.friends[1].status, 'studio');
  assert.equal(result.friends[1].gameName, 'My Obby Project');
  assert.equal(result.friends[1].placeId, 777888);
  assert.equal(result.friends[1].joinUrl, 'https://www.roblox.com/games/777888');
  assert.equal(result.friends[1].avatar, null); // http:// rejected

  assert.equal(result.friends[2].id, 102);
  assert.equal(result.friends[2].status, 'online');
  assert.equal(result.friends[2].gameName, null);
  assert.equal(result.friends[2].joinUrl, null);
  assert.equal(result.friends[2].avatar, 'https://tr.rbxcdn.com/ben.png');

  assert.equal(result.friends[3].status, 'offline');
});

test('avatar fetch failure is best-effort and does not fail the whole request', async () => {
  const client = createRobloxFriends({
    fetchFn: async (url) => {
      if (url.includes('/authenticated')) return jsonResponse({ id: 1, name: 'me', displayName: 'Me' });
      if (url.includes('/friends')) return jsonResponse({ data: [{ id: 2, name: 'pal', displayName: 'Pal' }] });
      if (url.includes('/presence/users')) {
        return jsonResponse({ userPresences: [{ userId: 2, userPresenceType: 1 }] });
      }
      if (url.includes('/avatar-headshot')) {
        throw new Error('thumbnail timeout');
      }
      throw new Error(`Unexpected URL: ${url}`);
    }
  });

  const result = await client.getFriends();
  assert.equal(result.signedIn, true);
  assert.equal(result.friends.length, 1);
  assert.equal(result.friends[0].avatar, null);
  assert.equal(result.warning, null);
});

test('caches successful result for 15s and bypasses cache with force: true', async () => {
  let currentTime = 1_000_000;
  let authCalls = 0;

  const client = createRobloxFriends({
    now: () => currentTime,
    fetchFn: async (url) => {
      if (url.includes('/authenticated')) {
        authCalls += 1;
        return jsonResponse({ id: 1, name: 'me', displayName: 'Me' });
      }
      if (url.includes('/friends')) return jsonResponse({ data: [] });
      throw new Error(`Unexpected URL: ${url}`);
    }
  });

  const first = await client.getFriends();
  assert.equal(authCalls, 1);

  // Within 15s: cache hit
  currentTime += 10_000;
  const second = await client.getFriends();
  assert.equal(authCalls, 1);
  assert.equal(second, first);

  // force: true bypasses cache
  const forced = await client.getFriends({ force: true });
  assert.equal(authCalls, 2);
  assert.equal(forced.signedIn, true);

  // After 15s TTL expires: fetches again
  currentTime += 16_000;
  await client.getFriends();
  assert.equal(authCalls, 3);
});

test('respects 429 rate-limit backoff for 60s and returns cached result with warning', async () => {
  let currentTime = 2_000_000;
  let authCalls = 0;
  let return429 = false;

  const client = createRobloxFriends({
    now: () => currentTime,
    fetchFn: async (url) => {
      if (url.includes('/authenticated')) {
        authCalls += 1;
        if (return429) return jsonResponse({ message: 'Too Many Requests' }, 429);
        return jsonResponse({ id: 1, name: 'me', displayName: 'Me' });
      }
      if (url.includes('/friends')) {
        return jsonResponse({ data: [{ id: 10, name: 'buddy', displayName: 'Buddy' }] });
      }
      if (url.includes('/presence/users')) {
        return jsonResponse({ userPresences: [{ userId: 10, userPresenceType: 0 }] });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }
  });

  // Prime cache
  const initial = await client.getFriends();
  assert.equal(initial.signedIn, true);
  assert.equal(initial.friends.length, 1);
  assert.equal(authCalls, 1);

  // Expire 15s cache, then hit 429
  currentTime += 20_000;
  return429 = true;
  const limited = await client.getFriends();
  assert.equal(authCalls, 2);
  assert.equal(limited.signedIn, true);
  assert.equal(limited.friends.length, 1);
  assert.equal(limited.warning, 'Roblox rate-limited requests. Trying again shortly.');

  // Within 60s backoff: does not hit fetchFn again
  currentTime += 30_000;
  const stillLimited = await client.getFriends();
  assert.equal(authCalls, 2);
  assert.equal(stillLimited.warning, 'Roblox rate-limited requests. Trying again shortly.');
  assert.equal(stillLimited.friends.length, 1);

  // After 60s backoff expires: resumes fetching
  currentTime += 31_000;
  return429 = false;
  const recovered = await client.getFriends();
  assert.equal(authCalls, 3);
  assert.equal(recovered.warning, null);
  assert.equal(recovered.signedIn, true);
});

test('canFetch() === false returns paused warning without calling fetchFn', async () => {
  let called = false;
  const client = createRobloxFriends({
    canFetch: () => false,
    fetchFn: async () => {
      called = true;
      return jsonResponse({});
    }
  });

  const result = await client.getFriends();
  assert.equal(called, false);
  assert.equal(result.signedIn, false);
  assert.equal(result.user, null);
  assert.deepEqual(result.friends, []);
  assert.equal(result.warning, 'Roblox friends check is paused while proxy/Tor is active.');
  assert.equal(typeof result.fetchedAt, 'number');
});

test('handles network errors gracefully without throwing', async () => {
  const logs = [];
  const client = createRobloxFriends({
    log: (...args) => logs.push(args),
    fetchFn: async () => {
      throw new TypeError('fetch failed');
    }
  });

  const result = await client.getFriends();
  assert.equal(result.signedIn, false);
  assert.equal(result.user, null);
  assert.deepEqual(result.friends, []);
  assert.equal(result.warning, 'Could not reach Roblox. Check your network connection.');
  assert.equal(typeof result.fetchedAt, 'number');
  assert.ok(logs.length >= 1);
});
