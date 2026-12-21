'use strict';

const zlib = require('node:zlib');

/* ------------------------------------------------------------------ */
/*  Minimal Minecraft Binary NBT Writer (Big-Endian)                   */
/* ------------------------------------------------------------------ */
const TAG_END = 0;
const TAG_BYTE = 1;
const TAG_SHORT = 2;
const TAG_INT = 3;
const TAG_LONG = 4;
const TAG_FLOAT = 5;
const TAG_DOUBLE = 6;
const TAG_BYTE_ARRAY = 7;
const TAG_STRING = 8;
const TAG_LIST = 9;
const TAG_COMPOUND = 10;
const TAG_INT_ARRAY = 11;

const nbt = {
  byte: v => ({ type: TAG_BYTE, value: Number(v) | 0 }),
  short: v => ({ type: TAG_SHORT, value: Number(v) | 0 }),
  int: v => ({ type: TAG_INT, value: Number(v) | 0 }),
  long: v => ({ type: TAG_LONG, value: BigInt(v) }),
  float: v => ({ type: TAG_FLOAT, value: Number(v) }),
  double: v => ({ type: TAG_DOUBLE, value: Number(v) }),
  byteArray: v => ({ type: TAG_BYTE_ARRAY, value: v instanceof Uint8Array ? v : Uint8Array.from(v) }),
  string: v => ({ type: TAG_STRING, value: String(v) }),
  list: (elemType, items) => ({ type: TAG_LIST, elemType, value: items }),
  compound: fields => ({ type: TAG_COMPOUND, value: fields }),
  intArray: v => ({ type: TAG_INT_ARRAY, value: v instanceof Int32Array ? v : Int32Array.from(v) })
};

class NbtWriter {
  constructor() {
    this.parts = [];
  }
  u8(v) {
    const b = Buffer.allocUnsafe(1);
    b.writeUInt8(v & 0xff, 0);
    this.parts.push(b);
  }
  i8(v) {
    const b = Buffer.allocUnsafe(1);
    b.writeInt8(((v + 128) & 0xff) - 128, 0);
    this.parts.push(b);
  }
  i16(v) {
    const b = Buffer.allocUnsafe(2);
    b.writeInt16BE(((v + 32768) & 0xffff) - 32768, 0);
    this.parts.push(b);
  }
  i32(v) {
    const b = Buffer.allocUnsafe(4);
    b.writeInt32BE(v | 0, 0);
    this.parts.push(b);
  }
  i64(v) {
    const b = Buffer.allocUnsafe(8);
    b.writeBigInt64BE(BigInt.asIntN(64, BigInt(v)), 0);
    this.parts.push(b);
  }
  f32(v) {
    const b = Buffer.allocUnsafe(4);
    b.writeFloatBE(v, 0);
    this.parts.push(b);
  }
  f64(v) {
    const b = Buffer.allocUnsafe(8);
    b.writeDoubleBE(v, 0);
    this.parts.push(b);
  }
  str(s) {
    const buf = Buffer.from(String(s), 'utf8');
    const len = Buffer.allocUnsafe(2);
    len.writeUInt16BE(buf.length, 0);
    this.parts.push(len, buf);
  }
  payload(tag) {
    switch (tag.type) {
      case TAG_BYTE:
        this.i8(tag.value);
        break;
      case TAG_SHORT:
        this.i16(tag.value);
        break;
      case TAG_INT:
        this.i32(tag.value);
        break;
      case TAG_LONG:
        this.i64(tag.value);
        break;
      case TAG_FLOAT:
        this.f32(tag.value);
        break;
      case TAG_DOUBLE:
        this.f64(tag.value);
        break;
      case TAG_BYTE_ARRAY:
        this.i32(tag.value.length);
        this.parts.push(Buffer.from(tag.value.buffer, tag.value.byteOffset, tag.value.byteLength));
        break;
      case TAG_STRING:
        this.str(tag.value);
        break;
      case TAG_LIST: {
        const items = tag.value || [];
        this.u8(items.length === 0 ? TAG_END : tag.elemType);
        this.i32(items.length);
        for (const item of items) {
          this.payload(item);
        }
        break;
      }
      case TAG_COMPOUND:
        for (const [k, v] of Object.entries(tag.value || {})) {
          if (v === undefined || v === null) continue;
          this.u8(v.type);
          this.str(k);
          this.payload(v);
        }
        this.u8(TAG_END);
        break;
      case TAG_INT_ARRAY: {
        const arr = tag.value;
        this.i32(arr.length);
        const b = Buffer.allocUnsafe(arr.length * 4);
        for (let i = 0; i < arr.length; i++) b.writeInt32BE(arr[i] | 0, i * 4);
        this.parts.push(b);
        break;
      }
      default:
        throw new Error(`Unsupported NBT tag type: ${tag.type}`);
    }
  }
  writeRoot(rootCompound, rootName = '') {
    this.u8(TAG_COMPOUND);
    this.str(rootName);
    this.payload(rootCompound);
    return Buffer.concat(this.parts);
  }
}

