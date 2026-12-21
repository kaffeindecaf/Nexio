'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const vm = require('node:vm');

const {
  getChunkPath,
  getStorageLayout,
  generateSkyBlockWorld,
  buildIndexedDbInstallScript,
  isEaglerGameHostUrl,
  isEaglerPlayUrl,
  buildPlayerProfileScript,
  buildRelayListScript,
  detectEaglerVersionFromUrl,
  SPAWN_X,
  SPAWN_Y,
  SPAWN_Z
} = require('../lib/eagler-skyblock');
const { sanitizeWorldPreset } = require('../lib/eagler-profiles');

/* Minimal NBT reader to independently verify our generated binary NBT files */
function readGzipNbt(gzBuf) {
  const buf = zlib.gunzipSync(gzBuf);
  let off = 0;
  const readU8 = () => buf.readUInt8(off++);
  const readI8 = () => buf.readInt8(off++);
  const readI16 = () => { const v = buf.readInt16BE(off); off += 2; return v; };
  const readU16 = () => { const v = buf.readUInt16BE(off); off += 2; return v; };
  const readI32 = () => { const v = buf.readInt32BE(off); off += 4; return v; };
  const readI64 = () => { const v = buf.readBigInt64BE(off); off += 8; return v; };
  const readF32 = () => { const v = buf.readFloatBE(off); off += 4; return v; };
  const readF64 = () => { const v = buf.readDoubleBE(off); off += 8; return v; };
  const readStr = () => { const len = readU16(); const s = buf.toString('utf8', off, off + len); off += len; return s; };

  function readPayload(type) {
    switch (type) {
      case 1: return readI8();
      case 2: return readI16();
      case 3: return readI32();
      case 4: return readI64();
      case 5: return readF32();
      case 6: return readF64();
      case 7: { const len = readI32(); const a = new Uint8Array(buf.subarray(off, off + len)); off += len; return a; }
      case 8: return readStr();
      case 9: {
        const elemType = readU8();
        const len = readI32();
        const list = [];
        for (let i = 0; i < len; i++) list.push(readPayload(elemType));
        return list;
      }
      case 10: {
        const obj = {};
        while (true) {
          const t = readU8();
          if (t === 0) break;
          const name = readStr();
          obj[name] = readPayload(t);
        }
        return obj;
      }
      case 11: {
        const len = readI32();
        const arr = new Int32Array(len);
        for (let i = 0; i < len; i++) arr[i] = readI32();
        return arr;
      }
      default: throw new Error(`Unknown NBT tag type ${type}`);
    }
  }

  const rootType = readU8();
  assert.equal(rootType, 10, 'Root tag must be TAG_Compound');
  readStr(); // root name
  const val = readPayload(10);
  assert.equal(off, buf.length, 'Should consume entire uncompressed NBT buffer');
  return val;
}

function getBlockAt(levelTag, lx, y, lz) {
  const sy = y >> 4;
  const ly = y & 15;
  const sec = levelTag.Sections.find(s => s.Y === sy);
  if (!sec) return 0;
  return sec.Blocks[(ly << 8) | (lz << 4) | lx];
}

test('getChunkPath matches EaglerChunkLoader hex coordinate encoding', () => {
  // 1900000 = 0x1CFDE0 -> low-nibble-first 6 hex chars: "0EDFC1"
  assert.equal(getChunkPath(0, 0), '0EDFC10EDFC1');
  // 1900003 = 0x1CFDE3 -> "3EDFC1"
  assert.equal(getChunkPath(3, 0), '3EDFC10EDFC1');
});

test('getStorageLayout returns exact Eaglercraft 1.8.8 and 1.12.2 IndexedDB layouts', () => {
  const l18 = getStorageLayout('1.8.8');
  assert.equal(l18.dbName, '_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_8_8_worlds');
  assert.equal(l18.worldsRoot, 'worlds');
  assert.equal(l18.chestTileId, 'Chest');

  const l112 = getStorageLayout('1.12.2');
  assert.equal(l112.dbName, '_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_12_2_');
  assert.equal(l112.worldsRoot, 'eaglercraft/worlds');
  assert.equal(l112.dataVersion, 1343);
  assert.equal(l112.chestTileId, 'minecraft:chest');
});

