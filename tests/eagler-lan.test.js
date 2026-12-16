'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const {
  createEaglerLan,
  parseInvite,
  createInvite,
  sanitizePlayerName,
  validateClientUrl,
  validateRelayUrl,
  validateLanIp,
  broadcastAddresses,
  DEFAULT_CLIENT_URL,
  CLIENT_MIRRORS,
  DEFAULT_RELAYS
} = require('../lib/eagler-lan');

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexio-eagler-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('sanitizePlayerName trims, replaces invalid chars, caps at 16, and falls back', () => {
  assert.equal(sanitizePlayerName('  Steve_01  '), 'Steve_01');
  assert.equal(sanitizePlayerName('Alex!@# 2026'), 'Alex____2026');
  assert.equal(sanitizePlayerName('VeryLongMinecraftUsername123'), 'VeryLongMinecraf');
  assert.equal(sanitizePlayerName('   '), 'Player');
  assert.equal(sanitizePlayerName(''), 'Player');
  assert.equal(sanitizePlayerName(null), 'Player');
  assert.equal(sanitizePlayerName(42), 'Player');
});

test('validateClientUrl allows https and local html files and rejects unsafe URLs', () => {
  assert.equal(validateClientUrl(DEFAULT_CLIENT_URL), DEFAULT_CLIENT_URL);
  assert.equal(validateClientUrl('  https://eaglercraft.com/mc/1.8.8  '), 'https://eaglercraft.com/mc/1.8.8');
  assert.equal(validateClientUrl('file:///C:/Games/eagler.html'), 'file:///C:/Games/eagler.html');
  assert.equal(validateClientUrl('file:///home/user/client.HTM'), 'file:///home/user/client.HTM');

  assert.equal(validateClientUrl('http://eaglercraft.com/mc/1.8.8/'), null);
  assert.equal(validateClientUrl('javascript:alert(1)'), null);
  assert.equal(validateClientUrl('file:///C:/Windows/System32/cmd.exe'), null);
  assert.equal(validateClientUrl('https://example.com/\nfoo'), null);
  assert.equal(validateClientUrl('https://example.com/' + 'a'.repeat(2050)), null);
  assert.equal(validateClientUrl(''), null);
  assert.equal(validateClientUrl(null), null);
});

test('validateRelayUrl allows wss and local ws testing endpoints only', () => {
  assert.equal(validateRelayUrl(DEFAULT_RELAYS[0]), DEFAULT_RELAYS[0]);
  assert.equal(validateRelayUrl('ws://localhost:6699/relay'), 'ws://localhost:6699/relay');
  assert.equal(validateRelayUrl('ws://127.0.0.1:8080/'), 'ws://127.0.0.1:8080/');

  assert.equal(validateRelayUrl('ws://relay.example.com/'), null);
  assert.equal(validateRelayUrl('https://relay.deev.is/'), null);
  assert.equal(validateRelayUrl('wss://relay.deev.is/\r\n'), null);
  assert.equal(validateRelayUrl('wss://relay.deev.is/' + 'x'.repeat(520)), null);
  assert.equal(validateRelayUrl('not-a-url'), null);
});

test('broadcastAddresses computes directed IPv4 broadcasts across multiple adapters', () => {
  const mocked = {
    Loopback: [
      { address: '127.0.0.1', netmask: '255.0.0.0', family: 'IPv4', internal: true }
    ],
    Ethernet: [
      { address: '192.168.1.42', netmask: '255.255.255.0', family: 'IPv4', internal: false },
      { address: 'fe80::1', netmask: 'ffff:ffff:ffff:ffff::', family: 'IPv6', internal: false }
    ],
    WiFi: [
      { address: '10.20.5.17', netmask: '255.255.240.0', family: 'IPv4', internal: false }
    ],
    DuplicateAdapter: [
      { address: '192.168.1.99', netmask: '255.255.255.0', family: 'IPv4', internal: false }
    ]
  };
  const addrs = broadcastAddresses(mocked);
  assert.deepEqual(addrs, ['192.168.1.255', '10.20.15.255', '255.255.255.255']);
  assert.deepEqual(broadcastAddresses({}), ['255.255.255.255']);
});