function encodeGzipNbt(rootCompound) {
  const raw = new NbtWriter().writeRoot(rootCompound, '');
  return zlib.gzipSync(raw);
}

/* ------------------------------------------------------------------ */
/*  Eaglercraft Chunk Path & Storage Layout                            */
/* ------------------------------------------------------------------ */
const CHUNK_HEX = '0123456789ABCDEF';

/**
 * Matches EaglerChunkLoader.getChunkPath(int x, int z) bit-for-bit.
 */
function getChunkPath(cx, cz) {
  const unsignedX = (cx | 0) + 1900000;
  const unsignedZ = (cz | 0) + 1900000;
  const chars = new Array(12);
  for (let i = 5; i >= 0; --i) {
    chars[i] = CHUNK_HEX.charAt((unsignedX >>> (i << 2)) & 0xF);
    chars[i + 6] = CHUNK_HEX.charAt((unsignedZ >>> (i << 2)) & 0xF);
  }
  return chars.join('');
}

const EAGLER_STORAGE_LAYOUTS = Object.freeze({
  '1.8.8': Object.freeze({
    version: '1.8.8',
    dbName: '_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_8_8_worlds',
    storeName: 'filesystem',
    worldsListPath: 'worlds_list.txt',
    worldsRoot: 'worlds',
    dataVersion: 0,
    chestTileId: 'Chest'
  }),
  '1.12.2': Object.freeze({
    version: '1.12.2',
    dbName: '_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_12_2_',
    storeName: 'filesystem',
    worldsListPath: 'worlds_list.txt',
    worldsRoot: 'eaglercraft/worlds',
    dataVersion: 1343,
    chestTileId: 'minecraft:chest'
  })
});

function getStorageLayout(version) {
  const v = typeof version === 'string' ? version.trim().toLowerCase() : '';
  if (
    v.startsWith('1.12') ||
    v.startsWith('1.13') ||
    v.startsWith('1.16') ||
    v.startsWith('1.18') ||
    v.startsWith('1.19') ||
    v.startsWith('1.20') ||
    v.startsWith('1.21')
  ) {
    return EAGLER_STORAGE_LAYOUTS['1.12.2'];
  }
  return EAGLER_STORAGE_LAYOUTS['1.8.8'];
}

