'use strict';

const { encodeGzipNbt, nbt } = require('./eagler-skyblock');

const lobby = { x: 0, y: 76, z: -24 };
const winningScore = 5;
const teams = [
  { name: 'Blue', label: '§9Blue', color: 'blue', dye: 11, leather: 3097343, start: -34, goal: 39, yaw: -90 },
  { name: 'Red', label: '§cRed', color: 'red', dye: 14, leather: 15548997, start: 34, goal: -39, yaw: 90 }
];
const objectives = {
  goals: 'dummy', phase: 'dummy', ticks: 'dummy', online: 'dummy',
  blue: 'dummy', red: 'dummy', point: 'dummy', kit: 'dummy', safe: 'dummy', deaths: 'deathCount',
  reload: 'dummy', ready: 'dummy', start: 'dummy', lane: 'dummy', lobby: 'dummy', pad: 'dummy'
};
const score = key => `bp_${key}`;

function getTeamSpawnOffsets(count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n === 0) return [];
  if (n === 1) return [0];
  if (n === 2) return [-1, 1];
  if (n === 3) return [-2, 0, 2];
  if (n === 4) return [-3, -1, 1, 3];
  if (n === 5) return [-4, -2, 0, 2, 4];
  const slots = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
  return Array.from({ length: n }, (_, i) => slots[i % slots.length]);
}

function resolveBridgeConfig(rawPlayers, worldType = 'bridge-pvp') {
  const defaultCount = worldType === 'bridge-duos' ? 4 : 2;
  const parsed = Number(rawPlayers);
  const players = Number.isFinite(parsed) && parsed >= 1
    ? Math.min(16, Math.max(1, Math.floor(parsed)))
    : defaultCount;
  const blueCount = Math.ceil(players / 2);
  const redCount = Math.floor(players / 2);
  const balanced = blueCount === redCount && players >= 2;
  const mode = players === 1 ? 'solo' : `${blueCount}v${redCount}`;
  let label;
  if (players === 1) label = 'Solo';
  else if (players === 2) label = 'Duel';
  else if (players === 4) label = 'Duos';
  else label = mode;
  const signTitle = `BRIDGE ${label.toUpperCase()}`;
  const blueOffsets = getTeamSpawnOffsets(blueCount);
  const redOffsets = getTeamSpawnOffsets(redCount);
  const maxOffset = Math.max(0, ...blueOffsets.map(Math.abs), ...redOffsets.map(Math.abs));
  const cageHalfWidth = Math.min(5, maxOffset + 1);
  const blueSpawns = blueOffsets.map(offset => ({ x: teams[0].start + 0.5, y: 65, z: offset + 0.5, yaw: teams[0].yaw }));
  const redSpawns = redOffsets.map(offset => ({ x: teams[1].start + 0.5, y: 65, z: offset + 0.5, yaw: teams[1].yaw }));
  return {
    players,
    worldType: worldType === 'bridge-duos' ? 'bridge-duos' : 'bridge-pvp',
    mode,
    label,
    signTitle,
    balanced,
    cageHalfWidth,
    spectatorSpawn: { ...lobby },
    teamSizes: { blue: blueCount, red: redCount },
    offsets: { blue: blueOffsets, red: redOffsets },
    teams: [
      { name: 'Blue', color: 'blue', count: blueCount, spawns: blueSpawns },
      { name: 'Red', color: 'red', count: redCount, spawns: redSpawns }
    ]
  };
}

function bridgeScoreboard(players, worldType) {
  const cfg = resolveBridgeConfig(players, worldType);
  return encodeGzipNbt(nbt.compound({
    data: nbt.compound({
      Objectives: nbt.list(10, Object.entries(objectives).map(([key, criteria]) => nbt.compound({
        Name: nbt.string(score(key)),
        CriteriaName: nbt.string(criteria),
        DisplayName: nbt.string(key === 'goals' ? `Bridge PvP | First to ${winningScore}` :
          key === 'lobby' ? `Bridge ${cfg.label} | ${cfg.players} needed` : key),
        RenderType: nbt.string('integer')
      }))),
      PlayerScores: nbt.list(10, teams.map(({ label }) => nbt.compound({
        Name: nbt.string(label), Objective: nbt.string(score('goals')), Score: nbt.int(0)
      }))),
      DisplaySlots: nbt.compound({ slot_1: nbt.string(score('lobby')) }),
      Teams: nbt.list(10, teams.map(({ name, color }) => nbt.compound({
        Name: nbt.string(name), DisplayName: nbt.string(name), TeamColor: nbt.string(color),
        Prefix: nbt.string(color === 'blue' ? '§9' : '§c'), Suffix: nbt.string('§r'),
        AllowFriendlyFire: nbt.byte(0), SeeFriendlyInvisibles: nbt.byte(0),
        NameTagVisibility: nbt.string('always'),
        Players: nbt.list(8, [])
      })))
    })
  }));
}

