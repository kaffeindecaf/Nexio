'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  lobby,
  getTeamSpawnOffsets,
  resolveBridgeConfig,
  bridgeScoreboard,
  buildBridgePvp
} = require('../lib/eagler-bridge-pvp');
const { readNbtBuffer, generateBridgePvpWorld } = require('../lib/eagler-world-converter');

function collectBridgeWorld(players, owner, worldType) {
  const blocks = new Map();
  const tileEntities = [];
  const entities = [];
  const tileTicks = [];
  const cfg = buildBridgePvp({
    setBlock: (x, y, z, id, meta = 0) => blocks.set(`${x},${y},${z}`, { id, meta }),
    addTileEntity: (x, z, te) => tileEntities.push(te),
    addEntity: (x, z, ent) => entities.push(ent),
    addTileTick: (x, z, tt) => tileTicks.push(tt)
  }, players, owner, worldType);
  return { cfg, blocks, tileEntities, entities, tileTicks };
}

test('resolveBridgeConfig balances even teams, assigns 2v1/3v2 for odd counts, and clamps extremes', () => {
  const solo = resolveBridgeConfig(1);
  assert.equal(solo.players, 1);
  assert.equal(solo.mode, 'solo');
  assert.equal(solo.teamSizes.blue, 1);
  assert.equal(solo.teamSizes.red, 0);
  assert.equal(solo.balanced, false);

  const duel = resolveBridgeConfig(2, 'bridge-pvp');
  assert.equal(duel.players, 2);
  assert.equal(duel.mode, '1v1');
  assert.equal(duel.teamSizes.blue, 1);
  assert.equal(duel.teamSizes.red, 1);
  assert.equal(duel.balanced, true);

  const three = resolveBridgeConfig(3, 'bridge-pvp');
  assert.equal(three.players, 3);
  assert.equal(three.mode, '2v1');
  assert.equal(three.teamSizes.blue, 2);
  assert.equal(three.teamSizes.red, 1);
  assert.equal(three.balanced, false);
  assert.equal(three.signTitle, 'BRIDGE 2V1');

  const duos = resolveBridgeConfig(undefined, 'bridge-duos');
  assert.equal(duos.players, 4);
  assert.equal(duos.mode, '2v2');
  assert.equal(duos.balanced, true);
  assert.equal(duos.signTitle, 'BRIDGE DUOS');

  const five = resolveBridgeConfig(5);
  assert.equal(five.players, 5);
  assert.equal(five.mode, '3v2');
  assert.equal(five.teamSizes.blue, 3);
  assert.equal(five.teamSizes.red, 2);
  assert.equal(five.balanced, false);

  const six = resolveBridgeConfig(6);
  assert.equal(six.players, 6);
  assert.equal(six.mode, '3v3');
  assert.equal(six.teamSizes.blue, 3);
  assert.equal(six.teamSizes.red, 3);
  assert.equal(six.balanced, true);

  assert.equal(resolveBridgeConfig(0, 'bridge-pvp').players, 2);
  assert.equal(resolveBridgeConfig(-4, 'bridge-duos').players, 4);
  assert.equal(resolveBridgeConfig(99).players, 16);
});

test('getTeamSpawnOffsets produces unique, in-bounds z coordinates up to 9 per team', () => {
  for (let n = 0; n <= 9; n++) {
    const offsets = getTeamSpawnOffsets(n);
    assert.equal(offsets.length, n);
    assert.equal(new Set(offsets).size, n, `expected unique offsets for team size ${n}`);
    for (const z of offsets) {
      assert.ok(z >= -4 && z <= 4, `offset ${z} must stay inside island walls`);
    }
  }
});