test('createInvite and parseInvite handle NEXIO-MC1 invites, version round-trip, raw join codes, and invalid inputs', () => {
  const created = createInvite({
    worldName: 'Survival Base',
    joinCode: 'abc123',
    relayUrl: DEFAULT_RELAYS[1],
    hostName: 'Alex Player',
    version: '1.12.2'
  });
  assert.equal(created.ok, true);
  assert.ok(created.invite.startsWith('NEXIO-MC1:'));
  assert.equal(created.joinCode, 'abc123');
  assert.equal(created.relayUrl, DEFAULT_RELAYS[1]);
  assert.equal(created.worldName, 'Survival Base');
  assert.equal(created.version, '1.12.2');

  // Verify `ver` is stored in encoded payload
  const rawPayload = JSON.parse(
    Buffer.from(created.invite.slice('NEXIO-MC1:'.length), 'base64url').toString('utf8')
  );
  assert.equal(rawPayload.ver, '1.12.2');

  const parsed = parseInvite(created.invite);
  assert.deepEqual(parsed, {
    ok: true,
    worldName: 'Survival Base',
    joinCode: 'abc123',
    relayUrl: DEFAULT_RELAYS[1],
    hostName: 'Alex_Player',
    version: '1.12.2'
  });

  // Backwards compatibility: older invite without `ver` defaults version to ''
  const legacyInvite = 'NEXIO-MC1:' + Buffer.from(JSON.stringify({
    v: 1,
    w: 'Old World',
    c: 'old_99',
    r: DEFAULT_RELAYS[0],
    h: 'Steve'
  }), 'utf8').toString('base64url');
  const legacyParsed = parseInvite(legacyInvite);
  assert.deepEqual(legacyParsed, {
    ok: true,
    worldName: 'Old World',
    joinCode: 'old_99',
    relayUrl: DEFAULT_RELAYS[0],
    hostName: 'Steve',
    version: ''
  });

  const rawParsed = parseInvite('  xy-99_Z  ');
  assert.deepEqual(rawParsed, {
    ok: true,
    worldName: '',
    joinCode: 'xy-99_Z',
    relayUrl: DEFAULT_RELAYS[0],
    hostName: '',
    version: ''
  });

  assert.ok(createInvite({ joinCode: 'a' }).error);
  assert.ok(createInvite({ joinCode: 'bad code!' }).error);
  assert.ok(createInvite({ joinCode: 'valid123', relayUrl: 'ws://evil.invalid/' }).error);

  assert.ok(parseInvite('').error);
  assert.ok(parseInvite('NEXIO-MC1:!!!not-base64!!!').error);
  assert.ok(parseInvite('NEXIO-MC1:' + Buffer.from('{"v":2,"c":"abc","r":"wss://relay.deev.is/"}').toString('base64url')).error);
  assert.ok(parseInvite('NEXIO-MC1:' + Buffer.from('{"v":1,"c":"abc","r":"http://bad/"}').toString('base64url')).error);
  assert.ok(parseInvite('invalid code with spaces').error);
});

test('install, configure, persistence, setPresence, and uninstall lifecycle', t => {
  const dir = tempDir(t);
  const events = [];
  const lan = createEaglerLan({
    dir,
    disableSocket: true,
    onChange: s => events.push(s)
  });
  t.after(() => lan.close());

  assert.equal(lan.status().installed, false);
  assert.equal(lan.status().enabled, false);

  const installed = lan.install();
  assert.equal(installed.installed, true);
  assert.equal(installed.enabled, true);
  assert.equal(fs.existsSync(path.join(dir, 'config.json')), true);

  const configured = lan.configure({
    playerName: 'Builder 99!',
    clientUrl: 'file:///C:/eagler/1.8.8.html',
    localClientFile: 'C:\\eagler\\1.8.8.html',
    relayUrl: DEFAULT_RELAYS[2]
  });
  assert.equal(configured.playerName, 'Builder_99_');
  assert.equal(configured.clientUrl, 'file:///C:/eagler/1.8.8.html');
  assert.equal(configured.localClientFile, 'C:\\eagler\\1.8.8.html');
  assert.equal(configured.relayUrl, DEFAULT_RELAYS[2]);

  // Invalid config patch fields should be rejected without overwriting valid values.
  const rejected = lan.configure({
    clientUrl: 'javascript:alert(1)',
    relayUrl: 'ws://remote.invalid/'
  });
  assert.equal(rejected.clientUrl, 'file:///C:/eagler/1.8.8.html');
  assert.equal(rejected.relayUrl, DEFAULT_RELAYS[2]);

  // Reload from disk in a fresh instance.
  const reloaded = createEaglerLan({ dir, disableSocket: true });
  t.after(() => reloaded.close());
  assert.equal(reloaded.status().installed, true);
  assert.equal(reloaded.status().playerName, 'Builder_99_');
  assert.equal(reloaded.status().relayUrl, DEFAULT_RELAYS[2]);

  // Presence updates and invite generation.
  const hosting = lan.setPresence({
    status: 'hosting',
    worldName: 'Skyblock',
    joinCode: 'sky_42',
    version: '1.12.2'
  });
  assert.equal(hosting.presence.status, 'hosting');
  assert.equal(hosting.presence.worldName, 'Skyblock');
  assert.equal(hosting.presence.joinCode, 'sky_42');
  assert.equal(hosting.presence.relayUrl, DEFAULT_RELAYS[2]);
  assert.equal(hosting.presence.version, '1.12.2');
  assert.ok(hosting.invite.startsWith('NEXIO-MC1:'));
  const decoded = lan.parseInvite(hosting.invite);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.joinCode, 'sky_42');
  assert.equal(decoded.hostName, 'Builder_99_');
  assert.equal(decoded.version, '1.12.2');

  const online = lan.setPresence({ status: 'online' });
  assert.equal(online.presence.status, 'online');
  assert.equal(online.presence.joinCode, '');
  assert.equal(online.invite, '');

  const removed = lan.uninstall();
  assert.equal(removed.installed, false);
  assert.equal(removed.enabled, false);
  assert.equal(fs.existsSync(dir), false);
  assert.ok(events.length >= 4);
});

