'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const AdmZip = require('adm-zip');
const { fetchBounded } = require('./bounded-fetch');
const {
  getChunkPath,
  getStorageLayout,
  sanitizeFolderName,
  generateSkyBlockWorld,
  buildPlayerCompound,
  buildIndexedDbInstallScript,
  encodeGzipNbt,
  nbt
} = require('./eagler-skyblock');
const { lobby, getTeamSpawnOffsets, resolveBridgeConfig, bridgeScoreboard, buildBridgePvp } = require('./eagler-bridge-pvp');

const WEB_SKYBLOCK_SOURCES = Object.freeze([
  'https://archive.org/download/original-skyblock/Skyblock-2.1.zip',
  'https://archive.org/download/skyblock-2.1_202608/Skyblock-2.1.zip'
]);
const MAX_WEB_MAP_BYTES = 16 * 1024 * 1024;
const WEB_MAP_TIMEOUT_MS = 25000;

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
const TAG_LONG_ARRAY = 12;

const GAMEMODE_IDS = { survival: 0, creative: 1, adventure: 2, spectator: 3 };
const DIFFICULTY_IDS = { peaceful: 0, easy: 1, normal: 2, hard: 3 };
const GENERATOR_NAMES = {
  default: 'default',
  flat: 'flat',
  amplified: 'amplified',
  largebiomes: 'largeBiomes',
  largeBiomes: 'largeBiomes'
};

/* ------------------------------------------------------------------ */
/*  Minimal Big-Endian NBT Reader (supports TAG_LONG_ARRAY for 1.13+) */
/* ------------------------------------------------------------------ */
function readNbtBuffer(rawBuf) {
  const buf = rawBuf[0] === 0x1f && rawBuf[1] === 0x8b ? zlib.gunzipSync(rawBuf) : rawBuf;
  let o = 0;
  const u8 = () => buf.readUInt8(o++);
  const i8 = () => buf.readInt8(o++);
  const i16 = () => { const v = buf.readInt16BE(o); o += 2; return v; };
  const i32 = () => { const v = buf.readInt32BE(o); o += 4; return v; };
  const i64 = () => { const v = buf.readBigInt64BE(o); o += 8; return v; };
  const f32 = () => { const v = buf.readFloatBE(o); o += 4; return v; };
  const f64 = () => { const v = buf.readDoubleBE(o); o += 8; return v; };
  const str = () => {
    const n = buf.readUInt16BE(o);
    o += 2;
    const s = buf.toString('utf8', o, o + n);
    o += n;
    return s;
  };
  function payload(type) {
    switch (type) {
      case TAG_BYTE: return i8();
      case TAG_SHORT: return i16();
      case TAG_INT: return i32();
      case TAG_LONG: return i64();
      case TAG_FLOAT: return f32();
      case TAG_DOUBLE: return f64();
      case TAG_BYTE_ARRAY: {
        const n = i32();
        const out = Uint8Array.from(buf.subarray(o, o + n));
        o += n;
        return out;
      }
      case TAG_STRING: return str();
      case TAG_LIST: {
        const elemType = u8();
        const n = i32();
        const arr = [];
        for (let i = 0; i < n; i++) arr.push(payload(elemType));
        return arr;
      }
      case TAG_COMPOUND: {
        const obj = {};
        while (o < buf.length) {
          const ct = u8();
          if (ct === TAG_END) break;
          obj[str()] = payload(ct);
        }
        return obj;
      }
      case TAG_INT_ARRAY: {
        const n = i32();
        const arr = new Int32Array(n);
        for (let i = 0; i < n; i++) arr[i] = i32();
        return arr;
      }
      case TAG_LONG_ARRAY: {
        const n = i32();
        const arr = new Array(n);
        for (let i = 0; i < n; i++) arr[i] = i64();
        return arr;
      }
      default:
        throw new Error('Unsupported NBT tag type: ' + type);
    }
  }
  const rootType = u8();
  if (rootType !== TAG_COMPOUND) throw new Error('Expected root TAG_COMPOUND');
  str(); // root name
  return payload(TAG_COMPOUND);
}

/* ------------------------------------------------------------------ */
/*  1.13+ -> 1.8.8 / 1.12.2 Block & Item Compatibility Tables         */
/* ------------------------------------------------------------------ */
const BLOCK_NAME_TO_LEGACY = {
  'minecraft:air': [0, 0],
  'minecraft:cave_air': [0, 0],
  'minecraft:void_air': [0, 0],
  'minecraft:stone': [1, 0],
  'minecraft:grass_block': [2, 0],
  'minecraft:dirt': [3, 0],
  'minecraft:coarse_dirt': [3, 1],
  'minecraft:podzol': [3, 2],
  'minecraft:cobblestone': [4, 0],
  'minecraft:oak_planks': [5, 0],
  'minecraft:spruce_planks': [5, 1],
  'minecraft:birch_planks': [5, 2],
  'minecraft:jungle_planks': [5, 3],
  'minecraft:oak_sapling': [6, 0],
  'minecraft:spruce_sapling': [6, 1],
  'minecraft:birch_sapling': [6, 2],
  'minecraft:bedrock': [7, 0],
  'minecraft:water': [9, 0],
  'minecraft:lava': [11, 0],
  'minecraft:sand': [12, 0],
  'minecraft:red_sand': [12, 1],
  'minecraft:gravel': [13, 0],
  'minecraft:gold_ore': [14, 0],
  'minecraft:iron_ore': [15, 0],
  'minecraft:coal_ore': [16, 0],
  'minecraft:oak_log': [17, 0],
  'minecraft:spruce_log': [17, 1],
  'minecraft:birch_log': [17, 2],
  'minecraft:jungle_log': [17, 3],
  'minecraft:oak_leaves': [18, 4],
  'minecraft:spruce_leaves': [18, 5],
  'minecraft:birch_leaves': [18, 6],
  'minecraft:jungle_leaves': [18, 7],
  'minecraft:glass': [20, 0],
  'minecraft:sandstone': [24, 0],
  'minecraft:tall_grass': [31, 1],
  'minecraft:dandelion': [37, 0],
  'minecraft:poppy': [38, 0],
  'minecraft:brown_mushroom': [39, 0],
  'minecraft:red_mushroom': [40, 0],
  'minecraft:obsidian': [49, 0],
  'minecraft:torch': [50, 5],
  'minecraft:chest': [54, 3],
  'minecraft:crafting_table': [58, 0],
  'minecraft:farmland': [60, 0],
  'minecraft:furnace': [61, 3],
  'minecraft:ice': [79, 0],
  'minecraft:snow_block': [80, 0],
  'minecraft:cactus': [81, 0],
  'minecraft:clay': [82, 0],
  'minecraft:sugar_cane': [83, 0],
  'minecraft:pumpkin': [86, 0],
  'minecraft:netherrack': [87, 0],
  'minecraft:soul_sand': [88, 0],
  'minecraft:glowstone': [89, 0],
  'minecraft:nether_portal': [90, 0],
  'minecraft:melon': [103, 0],
  'minecraft:mycelium': [110, 0],
  'minecraft:end_portal_frame': [120, 0],
  'minecraft:end_stone': [121, 0],
  'minecraft:emerald_ore': [129, 0],
  'minecraft:packed_ice': [174, 0]
};

