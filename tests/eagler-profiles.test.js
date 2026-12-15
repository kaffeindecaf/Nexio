'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { test } = require('node:test');

const {
  createEaglerProfiles,
  EAGLER_VERSIONS,
  validateServerAddress,
  sanitizeWorldPreset
} = require('../lib/eagler-profiles');

function makeTempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexio-eagler-profiles-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('exposes expected EAGLER_VERSIONS catalog', () => {
  assert.deepEqual(Object.keys(EAGLER_VERSIONS), ['1.8.8', '1.12.2', '1.5.2']);
  assert.equal(EAGLER_VERSIONS['1.8.8'].supportsLan, true);
  assert.equal(EAGLER_VERSIONS['1.8.8'].supportsMods, true);
  assert.equal(EAGLER_VERSIONS['1.12.2'].supportsMods, true);
  assert.equal(EAGLER_VERSIONS['1.5.2'].supportsMods, false);
  assert.equal(EAGLER_VERSIONS['1.8.8'].mirrors.length, 2);
});

test('switches versions and ignores invalid or prototype version IDs', (t) => {
  const dir = makeTempDir(t);
  const profiles = createEaglerProfiles({ dir });

  assert.equal(profiles.getState().selectedVersion, '1.8.8');
  assert.equal(profiles.getState().activeVersionInfo.id, '1.8.8');

  let st = profiles.setVersion('1.12.2');
  assert.equal(st.selectedVersion, '1.12.2');
  assert.equal(st.activeVersionInfo.defaultUrl, 'https://eaglercraft.com/mc/1.12.2/');

  st = profiles.setVersion('1.5.2');
  assert.equal(st.selectedVersion, '1.5.2');
  assert.equal(st.activeVersionInfo.supportsMods, false);

  st = profiles.setVersion('1.20.4');
  assert.equal(st.selectedVersion, '1.5.2');

  st = profiles.setVersion('constructor');
  assert.equal(st.selectedVersion, '1.5.2');

  st = profiles.setVersion('1.8.8');
  assert.equal(st.selectedVersion, '1.8.8');
});

test('setVersionUrl validates https and file html URLs and clears overrides', (t) => {
  const dir = makeTempDir(t);
  const profiles = createEaglerProfiles({ dir });

  let st = profiles.setVersionUrl('1.8.8', 'https://eaglercraft.q13x.com/');
  assert.equal(st.customUrls['1.8.8'], 'https://eaglercraft.q13x.com/');
  assert.equal(st.activeVersionInfo.effectiveUrl, 'https://eaglercraft.q13x.com/');

  st = profiles.setVersionUrl('1.12.2', 'file:///home/user/eagler-1.12.2.html');
  assert.equal(st.customUrls['1.12.2'], 'file:///home/user/eagler-1.12.2.html');

  // Invalid URLs should be ignored without altering existing override
  st = profiles.setVersionUrl('1.8.8', 'javascript:alert(1)');
  assert.equal(st.customUrls['1.8.8'], 'https://eaglercraft.q13x.com/');

  st = profiles.setVersionUrl('1.8.8', 'http://insecure.example.com/');
  assert.equal(st.customUrls['1.8.8'], 'https://eaglercraft.q13x.com/');

  st = profiles.setVersionUrl('1.8.8', 'file:///etc/passwd');
  assert.equal(st.customUrls['1.8.8'], 'https://eaglercraft.q13x.com/');

  st = profiles.setVersionUrl('1.8.8', 'https://evil.com/\x00test');
  assert.equal(st.customUrls['1.8.8'], 'https://eaglercraft.q13x.com/');

  // Invalid versionId ignored
  st = profiles.setVersionUrl('9.9.9', 'https://example.com/');
  assert.equal(st.customUrls['9.9.9'], undefined);

  // Empty string clears override
  st = profiles.setVersionUrl('1.8.8', '');
  assert.equal(st.customUrls['1.8.8'], undefined);
  assert.equal(st.activeVersionInfo.effectiveUrl, 'https://eaglercraft.com/mc/1.8.8/');
});

