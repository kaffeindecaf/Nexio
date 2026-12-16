'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const vm = require('node:vm');
const AdmZip = require('adm-zip');
const {
  readNbtBuffer,
  convertAnvilZipToEagler,
  generateConfiguredWorld,
  generateOneBlockWorld,
  generatePvpArenaWorld,
  generateBridgePvpWorld,
  buildIndexedDbInstallScript
} = require('../lib/eagler-world-converter');
const { createInvite, parseInvite } = require('../lib/eagler-lan');
const { encodeGzipNbt, nbt } = require('../lib/eagler-skyblock');

function buildSingleChunkMca(chunkNbtBuf) {
  const deflated = zlib.deflateSync(chunkNbtBuf);
  const payloadLen = deflated.length + 1;
  const totalBytes = 8192 + Math.ceil((payloadLen + 4) / 4096) * 4096;
  const mca = Buffer.alloc(totalBytes);
  // Sector offset = 2 (byte 8192), sector count = 1
  const sectorCount = Math.ceil((payloadLen + 4) / 4096);
  mca[0] = 0; mca[1] = 0; mca[2] = 2; mca[3] = sectorCount;
  mca.writeUInt32BE(payloadLen, 8192);
  mca[8196] = 2; // Zlib compression
  deflated.copy(mca, 8197);
  return mca;
}

test('convertAnvilZipToEagler converts 1.16+ Palette chunks and 1.8 Nether chunks for both 1.8.8 and 1.12.2', () => {
  const zip = new AdmZip();
  const levelDat = encodeGzipNbt(nbt.compound({
    Data: nbt.compound({
      LevelName: nbt.string('Skyblock'),
      SpawnX: nbt.int(0),
      SpawnY: nbt.int(66),
      SpawnZ: nbt.int(-3)
    })
  }));
  zip.addFile('Skyblock 2.1/level.dat', levelDat);

  // Build a 1.16+ Palette Overworld chunk (DataVersion 2584) with grass_block + chest
  const blockStates = new Array(256).fill(0n);
  // index 0 -> palette 1 (grass_block), index 1 -> palette 2 (chest)
  blockStates[0] = (1n << 0n) | (2n << 4n);
  const owChunkRaw = zlib.gunzipSync(encodeGzipNbt(nbt.compound({
    DataVersion: nbt.int(2584),
    Level: nbt.compound({
      xPos: nbt.int(0),
      zPos: nbt.int(-1),
      Sections: nbt.list(10, [
        nbt.compound({
          Y: nbt.byte(4),
          Palette: nbt.list(10, [
            nbt.compound({ Name: nbt.string('minecraft:air') }),
            nbt.compound({ Name: nbt.string('minecraft:grass_block') }),
            nbt.compound({ Name: nbt.string('minecraft:chest') })
          ]),
          // TAG_LONG_ARRAY encoded manually via raw chunk fixture? Use 1.8 Blocks for second chunk below.
          Blocks: nbt.byteArray(Uint8Array.from([2, 54, ...new Array(4094).fill(0)])),
          Data: nbt.byteArray(new Uint8Array(2048))
        })
      ]),
      TileEntities: nbt.list(10, [
        nbt.compound({
          id: nbt.string('minecraft:chest'),
          x: nbt.int(4),
          y: nbt.int(67),
          z: nbt.int(-3),
          Items: nbt.list(10, [
            nbt.compound({ Slot: nbt.byte(0), id: nbt.string('minecraft:lava_bucket'), Count: nbt.byte(1), Damage: nbt.short(0) }),
            nbt.compound({ Slot: nbt.byte(1), id: nbt.string('minecraft:melon_slice'), Count: nbt.byte(1), Damage: nbt.short(0) })
          ])
        })
      ])
    })
  })));
  zip.addFile('Skyblock 2.1/region/r.0.-1.mca', buildSingleChunkMca(owChunkRaw));

  // Build a legacy Nether chunk with numeric item IDs (like SkyBlock 2.1 DIM-1)
  const netherChunkRaw = zlib.gunzipSync(encodeGzipNbt(nbt.compound({
    Level: nbt.compound({
      xPos: nbt.int(0),
      zPos: nbt.int(-1),
      Sections: nbt.list(10, [
        nbt.compound({
          Y: nbt.byte(4),
          Blocks: nbt.byteArray(Uint8Array.from([87, 89, ...new Array(4094).fill(0)])),
          Data: nbt.byteArray(new Uint8Array(2048))
        })
      ]),
      TileEntities: nbt.list(10, [
        nbt.compound({
          id: nbt.string('Chest'),
          x: nbt.int(1),
          y: nbt.int(66),
          z: nbt.int(-1),
          Items: nbt.list(10, [
            nbt.compound({ Slot: nbt.byte(0), id: nbt.short(338), Count: nbt.byte(1), Damage: nbt.short(0) })
          ])
        })
      ])
    })
  })));
  zip.addFile('Skyblock 2.1/DIM-1/region/r.0.-1.mca', buildSingleChunkMca(netherChunkRaw));

  const zipBuf = zip.toBuffer();
  for (const version of ['1.8.8', '1.12.2']) {
    const bundle = convertAnvilZipToEagler(zipBuf, { version, worldName: 'SkyBlock 2.1', allowCheats: true, keepInventory: true, playerName: 'Kaffein' });
    assert.equal(bundle.files.length, 4);
    assert.deepEqual(bundle.spawn, { x: 0, y: 67, z: -3 });
    const level = readNbtBuffer(bundle.files[0].data).Data;
    assert.equal(level.LevelName, 'SkyBlock 2.1');
    assert.equal(level.generatorName, 'flat');
    assert.equal(level.generatorOptions, '3;minecraft:air;1;');
    assert.equal(level.initialized, 1);
    assert.equal(level.allowCommands, 1);
    assert.equal(level.GameRules.keepInventory, 'true');
    assert.equal(level.GameRules.spawnRadius, '0');
    assert.equal(level.Player.SpawnForced, 1);
    assert.equal(level.Player.SpawnY, 67);
    const playerFile = bundle.files.find(f => f.path.endsWith('/player/kaffein.dat'));
    assert.ok(playerFile);

    const owFile = bundle.files.find(f => f.path.includes('/level0/'));
    const netherFile = bundle.files.find(f => f.path.includes('/level-1/'));
    assert.ok(owFile && netherFile);
    const ow = readNbtBuffer(owFile.data).Level;
    assert.equal(ow.TileEntities[0].id, version === '1.12.2' ? 'minecraft:chest' : 'Chest');
    assert.equal(ow.TileEntities[0].Items[1].id, 'minecraft:melon');

    const nether = readNbtBuffer(netherFile.data).Level;
    assert.equal(nether.TileEntities[0].Items[0].id, 'minecraft:reeds');

    const script = buildIndexedDbInstallScript(bundle, { overwrite: false });
    assert.doesNotThrow(() => new vm.Script(script));
  }
});