const CHEST_FACING_META = { north: 2, south: 3, west: 4, east: 5 };

const ITEM_ID_TO_LEGACY = {
  // Numeric legacy IDs (from Beta/1.2 maps like SkyBlock 2.1 DIM-1)
  '6': 'minecraft:sapling',
  '12': 'minecraft:sand',
  '39': 'minecraft:brown_mushroom',
  '40': 'minecraft:red_mushroom',
  '49': 'minecraft:obsidian',
  '79': 'minecraft:ice',
  '81': 'minecraft:cactus',
  '295': 'minecraft:wheat_seeds',
  '325': 'minecraft:bucket',
  '326': 'minecraft:water_bucket',
  '327': 'minecraft:lava_bucket',
  '338': 'minecraft:reeds',
  '351': 'minecraft:dye',
  '360': 'minecraft:melon',
  '361': 'minecraft:pumpkin_seeds',
  '362': 'minecraft:melon_seeds',
  // 1.13+ string IDs -> 1.8.8 / 1.12.2 string IDs
  'minecraft:melon_slice': 'minecraft:melon',
  'minecraft:oak_sapling': 'minecraft:sapling',
  'minecraft:birch_sapling': 'minecraft:sapling',
  'minecraft:spruce_sapling': 'minecraft:sapling',
  'minecraft:sugar_cane': 'minecraft:reeds',
  'minecraft:bone_meal': 'minecraft:dye',
  'minecraft:grass_block': 'minecraft:grass'
};

function mapPaletteEntry(entry) {
  const name = String(entry?.Name || 'minecraft:air');
  const pair = BLOCK_NAME_TO_LEGACY[name];
  if (!pair) return [0, 0];
  let [id, meta] = pair;
  const props = entry?.Properties;
  if (id === 54 && props?.facing && CHEST_FACING_META[props.facing] !== undefined) {
    meta = CHEST_FACING_META[props.facing];
  }
  return [id, meta];
}

function mapLegacyItem(item) {
  const rawId = String(item?.id ?? '');
  let id = ITEM_ID_TO_LEGACY[rawId] || rawId;
  let damage = Number(item?.Damage || 0);
  if (rawId === 'minecraft:birch_sapling') damage = 2;
  else if (rawId === 'minecraft:spruce_sapling') damage = 1;
  else if (rawId === 'minecraft:bone_meal') damage = 15;
  return {
    Slot: nbt.byte(Number(item?.Slot || 0)),
    id: nbt.string(id),
    Count: nbt.byte(Math.max(1, Number(item?.Count || 1))),
    Damage: nbt.short(damage)
  };
}

function setNibble(arr, idx, val) {
  const byteIdx = idx >> 1;
  if ((idx & 1) === 0) arr[byteIdx] = (arr[byteIdx] & 0xF0) | (val & 0x0F);
  else arr[byteIdx] = (arr[byteIdx] & 0x0F) | ((val & 0x0F) << 4);
}

function unpackBlockStates(blockStates, paletteLen, dataVersion) {
  const out = new Uint16Array(4096);
  if (!Array.isArray(blockStates) || !blockStates.length || paletteLen <= 1) return out;
  const bits = Math.max(4, Math.ceil(Math.log2(paletteLen)));
  const mask = (1n << BigInt(bits)) - 1n;
  const nonSpanning = Number(dataVersion || 0) >= 2529; // Minecraft 1.16+ (20w17a+)
  if (nonSpanning) {
    const perLong = Math.floor(64 / bits);
    for (let i = 0; i < 4096; i++) {
      const longIdx = Math.floor(i / perLong);
      if (longIdx >= blockStates.length) break;
      const bitOffset = BigInt((i % perLong) * bits);
      const val = BigInt.asUintN(64, blockStates[longIdx]);
      out[i] = Number((val >> bitOffset) & mask);
    }
  } else {
    for (let i = 0; i < 4096; i++) {
      const startBit = i * bits;
      const longIdx = startBit >> 6;
      const bitOffset = BigInt(startBit & 63);
      if (longIdx >= blockStates.length) break;
      const lo = BigInt.asUintN(64, blockStates[longIdx]);
      let v = lo >> bitOffset;
      const endOffset = (startBit & 63) + bits;
      if (endOffset > 64 && longIdx + 1 < blockStates.length) {
        const hi = BigInt.asUintN(64, blockStates[longIdx + 1]);
        v |= hi << BigInt(64 - (startBit & 63));
      }
      out[i] = Number(v & mask);
    }
  }
  return out;
}