function sanitizeFolderName(name) {
  const base = String(name || 'SkyBlock')
    .replace(/[\x00-\x1f\x7f\\./":*?<>|]/g, '_')
    .trim()
    .slice(0, 36);
  return base || 'SkyBlock';
}

/* ------------------------------------------------------------------ */
/*  Anvil Chunk Builder (1.8.8 / 1.12.2 Compatible)                    */
/* ------------------------------------------------------------------ */
const BLOCK_AIR = 0;
const BLOCK_GRASS = 2;
const BLOCK_DIRT = 3;
const BLOCK_BEDROCK = 7;
const BLOCK_SAND = 12;
const BLOCK_LOG = 17;
const BLOCK_LEAVES = 18;
const BLOCK_SANDSTONE = 24;
const BLOCK_CHEST = 54;
const BLOCK_CACTUS = 81;

function setNibble(arr, idx, val) {
  const byteIdx = idx >> 1;
  if ((idx & 1) === 0) {
    arr[byteIdx] = (arr[byteIdx] & 0xF0) | (val & 0x0F);
  } else {
    arr[byteIdx] = (arr[byteIdx] & 0x0F) | ((val & 0x0F) << 4);
  }
}

class ChunkBuilder {
  constructor(cx, cz) {
    this.cx = cx | 0;
    this.cz = cz | 0;
    this.sections = new Map();
    this.tileEntities = [];
  }

  _section(sy) {
    let sec = this.sections.get(sy);
    if (!sec) {
      sec = {
        y: sy,
        blocks: new Uint8Array(4096),
        data: new Uint8Array(2048),
        blockLight: new Uint8Array(2048),
        skyLight: new Uint8Array(2048).fill(0xFF)
      };
      this.sections.set(sy, sec);
    }
    return sec;
  }

  setBlock(lx, y, lz, blockId, meta = 0) {
    if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 0 || y > 255) {
      throw new RangeError(`Block out of chunk bounds: (${lx}, ${y}, ${lz})`);
    }
    const sy = y >> 4;
    const ly = y & 15;
    const sec = this._section(sy);
    const idx = (ly << 8) | (lz << 4) | lx;
    sec.blocks[idx] = blockId & 0xFF;
    setNibble(sec.data, idx, meta & 0x0F);
  }

  addTileEntity(compoundFields) {
    this.tileEntities.push(nbt.compound(compoundFields));
  }

  buildNbt(dataVersion = 0) {
    const heightMap = new Int32Array(256);
    const sectionList = [];
    const sortedSy = [...this.sections.keys()].sort((a, b) => a - b);

    for (const sy of sortedSy) {
      const sec = this.sections.get(sy);
      for (let ly = 0; ly < 16; ly++) {
        for (let lz = 0; lz < 16; lz++) {
          for (let lx = 0; lx < 16; lx++) {
            const idx = (ly << 8) | (lz << 4) | lx;
            if (sec.blocks[idx] !== BLOCK_AIR) {
              const worldY = (sy << 4) + ly + 1;
              const hmIdx = (lz << 4) | lx;
              if (worldY > heightMap[hmIdx]) heightMap[hmIdx] = worldY;
            }
          }
        }
      }

      sectionList.push(nbt.compound({
        Y: nbt.byte(sy),
        Blocks: nbt.byteArray(sec.blocks),
        Data: nbt.byteArray(sec.data),
        BlockLight: nbt.byteArray(sec.blockLight),
        SkyLight: nbt.byteArray(sec.skyLight)
      }));
    }

    // Plains biome (ID 1) across all 256 columns
    const biomes = new Uint8Array(256).fill(1);

    const root = {
      Level: nbt.compound({
        V: nbt.byte(1),
        xPos: nbt.int(this.cx),
        zPos: nbt.int(this.cz),
        LastUpdate: nbt.long(0),
        InhabitedTime: nbt.long(0),
        TerrainPopulated: nbt.byte(1),
        LightPopulated: nbt.byte(1),
        Biomes: nbt.byteArray(biomes),
        HeightMap: nbt.intArray(heightMap),
        Sections: nbt.list(TAG_COMPOUND, sectionList),
        Entities: nbt.list(TAG_COMPOUND, []),
        TileEntities: nbt.list(TAG_COMPOUND, this.tileEntities)
      })
    };
    if (dataVersion > 0) {
      root.DataVersion = nbt.int(dataVersion);
    }
    return nbt.compound(root);
  }
}

function makeChestItem(slot, id, count, damage = 0) {
  return nbt.compound({
    Slot: nbt.byte(slot),
    id: nbt.string(id),
    Count: nbt.byte(count),
    Damage: nbt.short(damage)
  });
}

/* ------------------------------------------------------------------ */
/*  Classic SkyBlock Island Builder                                    */
/* ------------------------------------------------------------------ */
const SPAWN_X = 4;
const SPAWN_Y = 67;
const SPAWN_Z = 4;

// Safe co-op landing pads on the classic L-shaped SkyBlock island
// (all on grass at y=66, clear of the oak tree trunk at (3,67,6) and chest at (6,67,3)).
const SKYBLOCK_COOP_SPAWNS = Object.freeze([
  Object.freeze({ x: 4, y: 67, z: 4 }),
  Object.freeze({ x: 5, y: 67, z: 4 }),
  Object.freeze({ x: 4, y: 67, z: 3 }),
  Object.freeze({ x: 3, y: 67, z: 4 }),
  Object.freeze({ x: 5, y: 67, z: 3 }),
  Object.freeze({ x: 3, y: 67, z: 3 }),
  Object.freeze({ x: 4, y: 67, z: 5 }),
  Object.freeze({ x: 3, y: 67, z: 5 })
]);

function buildMainIslandChunk(layout) {
  const chunk = new ChunkBuilder(0, 0);

  // Classic L-shaped SkyBlock island (6x6 minus 3x3 northwest corner)
  // x: 2..7, z: 2..7, omitting x <= 4 && z <= 4? Keep (2..7, 2..7) minus (5..7, 5..7)
  // so spawn (4, 67, 4) is right in the middle of the L-island!
  for (let x = 2; x <= 7; x++) {
    for (let z = 2; z <= 7; z++) {
      if (x >= 5 && z >= 5) continue; // Classic L-shape cutout
      chunk.setBlock(x, 64, z, BLOCK_DIRT);
      chunk.setBlock(x, 65, z, BLOCK_DIRT);
      chunk.setBlock(x, 66, z, BLOCK_GRASS);
    }
  }

  // Iconic single Bedrock anchor block at bottom center of island
  chunk.setBlock(4, 64, 4, BLOCK_BEDROCK);

  // Classic Oak Tree at (3, 67..72, 6)
  for (let y = 67; y <= 71; y++) {
    chunk.setBlock(3, y, 6, BLOCK_LOG, 0);
  }
  // Lower leaf canopy (5x5 at y=69, 70)
  for (let y = 69; y <= 70; y++) {
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        if (dx === 0 && dz === 0) continue; // trunk
        if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && (y === 70 || (dx === 2 && dz === 2))) continue;
        chunk.setBlock(3 + dx, y, 6 + dz, BLOCK_LEAVES, 0);
      }
    }
  }
  // Upper leaf canopy (3x3 at y=71, plus at y=72)
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      if (dx === 0 && dz === 0) continue;
      chunk.setBlock(3 + dx, 71, 6 + dz, BLOCK_LEAVES, 0);
    }
  }
  chunk.setBlock(3, 72, 6, BLOCK_LEAVES, 0);
  chunk.setBlock(2, 72, 6, BLOCK_LEAVES, 0);
  chunk.setBlock(4, 72, 6, BLOCK_LEAVES, 0);
  chunk.setBlock(3, 72, 5, BLOCK_LEAVES, 0);
  chunk.setBlock(3, 72, 7, BLOCK_LEAVES, 0);

  // Starter Chest at (6, 67, 3) facing west (meta=4)
  chunk.setBlock(6, 67, 3, BLOCK_CHEST, 4);
  chunk.addTileEntity({
    id: nbt.string(layout.chestTileId),
    x: nbt.int(6),
    y: nbt.int(67),
    z: nbt.int(3),
    CustomName: nbt.string('SkyBlock Starter Chest'),
    Items: nbt.list(TAG_COMPOUND, [
      makeChestItem(0, 'minecraft:ice', 2, 0),
      makeChestItem(1, 'minecraft:lava_bucket', 1, 0),
      makeChestItem(2, 'minecraft:sapling', 2, 0),
      makeChestItem(3, 'minecraft:melon_seeds', 2, 0),
      makeChestItem(4, 'minecraft:pumpkin_seeds', 2, 0),
      makeChestItem(5, 'minecraft:reeds', 2, 0),
      makeChestItem(6, 'minecraft:dye', 8, 15),
      makeChestItem(7, 'minecraft:red_mushroom', 1, 0),
      makeChestItem(8, 'minecraft:brown_mushroom', 1, 0),
      makeChestItem(9, 'minecraft:cactus', 1, 0)
    ])
  });

  return chunk.buildNbt(layout.dataVersion);
}