test('buildBridgePvp handles 1, 2, 3, 4, 5, 6, and 8 players with valid integer scoreboard checks and spawn-chunk limits', () => {
  for (const players of [1, 2, 3, 4, 5, 6, 8]) {
    const { cfg, blocks, tileEntities, entities, tileTicks } = collectBridgeWorld(players, 'Owner');
    const commands = tileEntities.filter(te => te.Command).map(te => te.Command.value);

    // Every generated command block must stay within the single spawn chunk rail limit
    assert.ok(commands.length <= 14 * 16, `program too long for ${players} players: ${commands.length}`);
    assert.equal(entities.length, 1);
    assert.equal(tileTicks.length, 1);

    // Never emit fractional Minecraft scoreboard selectors (e.g. score_bp_blue=0.5)
    for (const cmd of commands) {
      assert.ok(!/score_bp_[a-z]+(?:_min)?=-?\d+\.\d+/.test(cmd), `fractional selector in: ${cmd}`);
      assert.ok(!/score_bp_[a-z]+(?:_min)?=-\d+/.test(cmd), `negative selector in: ${cmd}`);
    }

    // Lobby stand has solid block underneath
    assert.ok(blocks.get(`${lobby.x},${lobby.y - 1},${lobby.z}`));
    assert.equal(blocks.get(`${lobby.x},${lobby.y},${lobby.z}`), undefined);

    // Team join counts match exact teamSizes
    const blueJoins = commands.filter(cmd => cmd.includes('scoreboard teams join Blue ')).length;
    const redJoins = commands.filter(cmd => cmd.includes('scoreboard teams join Red ')).length;
    assert.equal(blueJoins, cfg.teamSizes.blue, `Blue join count mismatch for ${players} players`);
    assert.equal(redJoins, cfg.teamSizes.red, `Red join count mismatch for ${players} players`);

    // Every spawn coordinate has solid floor and open headroom, and stays inside island walls
    for (const team of cfg.teams) {
      const seenZ = new Set();
      for (const sp of team.spawns) {
        const bx = Math.floor(sp.x - 0.5);
        const bz = Math.floor(sp.z - 0.5);
        assert.ok(Math.abs(bz) <= 4, `spawn z=${bz} out of safe bounds for ${players}p ${team.name}`);
        assert.ok(!seenZ.has(bz), `colliding spawn z=${bz} for ${players}p ${team.name}`);
        seenZ.add(bz);
        assert.ok(blocks.get(`${bx},64,${bz}`), `missing floor under ${team.name} spawn (${bx},64,${bz})`);
        assert.equal(blocks.get(`${bx},65,${bz}`), undefined, `blocked feet at ${team.name} spawn (${bx},65,${bz})`);
      }
    }

    // Solo mode must not forfeit for missing Red rival
    if (players === 1) {
      assert.ok(!commands.some(cmd => cmd.includes('score_bp_red=')));
    } else {
      assert.ok(commands.some(cmd => cmd.includes('score_bp_blue=')));
      assert.ok(commands.some(cmd => cmd.includes('score_bp_red=')));
    }

    // Cage width never overwrites the quartz border walls at z = ±6
    assert.ok(cfg.cageHalfWidth >= 1 && cfg.cageHalfWidth <= 5);

    // Scoreboard NBT header uses valid mode label
    const board = readNbtBuffer(bridgeScoreboard(players)).data;
    const lobbyObj = board.Objectives.find(o => o.Name === 'bp_lobby');
    assert.equal(lobbyObj.DisplayName, `Bridge ${cfg.label} | ${cfg.players} needed`);
  }
});

test('generateBridgePvpWorld supports 1.8, 1.8.8, 1.12.2, and 1.21 with proper metadata and safe team spawns', () => {
  const b18 = generateBridgePvpWorld({ version: '1.8', worldType: 'bridge-pvp', players: 3, playerName: 'Host1' });
  assert.equal(b18.version, '1.8.8');
  assert.equal(b18.automated, true);
  assert.equal(b18.players, 3);
  assert.equal(b18.mode, '2v1');
  assert.equal(b18.balanced, false);
  assert.deepEqual(b18.teamSizes, { blue: 2, red: 1 });
  assert.ok(b18.files.some(f => f.path.endsWith('/data/scoreboard.dat')));

  for (const version of ['1.12.2', '1.21']) {
    const b = generateBridgePvpWorld({ version, worldType: 'bridge-duos', players: 4 });
    assert.equal(b.version, '1.12.2');
    assert.equal(b.automated, false);
    assert.equal(b.worldName, 'Bridge Duos');
    assert.equal(b.players, 4);
    assert.equal(b.mode, '2v2');
    assert.equal(b.balanced, true);
    assert.equal(b.teams[0].spawns.length, 2);
    assert.equal(b.teams[1].spawns.length, 2);
    assert.ok(!b.files.some(f => f.path.endsWith('/data/scoreboard.dat')));

    const level = readNbtBuffer(b.files[0].data).Data;
    assert.equal(level.DataVersion, 1343);
    assert.equal(level.Version.Id, 1343);

    const chunks = b.files.filter(f => f.path.includes('/level0/')).map(f => readNbtBuffer(f.data).Level);
    const blockAt = (x, y, z) => {
      const c = chunks.find(ch => ch.xPos === Math.floor(x / 16) && ch.zPos === Math.floor(z / 16));
      const s = c?.Sections.find(sec => sec.Y === (y >> 4));
      return s?.Blocks[((y & 15) << 8) | (((z % 16) + 16) % 16 << 4) | (((x % 16) + 16) % 16)] ?? 0;
    };
    for (const team of b.teams) {
      for (const sp of team.spawns) {
        assert.equal(blockAt(sp.x, 63, sp.z), 7, 'bedrock void protection under static spawn');
        assert.equal(blockAt(sp.x, 64, sp.z), 159, 'clay floor under static spawn');
        assert.equal(blockAt(sp.x, 65, sp.z), 0, 'air at static spawn feet');
      }
    }
  }
});

test('generateBridgePvpWorld is deterministic for identical inputs (ignoring LastPlayed timestamp)', () => {
  const a = generateBridgePvpWorld({ version: '1.8.8', worldType: 'bridge-pvp', players: 3, playerName: 'Tester', seed: 'fixed' });
  const b = generateBridgePvpWorld({ version: '1.8.8', worldType: 'bridge-pvp', players: 3, playerName: 'Tester', seed: 'fixed' });
  assert.equal(a.files.length, b.files.length);
  for (let i = 0; i < a.files.length; i++) {
    assert.equal(a.files[i].path, b.files[i].path);
    if (a.files[i].path.endsWith('/level.dat')) continue;
    assert.ok(a.files[i].data.equals(b.files[i].data), `non-deterministic file: ${a.files[i].path}`);
  }
});
