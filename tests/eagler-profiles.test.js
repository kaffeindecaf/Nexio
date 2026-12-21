'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { test } = require('node:test');

const {
  createEaglerProfiles,
  EAGLER_VERSIONS,
  DEFAULT_VERSION,
  normalizeVersionId,
  getMultiplayerCapabilities,
  resolveCompatibleProfile,
  validateServerAddress,
  sanitizeWorldPreset,
  buildWorldCommands
} = require('../lib/eagler-profiles');

function makeTempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexio-eagler-profiles-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('exposes expected EAGLER_VERSIONS catalog', () => {
  assert.equal(DEFAULT_VERSION, '1.12.2');
  assert.deepEqual(Object.keys(EAGLER_VERSIONS), ['1.12.2', '1.8.8', '1.21', '1.5.2', 'custom']);
  assert.equal(EAGLER_VERSIONS['1.12.2'].shortLabel, '1.12.2');
  assert.equal(EAGLER_VERSIONS['1.12.2'].badge, 'Newest Stable');
  assert.equal(EAGLER_VERSIONS['1.12.2'].defaultUrl, 'https://eaglercraft.com/play/game?version=1.12.2-wasm&launch=1');
  assert.equal(EAGLER_VERSIONS['1.12.2'].supportsLan, true);
  assert.equal(EAGLER_VERSIONS['1.12.2'].supportsMultiplayer, true);
  assert.equal(EAGLER_VERSIONS['1.12.2'].supportsRelay, true);
  assert.equal(EAGLER_VERSIONS['1.12.2'].supportsSharedWorld, true);
  assert.equal(EAGLER_VERSIONS['1.12.2'].supportsMods, true);
  assert.equal(EAGLER_VERSIONS['1.12.2'].supportsModApi, true);
  assert.equal(EAGLER_VERSIONS['1.12.2'].modSupport, 'full');
  assert.equal(EAGLER_VERSIONS['1.12.2'].relayKey, 'EaglercraftX 1.12 WebAssembly__eaglercraftX.r');
  assert.equal(EAGLER_VERSIONS['1.8.8'].badge, 'Best LAN / PvP');
  assert.equal(EAGLER_VERSIONS['1.8.8'].mirrors.length, 4);
  assert.equal(EAGLER_VERSIONS['1.8.8'].supportsMultiplayer, true);
  assert.equal(EAGLER_VERSIONS['1.8.8'].supportsModApi, true);
  assert.equal(EAGLER_VERSIONS['1.8.8'].relayKey, 'EaglercraftX 1.8 WebAssembly__eaglercraftX.r');
  assert.equal(EAGLER_VERSIONS['1.21'].badge, 'Experimental');
  assert.equal(EAGLER_VERSIONS['1.21'].defaultUrl, 'https://eaglercraft.dev/');
  assert.equal(EAGLER_VERSIONS['1.21'].supportsLan, true);
  assert.equal(EAGLER_VERSIONS['1.21'].supportsMultiplayer, true);
  assert.equal(EAGLER_VERSIONS['1.21'].supportsRelay, true);
  assert.equal(EAGLER_VERSIONS['1.21'].supportsSharedWorld, true);
  assert.equal(EAGLER_VERSIONS['1.21'].supportsMods, true);
  assert.equal(EAGLER_VERSIONS['1.21'].supportsModApi, false);
  assert.equal(EAGLER_VERSIONS['1.21'].modSupport, 'overlay');
  assert.equal(EAGLER_VERSIONS['1.5.2'].badge, 'Low-RAM');
  assert.equal(EAGLER_VERSIONS['1.5.2'].supportsMultiplayer, true);
  assert.equal(EAGLER_VERSIONS['1.5.2'].supportsMods, false);
  assert.equal(EAGLER_VERSIONS['1.5.2'].supportsModApi, false);
  assert.equal(EAGLER_VERSIONS['custom'].badge, 'Any / Local');
  assert.equal(EAGLER_VERSIONS['custom'].defaultUrl, '');
  assert.equal(EAGLER_VERSIONS['custom'].supportsMods, true);
  assert.equal(EAGLER_VERSIONS['custom'].supportsModApi, true);
});