function convertChunkNbtToEagler(chunkRoot, targetLayout) {
  const level = chunkRoot?.Level;
  if (!level || !Array.isArray(level.Sections)) return null;
  const cx = Number(level.xPos || 0) | 0;
  const cz = Number(level.zPos || 0) | 0;
  const srcDataVersion = Number(chunkRoot.DataVersion || 0);
  const heightMap = new Int32Array(256);
  const outSections = [];
  let hasAnyBlock = false;

  for (const sec of level.Sections) {
    const sy = Number(sec.Y);
    if (!Number.isInteger(sy) || sy < 0 || sy > 15) continue;
    let blocks = null;
    let data = null;
    let blockLight = sec.BlockLight instanceof Uint8Array && sec.BlockLight.length === 2048
      ? sec.BlockLight : new Uint8Array(2048);
    let skyLight = sec.SkyLight instanceof Uint8Array && sec.SkyLight.length === 2048
      ? sec.SkyLight : new Uint8Array(2048).fill(0xFF);

    if (sec.Blocks instanceof Uint8Array && sec.Blocks.length === 4096) {
      blocks = sec.Blocks;
      data = sec.Data instanceof Uint8Array && sec.Data.length === 2048 ? sec.Data : new Uint8Array(2048);
    } else if (Array.isArray(sec.Palette) && sec.Palette.length) {
      const mapped = sec.Palette.map(mapPaletteEntry);
      if (!mapped.some(([id]) => id !== 0)) continue;
      blocks = new Uint8Array(4096);
      data = new Uint8Array(2048);
      const indices = unpackBlockStates(sec.BlockStates, sec.Palette.length, srcDataVersion);
      for (let i = 0; i < 4096; i++) {
        const [id, meta] = mapped[indices[i]] || [0, 0];
        if (id !== 0) {
          blocks[i] = id & 0xFF;
          if (meta) setNibble(data, i, meta & 0x0F);
        }
      }
    }
    if (!blocks) continue;

    let secHasBlock = false;
    for (let i = 0; i < 4096; i++) {
      if (blocks[i] !== 0) {
        secHasBlock = true;
        hasAnyBlock = true;
        const ly = (i >> 8) & 15;
        const hmIdx = i & 255;
        const wy = (sy << 4) + ly + 1;
        if (wy > heightMap[hmIdx]) heightMap[hmIdx] = wy;
      }
    }
    if (!secHasBlock) continue;

    outSections.push(nbt.compound({
      Y: nbt.byte(sy),
      Blocks: nbt.byteArray(blocks),
      Data: nbt.byteArray(data),
      BlockLight: nbt.byteArray(blockLight),
      SkyLight: nbt.byteArray(skyLight)
    }));
  }

  if (!hasAnyBlock) return null;

  const tileEntities = [];
  const chestId = targetLayout.chestId || (targetLayout.dataVersion > 0 ? 'minecraft:chest' : 'Chest');
  for (const te of (Array.isArray(level.TileEntities) ? level.TileEntities : [])) {
    const rawId = String(te?.id || '');
    if (rawId === 'Chest' || rawId === 'minecraft:chest') {
      const items = (Array.isArray(te.Items) ? te.Items : []).map(it => nbt.compound(mapLegacyItem(it)));
      tileEntities.push(nbt.compound({
        id: nbt.string(chestId),
        x: nbt.int(Number(te.x || 0)),
        y: nbt.int(Number(te.y || 0)),
        z: nbt.int(Number(te.z || 0)),
        Items: nbt.list(TAG_COMPOUND, items)
      }));
    }
  }

  const biomes = level.Biomes instanceof Uint8Array && level.Biomes.length === 256
    ? level.Biomes : new Uint8Array(256).fill(1);

  const root = {
    Level: nbt.compound({
      V: nbt.byte(1),
      xPos: nbt.int(cx),
      zPos: nbt.int(cz),
      LastUpdate: nbt.long(0),
      InhabitedTime: nbt.long(0),
      TerrainPopulated: nbt.byte(1),
      LightPopulated: nbt.byte(1),
      Biomes: nbt.byteArray(biomes),
      HeightMap: nbt.intArray(heightMap),
      Sections: nbt.list(TAG_COMPOUND, outSections),
      Entities: nbt.list(TAG_COMPOUND, []),
      TileEntities: nbt.list(TAG_COMPOUND, tileEntities)
    })
  };
  if (targetLayout.dataVersion > 0) root.DataVersion = nbt.int(targetLayout.dataVersion);
  return { cx, cz, sections: outSections, data: encodeGzipNbt(nbt.compound(root)) };
}

function hashSeed(seedText) {
  if (!seedText) return BigInt(Date.now()) & 0x7FFFFFFFFFFFFFFFn;
  const trimmed = String(seedText).trim();
  if (/^-?\d{1,19}$/.test(trimmed)) {
    try { return BigInt(trimmed); } catch { /* fall through */ }
  }
  let h = 0n;
  for (let i = 0; i < trimmed.length; i++) {
    h = BigInt.asIntN(32, h * 31n + BigInt(trimmed.charCodeAt(i)));
  }
  return h;
}