function buildSandIslandChunk(layout) {
  // Distant classic SkyBlock Sand Island in chunk (3, 0) -> world x=51..53, z=3..5
  const chunk = new ChunkBuilder(3, 0);
  for (let lx = 3; lx <= 5; lx++) {
    for (let lz = 3; lz <= 5; lz++) {
      // Bottom layer sandstone so sand doesn't fall into the void on block updates
      chunk.setBlock(lx, 64, lz, BLOCK_SANDSTONE, 0);
      chunk.setBlock(lx, 65, lz, BLOCK_SAND, 0);
      chunk.setBlock(lx, 66, lz, BLOCK_SAND, 0);
    }
  }
  chunk.setBlock(3, 67, 3, BLOCK_CACTUS, 0);
  chunk.setBlock(3, 68, 3, BLOCK_CACTUS, 0);

  // Bonus chest with Nether Portal obsidian & seeds
  chunk.setBlock(5, 67, 5, BLOCK_CHEST, 4);
  chunk.addTileEntity({
    id: nbt.string(layout.chestTileId),
    x: nbt.int(3 * 16 + 5),
    y: nbt.int(67),
    z: nbt.int(5),
    CustomName: nbt.string('Sand Island Chest'),
    Items: nbt.list(TAG_COMPOUND, [
      makeChestItem(0, 'minecraft:obsidian', 10, 0),
      makeChestItem(1, 'minecraft:melon', 1, 0),
      makeChestItem(2, 'minecraft:pumpkin_seeds', 1, 0),
      makeChestItem(3, 'minecraft:bucket', 1, 0)
    ])
  });

  return chunk.buildNbt(layout.dataVersion);
}