test('normalizeVersionId maps aliases and rejects invalid or prototype values', () => {
  assert.equal(normalizeVersionId('1.12'), '1.12.2');
  assert.equal(normalizeVersionId('1.12.2-wasm'), '1.12.2');
  assert.equal(normalizeVersionId(' 1.12.1 '), '1.12.2');
  assert.equal(normalizeVersionId('1.8'), '1.8.8');
  assert.equal(normalizeVersionId('1.8.8-wasm-gc'), '1.8.8');
  assert.equal(normalizeVersionId('1.21'), '1.21');
  assert.equal(normalizeVersionId('1.21.1'), '1.21');
  assert.equal(normalizeVersionId('1.21.4-wasm'), '1.21');
  assert.equal(normalizeVersionId('1.5'), '1.5.2');
  assert.equal(normalizeVersionId('LOCAL'), 'custom');
  assert.equal(normalizeVersionId('1.20.4'), null);
  assert.equal(normalizeVersionId('constructor'), null);
  assert.equal(normalizeVersionId('__proto__'), null);
  assert.equal(normalizeVersionId('1.12\x00'), '1.12.2');
  assert.equal(normalizeVersionId(''), null);
  assert.equal(normalizeVersionId(null, '1.8.8'), '1.8.8');
});

test('getMultiplayerCapabilities reports honest capabilities and storage/relay keys', () => {
  const c112 = getMultiplayerCapabilities('1.12');
  assert.equal(c112.version, '1.12.2');
  assert.equal(c112.isKnown, true);
  assert.equal(c112.supportsLan, true);
  assert.equal(c112.supportsMultiplayer, true);
  assert.equal(c112.supportsRelay, true);
  assert.equal(c112.supportsSharedWorld, true);
  assert.equal(c112.supportsMods, true);
  assert.equal(c112.supportsModApi, true);
  assert.equal(c112.modSupport, 'full');
  assert.ok(c112.profileKeys.includes('_eaglercraftX.p'));
  assert.ok(c112.profileKeys.includes('EaglercraftX 1.12 WebAssembly__eaglercraftX.p'));
  assert.ok(c112.relayKeys.includes('_eaglercraftX.r'));
  assert.ok(c112.relayKeys.includes('EaglercraftX 1.12 WebAssembly__eaglercraftX.r'));
  assert.equal(c112.urlVersionToken, '1.12.2-wasm');

  const c18 = getMultiplayerCapabilities('1.8.8');
  assert.equal(c18.version, '1.8.8');
  assert.ok(c18.relayKeys.includes('EaglercraftX 1.8 WebAssembly__eaglercraftX.r'));

  const c121 = getMultiplayerCapabilities('1.21.4');
  assert.equal(c121.version, '1.21');
  assert.equal(c121.isKnown, true);
  assert.equal(c121.supportsMultiplayer, true);
  assert.equal(c121.supportsSharedWorld, true);
  assert.equal(c121.supportsMods, true);
  assert.equal(c121.supportsModApi, false);
  assert.equal(c121.modSupport, 'overlay');
  assert.ok(c121.relayKeys.includes('_eaglercraftX.r'));
  assert.ok(c121.relayKeys.includes('EaglercraftX 1.21 WebAssembly__eaglercraftX.r'));

  const cUnknown = getMultiplayerCapabilities('9.9.9');
  assert.equal(cUnknown.isKnown, false);
  assert.equal(cUnknown.version, '1.12.2');
});