test('canUseLan() === false disables LAN discovery and refreshNetwork toggles it', async t => {
  const dir = tempDir(t);
  let allowLan = false;
  const lan = createEaglerLan({
    dir,
    port: 0,
    canUseLan: () => allowLan
  });
  t.after(() => lan.close());

  // LAN discovery is opt-in; explicitly leave No-Admin mode.
  lan.configure({ noAdminMode: false });
  lan.install();
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal(lan.status().installed, true);
  assert.equal(lan.status().enabled, true);
  assert.equal(lan.status().lanActive, false);

  allowLan = true;
  lan.refreshNetwork();
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(lan.status().lanActive, true);

  allowLan = false;
  lan.refreshNetwork();
  assert.equal(lan.status().lanActive, false);
  assert.deepEqual(lan.status().peers, []);
});

test('validateLanIp allows private RFC1918 and loopback IPv4 only', () => {
  assert.equal(validateLanIp('10.0.0.5'), '10.0.0.5');
  assert.equal(validateLanIp('  192.168.1.42  '), '192.168.1.42');
  assert.equal(validateLanIp('172.16.0.1'), '172.16.0.1');
  assert.equal(validateLanIp('172.31.255.254'), '172.31.255.254');
  assert.equal(validateLanIp('127.0.0.1'), '127.0.0.1');

  assert.equal(validateLanIp('8.8.8.8'), null);
  assert.equal(validateLanIp('1.1.1.1'), null);
  assert.equal(validateLanIp('172.15.0.1'), null);
  assert.equal(validateLanIp('172.32.0.1'), null);
  assert.equal(validateLanIp('169.254.169.254'), null);
  assert.equal(validateLanIp('0.0.0.0'), null);
  assert.equal(validateLanIp('255.255.255.255'), null);
  assert.equal(validateLanIp('192.168.1.999'), null);
  assert.equal(validateLanIp('not-an-ip'), null);
  assert.equal(validateLanIp('10.0.0.1\n'), null);
  assert.equal(validateLanIp(null), null);
});

test('directPeers add, remove, persist, deduplicate, and enforce cap of 16', t => {
  const dir = tempDir(t);
  const lan = createEaglerLan({ dir, disableSocket: true });
  t.after(() => lan.close());

  lan.install();
  assert.ok(lan.addDirectPeer('8.8.8.8').error);

  const added1 = lan.addDirectPeer('10.20.30.40');
  assert.equal(added1.ok, true);
  assert.deepEqual(added1.directPeers, ['10.20.30.40']);

  // Duplicate is ignored without error
  const dup = lan.addDirectPeer('10.20.30.40');
  assert.equal(dup.ok, true);
  assert.deepEqual(dup.directPeers, ['10.20.30.40']);

  // Fill up to 16 peers
  for (let i = 1; i <= 15; i++) {
    assert.equal(lan.addDirectPeer(`192.168.1.${i}`).ok, true);
  }
  assert.equal(lan.status().directPeers.length, 16);
  assert.ok(lan.addDirectPeer('192.168.1.99').error);

  // Persists across reload
  const reloaded = createEaglerLan({ dir, disableSocket: true });
  t.after(() => reloaded.close());
  assert.equal(reloaded.status().directPeers.length, 16);
  assert.ok(reloaded.status().directPeers.includes('10.20.30.40'));

  const removed = reloaded.removeDirectPeer('10.20.30.40');
  assert.equal(removed.ok, true);
  assert.equal(removed.directPeers.length, 15);
  assert.equal(removed.directPeers.includes('10.20.30.40'), false);
});