function buildArena(setBlock) {
  const place = (x, y, z, id, meta = 0) => {
    setBlock(x, y, z, id, meta);
    setBlock(x, y - 48, z, id, meta); // Clean copy used to reset the arena between matches.
  };
  for (let x = -28; x <= 28; x++) {
    place(x, 64, 0, 159, x < 0 ? 11 : x > 0 ? 14 : 0);
    place(x, 63, 0, 7);
  }
  for (const { start, dye } of teams) {
    const side = Math.sign(start);
    for (let x = 29; x <= 43; x++) {
      for (let z = -6; z <= 6; z++) {
        const pit = x >= 38 && x <= 40 && Math.abs(z) <= 1;
        const floor = pit ? 58 : 64;
        const rim = x >= 37 && x <= 41 && Math.abs(z) <= 2;
        if (rim && !pit) {
          for (let y = 58; y < 64; y++) place(side * x, y, z, 95, dye);
        }
        place(side * x, floor, z, pit ? 169 : rim ? 155 : 159, pit || rim ? 0 : dye);
        place(side * x, floor - 1, z, 7);
        if (pit) continue;
        if (x === 43 || Math.abs(z) === 6) {
          place(side * x, 65, z, 155);
          if (x % 4 === 3 && Math.abs(z) === 6) place(side * x, 66, z, 169);
        }
        if (x >= 38 && x <= 40 && Math.abs(z) === 2) {
          for (let y = 65; y <= 68; y++) place(side * x, y, z, 155);
          place(side * x, 69, z, 169);
        }
        if (x === 39 && Math.abs(z) === 3) {
          for (let y = 65; y <= 71; y++) place(side * x, y, z, 155);
          place(side * x, 72, z, 169);
        }
        if (x === 39 && Math.abs(z) < 3) {
          place(side * x, 71, z, 95, dye);
          place(side * x, 72, z, 35, dye);
          place(side * x, 73 + Math.abs(z), z, 169);
        }
        if (x === 32 && Math.abs(z) === 6) {
          for (let y = 66; y <= 73; y++) place(side * x, y, z, 85);
          for (let i = 1; i <= 4; i++) {
            place(side * (x + i), 73, z, 35, dye);
            place(side * (x + i), 72, z, 35, i === 3 ? 0 : dye);
            if (i !== 4) place(side * (x + i), 71, z, 35, dye);
          }
        }
      }
    }
  }
  for (let x = -7; x <= 7; x++) {
    for (let z = -29; z <= -18; z++) {
      const edge = Math.abs(x) === 7 || z === -29 || z === -18;
      setBlock(x, 74, z, 7);
      setBlock(x, 75, z, edge ? 169 : 155);
      if (edge) setBlock(x, 76, z, 160, x < 0 ? 11 : 14);
      if (z >= -23 && z <= -20 && Math.abs(x) >= 2 && Math.abs(x) <= 5) {
        setBlock(x, 75, z, x < 0 ? 133 : 41);
      }
    }
  }
}