const GAMEMODE_TO_ID = { survival: 0, creative: 1, adventure: 2, spectator: 3 };
const DIFFICULTY_TO_ID = { peaceful: 0, easy: 1, normal: 2, hard: 3 };

function hashSeedString(seed) {
  if (seed === undefined || seed === null || seed === '') return 42188000n;
  const trimmed = String(seed).trim();
  if (/^-?\d+$/.test(trimmed)) {
    try { return BigInt.asIntN(64, BigInt(trimmed)); } catch { /* fall through */ }
  }
  let h = 0;
  for (let i = 0; i < trimmed.length; i++) {
    h = ((h << 5) - h + trimmed.charCodeAt(i)) | 0;
  }
  return BigInt(h);
}

function buildPlayerCompound({ spawn, gamemode = 'survival' }) {
  const sx = spawn.x | 0;
  const sy = spawn.y | 0;
  const sz = spawn.z | 0;
  return nbt.compound({
    Pos: nbt.list(TAG_DOUBLE, [nbt.double(sx + 0.5), nbt.double(sy + 0.1), nbt.double(sz + 0.5)]),
    Motion: nbt.list(TAG_DOUBLE, [nbt.double(0), nbt.double(0), nbt.double(0)]),
    Rotation: nbt.list(TAG_FLOAT, [nbt.float(-90), nbt.float(0)]),
    FallDistance: nbt.float(0),
    Fire: nbt.short(-20),
    Air: nbt.short(300),
    OnGround: nbt.byte(1),
    Dimension: nbt.int(0),
    Invulnerable: nbt.byte(0),
    PortalCooldown: nbt.int(0),
    Health: nbt.float(20),
    HealF: nbt.float(20),
    HurtTime: nbt.short(0),
    DeathTime: nbt.short(0),
    foodLevel: nbt.int(20),
    foodTickTimer: nbt.int(0),
    foodSaturationLevel: nbt.float(5),
    foodExhaustionLevel: nbt.float(0),
    playerGameType: nbt.int(GAMEMODE_TO_ID[gamemode] ?? 0),
    SpawnX: nbt.int(sx),
    SpawnY: nbt.int(sy),
    SpawnZ: nbt.int(sz),
    SpawnForced: nbt.byte(1),
    Inventory: nbt.list(TAG_COMPOUND, []),
    EnderItems: nbt.list(TAG_COMPOUND, []),
    abilities: nbt.compound({
      invulnerable: nbt.byte(gamemode === 'creative' ? 1 : 0),
      flying: nbt.byte(0),
      mayfly: nbt.byte(gamemode === 'creative' || gamemode === 'spectator' ? 1 : 0),
      instabuild: nbt.byte(gamemode === 'creative' ? 1 : 0),
      mayBuild: nbt.byte(gamemode === 'adventure' || gamemode === 'spectator' ? 0 : 1),
      flySpeed: nbt.float(0.05),
      walkSpeed: nbt.float(0.1)
    })
  });
}