test('resolveCompatibleProfile detects matches, version switches, and custom URLs', () => {
  const match = resolveCompatibleProfile('1.12', { localVersion: '1.12.2' });
  assert.equal(match.ok, true);
  assert.equal(match.compatible, true);
  assert.equal(match.needsSwitch, false);
  assert.equal(match.profileId, '1.12.2');
  assert.equal(match.capabilities.supportsMultiplayer, true);

  const switchTo121 = resolveCompatibleProfile('1.21.4', {
    localVersion: '1.8.8',
    customUrls: { '1.21': 'https://mirror.example.com/1.21/' }
  });
  assert.equal(switchTo121.ok, true);
  assert.equal(switchTo121.compatible, false);
  assert.equal(switchTo121.needsSwitch, true);
  assert.equal(switchTo121.profileId, '1.21');
  assert.equal(switchTo121.profile.effectiveUrl, 'https://mirror.example.com/1.21/');
  assert.equal(switchTo121.capabilities.effectiveUrl, 'https://mirror.example.com/1.21/');
  assert.match(switchTo121.reason, /1\.21/);

  const bad = resolveCompatibleProfile('1.20.4', { localVersion: '1.8.8' });
  assert.equal(bad.ok, false);
  assert.equal(bad.compatible, false);
  assert.equal(bad.profileId, null);
  assert.match(bad.reason, /1\.20\.4/);
});

test('switches versions and ignores invalid or prototype version IDs', (t) => {
  const dir = makeTempDir(t);
  const profiles = createEaglerProfiles({ dir });

  assert.equal(profiles.getState().selectedVersion, '1.12.2');
  assert.equal(profiles.getState().activeVersionInfo.id, '1.12.2');

  let st = profiles.setVersion('1.8.8');
  assert.equal(st.selectedVersion, '1.8.8');
  assert.equal(st.activeVersionInfo.defaultUrl, 'https://eaglercraft.com/play/game?version=1.8.8-wasm&launch=1');

  st = profiles.setVersion('1.21');
  assert.equal(st.selectedVersion, '1.21');
  assert.equal(st.activeVersionInfo.defaultUrl, 'https://eaglercraft.dev/');
  assert.equal(st.activeVersionInfo.supportsMods, true);
  assert.equal(st.activeVersionInfo.supportsModApi, false);
  assert.equal(st.capabilities.modSupport, 'overlay');

  st = profiles.setVersion('1.12');
  assert.equal(st.selectedVersion, '1.12.2');
  assert.equal(st.capabilities.supportsModApi, true);

  st = profiles.setVersion('custom');
  assert.equal(st.selectedVersion, 'custom');
  assert.equal(st.activeVersionInfo.defaultUrl, '');

  st = profiles.setVersion('1.5.2');
  assert.equal(st.selectedVersion, '1.5.2');
  assert.equal(st.activeVersionInfo.supportsMods, false);

  st = profiles.setVersion('1.20.4');
  assert.equal(st.selectedVersion, '1.5.2');

  st = profiles.setVersion('constructor');
  assert.equal(st.selectedVersion, '1.5.2');

  st = profiles.setVersion('1.12.2');
  assert.equal(st.selectedVersion, '1.12.2');
});