function buildBridgeCommands(players, owner, worldType) {
  const cfg = resolveBridgeConfig(players, worldType);
  const playerCount = cfg.players;
  const marker = '@e[type=ArmorStand,name=BridgeControl,c=1]';
  const commands = [];
  const set = (key, value, target = marker) => `scoreboard players set ${target} ${score(key)} ${value}`;
  const add = (key, value, target = marker) => `scoreboard players add ${target} ${score(key)} ${value}`;
  const tickDown = `scoreboard players remove ${marker} ${score('ticks')} 1`;
  const eq = (key, value) => `score_${score(key)}_min=${value},score_${score(key)}=${value}`;
  const min = (key, value) => `score_${score(key)}_min=${value}`;
  const when = (conditions, ...steps) => {
    for (const step of steps) commands.push(`execute ${marker.slice(0, -1)},${conditions.join(',')}] ~ ~ ~ ${step}`);
  };
  const title = (text, color = 'white', channel = 'title') =>
    `title @a ${channel} ${JSON.stringify({ text, color })}`;
  const sound = (id, pitch) => `execute @a ~ ~ ~ playsound ${id} @p ~ ~ ~ 0.7 ${pitch}`;
  const width = cfg.cageHalfWidth;
  const cage = ({ start, dye }, closed) =>
    `fill ${start - 1} 65 -${width} ${start + 1} 68 ${width} minecraft:${closed ? 'stained_glass ' + dye + ' hollow' : 'air'}`;

  // The host runs this sequence every two game ticks. Each phase transition is last in its group.
  const waiting = eq('phase', 0);
  const setup = eq('phase', 1);
  const countdown = eq('phase', 2);
  const playing = eq('phase', 3);
  const finished = eq('phase', 4);
  const celebration = eq('phase', 6);
  commands.push(add('phase', 0), set('online', 0),
    `execute @a ~ ~ ~ ${add('online', 1)}`,
    set('blue', 0), set('red', 0));
  for (const { name } of teams) {
    commands.push(`execute @a[team=${name}] ~ ~ ~ ${add(name.toLowerCase(), 1)}`);
  }
  for (const side of ['blue', 'red']) {
    const teamTarget = cfg.teamSizes[side];
    if (teamTarget <= 0) continue; // Solo mode has no rival team.
    // Integer forfeit threshold: 2v2 keeps 1-player threshold; odd/larger teams forfeit when empty.
    const forfeitAt = playerCount === 4 ? 1 : 0;
    when([min('phase', 1), `score_bp_${side}=${forfeitAt}`],
      title('Waiting for a rival', 'yellow'), set('phase', 5));
  }
  when([finished], tickDown);
  when([finished, eq('ticks', 0)], set('phase', 5));
  when([eq('phase', 5)],
    'clear @a[team=!]',
    'tp @a 0.5 76 -23.5 0 0',
    'spawnpoint @a 0 76 -24',
    'scoreboard objectives setdisplay sidebar bp_lobby',
    ...teams.map(team => cage(team, false)),
    'scoreboard teams empty Blue', 'scoreboard teams empty Red',
    set('phase', 0));

  commands.push(
    ...[0, 1, 3].map(mode => `gamemode adventure @a[team=,m=${mode}]`),
    `tp @a[team=,x=${lobby.x},y=${lobby.y},z=${lobby.z},rm=10] 0.5 ${lobby.y} ${lobby.z + 0.5} 0 0`
  );
  // Standing on emerald opts in. Only the world owner can start a full room from gold.
  when([waiting], set('start', 0), set('ready', 0), set('lane', 0, '@a'),
    add('pad', 0, '@a'),
    set('lane', 1, '@a[x=-5,y=76,z=-23,dx=3,dy=2,dz=3]'),
    `tellraw @a[${eq('lane', 1)},${eq('pad', 0)}] {"text":"Ready! Stay on green until the countdown.","color":"green"}`,
    `tellraw @a[${eq('lane', 0)},${eq('pad', 1)}] {"text":"You left the ready pad.","color":"yellow"}`,
    set('pad', 1, `@a[${eq('lane', 1)}]`), set('pad', 0, `@a[${eq('lane', 0)}]`),
    `execute @a[${eq('lane', 1)}] ~ ~ ~ ${add('ready', 1)}`,
    'scoreboard players operation Players bp_lobby = ' + marker + ' bp_online',
    'scoreboard players operation Ready bp_lobby = ' + marker + ' bp_ready');
  when([waiting, min('ready', playerCount)], set('start', 1));
  if (owner) {
    when([waiting, min('online', playerCount)],
      `execute @p[name=${owner},x=2,y=76,z=-23,dx=3,dy=2,dz=3] ~ ~ ~ ${set('start', 2)}`);
  }
  const starting = [waiting, min('start', 1)];
  if (owner) when([waiting, eq('start', 2)], set('lane', 1, '@a'), set('lane', 2, `@p[name=${owner}]`));
  for (let i = 0; i < playerCount; i++) {
    const team = teams[i % 2];
    const lane = 2 + Math.floor(i / 2);
    when(i === 0 ? [waiting, eq('start', 1)] : starting, set('lane', lane, `@p[team=,${eq('lane', 1)}]`));
    when(starting, `scoreboard teams join ${team.name} @p[team=,${eq('lane', lane)}]`);
  }
  when(starting,
    set('pad', 0, '@a'),
    set('reload', 0),
    ...teams.map(({ label }) => set('goals', 0, label)),
    'scoreboard objectives setdisplay sidebar bp_goals',
    'clone -43 7 -8 -1 32 8 -43 55 -8',
    'clone 0 7 -8 43 32 8 0 55 -8',
    'title @a times 0 20 4',
    set('phase', 1));
  when([celebration], tickDown);
  when([celebration, eq('ticks', 0)], set('phase', 1));
  when([setup],
    'gamemode adventure @a[team=!]',
    ...teams.map(team => cage(team, true)),
    'kill @e[type=Arrow]', 'kill @e[type=Item]',
    set('kit', 1, '@a[team=!]'), set('ticks', 51), set('phase', 2));
  when([countdown], tickDown);
  for (let seconds = 5; seconds > 0; seconds--) {
    when([countdown, eq('ticks', seconds * 10)],
      sound('note.hat', 1), title('Jump into the rival goal', 'gray', 'subtitle'), title(String(seconds), 'gold'));
  }
  when([countdown, eq('ticks', 0)],
    ...teams.map(team => cage(team, false)), sound('random.orb', 1.5),
    'gamemode survival @a[team=!]', title('GO!', 'green'), set('phase', 3));

  // Restore one arrow every four seconds, without stacking up ammunition.
  when([playing], set('point', 0), add('reload', 1),
    ...teams.map(({ goal }) => `fill ${goal - 1} 59 -1 ${goal + 1} 65 1 minecraft:air 0 replace minecraft:stained_hardened_clay`));
  when([playing, min('reload', 40)], 'clear @a[team=!] minecraft:arrow',
    'replaceitem entity @a[team=!] slot.inventory.0 minecraft:arrow', set('reload', 0));
  for (const team of teams) {
    const goal = `@p[team=${team.name},x=${team.goal - 1},y=59,z=-1,dx=2,dy=2,dz=2]`;
    when([playing, eq('point', 0)],
      `execute ${goal} ~ ~ ~ ${add('goals', 1, team.label)}`,
      `execute ${goal} ~ ~ ~ ${set('point', team.dye)}`);
    when([playing, eq('point', team.dye)],
      sound('fireworks.blast', 1),
      `particle fireworksSpark ${team.goal} 67 0 1 1 1 0.3 80 force`,
      `scoreboard players operation ${marker} ${score('ticks')} = ${team.label} ${score('goals')}`);
    when([playing, eq('point', team.dye), min('ticks', winningScore)],
      'gamemode adventure @a[team=!]', 'title @a times 0 100 10', sound('random.levelup', 1),
      title('Lobby in 12 seconds', 'gray', 'subtitle'), title(`${team.name} wins!`, team.color),
      set('ticks', 120), set('phase', 4));
    when([playing, eq('point', team.dye)],
      'gamemode adventure @a[team=!]', title('Next round', 'gray', 'subtitle'),
      title(`${team.name} scored!`, team.color), set('ticks', 16), set('phase', 6));
  }

  // Bounds catch void falls before the vanilla death screen. Ordinary PvP deaths
  // restore the same kit once the player clicks Respawn and becomes alive again.
  when([playing], set('safe', 0, '@a[team=!]'),
    set('safe', 1, '@a[team=!,x=-44,y=55,z=-8,dx=88,dy=25,dz=16]'),
    set('kit', 1, `@a[team=!,${eq('safe', 0)}]`));
  for (const team of teams) {
    const player = `@a[team=${team.name},r=150,${min('kit', 1)}]`;
    when([playing], set('kit', 1, `@a[team=${team.name},x=${-team.goal - 1},y=59,z=-1,dx=2,dy=2,dz=2]`));
    const loadout = [
      ['hotbar.0', 'iron_sword'], ['hotbar.1', 'bow'], ['hotbar.2', 'diamond_pickaxe'],
      ['hotbar.3', `stained_hardened_clay 64 ${team.dye}`],
      ['hotbar.4', `stained_hardened_clay 64 ${team.dye}`],
      ['hotbar.5', 'golden_apple 8'], ['inventory.0', 'arrow'],
      ...Object.entries({ head: 'helmet', chest: 'chestplate', legs: 'leggings', feet: 'boots' })
        .map(([slot, piece]) => [`armor.${slot}`, `leather_${piece} 1 0 {display:{color:${team.leather}}}`])
    ];
    const teamOffsets = cfg.offsets[team.color] || [0];
    commands.push(
      set('kit', 1, `@a[team=${team.name},r=150,${min('deaths', 1)}]`),
      `execute ${player} ~ ~ ~ fill ${team.start} 65 ${1 - width} ${team.start} 66 ${width - 1} minecraft:air`,
      ...teamOffsets.map((offset, index) =>
        `tp ${player.slice(0, -1)},${eq('lane', index + 2)}] ${team.start + 0.5} 65 ${offset + 0.5} ${team.yaw} 0`),
      `spawnpoint ${player} ${team.start} 65 0`,
      `clear ${player}`, `effect ${player} clear`,
      `effect ${player} minecraft:instant_health 1 3 true`,
      `effect ${player} minecraft:saturation 1 1 true`,
      `effect ${player} minecraft:resistance 2 4 true`,
      ...loadout.map(([slot, item]) => `replaceitem entity ${player} slot.${slot} minecraft:${item}`),
      set('deaths', 0, player), set('kit', 0, player)
    );
  }
  when([playing], 'kill @e[type=Item]');
  return commands;
}