function buildLevelDatNbt(options, layout) {
  const worldName = String(options.worldName || 'SkyBlock').trim().slice(0, 40) || 'SkyBlock';
  const gameType = GAMEMODE_TO_ID[options.gamemode] ?? 0;
  const difficulty = DIFFICULTY_TO_ID[options.difficulty] ?? 2;
  const allowCommands = options.allowCheats !== false ? 1 : 0;
  const keepInventory = options.keepInventory === true ? 'true' : 'false';
  const now = BigInt(options.now || Date.now());
  const seed = hashSeedString(options.seed);
  const fixedSpawn = layout.version === '1.8.8';

  const dataFields = {
    version: nbt.int(19133),
    eaglerVersionSerial: nbt.int(1),
    LevelName: nbt.string(worldName),
    generatorName: nbt.string('flat'),
    generatorVersion: nbt.int(0),
    generatorOptions: nbt.string('3;minecraft:air;1;'),
    MapFeatures: nbt.byte(0),
    RandomSeed: nbt.long(seed),
    // 1.8 only skips randomized login spawns when the world's default is Adventure.
    // The local player's saved mode and the LAN session's mode are independent.
    GameType: nbt.int(fixedSpawn ? 2 : gameType),
    Difficulty: nbt.byte(difficulty),
    DifficultyLocked: nbt.byte(0),
    allowCommands: nbt.byte(allowCommands),
    hardcore: nbt.byte(0),
    initialized: nbt.byte(1),
    SpawnX: nbt.int(SPAWN_X),
    SpawnY: nbt.int(SPAWN_Y),
    SpawnZ: nbt.int(SPAWN_Z),
    Time: nbt.long(0),
    DayTime: nbt.long(1000),
    LastPlayed: nbt.long(now),
    SizeOnDisk: nbt.long(0),
    clearWeatherTime: nbt.int(0),
    rainTime: nbt.int(24000),
    raining: nbt.byte(0),
    thunderTime: nbt.int(24000),
    thundering: nbt.byte(0),
    BorderCenterX: nbt.double(0),
    BorderCenterZ: nbt.double(0),
    BorderSize: nbt.double(60000000),
    BorderSizeLerpTime: nbt.long(0),
    BorderSizeLerpTarget: nbt.double(60000000),
    BorderSafeZone: nbt.double(5),
    BorderDamagePerBlock: nbt.double(0.2),
    BorderWarningBlocks: nbt.int(5),
    BorderWarningTime: nbt.int(15),
    GameRules: nbt.compound({
      keepInventory: nbt.string(keepInventory),
      doDaylightCycle: nbt.string('true'),
      doFireTick: nbt.string('true'),
      doMobLoot: nbt.string('true'),
      doMobSpawning: nbt.string('true'),
      doTileDrops: nbt.string('true'),
      mobGriefing: nbt.string('true'),
      naturalRegeneration: nbt.string('true')
    })
  };

  if (fixedSpawn) {
    dataFields.Player = buildPlayerCompound({
      spawn: { x: SPAWN_X, y: SPAWN_Y, z: SPAWN_Z },
      gamemode: options.gamemode
    });
  }

  if (layout.dataVersion > 0) {
    dataFields.DataVersion = nbt.int(layout.dataVersion);
    dataFields.Version = nbt.compound({
      Id: nbt.int(layout.dataVersion),
      Name: nbt.string('1.12.2'),
      Snapshot: nbt.byte(0)
    });
  }

  return nbt.compound({ Data: nbt.compound(dataFields) });
}

/**
 * Generates all binary files needed for a real floating-island Void SkyBlock
 * world in Eaglercraft's IndexedDB virtual filesystem.
 */
function generateSkyBlockWorld(options = {}) {
  const version = options.version || '1.8.8';
  const layout = getStorageLayout(version);
  const worldName = String(options.worldName || 'SkyBlock').trim().slice(0, 40) || 'SkyBlock';
  const folderName = sanitizeFolderName(options.folderName || worldName);

  const levelDat = encodeGzipNbt(buildLevelDatNbt({ ...options, worldName }, layout));
  const mainChunk = encodeGzipNbt(buildMainIslandChunk(layout));
  const sandChunk = encodeGzipNbt(buildSandIslandChunk(layout));

  const worldPrefix = `${layout.worldsRoot}/${folderName}`;
  const files = [
    { path: `${worldPrefix}/level.dat`, data: levelDat },
    { path: `${worldPrefix}/level0/${getChunkPath(0, 0)}.dat`, data: mainChunk },
    { path: `${worldPrefix}/level0/${getChunkPath(3, 0)}.dat`, data: sandChunk }
  ];

  return {
    version: layout.version,
    dbName: layout.dbName,
    storeName: layout.storeName,
    worldsListPath: layout.worldsListPath,
    worldsRoot: layout.worldsRoot,
    worldName,
    folderName,
    worldType: 'skyblock',
    spawn: { x: SPAWN_X, y: SPAWN_Y, z: SPAWN_Z },
    coopSpawns: SKYBLOCK_COOP_SPAWNS.map(s => ({ ...s })),
    maxPlayers: Math.max(1, Math.min(16, Math.floor(Number(options.maxPlayers ?? options.players ?? options.playerCount) || 8))),
    files
  };
}