function buildLevelDat(layout, {
  worldName = 'New World',
  gamemode = 'survival',
  worldGamemode = gamemode,
  difficulty = 'normal',
  worldType = 'default',
  allowCheats = false,
  keepInventory = false,
  seed = '',
  spawn = { x: 0, y: 67, z: 0 },
  initialized = false,
  voidWorld = false,
  gameRules = {}
} = {}) {
  const now = BigInt(Date.now());
  const genName = voidWorld ? 'flat' : (GENERATOR_NAMES[worldType] || 'default');
  const genOptions = voidWorld ? '3;minecraft:air;1;' : '';
  const dataFields = {
    version: nbt.int(19133),
    initialized: nbt.byte(initialized ? 1 : 0),
    LevelName: nbt.string(worldName),
    generatorName: nbt.string(genName),
    generatorVersion: nbt.int(genName === 'flat' ? 0 : 1),
    generatorOptions: nbt.string(genOptions),
    RandomSeed: nbt.long(hashSeed(seed)),
    MapFeatures: nbt.byte(voidWorld ? 0 : 1),
    LastPlayed: nbt.long(now),
    SizeOnDisk: nbt.long(0),
    allowCommands: nbt.byte(allowCheats ? 1 : 0),
    hardcore: nbt.byte(0),
    GameType: nbt.int(GAMEMODE_IDS[worldGamemode] ?? 0),
    Difficulty: nbt.byte(DIFFICULTY_IDS[difficulty] ?? 2),
    DifficultyLocked: nbt.byte(0),
    Time: nbt.long(0),
    DayTime: nbt.long(1000),
    SpawnX: nbt.int(spawn.x | 0),
    SpawnY: nbt.int(spawn.y | 0),
    SpawnZ: nbt.int(spawn.z | 0),
    raining: nbt.byte(0),
    rainTime: nbt.int(120000),
    thundering: nbt.byte(0),
    thunderTime: nbt.int(120000),
    clearWeatherTime: nbt.int(0),
    GameRules: nbt.compound({
      keepInventory: nbt.string(keepInventory ? 'true' : 'false'),
      doDaylightCycle: nbt.string('true'),
      doMobSpawning: nbt.string('true'),
      doFireTick: nbt.string('true'),
      mobGriefing: nbt.string('true'),
      naturalRegeneration: nbt.string('true'),
      commandBlockOutput: nbt.string('true'),
      spawnRadius: nbt.string(voidWorld ? '0' : '10'),
      ...Object.fromEntries(Object.entries(gameRules).map(([name, value]) => [name, nbt.string(value)]))
    })
  };
  if (voidWorld) {
    dataFields.Player = buildPlayerCompound({ spawn, gamemode });
  }
  if (layout.dataVersion > 0) {
    dataFields.DataVersion = nbt.int(layout.dataVersion);
    dataFields.Version = nbt.compound({
      Id: nbt.int(layout.dataVersion),
      Name: nbt.string(layout.version || '1.12.2'),
      Snapshot: nbt.byte(0)
    });
  }
  return encodeGzipNbt(nbt.compound({ Data: nbt.compound(dataFields) }));
}

function findIslandSpawn(hint, chunks) {
  const ground = new Set([1, 2, 3, 4, 5, 7, 12, 13, 24, 45, 49, 98, 159, 172]);
  const blockAt = (x, y, z) => {
    const section = chunks.get(`${x >> 4},${z >> 4}`)?.get(y >> 4);
    return section?.[((y & 15) << 8) | ((z & 15) << 4) | (x & 15)] ?? 0;
  };
  let spawn;
  let nearest = Infinity;
  for (let x = hint.x - 16; x <= hint.x + 16; x++) {
    for (let z = hint.z - 16; z <= hint.z + 16; z++) {
      for (let y = Math.max(1, hint.y - 16); y <= Math.min(254, hint.y + 16); y++) {
        const distance = (x - hint.x) ** 2 + (y - hint.y) ** 2 + (z - hint.z) ** 2;
        if (distance >= nearest || !ground.has(blockAt(x, y - 1, z)) || blockAt(x, y, z) || blockAt(x, y + 1, z)) continue;
        spawn = { x, y, z };
        nearest = distance;
      }
    }
  }
  if (!spawn) throw new Error('SkyBlock archive has no safe landing near the world spawn');
  return spawn;
}

/**
 * Converts a standard Minecraft Java Edition map `.zip` (Anvil `.mca` — both 1.8/1.12
 * and 1.13–1.20 Palette formats) into an Eaglercraft IndexedDB world bundle.
 */