test('setVersionUrl validates https and file html URLs and clears overrides', (t) => {
  const dir = makeTempDir(t);
  const profiles = createEaglerProfiles({ dir });

  let st = profiles.setVersionUrl('1.12.2', 'https://eaglercraft.q13x.com/');
  assert.equal(st.customUrls['1.12.2'], 'https://eaglercraft.q13x.com/');
  assert.equal(st.activeVersionInfo.effectiveUrl, 'https://eaglercraft.q13x.com/');

  st = profiles.setVersionUrl('custom', 'file:///home/user/eagler-custom.html');
  assert.equal(st.customUrls['custom'], 'file:///home/user/eagler-custom.html');

  // Invalid URLs should be ignored without altering existing override
  st = profiles.setVersionUrl('1.12.2', 'javascript:alert(1)');
  assert.equal(st.customUrls['1.12.2'], 'https://eaglercraft.q13x.com/');

  st = profiles.setVersionUrl('1.12.2', 'http://insecure.example.com/');
  assert.equal(st.customUrls['1.12.2'], 'https://eaglercraft.q13x.com/');

  st = profiles.setVersionUrl('1.12.2', 'file:///etc/passwd');
  assert.equal(st.customUrls['1.12.2'], 'https://eaglercraft.q13x.com/');

  st = profiles.setVersionUrl('1.12.2', 'https://evil.com/\x00test');
  assert.equal(st.customUrls['1.12.2'], 'https://eaglercraft.q13x.com/');

  // Invalid versionId ignored
  st = profiles.setVersionUrl('9.9.9', 'https://example.com/');
  assert.equal(st.customUrls['9.9.9'], undefined);

  // Empty string clears override
  st = profiles.setVersionUrl('1.12.2', '');
  assert.equal(st.customUrls['1.12.2'], undefined);
  assert.equal(st.activeVersionInfo.effectiveUrl, 'https://eaglercraft.com/play/game?version=1.12.2-wasm&launch=1');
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
    version: '1.21',
    gamemode: 'spectator',
    difficulty: 'hard',
    renderDistance: 12,
    maxPlayers: 12,
    pvp: false,
    allowCheats: true,
    keepInventory: true,
    worldType: 'amplified',
    seed: '  -847291034  ',
    motd: '  Welcome to Skyblock!\x00  ',
    mods: ['optifine_hd', 'minimap-1', 'optifine_hd', 'bad mod!', 'a'.repeat(60)],
    relayUrl: 'ws://192.168.1.50:8081',
    lastJoinCode: 'SKY_123-abc'
  });
  assert.deepEqual(valid, {
    name: 'Skyblock Co-op',
    version: '1.21',
    gamemode: 'spectator',
    difficulty: 'hard',
    renderDistance: 12,
    maxPlayers: 12,
    pvp: false,
    allowCheats: true,
    keepInventory: true,
    worldType: 'amplified',
    seed: '-847291034',
    motd: 'Welcome to Skyblock!',
    mods: ['optifine_hd', 'minimap-1'],
    relayUrl: 'ws://192.168.1.50:8081/',
    lastJoinCode: 'SKY_123-abc'
  });

  const clamped = sanitizeWorldPreset({
    name: 'A'.repeat(60),
    version: 'invalid',
    gamemode: 'godmode',
    difficulty: 'nightmare',
    renderDistance: 99,
    maxPlayers: 99,
    pvp: 'no',
    allowCheats: 'yes',
    keepInventory: 1,
    worldType: 'void',
    seed: 'S'.repeat(100),
    motd: 'M'.repeat(120),
    mods: Array.from({ length: 30 }, (_, i) => `mod_${i}`),
    relayUrl: 'http://bad.example.com/',
    lastJoinCode: 'x!'
  });
  assert.equal(clamped.name.length, 40);
  assert.equal(clamped.version, '1.12.2');
  assert.equal(clamped.gamemode, 'survival');
  assert.equal(clamped.difficulty, 'normal');
  assert.equal(clamped.renderDistance, 16);
  assert.equal(clamped.maxPlayers, 20);
  assert.equal(clamped.pvp, true);
  assert.equal(clamped.allowCheats, false);
  assert.equal(clamped.keepInventory, false);
  assert.equal(clamped.worldType, 'default');
  assert.equal(clamped.seed.length, 64);
  assert.equal(clamped.motd.length, 80);
  assert.equal(clamped.mods.length, 20);
  assert.equal(clamped.relayUrl, '');
  assert.equal(clamped.lastJoinCode, '');

  const lowBounds = sanitizeWorldPreset({ name: 'Duo', maxPlayers: 1, renderDistance: 0 });
  assert.equal(lowBounds.maxPlayers, 2);
  assert.equal(lowBounds.renderDistance, 2);
});

test('buildWorldCommands generates Minecraft commands for hosting presets', () => {
  assert.deepEqual(buildWorldCommands(null), []);
  assert.deepEqual(
    buildWorldCommands({ difficulty: 'normal', gamemode: 'survival', keepInventory: false }),
    ['/difficulty normal', '/defaultgamemode survival']
  );
  assert.deepEqual(
    buildWorldCommands({ difficulty: 'hard', gamemode: 'creative', keepInventory: true }),
    ['/difficulty hard', '/defaultgamemode creative', '/gamerule keepInventory true']
  );
  assert.deepEqual(
    buildWorldCommands({ difficulty: 'invalid', gamemode: 'invalid', keepInventory: true }),
    ['/difficulty normal', '/defaultgamemode survival', '/gamerule keepInventory true']
  );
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
  assert.equal(p3.getState().selectedVersion, '1.12.2');
  assert.equal(p3.getState().worlds.length, 1);
  assert.equal(logs.length, 1);
});