/**
 * Builds an async browser JS snippet that writes the generated SkyBlock world
 * into Eaglercraft's IndexedDB `filesystem` store and registers it in `worlds_list.txt`.
 * If `overwrite` is false and the world folder already exists, it leaves the existing
 * save untouched so player progress is never lost.
 */
function buildIndexedDbInstallScript(worldBundle, { overwrite = false } = {}) {
  const payload = {
    dbName: worldBundle.dbName,
    storeName: worldBundle.storeName,
    worldsListPath: worldBundle.worldsListPath,
    folderName: worldBundle.folderName,
    worldName: worldBundle.worldName,
    overwrite: Boolean(overwrite),
    files: worldBundle.files.map(f => ({
      path: f.path,
      base64: Buffer.from(f.data).toString('base64')
    }))
  };

  return `(async () => {
  const P = ${JSON.stringify(payload)};
  if (typeof indexedDB === 'undefined') return { ok: false, error: 'IndexedDB unavailable' };
  const b64ToBuf = b64 => {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr.buffer;
  };
  const openDb = () => new Promise((resolve, reject) => {
    const req = indexedDB.open(P.dbName, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(P.storeName)) {
        req.result.createObjectStore(P.storeName, { keyPath: ['path'] });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open Eaglercraft IndexedDB'));
  });
  const idbReq = r => new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  let db;
  try {
    db = await openDb();
    const levelPath = P.files[0].path;
    const txCheck = db.transaction(P.storeName, 'readonly');
    const existing = await idbReq(txCheck.objectStore(P.storeName).get([levelPath]));
    if (existing && !P.overwrite) {
      return { ok: true, alreadyExists: true, folderName: P.folderName, worldName: P.worldName, dbName: P.dbName };
    }
    const tx = db.transaction(P.storeName, 'readwrite');
    const store = tx.objectStore(P.storeName);
    for (const f of P.files) {
      await idbReq(store.put({ path: f.path, data: b64ToBuf(f.base64) }));
    }
    const listRow = await idbReq(store.get([P.worldsListPath]));
    let lines = [];
    if (listRow && listRow.data) {
      const text = new TextDecoder('utf-8').decode(new Uint8Array(listRow.data));
      lines = text.split(/\\r?\\n/).map(s => s.trim()).filter(Boolean);
    }
    if (!lines.includes(P.folderName)) lines.push(P.folderName);
    const listBytes = new TextEncoder().encode(lines.join('\\n'));
    await idbReq(store.put({ path: P.worldsListPath, data: listBytes.buffer }));
    await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
    return { ok: true, installed: true, folderName: P.folderName, worldName: P.worldName, dbName: P.dbName };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  } finally {
    try { if (db) db.close(); } catch {}
  }
})()`;
}

function isEaglerGameHostUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return false;
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    return (host === 'support.eaglercraft.net' || host.endsWith('.eaglercraft.net')) &&
      /^\/game-host(?:\/|$)/i.test(u.pathname);
  } catch {
    return false;
  }
}

function isEaglerPlayUrl(url, targets = []) {
  const raw = String(url || '').trim();
  if (!raw) return false;
  if (isEaglerGameHostUrl(raw)) return true;
  if (Array.isArray(targets) && targets.some(t => t && (raw === t || raw.startsWith(t)))) return true;
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    if (host === 'eaglercraft.com' || host === 'www.eaglercraft.com') {
      return /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:play(?:\/game)?|mc\/)/i.test(u.pathname);
    }
  } catch {
    return false;
  }
  return false;
}