test('validateServerAddress accepts wss and LAN ws, rejects unsafe schemes and public ws', () => {
  assert.equal(validateServerAddress('wss://mc.arch.lol'), 'wss://mc.arch.lol/');
  assert.equal(validateServerAddress('  wss://play.example.org:8081/server  '), 'wss://play.example.org:8081/server');

  // LAN ws:// addresses
  assert.equal(validateServerAddress('ws://localhost:8081'), 'ws://localhost:8081/');
  assert.equal(validateServerAddress('ws://127.0.0.1:25565'), 'ws://127.0.0.1:25565/');
  assert.equal(validateServerAddress('ws://10.0.0.42:8081'), 'ws://10.0.0.42:8081/');
  assert.equal(validateServerAddress('ws://192.168.1.15:8081'), 'ws://192.168.1.15:8081/');
  assert.equal(validateServerAddress('ws://172.16.0.5:8081'), 'ws://172.16.0.5:8081/');
  assert.equal(validateServerAddress('ws://172.31.255.254:8081'), 'ws://172.31.255.254:8081/');

  // Rejected public ws:// and edge ranges
  assert.equal(validateServerAddress('ws://example.com:8081'), null);
  assert.equal(validateServerAddress('ws://8.8.8.8:8081'), null);
  assert.equal(validateServerAddress('ws://172.15.0.1:8081'), null);
  assert.equal(validateServerAddress('ws://172.32.0.1:8081'), null);
  assert.equal(validateServerAddress('ws://10.evil.com:8081'), null);

  // Rejected protocols, control chars, oversize
  assert.equal(validateServerAddress('javascript:alert(1)'), null);
  assert.equal(validateServerAddress('http://example.com'), null);
  assert.equal(validateServerAddress('https://example.com'), null);
  assert.equal(validateServerAddress('wss://example.com/\nfoo'), null);
  assert.equal(validateServerAddress('wss://example.com/' + 'a'.repeat(512)), null);
  assert.equal(validateServerAddress(''), null);
  assert.equal(validateServerAddress(null), null);
});

test('sanitizeWorldPreset validates, clamps, and strips unsafe fields', () => {
  assert.equal(sanitizeWorldPreset(null), null);
  assert.equal(sanitizeWorldPreset({ name: '   ' }), null);

  const valid = sanitizeWorldPreset({
    name: '  Skyblock Co-op  ',
    version: '1.12.2',
    gamemode: 'creative',
    difficulty: 'hard',
    allowCheats: true,
    maxPlayers: 12,
    relayUrl: 'wss://relay.deev.is/',
    lastJoinCode: 'SKY_123-abc'
  });
  assert.deepEqual(valid, {
    name: 'Skyblock Co-op',
    version: '1.12.2',
    gamemode: 'creative',
    difficulty: 'hard',
    allowCheats: true,
    maxPlayers: 12,
    relayUrl: 'wss://relay.deev.is/',
    lastJoinCode: 'SKY_123-abc'
  });

  const clamped = sanitizeWorldPreset({
    name: 'A'.repeat(60),
    version: 'invalid',
    gamemode: 'spectator',
    difficulty: 'nightmare',
    allowCheats: 'yes',
    maxPlayers: 99,
    relayUrl: 'http://bad.example.com/',
    lastJoinCode: 'x!'
  });
  assert.equal(clamped.name.length, 40);
  assert.equal(clamped.version, '1.8.8');
  assert.equal(clamped.gamemode, 'survival');
  assert.equal(clamped.difficulty, 'normal');
  assert.equal(clamped.allowCheats, false);
  assert.equal(clamped.maxPlayers, 20);
  assert.equal(clamped.relayUrl, '');
  assert.equal(clamped.lastJoinCode, '');

  const lowPlayers = sanitizeWorldPreset({ name: 'Duo', maxPlayers: 1 });
  assert.equal(lowPlayers.maxPlayers, 2);
});

test('saveServer and removeServer manage saved servers with validation and caps', (t) => {
  const dir = makeTempDir(t);
  const profiles = createEaglerProfiles({ dir });

  const bad = profiles.saveServer({ name: 'Bad', address: 'http://not-ws.example.com' });
  assert.ok(bad.error);
  assert.equal(profiles.getState().servers.length, 0);

  const created = profiles.saveServer({
    name: 'ArchMC',
    address: 'wss://mc.arch.lol',
    version: '1.8.8',
    notes: 'Bedwars & Survival',
    favorite: true
  });
  assert.equal(created.ok, true);
  assert.equal(created.server.name, 'ArchMC');
  assert.equal(created.server.address, 'wss://mc.arch.lol/');
  assert.equal(created.server.favorite, true);
  assert.equal(created.state.servers.length, 1);

  // Update existing server by id
  const updated = profiles.saveServer({
    id: created.server.id,
    name: 'ArchMC Updated',
    address: 'wss://mc.arch.lol',
    favorite: false
  });
  assert.equal(updated.ok, true);
  assert.equal(updated.server.id, created.server.id);
  assert.equal(updated.server.addedAt, created.server.addedAt);
  assert.equal(updated.server.name, 'ArchMC Updated');
  assert.equal(updated.state.servers.length, 1);

  // Remove server
  const afterRemove = profiles.removeServer(created.server.id);
  assert.equal(afterRemove.servers.length, 0);

  // Cap at 40 servers
  for (let i = 0; i < 40; i++) {
    const res = profiles.saveServer({ name: `Server ${i}`, address: `wss://s${i}.example.com` });
    assert.equal(res.ok, true);
  }
  const overCap = profiles.saveServer({ name: 'Server 41', address: 'wss://s41.example.com' });
  assert.ok(overCap.error);
  assert.equal(profiles.getState().servers.length, 40);
});