function convertAnvilZipToEagler(zipBuffer, options = {}) {
  const version = options.version || '1.8.8';
  const layout = getStorageLayout(version);
  const zip = new AdmZip(zipBuffer);
  const entries = zip.getEntries().filter(e =>
    !e.isDirectory &&
    !e.entryName.startsWith('__MACOSX/') &&
    !path.posix.basename(e.entryName).startsWith('._')
  );

  const levelEntry = entries.find(e => /(?:^|\/)level\.dat$/i.test(e.entryName));
  if (!levelEntry) throw new Error('ZIP archive does not contain a Minecraft level.dat');

  const rootPrefix = levelEntry.entryName.replace(/level\.dat$/i, '');
  const srcLevel = readNbtBuffer(levelEntry.getData()).Data || {};
  const worldName = String(options.worldName || srcLevel.LevelName || 'SkyBlock').trim() || 'SkyBlock';
  const folderName = sanitizeFolderName(options.folderName || worldName);
  const srcPlayerPos = Array.isArray(srcLevel.Player?.Pos) ? srcLevel.Player.Pos : null;
  let spawn = {
    x: Number.isFinite(Number(srcLevel.SpawnX)) ? Number(srcLevel.SpawnX) : 0,
    y: srcPlayerPos && Number.isFinite(Number(srcPlayerPos[1]))
      ? Math.ceil(Number(srcPlayerPos[1]))
      : (Number.isFinite(Number(srcLevel.SpawnY)) ? Number(srcLevel.SpawnY) + 1 : 67),
    z: Number.isFinite(Number(srcLevel.SpawnZ)) ? Number(srcLevel.SpawnZ) : 0
  };

  const voidWorld = options.voidWorld !== false;
  const fixedSpawn = voidWorld && layout.version === '1.8.8';
  const worldPrefix = `${layout.worldsRoot}/${folderName}`;
  const chunkFiles = [];
  const seenChunks = new Set();
  const spawnChunks = new Map();

  for (const entry of entries) {
    if (!entry.entryName.startsWith(rootPrefix) || !entry.entryName.endsWith('.mca')) continue;
    const rel = entry.entryName.slice(rootPrefix.length);
    let dimFolder = null;
    if (/^region\/r\.-?\d+\.-?\d+\.mca$/i.test(rel)) dimFolder = 'level0';
    else if (/^DIM-1\/region\/r\.-?\d+\.-?\d+\.mca$/i.test(rel)) dimFolder = 'level-1';
    else if (/^DIM1\/region\/r\.-?\d+\.-?\d+\.mca$/i.test(rel)) dimFolder = 'level1';
    if (!dimFolder) continue;

    const buf = entry.getData();
    if (buf.length < 8192) continue;
    for (let i = 0; i < 1024; i++) {
      const off = ((buf[i * 4] << 16) | (buf[i * 4 + 1] << 8) | buf[i * 4 + 2]) * 4096;
      const secs = buf[i * 4 + 3];
      if (!off || !secs || off + 5 > buf.length) continue;
      const len = buf.readUInt32BE(off);
      const comp = buf[off + 4];
      if (len <= 1 || off + 4 + len > buf.length) continue;
      let rawChunk;
      try {
        const slice = buf.subarray(off + 5, off + 4 + len);
        if (comp === 2) rawChunk = zlib.inflateSync(slice);
        else if (comp === 1) rawChunk = zlib.gunzipSync(slice);
        else if (comp === 3) rawChunk = slice;
        else continue;
        const parsed = readNbtBuffer(rawChunk);
        const converted = convertChunkNbtToEagler(parsed, layout);
        if (!converted) continue;
        const chunkFile = `${worldPrefix}/${dimFolder}/${getChunkPath(converted.cx, converted.cz)}.dat`;
        if (seenChunks.has(chunkFile)) continue;
        seenChunks.add(chunkFile);
        chunkFiles.push({ path: chunkFile, data: converted.data });
        if (fixedSpawn && dimFolder === 'level0' &&
            Math.abs(converted.cx - (spawn.x >> 4)) <= 1 && Math.abs(converted.cz - (spawn.z >> 4)) <= 1) {
          spawnChunks.set(`${converted.cx},${converted.cz}`, new Map(
            converted.sections.map(({ value }) => [value.Y.value, value.Blocks.value])
          ));
        }
      } catch {
        // Skip malformed chunk slot
      }
    }
  }

  if (!chunkFiles.length) {
    throw new Error('No playable Minecraft chunks found inside map archive');
  }
  if (fixedSpawn) spawn = findIslandSpawn(spawn, spawnChunks);
  const levelDat = buildLevelDat(layout, {
    worldName,
    gamemode: options.gamemode,
    worldGamemode: fixedSpawn ? 'adventure' : options.gamemode,
    difficulty: options.difficulty || 'normal',
    worldType: options.worldType || 'skyblock',
    allowCheats: Boolean(options.allowCheats),
    keepInventory: Boolean(options.keepInventory),
    seed: options.seed || (srcLevel.RandomSeed !== undefined ? String(srcLevel.RandomSeed) : ''),
    spawn,
    initialized: true,
    voidWorld
  });
  const files = [{ path: `${worldPrefix}/level.dat`, data: levelDat }];
  const cleanPlayer = String(options.playerName || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16).toLowerCase();
  if (cleanPlayer && voidWorld) {
    files.push({
      path: `${worldPrefix}/player/${cleanPlayer}.dat`,
      data: encodeGzipNbt(buildPlayerCompound({ spawn, gamemode: options.gamemode }))
    });
  }
  files.push(...chunkFiles);

  return {
    version: layout.version,
    dbName: layout.dbName,
    storeName: layout.storeName,
    worldsListPath: layout.worldsListPath,
    worldsRoot: layout.worldsRoot,
    worldName,
    folderName,
    spawn,
    chunkCount: chunkFiles.length,
    source: 'web-skyblock-2.1',
    files
  };
}

/**
 * Generates an Eaglercraft-compatible `level.dat` world bundle for ANY world configured
 * in the Gaming tab (Default, Flat, Amplified, Large Biomes) so it appears pre-configured
 * in Eaglercraft's Singleplayer list with exact name, gamemode, difficulty, seed, and rules.
 */
function generateConfiguredWorld(options = {}) {
  const layout = getStorageLayout(options.version || '1.8.8');
  const worldName = String(options.worldName || 'Survival with Friends').trim() || 'Survival with Friends';
  const folderName = sanitizeFolderName(options.folderName || worldName);
  const levelDat = buildLevelDat(layout, {
    worldName,
    gamemode: options.gamemode || 'survival',
    difficulty: options.difficulty || 'normal',
    worldType: options.worldType || 'default',
    allowCheats: Boolean(options.allowCheats),
    keepInventory: Boolean(options.keepInventory),
    seed: options.seed || '',
    spawn: { x: 0, y: 64, z: 0 },
    initialized: false,
    voidWorld: false
  });
  const worldPrefix = `${layout.worldsRoot}/${folderName}`;
  return {
    version: layout.version,
    dbName: layout.dbName,
    storeName: layout.storeName,
    worldsListPath: layout.worldsListPath,
    worldsRoot: layout.worldsRoot,
    worldName,
    folderName,
    source: 'configured-world',
    files: [{ path: `${worldPrefix}/level.dat`, data: levelDat }]
  };
}