function buildPlayerProfileScript(playerName) {
  const clean = String(playerName || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
  if (!clean) return '';
  // EaglercraftX profile NBT stored as base64-encoded gzip in localStorage
  const profileGz = encodeGzipNbt(nbt.compound({
    name: nbt.string(clean),
    presetSkin: nbt.int(0)
  }));
  const profileB64 = Buffer.from(profileGz).toString('base64');
  return `(() => {
    try {
      const name = ${JSON.stringify(clean)};
      const b64 = ${JSON.stringify(profileB64)};
      localStorage.setItem('eagler_guest_username', name);
      const keys = [
        '_eaglercraftX.p',
        'EaglercraftX 1.8 WebAssembly__eaglercraftX.p',
        'EaglercraftX 1.12 WebAssembly__eaglercraftX.p',
        'EaglercraftX 1.21 WebAssembly__eaglercraftX.p'
      ];
      for (const k of keys) {
        if (!localStorage.getItem(k) || localStorage.getItem('__nexio_synced_player') !== name) {
          localStorage.setItem(k, b64);
        }
      }
      localStorage.setItem('__nexio_synced_player', name);
      return { ok: true, name };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  })()`;
}

const EAGLER_STOCK_RELAYS = [
  'wss://relay.deev.is/',
  'wss://relay.lax1dude.net/',
  'wss://relay.shhnowisnottheti.me/'
];

function normalizeRelayAddr(url) {
  const raw = String(url || '').trim();
  if (!/^wss?:\/\/[^\s"'<>]+$/i.test(raw) || raw.length > 256) return '';
  return raw;
}

/**
 * Build a script that makes `primaryRelay` the primary Shared-World relay in
 * Eaglercraft's own relay list (localStorage `_eaglercraftX.r`, base64 GZIP NBT
 * `{ relays: [{ addr, comment, primary }] }`), so a joiner connects through the
 * same relay the host opened their world on. Stock relays stay as fallbacks.
 */
function buildRelayListScript(primaryRelay) {
  const primary = normalizeRelayAddr(primaryRelay);
  if (!primary) return '';
  const norm = u => u.replace(/\/+$/, '').toLowerCase();
  const addrs = [primary, ...EAGLER_STOCK_RELAYS.filter(r => norm(r) !== norm(primary))];
  const relayGz = encodeGzipNbt(nbt.compound({
    relays: nbt.list(TAG_COMPOUND, addrs.map((addr, i) => nbt.compound({
      addr: nbt.string(addr),
      comment: nbt.string(i === 0 ? 'Nexio friend relay' : 'Stock relay'),
      primary: nbt.byte(i === 0 ? 1 : 0)
    })))
  }));
  const relayB64 = Buffer.from(relayGz).toString('base64');
  return `(() => {
    try {
      const b64 = ${JSON.stringify(relayB64)};
      const keys = [
        '_eaglercraftX.r',
        'EaglercraftX 1.8 WebAssembly__eaglercraftX.r',
        'EaglercraftX 1.12 WebAssembly__eaglercraftX.r',
        'EaglercraftX 1.21 WebAssembly__eaglercraftX.r'
      ];
      for (const k of keys) localStorage.setItem(k, b64);
      localStorage.setItem('__nexio_synced_relay', ${JSON.stringify(primary)});
      return { ok: true, relay: ${JSON.stringify(primary)} };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  })()`;
}

function detectEaglerVersionFromUrl(url, fallback = '1.8.8') {
  const raw = String(url || '').trim();
  try {
    const u = new URL(raw);
    const qv = (u.searchParams.get('version') || '').toLowerCase();
    const p = u.pathname.toLowerCase();
    for (const version of ['1.12.2', '1.8.8', '1.5.2', '1.21']) {
      if (qv.includes(version)) return version;
    }
    for (const version of ['1.12.2', '1.8.8', '1.5.2', '1.21']) {
      if (p.includes(version)) return version;
    }
  } catch { /* ignore */ }
  return fallback;
}

module.exports = {
  EAGLER_STOCK_RELAYS,
  buildRelayListScript,
  EAGLER_STORAGE_LAYOUTS,
  SPAWN_X,
  SPAWN_Y,
  SPAWN_Z,
  SKYBLOCK_COOP_SPAWNS,
  getChunkPath,
  getStorageLayout,
  sanitizeFolderName,
  generateSkyBlockWorld,
  buildPlayerCompound,
  buildIndexedDbInstallScript,
  isEaglerGameHostUrl,
  isEaglerPlayUrl,
  buildPlayerProfileScript,
  detectEaglerVersionFromUrl,
  // Exported for testing
  encodeGzipNbt,
  nbt
};