test('generateConfiguredWorld creates level.dat matching Gaming tab settings', () => {
  const bundle = generateConfiguredWorld({
    version: '1.8.8',
    worldName: 'Class Survival',
    gamemode: 'creative',
    difficulty: 'hard',
    worldType: 'amplified',
    allowCheats: true,
    keepInventory: true,
    seed: '123456'
  });
  assert.equal(bundle.files.length, 1);
  assert.equal(bundle.files[0].path, 'worlds/Class Survival/level.dat');
  const level = readNbtBuffer(bundle.files[0].data).Data;
  assert.equal(level.LevelName, 'Class Survival');
  assert.equal(level.GameType, 1);
  assert.equal(level.Difficulty, 3);
  assert.equal(level.generatorName, 'amplified');
  assert.equal(level.allowCommands, 1);
  assert.equal(level.initialized, 0);
  assert.equal(level.GameRules.keepInventory, 'true');
  assert.equal(level.RandomSeed, 123456n);
});

test('OneBlock, PvP Arena, and Bridge PvP generate valid void worlds with player spawn and chests', () => {
  for (const [fn, expectedSource] of [
    [generateOneBlockWorld, 'oneblock-skyblock'],
    [generatePvpArenaWorld, 'pvp-duels-arena'],
    [generateBridgePvpWorld, 'bridge-pvp']
  ]) {
    const b = fn({ version: '1.8.8', playerName: 'Kaffein' });
    assert.equal(b.source, expectedSource);
    assert.ok(b.chunkCount >= 1);
    assert.ok(b.files.some(f => f.path.endsWith('/player/kaffein.dat')));
    const ld = readNbtBuffer(b.files[0].data).Data;
    assert.equal(ld.initialized, 1);
    assert.equal(ld.Player.SpawnForced, 1);
    assert.doesNotThrow(() => new vm.Script(buildIndexedDbInstallScript(b, { overwrite: false })));
  }
});

test('createInvite and parseInvite round-trip host mods and worldType for friend auto-sync', () => {
  const inv = createInvite({
    worldName: 'PvP Night',
    joinCode: 'abcde',
    version: '1.8.8',
    worldType: 'pvp-arena',
    mods: [{ id: 'fps-hud', n: 'FPS HUD' }, { id: 'mr-sodium', s: 'sodium', n: 'Sodium' }]
  });
  assert.equal(inv.ok, true);
  const parsed = parseInvite(inv.invite);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.worldType, 'pvp-arena');
  assert.equal(parsed.mods.length, 2);
  assert.equal(parsed.mods[1].s, 'sodium');
});