test('generateSkyBlockWorld creates a real Void world with floating islands and starter chests', () => {
  const bundle = generateSkyBlockWorld({
    worldName: 'My SkyBlock',
    version: '1.8.8',
    gamemode: 'survival',
    difficulty: 'normal',
    allowCheats: true,
    keepInventory: true
  });

  assert.equal(bundle.files.length, 3);
  assert.equal(bundle.files[0].path, 'worlds/My SkyBlock/level.dat');
  assert.equal(bundle.files[1].path, 'worlds/My SkyBlock/level0/0EDFC10EDFC1.dat');
  assert.equal(bundle.files[2].path, 'worlds/My SkyBlock/level0/3EDFC10EDFC1.dat');

  // Verify level.dat is a pure-void superflat world spawning on the island
  const levelDat = readGzipNbt(bundle.files[0].data).Data;
  assert.equal(levelDat.LevelName, 'My SkyBlock');
  assert.equal(levelDat.GameType, 2);
  assert.equal(levelDat.Player.playerGameType, 0);
  assert.equal(levelDat.version, 19133);
  assert.equal(levelDat.generatorName, 'flat');
  assert.equal(levelDat.generatorOptions, '3;minecraft:air;1;');
  assert.equal(levelDat.MapFeatures, 0);
  assert.equal(levelDat.initialized, 1);
  assert.equal(levelDat.SpawnX, SPAWN_X);
  assert.equal(levelDat.SpawnY, SPAWN_Y);
  assert.equal(levelDat.SpawnZ, SPAWN_Z);
  assert.equal(levelDat.GameRules.keepInventory, 'true');

  // Verify main floating island in chunk (0, 0)
  const mainChunk = readGzipNbt(bundle.files[1].data).Level;
  assert.equal(mainChunk.xPos, 0);
  assert.equal(mainChunk.zPos, 0);
  assert.equal(getBlockAt(mainChunk, 4, 64, 4), 7);  // Bedrock anchor
  assert.equal(getBlockAt(mainChunk, 4, 65, 4), 3);  // Dirt
  assert.equal(getBlockAt(mainChunk, 4, 66, 4), 2);  // Grass under spawn
  assert.equal(getBlockAt(mainChunk, 4, 67, 4), 0);  // Air at spawn feet
  assert.equal(getBlockAt(mainChunk, 3, 67, 6), 17); // Oak log
  assert.equal(getBlockAt(mainChunk, 3, 72, 6), 18); // Oak leaves
  assert.equal(getBlockAt(mainChunk, 6, 67, 3), 54); // Starter chest
  assert.equal(getBlockAt(mainChunk, 0, 64, 0), 0);  // Void outside island
  assert.equal(getBlockAt(mainChunk, 6, 66, 6), 0);  // L-shape cutout is void

  assert.equal(mainChunk.TileEntities.length, 1);
  const starterChest = mainChunk.TileEntities[0];
  assert.equal(starterChest.id, 'Chest');
  assert.equal(starterChest.x, 6);
  assert.equal(starterChest.y, 67);
  assert.equal(starterChest.z, 3);
  const itemIds = starterChest.Items.map(i => i.id);
  assert.ok(itemIds.includes('minecraft:ice'));
  assert.ok(itemIds.includes('minecraft:lava_bucket'));
  assert.ok(itemIds.includes('minecraft:sapling'));

  // Verify distant Sand Island in chunk (3, 0)
  const sandChunk = readGzipNbt(bundle.files[2].data).Level;
  assert.equal(sandChunk.xPos, 3);
  assert.equal(sandChunk.zPos, 0);
  assert.equal(getBlockAt(sandChunk, 3, 64, 3), 24); // Sandstone base
  assert.equal(getBlockAt(sandChunk, 3, 66, 3), 12); // Sand
  assert.equal(getBlockAt(sandChunk, 3, 67, 3), 81); // Cactus
  assert.equal(getBlockAt(sandChunk, 5, 67, 5), 54); // Bonus chest
  assert.equal(sandChunk.TileEntities[0].x, 53);
  assert.ok(sandChunk.TileEntities[0].Items.some(i => i.id === 'minecraft:obsidian' && i.Count === 10));
});

test('generateSkyBlockWorld supports 1.12.2 DataVersion and paths', () => {
  const bundle = generateSkyBlockWorld({ worldName: 'SkyBlock 1.12', version: '1.12.2' });
  assert.equal(bundle.files[0].path, 'eaglercraft/worlds/SkyBlock 1_12/level.dat');
  const levelDat = readGzipNbt(bundle.files[0].data).Data;
  assert.equal(levelDat.DataVersion, 1343);
  const mainChunkRoot = readGzipNbt(bundle.files[1].data);
  assert.equal(mainChunkRoot.DataVersion, 1343);
  assert.equal(mainChunkRoot.Level.TileEntities[0].id, 'minecraft:chest');
});