async function downloadWebSkyBlockZip(cacheDir, { fetchImpl } = {}) {
  const cacheFile = cacheDir ? path.join(cacheDir, 'skyblock-2.1.zip') : null;
  if (cacheFile && fs.existsSync(cacheFile)) {
    const cached = fs.readFileSync(cacheFile);
    if (cached.length > 1000 && cached[0] === 0x50 && cached[1] === 0x4b) return cached;
  }

  const doFetch = fetchImpl || fetch;
  let lastErr = null;
  for (const url of WEB_SKYBLOCK_SOURCES) {
    try {
      const res = await fetchBounded(doFetch, url, {
        max: MAX_WEB_MAP_BYTES,
        timeoutMs: WEB_MAP_TIMEOUT_MS,
        init: { headers: { 'User-Agent': 'Nexio-Browser/2.12' } }
      });
      if (!res.response?.ok) {
        lastErr = new Error(`HTTP ${res.response?.status || 0}`);
        continue;
      }
      if (res.truncated) {
        lastErr = new Error('Downloaded map exceeded maximum size');
        continue;
      }
      const buf = Buffer.from(res.bytes);
      if (buf.length < 1000 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
        lastErr = new Error('Downloaded file is not a valid ZIP archive');
        continue;
      }
      if (cacheFile) {
        fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
        const tmp = cacheFile + '.' + crypto.randomBytes(6).toString('hex') + '.tmp';
        fs.writeFileSync(tmp, buf);
        fs.renameSync(tmp, cacheFile);
      }
      return buf;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Could not download SkyBlock 2.1 map from the web');
}

async function prepareSkyBlockWorld(cacheDir, options = {}) {
  try {
    const zipBuf = await downloadWebSkyBlockZip(cacheDir, { fetchImpl: options.fetchImpl });
    return convertAnvilZipToEagler(zipBuf, {
      ...options,
      worldName: options.worldName || 'SkyBlock 2.1',
      voidWorld: true
    });
  } catch (err) {
    // Graceful offline fallback only if web map could not be fetched and no cache exists
    const fallback = generateSkyBlockWorld(options);
    return { ...fallback, source: 'offline-fallback', downloadError: err?.message || String(err) };
  }
}

/* ------------------------------------------------------------------ */
/*  Multi-chunk Void Map Builder (OneBlock, PvP Arena, Bridge PvP)    */
/* ------------------------------------------------------------------ */
function buildVoidMapBundle(layout, options, { spawn, defaultName, source, buildBlocks, scoreboard }) {
  const worldName = String(options.worldName || defaultName).trim() || defaultName;
  const folderName = sanitizeFolderName(options.folderName || worldName);
  const chunks = new Map();
  const getChunk = (cx, cz) => {
    const key = `${cx},${cz}`;
    let c = chunks.get(key);
    if (!c) {
      c = { cx, cz, sections: new Map(), tileEntities: [], entities: [], tileTicks: [] };
      chunks.set(key, c);
    }
    return c;
  };
  const setBlock = (wx, wy, wz, id, meta = 0) => {
    if (wy < 0 || wy > 255) return;
    const cx = Math.floor(wx / 16);
    const cz = Math.floor(wz / 16);
    const lx = ((wx % 16) + 16) % 16;
    const lz = ((wz % 16) + 16) % 16;
    const sy = wy >> 4;
    const ly = wy & 15;
    const c = getChunk(cx, cz);
    let sec = c.sections.get(sy);
    if (!sec) {
      sec = { y: sy, blocks: new Uint8Array(4096), data: new Uint8Array(2048), blockLight: new Uint8Array(2048), skyLight: new Uint8Array(2048).fill(0xFF) };
      c.sections.set(sy, sec);
    }
    const idx = (ly << 8) | (lz << 4) | lx;
    sec.blocks[idx] = id & 0xFF;
    setNibble(sec.data, idx, meta & 0x0F);
  };
  const chunkAt = (x, z) => getChunk(Math.floor(x / 16), Math.floor(z / 16));
  const addTileEntity = (x, z, entity) => chunkAt(x, z).tileEntities.push(nbt.compound(entity));
  const chestId = layout.chestId || (layout.dataVersion > 0 ? 'minecraft:chest' : 'Chest');
  const setChest = (wx, wy, wz, meta, items) => {
    setBlock(wx, wy, wz, 54, meta);
    addTileEntity(wx, wz, {
      id: nbt.string(chestId),
      x: nbt.int(wx),
      y: nbt.int(wy),
      z: nbt.int(wz),
      Items: nbt.list(TAG_COMPOUND, items.map((it, slot) => nbt.compound({
        Slot: nbt.byte(slot),
        id: nbt.string(it.id),
        Count: nbt.byte(it.count || 1),
        Damage: nbt.short(it.damage || 0)
      })))
    });
  };

  buildBlocks({
    setBlock, setChest, addTileEntity,
    addEntity: (x, z, fields) => chunkAt(x, z).entities.push(nbt.compound(fields)),
    addTileTick: (x, z, fields) => chunkAt(x, z).tileTicks.push(nbt.compound(fields))
  });

  const levelDat = buildLevelDat(layout, {
    worldName,
    gamemode: options.gamemode || 'survival',
    worldGamemode: options.worldGamemode,
    difficulty: options.difficulty || 'normal',
    worldType: options.worldType || 'flat',
    allowCheats: Boolean(options.allowCheats),
    keepInventory: Boolean(options.keepInventory),
    seed: options.seed || '',
    spawn,
    initialized: true,
    voidWorld: true,
    gameRules: options.gameRules
  });

  const worldPrefix = `${layout.worldsRoot}/${folderName}`;
  const files = [{ path: `${worldPrefix}/level.dat`, data: levelDat }];
  if (scoreboard) files.push({ path: `${worldPrefix}/data/scoreboard.dat`, data: scoreboard });
  const cleanPlayer = String(options.playerName || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16).toLowerCase();
  if (cleanPlayer) {
    files.push({
      path: `${worldPrefix}/player/${cleanPlayer}.dat`,
      data: encodeGzipNbt(buildPlayerCompound({ spawn, gamemode: options.gamemode || 'survival' }))
    });
  }

  for (const c of chunks.values()) {
    const heightMap = new Int32Array(256);
    const outSections = [];
    for (const sy of [...c.sections.keys()].sort((a, b) => a - b)) {
      const sec = c.sections.get(sy);
      for (let i = 0; i < 4096; i++) {
        if (sec.blocks[i] !== 0) {
          const wy = (sy << 4) + ((i >> 8) & 15) + 1;
          if (wy > heightMap[i & 255]) heightMap[i & 255] = wy;
        }
      }
      outSections.push(nbt.compound({
        Y: nbt.byte(sy),
        Blocks: nbt.byteArray(sec.blocks),
        Data: nbt.byteArray(sec.data),
        BlockLight: nbt.byteArray(sec.blockLight),
        SkyLight: nbt.byteArray(sec.skyLight)
      }));
    }
    const root = {
      Level: nbt.compound({
        V: nbt.byte(1),
        xPos: nbt.int(c.cx),
        zPos: nbt.int(c.cz),
        LastUpdate: nbt.long(0),
        InhabitedTime: nbt.long(0),
        TerrainPopulated: nbt.byte(1),
        LightPopulated: nbt.byte(1),
        Biomes: nbt.byteArray(new Uint8Array(256).fill(1)),
        HeightMap: nbt.intArray(heightMap),
        Sections: nbt.list(TAG_COMPOUND, outSections),
        Entities: nbt.list(TAG_COMPOUND, c.entities),
        TileEntities: nbt.list(TAG_COMPOUND, c.tileEntities),
        ...(c.tileTicks.length ? { TileTicks: nbt.list(TAG_COMPOUND, c.tileTicks) } : {})
      })
    };
    if (layout.dataVersion > 0) root.DataVersion = nbt.int(layout.dataVersion);
    files.push({
      path: `${worldPrefix}/level0/${getChunkPath(c.cx, c.cz)}.dat`,
      data: encodeGzipNbt(nbt.compound(root))
    });
  }

  return {
    version: layout.version,
    dbName: layout.dbName,
    storeName: layout.storeName,
    worldsListPath: layout.worldsListPath,
    worldsRoot: layout.worldsRoot,
    worldName,
    folderName,
    spawn,
    chunkCount: chunks.size,
    source,
    files
  };
}

function generateOneBlockWorld(options = {}) {
  const layout = getStorageLayout(options.version || '1.8.8');
  return buildVoidMapBundle(layout, options, {
    spawn: { x: 0, y: 65, z: 0 },
    defaultName: 'OneBlock SkyBlock',
    source: 'oneblock-skyblock',
    buildBlocks: ({ setBlock, setChest }) => {
      // Iconic OneBlock core: Bedrock anchor + Grass block + compact 3x3 safety lip & starter chest
      setBlock(0, 63, 0, 7, 0);   // Bedrock under OneBlock
      setBlock(0, 64, 0, 2, 0);   // The OneBlock (Grass)
      setBlock(1, 64, 0, 3, 0);   // Dirt support for starter chest
      setChest(1, 65, 0, 4, [
        { id: 'minecraft:wooden_pickaxe', count: 1 },
        { id: 'minecraft:ice', count: 2 },
        { id: 'minecraft:lava_bucket', count: 1 },
        { id: 'minecraft:sapling', count: 2, damage: 0 },
        { id: 'minecraft:dye', count: 8, damage: 15 },
        { id: 'minecraft:bread', count: 4 },
        { id: 'minecraft:dirt', count: 16 }
      ]);
    }
  });
}

function generatePvpArenaWorld(options = {}) {
  const layout = getStorageLayout(options.version || '1.8.8');
  return buildVoidMapBundle(layout, options, {
    spawn: { x: 0, y: 66, z: 0 },
    defaultName: 'PvP Duels Arena',
    source: 'pvp-duels-arena',
    buildBlocks: ({ setBlock, setChest }) => {
      const R = 16;
      for (let x = -R; x <= R; x++) {
        for (let z = -R; z <= R; z++) {
          setBlock(x, 63, z, 7, 0); // Unbreakable Bedrock under-floor
          const isEdge = Math.abs(x) === R || Math.abs(z) === R;
          if (isEdge) {
            setBlock(x, 64, z, 98, 0); // Stone Bricks
            setBlock(x, 65, z, 98, 0);
            setBlock(x, 66, z, 24, 0); // Sandstone trim
            if ((Math.abs(x) === R && Math.abs(z) === R) || x === 0 || z === 0) {
              setBlock(x, 67, z, 89, 0); // Glowstone lamps
            }
          } else {
            const checker = ((x + z) & 1) === 0;
            setBlock(x, 64, z, checker ? 98 : 24, 0);
          }
        }
      }
      // Center Obsidian platform
      for (let x = -1; x <= 1; x++) {
        for (let z = -1; z <= 1; z++) {
          setBlock(x, 65, z, 49, 0);
        }
      }
      // 4 symmetrical cover pillars
      for (const px of [-7, 7]) {
        for (const pz of [-7, 7]) {
          for (let y = 65; y <= 68; y++) setBlock(px, y, pz, 98, 0);
          setBlock(px, 69, pz, 89, 0);
        }
      }
      // 2 stocked PvP Kit Chests on opposite sides
      const pvpKit = [
        { id: 'minecraft:diamond_sword', count: 1 },
        { id: 'minecraft:iron_sword', count: 1 },
        { id: 'minecraft:bow', count: 1 },
        { id: 'minecraft:arrow', count: 32 },
        { id: 'minecraft:golden_apple', count: 4 },
        { id: 'minecraft:cooked_beef', count: 16 },
        { id: 'minecraft:iron_helmet', count: 1 },
        { id: 'minecraft:iron_chestplate', count: 1 },
        { id: 'minecraft:iron_leggings', count: 1 },
        { id: 'minecraft:iron_boots', count: 1 },
        { id: 'minecraft:cobblestone', count: 32 }
      ];
      setChest(-12, 65, 0, 5, pvpKit);
      setChest(12, 65, 0, 4, pvpKit);
    }
  });
}

function generateBridgePvpWorld(options = {}) {
  const version = options.version || '1.8.8';
  const layout = getStorageLayout(version);
  const requestedPlayers = options.players ?? options.playerCount ?? options.maxPlayers;
  const cfg = resolveBridgeConfig(requestedPlayers, options.worldType);
  const defaultName = cfg.players === 4 ? 'Bridge Duos' : cfg.players === 2 ? 'Bridge PvP' : `Bridge ${cfg.label}`;
  const bridgeMeta = {
    worldType: cfg.worldType,
    players: cfg.players,
    maxPlayers: cfg.players,
    mode: cfg.mode,
    balanced: cfg.balanced,
    teamSizes: cfg.teamSizes,
    spectatorSpawn: cfg.spectatorSpawn
  };

  if (layout.version === '1.8.8') {
    const bundle = buildVoidMapBundle(layout, {
      ...options,
      gamemode: 'adventure',
      difficulty: 'normal',
      keepInventory: false,
      gameRules: {
        bedSpawnPoint: 'false',
        commandBlockOutput: 'false',
        doDaylightCycle: 'false',
        doMobSpawning: 'false',
        doTileDrops: 'false',
        doWeatherCycle: 'false',
        loadSpawnChunks: 'true',
        logAdminCommands: 'false',
        sendCommandFeedback: 'false'
      }
    }, {
      spawn: lobby,
      defaultName,
      source: 'bridge-pvp',
      buildBlocks: builder => buildBridgePvp(builder, cfg.players, options.playerName, cfg.worldType),
      scoreboard: bridgeScoreboard(cfg.players, cfg.worldType)
    });
    return {
      ...bundle,
      ...bridgeMeta,
      teams: cfg.teams,
      automated: true
    };
  }

  // Non-1.8.8 static Bridge arena (1.12.2 / 1.21+): scale island width safely for team sizes
  // and return explicit team spawn positions with bedrock under-floor void protection.
  const maxTeamSize = Math.max(1, cfg.teamSizes.blue, cfg.teamSizes.red);
  const islandHalfZ = Math.min(6, Math.max(3, maxTeamSize + 1));
  const blueOffsets = getTeamSpawnOffsets(cfg.teamSizes.blue).map(z => Math.max(-islandHalfZ + 1, Math.min(islandHalfZ - 1, z)));
  const redOffsets = getTeamSpawnOffsets(cfg.teamSizes.red).map(z => Math.max(-islandHalfZ + 1, Math.min(islandHalfZ - 1, z)));
  const staticTeams = [
    { name: 'Blue', color: 'blue', count: cfg.teamSizes.blue, spawns: blueOffsets.map(z => ({ x: -14, y: 65, z, yaw: -90 })) },
    { name: 'Red', color: 'red', count: cfg.teamSizes.red, spawns: redOffsets.map(z => ({ x: 14, y: 65, z, yaw: 90 })) }
  ];
  const bundle = buildVoidMapBundle(layout, options, {
    spawn: { x: -14, y: 65, z: 0 },
    defaultName,
    source: 'bridge-pvp',
    buildBlocks: ({ setBlock, setChest }) => {
      // Blue island (x: -18..-12) & Red island (x: 12..18) scaled to fit team spawns
      for (let z = -islandHalfZ; z <= islandHalfZ; z++) {
        for (let x = -18; x <= -12; x++) {
          setBlock(x, 63, z, 7, 0);
          setBlock(x, 64, z, 159, 11); // Blue Stained Clay
        }
        for (let x = 12; x <= 18; x++) {
          setBlock(x, 63, z, 7, 0);
          setBlock(x, 64, z, 159, 14); // Red Stained Clay
        }
      }
      // 1-block-wide bridge (x: -11..11, z: 0)
      for (let x = -11; x <= 11; x++) {
        setBlock(x, 64, 0, 24, 0); // Sandstone bridge
      }
      // 3x3 center fighting pad
      for (let x = -1; x <= 1; x++) {
        for (let z = -1; z <= 1; z++) {
          setBlock(x, 64, z, 49, 0); // Obsidian center
        }
      }
      const bridgeKit = [
        { id: 'minecraft:iron_sword', count: 1 },
        { id: 'minecraft:iron_pickaxe', count: 1 },
        { id: 'minecraft:bow', count: 1 },
        { id: 'minecraft:arrow', count: 16 },
        { id: 'minecraft:sandstone', count: 64 },
        { id: 'minecraft:golden_apple', count: 4 },
        { id: 'minecraft:cooked_beef', count: 16 }
      ];
      setChest(-16, 65, 0, 5, bridgeKit);
      setChest(16, 65, 0, 4, bridgeKit);
    }
  });
  return {
    ...bundle,
    ...bridgeMeta,
    teams: staticTeams,
    automated: false
  };
}

module.exports = {
  WEB_SKYBLOCK_SOURCES,
  readNbtBuffer,
  convertAnvilZipToEagler,
  generateConfiguredWorld,
  generateOneBlockWorld,
  generatePvpArenaWorld,
  generateBridgePvpWorld,
  downloadWebSkyBlockZip,
  prepareSkyBlockWorld,
  buildIndexedDbInstallScript
};