test('diagnose() repairs corrupt config, fails over relays, and emits warnings', async t => {
  const dir = tempDir(t);
  fs.writeFileSync(path.join(dir, 'config.json'), '{not valid json', 'utf8');

  const mockFetch = async url => {
    if (url.startsWith('https://eaglercraft.com')) {
      throw new Error('blocked by firewall');
    }
    if (url.startsWith('https://relay.deev.is')) {
      return { ok: false, status: 503 };
    }
    if (url.startsWith('https://relay.lax1dude.net')) {
      await new Promise(r => setTimeout(r, 25));
      return { ok: true, status: 200 };
    }
    if (url.startsWith('https://relay.shhnowisnottheti.me')) {
      return { ok: true, status: 200 };
    }
    return { ok: false, status: 404 };
  };

  const lan = createEaglerLan({
    dir,
    disableSocket: true,
    canUseLan: () => false,
    fetchFn: mockFetch
  });
  t.after(() => lan.close());

  lan.install();
  // Corrupt config again right before diagnose to verify repair
  fs.writeFileSync(path.join(dir, 'config.json'), '<<<corrupt>>>', 'utf8');

  const result = await lan.diagnose();
  assert.equal(fs.existsSync(path.join(dir, 'mods')), true);
  assert.equal(fs.existsSync(path.join(dir, 'client')), true);
  assert.equal(result.clientReachable, false);
  assert.equal(result.cachedOffline, false);
  assert.equal(result.relayUrl, DEFAULT_RELAYS[2]);
  assert.equal(result.relayHealth.length, DEFAULT_RELAYS.length);
  assert.equal(Array.isArray(result.clientMirrors), true);
  assert.equal(result.clientMirrors.length, CLIENT_MIRRORS.length);

  const codes = new Set(result.warnings.map(w => w.code));
  assert.ok(codes.has('config_repaired'));
  assert.ok(codes.has('relay_failover'));
  assert.ok(codes.has('client_unreachable'));
  assert.ok(codes.has('no_admin_mode'));

  // Leaving No-Admin mode while a proxy/VPN is active pauses LAN discovery.
  const paused = lan.configure({ noAdminMode: false });
  assert.ok(paused.warnings.some(w => w.code === 'lan_paused_proxy'));
});

test('downloadClient() saves valid HTML atomically and rejects invalid/non-HTML payloads', async t => {
  const dir = tempDir(t);
  const validHtml = '<!DOCTYPE html><html><head><title>Eaglercraft 1.8.8</title></head><body>ok</body></html>';

  const mockFetch = async url => {
    if (url === 'https://eaglercraft.com/mc/1.8.8/') {
      return {
        ok: true,
        status: 200,
        headers: new Map(),
        arrayBuffer: async () => Buffer.from(validHtml, 'utf8')
      };
    }
    if (url === 'https://example.com/not-html.json') {
      return {
        ok: true,
        status: 200,
        headers: new Map(),
        arrayBuffer: async () => Buffer.from('{"error":"not html"}', 'utf8')
      };
    }
    return { ok: false, status: 404, headers: new Map(), arrayBuffer: async () => Buffer.alloc(0) };
  };

  const lan = createEaglerLan({ dir, disableSocket: true, fetchFn: mockFetch });
  t.after(() => lan.close());
  lan.install();

  // Rejects non-https URLs
  assert.ok((await lan.downloadClient('http://eaglercraft.com/mc/1.8.8/')).error);
  assert.ok((await lan.downloadClient('file:///tmp/client.html')).error);

  // Rejects non-HTML payload
  assert.ok((await lan.downloadClient('https://example.com/not-html.json')).error);

  // Rejects HTTP 404
  assert.ok((await lan.downloadClient('https://example.com/missing.html')).error);

  // Succeeds with valid HTML
  const dl = await lan.downloadClient('https://eaglercraft.com/mc/1.8.8/');
  assert.equal(dl.ok, true);
  assert.ok(dl.fileUrl.startsWith('file://'));
  assert.equal(dl.size, Buffer.byteLength(validHtml, 'utf8'));
  assert.equal(lan.status().localClientFile, dl.fileUrl);
  assert.equal(lan.status().cachedOffline, true);
  assert.equal(fs.existsSync(path.join(dir, 'client', 'eaglercraft-1.8.8.html')), true);
});