test('buildIndexedDbInstallScript emits syntactically valid JavaScript', () => {
  const bundle = generateSkyBlockWorld({ worldName: 'SkyBlock', version: '1.8.8' });
  const script = buildIndexedDbInstallScript(bundle, { overwrite: false });
  assert.doesNotThrow(() => new vm.Script(script));
  assert.ok(script.includes(bundle.dbName));
  assert.ok(script.includes('worlds_list.txt'));
});

test('isEaglerPlayUrl matches redirected locale /play/game routes, game-host iframe, and custom targets', () => {
  assert.equal(isEaglerGameHostUrl('https://support.eaglercraft.net/game-host'), true);
  assert.equal(isEaglerPlayUrl('https://support.eaglercraft.net/game-host'), true);
  assert.equal(isEaglerPlayUrl('https://eaglercraft.com/de/play/game?version=1.8.8-wasm'), true);
  assert.equal(isEaglerPlayUrl('https://eaglercraft.com/play?version=1.12.2-wasm'), true);
  assert.equal(isEaglerPlayUrl('https://eaglercraft.com/mc/1.8.8-wasm/'), true);
  assert.equal(isEaglerPlayUrl('file:///tmp/eagler.html', ['file:///tmp/eagler.html']), true);
  assert.equal(isEaglerPlayUrl('https://example.com/play/game', ['https://eaglercraft.com/mc/1.8.8-wasm/']), false);
  const profScript = buildPlayerProfileScript('Kaffein_123');
  assert.doesNotThrow(() => new vm.Script(profScript));
  assert.ok(profScript.includes('EaglercraftX 1.8 WebAssembly__eaglercraftX.p'));
});

test('detectEaglerVersionFromUrl and skyblock worldType sanitize cleanly', () => {
  assert.equal(detectEaglerVersionFromUrl('https://eaglercraft.com/de/play/game?version=1.12.2-wasm'), '1.12.2');
  assert.equal(detectEaglerVersionFromUrl('https://eaglercraft.com/mc/1.8.8-wasm/'), '1.8.8');
  assert.equal(detectEaglerVersionFromUrl('https://custom.local/client.html', '1.12.2'), '1.12.2');
  const preset = sanitizeWorldPreset({ name: 'SkyBlock', worldType: 'skyblock', version: '1.8.8' });
  assert.equal(preset.worldType, 'skyblock');
});

test('buildRelayListScript encodes primary relay + stock fallbacks into _eaglercraftX.r NBT', () => {
  const script = buildRelayListScript('wss://relay.lax1dude.net/');
  assert.doesNotThrow(() => new vm.Script(script));
  const store = {};
  const res = vm.runInNewContext(script, {
    localStorage: { setItem: (k, v) => { store[k] = v; } }
  });
  assert.equal(res.ok, true);
  assert.equal(res.relay, 'wss://relay.lax1dude.net/');
  assert.ok(store['_eaglercraftX.r']);
  assert.equal(store['EaglercraftX 1.8 WebAssembly__eaglercraftX.r'], store['_eaglercraftX.r']);
  const decoded = readGzipNbt(Buffer.from(store['_eaglercraftX.r'], 'base64'));
  assert.equal(decoded.relays[0].addr, 'wss://relay.lax1dude.net/');
  assert.equal(decoded.relays[0].primary, 1);
  assert.ok(decoded.relays.length >= 3);
  assert.equal(decoded.relays[1].primary, 0);
  assert.equal(buildRelayListScript('javascript:alert(1)'), '');
});

test('getStorageLayout maps 1.21+ to modern 1.12.2 layout and SkyBlock provides safe co-op spawns', () => {
  const l121 = getStorageLayout('1.21');
  assert.equal(l121.version, '1.12.2');
  assert.equal(l121.dataVersion, 1343);
  assert.equal(l121.chestTileId, 'minecraft:chest');

  const bundle = generateSkyBlockWorld({ worldName: 'Coop SkyBlock', version: '1.8.8', players: 4 });
  assert.equal(bundle.worldType, 'skyblock');
  assert.equal(bundle.maxPlayers, 4);
  assert.ok(bundle.coopSpawns.length >= 4);

  const mainChunk = readGzipNbt(bundle.files[1].data).Level;
  const seen = new Set();
  for (const sp of bundle.coopSpawns) {
    const key = `${sp.x},${sp.y},${sp.z}`;
    assert.ok(!seen.has(key), `duplicate coop spawn ${key}`);
    seen.add(key);
    assert.equal(getBlockAt(mainChunk, sp.x, sp.y - 1, sp.z), 2, `missing grass under ${key}`);
    assert.equal(getBlockAt(mainChunk, sp.x, sp.y, sp.z), 0, `blocked feet at ${key}`);
    assert.equal(getBlockAt(mainChunk, sp.x, sp.y + 1, sp.z), 0, `blocked head at ${key}`);
  }
});