test('saveWorld and removeWorld manage world presets with default world and caps', (t) => {
  const dir = makeTempDir(t);
  const profiles = createEaglerProfiles({ dir });

  assert.equal(profiles.getState().worlds.length, 1);
  assert.equal(profiles.getState().worlds[0].id, 'default-survival');

  const bad = profiles.saveWorld({ name: '' });
  assert.ok(bad.error);

  const created = profiles.saveWorld({
    name: 'Creative Build',
    version: '1.12.2',
    gamemode: 'creative',
    difficulty: 'peaceful',
    allowCheats: true,
    maxPlayers: 6,
    relayUrl: 'wss://relay.lax1dude.net/',
    lastJoinCode: 'BUILD01'
  });
  assert.equal(created.ok, true);
  assert.equal(created.state.worlds.length, 2);

  // Update existing world
  const updated = profiles.saveWorld({
    id: created.world.id,
    name: 'Creative Build v2',
    gamemode: 'adventure',
    maxPlayers: 10
  });
  assert.equal(updated.ok, true);
  assert.equal(updated.world.id, created.world.id);
  assert.equal(updated.world.name, 'Creative Build v2');
  assert.equal(updated.world.gamemode, 'adventure');
  assert.equal(updated.state.worlds.length, 2);

  // Remove world
  const afterRemove = profiles.removeWorld(created.world.id);
  assert.equal(afterRemove.worlds.length, 1);
  assert.equal(afterRemove.worlds[0].id, 'default-survival');

  // Cap at 20 worlds (1 default + 19 new)
  for (let i = 0; i < 19; i++) {
    const res = profiles.saveWorld({ name: `World ${i}` });
    assert.equal(res.ok, true);
  }
  const overCap = profiles.saveWorld({ name: 'World 20' });
  assert.ok(overCap.error);
  assert.equal(profiles.getState().worlds.length, 20);
});

test('persists state across reloads and recovers from corrupt JSON', (t) => {
  const dir = makeTempDir(t);
  const p1 = createEaglerProfiles({ dir });

  p1.setVersion('1.12.2');
  p1.setVersionUrl('1.12.2', 'https://mirror.example.com/1.12.2/');
  const srv = p1.saveServer({
    name: 'Home LAN',
    address: 'ws://192.168.1.50:8081',
    version: '1.12.2',
    notes: 'Local server',
    favorite: true
  });
  const world = p1.saveWorld({
    name: 'Weekend Realm',
    version: '1.12.2',
    gamemode: 'survival',
    difficulty: 'hard',
    allowCheats: false,
    maxPlayers: 10,
    relayUrl: 'wss://relay.deev.is/',
    lastJoinCode: 'WKND-42'
  });

  // Reload from same dir
  const p2 = createEaglerProfiles({ dir });
  const st = p2.getState();
  assert.equal(st.selectedVersion, '1.12.2');
  assert.equal(st.customUrls['1.12.2'], 'https://mirror.example.com/1.12.2/');
  assert.equal(st.activeVersionInfo.effectiveUrl, 'https://mirror.example.com/1.12.2/');
  assert.equal(st.servers.length, 1);
  assert.equal(st.servers[0].id, srv.server.id);
  assert.equal(st.servers[0].address, 'ws://192.168.1.50:8081/');
  assert.equal(st.worlds.length, 2);
  assert.equal(st.worlds[1].id, world.world.id);
  assert.equal(st.worlds[1].lastJoinCode, 'WKND-42');

  // Corrupt JSON falls back cleanly without throwing
  const logs = [];
  fs.writeFileSync(path.join(dir, 'profiles.json'), '{not-valid-json', 'utf8');
  const p3 = createEaglerProfiles({ dir, log: (m) => logs.push(m) });
  assert.equal(p3.getState().selectedVersion, '1.8.8');
  assert.equal(p3.getState().worlds.length, 1);
  assert.equal(logs.length, 1);
});