test('noAdminMode skips UDP socket binding, persists, and emits info notice', async t => {
  const dir = tempDir(t);
  const lan = createEaglerLan({
    dir,
    port: 0,
    canUseLan: () => true
  });
  t.after(() => lan.close());

  // Enable noAdminMode before installing so no UDP socket is ever bound
  lan.configure({ noAdminMode: true });
  const installed = lan.install();
  await new Promise(resolve => setTimeout(resolve, 50));

  assert.equal(installed.noAdminMode, true);
  assert.equal(lan.status().lanActive, false);

  const notice = lan.status().warnings.find(w => w.code === 'no_admin_mode');
  assert.deepEqual(notice, {
    level: 'info',
    code: 'no_admin_mode',
    message: 'No-Admin School Mode active — using Port 443 Relays & Room Codes (no firewall prompt or admin needed).'
  });

  // Persists across reload and still skips UDP socket
  const reloaded = createEaglerLan({ dir, port: 0, canUseLan: () => true });
  t.after(() => reloaded.close());
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(reloaded.status().noAdminMode, true);
  assert.equal(reloaded.status().lanActive, false);
  assert.ok(reloaded.status().warnings.some(w => w.code === 'no_admin_mode'));

  // Turning noAdminMode off allows LAN discovery to start
  reloaded.configure({ noAdminMode: false });
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(reloaded.status().noAdminMode, false);
  assert.equal(reloaded.status().lanActive, true);
  assert.equal(reloaded.status().warnings.some(w => w.code === 'no_admin_mode'), false);
});

test('No-Admin mode is the default and legacy configs migrate without enabling LAN discovery', t => {
  const dir = tempDir(t);
  const fresh = createEaglerLan({ dir, port: 0, disableSocket: true });
  t.after(() => fresh.close());
  assert.equal(fresh.status().noAdminMode, true);
  assert.equal(fresh.install().noAdminMode, true);
  assert.equal(fresh.status().lanActive, false);

  // A legacy config saved noAdminMode:false before LAN discovery became opt-in.
  const legacyDir = tempDir(t);
  fs.writeFileSync(path.join(legacyDir, 'config.json'), JSON.stringify({
    installed: true,
    enabled: true,
    noAdminMode: false,
    playerName: 'Player',
    relayUrl: DEFAULT_RELAYS[0],
    directPeers: []
  }), 'utf8');
  const legacy = createEaglerLan({ dir: legacyDir, port: 0, disableSocket: true });
  t.after(() => legacy.close());
  assert.equal(legacy.status().noAdminMode, true);
  assert.equal(legacy.status().lanActive, false);
  assert.equal(legacy.status().installed, true);

  // Explicit opt-in persists across reloads.
  legacy.configure({ noAdminMode: false });
  assert.equal(legacy.status().noAdminMode, false);
  const persisted = createEaglerLan({ dir: legacyDir, port: 0, disableSocket: true });
  t.after(() => persisted.close());
  assert.equal(persisted.status().noAdminMode, false);
});

test('setPresence hosting preserves mods and worldType in status().invite and clears on stop', t => {
  const dir = tempDir(t);
  const lan = createEaglerLan({ dir, port: 0, disableSocket: true });
  t.after(() => lan.close());

  lan.install();
  const st = lan.setPresence({
    status: 'hosting',
    worldName: 'SkyBlock Co-op',
    joinCode: 'abc12',
    relayUrl: 'wss://relay.lax1dude.net/',
    version: '1.8.8',
    worldType: 'skyblock',
    mods: [{ id: 'skyblock-pack', n: 'SkyBlock Co-op Pack' }]
  });
  assert.ok(st.invite.startsWith('NEXIO-MC1:'));
  const parsed = parseInvite(st.invite);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.joinCode, 'abc12');
  assert.equal(parsed.relayUrl, 'wss://relay.lax1dude.net/');
  assert.equal(parsed.worldType, 'skyblock');
  assert.deepEqual(parsed.mods, [{ id: 'skyblock-pack', n: 'SkyBlock Co-op Pack' }]);

  const stopped = lan.setPresence({ status: 'online' });
  assert.equal(stopped.invite, '');
  assert.equal(stopped.presence.worldType, '');
  assert.deepEqual(stopped.presence.mods, []);
});