function buildBridgePvp({ setBlock, addTileEntity, addEntity, addTileTick }, players, playerName, worldType) {
  const cfg = resolveBridgeConfig(players, worldType);
  const owner = /^[A-Za-z0-9_]{1,16}$/.test(playerName || '') ? playerName : '';
  buildArena(setBlock);
  for (const [x, lines] of [
    [-4, ['READY', 'Stand on green', 'Stay here to', 'start together']],
    [0, [cfg.signTitle, `${cfg.players} ${cfg.players === 1 ? 'player' : 'players'}`, 'First to 5', cfg.balanced ? 'Jump into goal' : `Teams ${cfg.mode}`]],
    [4, ['HOST START', owner || 'Use green', 'Stand on gold', 'when full']]
  ]) {
    setBlock(x, 76, -19, 63, 8);
    addTileEntity(x, -19, {
      id: nbt.string('Sign'), x: nbt.int(x), y: nbt.int(76), z: nbt.int(-19),
      ...Object.fromEntries(lines.map((text, i) => ['Text' + (i + 1), nbt.string(JSON.stringify({ text, bold: !i }))]))
    });
  }
  addEntity(1, 0, {
    id: nbt.string('ArmorStand'),
    CustomName: nbt.string('BridgeControl'),
    Pos: nbt.list(6, [nbt.double(1.5), nbt.double(6), nbt.double(0.5)]),
    Invisible: nbt.byte(1), Marker: nbt.byte(1), Invulnerable: nbt.byte(1), NoGravity: nbt.byte(1)
  });
  const commandBlock = (x, y, z, command, triggered = false) => {
    setBlock(x, y, z, 137, triggered ? 1 : 0);
    addTileEntity(x, z, {
      id: nbt.string('Control'), x: nbt.int(x), y: nbt.int(y), z: nbt.int(z),
      Command: nbt.string(command), TrackOutput: nbt.byte(0)
    });
  };

  // Legacy command blocks run on redstone edges. Fill notifies neighbors in z/x
  // order, so the first command rearms the clock and the last two pulse it again.
  const program = [
    'setblock 0 2 0 minecraft:air',
    ...buildBridgeCommands(cfg.players, owner, cfg.worldType),
    '', // Filled intervals depend on the full program length.
    'setblock 0 2 0 minecraft:redstone_block'
  ];
  const rail = `0 2 2 15 2 ${2 + Math.floor((program.length - 1) / 16)}`;
  if (program.length > 14 * 16) throw new Error('Bridge command clock exceeds its spawn chunk');
  program[program.length - 2] = `fill ${rail} minecraft:air`;
  commandBlock(0, 3, 0, `fill ${rail} minecraft:redstone_block`, true);
  setBlock(0, 2, 0, 152);
  addTileTick(0, 0, { i: nbt.string('minecraft:command_block'), x: nbt.int(0), y: nbt.int(3), z: nbt.int(0), t: nbt.int(2), p: nbt.int(0) });
  program.forEach((command, i) => commandBlock(i % 16, 3, 2 + Math.floor(i / 16), command));
  return cfg;
}

module.exports = { lobby, getTeamSpawnOffsets, resolveBridgeConfig, bridgeScoreboard, buildBridgePvp };
