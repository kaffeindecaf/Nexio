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
  buildIndexedDbInstallScript,
  encodeGzipNbt,
  nbt
} = require('./eagler-skyblock');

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
  return { cx, cz, data: encodeGzipNbt(nbt.compound(root)) };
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
  difficulty = 'normal',
  worldType = 'default',
  allowCheats = false,
  keepInventory = false,
  seed = '',
  spawn = { x: 0, y: 66, z: 0 },
  initialized = false,
  voidWorld = false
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
    GameType: nbt.int(GAMEMODE_IDS[gamemode] ?? 0),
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
      commandBlockOutput: nbt.string('true')
    })
  };
  if (layout.dataVersion > 0) dataFields.DataVersion = nbt.int(layout.dataVersion);
  return encodeGzipNbt(nbt.compound({ Data: nbt.compound(dataFields) }));
}

/**
 * Converts a standard Minecraft Java Edition map `.zip` (Anvil `.mca` — both 1.8/1.12
 * and 1.13–1.20 Palette formats) into an Eaglercraft IndexedDB world bundle.
 */
function convertAnvilZipToEagler(zipBuffer, options = {}) {
  const layout = getStorageLayout(options.version || '1.8.8');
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
  const spawn = {
    x: Number.isFinite(Number(srcLevel.SpawnX)) ? Number(srcLevel.SpawnX) : 0,
    y: Number.isFinite(Number(srcLevel.SpawnY)) ? Number(srcLevel.SpawnY) : 66,
    z: Number.isFinite(Number(srcLevel.SpawnZ)) ? Number(srcLevel.SpawnZ) : 0
  };

  const levelDat = buildLevelDat(layout, {
    worldName,
    gamemode: options.gamemode || 'survival',
    difficulty: options.difficulty || 'normal',
    worldType: options.worldType || 'skyblock',
    allowCheats: Boolean(options.allowCheats),
    keepInventory: Boolean(options.keepInventory),
    seed: options.seed || (srcLevel.RandomSeed !== undefined ? String(srcLevel.RandomSeed) : ''),
    spawn,
    initialized: true,
    voidWorld: options.voidWorld !== false
  });

  const worldPrefix = `${layout.worldsRoot}/${folderName}`;
  const files = [{ path: `${worldPrefix}/level.dat`, data: levelDat }];
  const seenChunks = new Set();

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
        files.push({ path: chunkFile, data: converted.data });
      } catch {
        // Skip malformed chunk slot
      }
    }
  }

  if (files.length <= 1) {
    throw new Error('No playable Minecraft chunks found inside map archive');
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
    chunkCount: files.length - 1,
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

module.exports = {
  WEB_SKYBLOCK_SOURCES,
  readNbtBuffer,
  convertAnvilZipToEagler,
  generateConfiguredWorld,
  downloadWebSkyBlockZip,
  prepareSkyBlockWorld,
  buildIndexedDbInstallScript
};
