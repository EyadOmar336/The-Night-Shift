import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createInitialDevices,
  createInitialDoors,
  createInitialLockers,
  findPath,
  hasLineOfSight,
  isEscapeZone,
  isWallTile,
  MAP_COLS,
  MAP_ROWS,
  PLAYER_SPAWNS,
  resolveCircleMapCollision,
  ROOM_CENTERS,
  worldToTile,
} from './mapData';
import {
  applyBatteryTick,
  applyStaminaTick,
  canActivateDevice,
  canUnlockDoor,
  countExitKeys,
  createInitialInventory,
  createInitialObjectives,
  createRandomizedItems,
  evaluateMatchOutcome,
  generateExitCode,
  validateExitCode,
} from './missionLogic';
import {
  createInitialMonster,
  getMicNoiseRadius,
  getPlayerNoiseRadius,
  getPlayerSightRange,
  notifyMonsterSound,
  tickMonsterAI,
} from './monsterAI';
import {
  buildProceduralFacility,
  validateLayoutSolvability,
} from './proceduralMap';
import { MatchSnapshot, PlayerState, TILE_SIZE } from './types';

function makePlayer(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    id: 'p1',
    name: 'Tester',
    colorIndex: 0,
    isHost: true,
    ready: true,
    connected: true,
    x: PLAYER_SPAWNS[0].x,
    z: PLAYER_SPAWNS[0].z,
    yaw: 0,
    pitch: 0,
    crouching: false,
    sprinting: false,
    moving: false,
    flashlightOn: true,
    hasFlashlight: true,
    hasMicrophone: false,
    micActive: false,
    micLevel: 0,
    battery: 100,
    stamina: 100,
    health: 100,
    maxHealth: 100,
    downed: false,
    reviveProgress: 0,
    hidingLockerId: null,
    escaped: false,
    lastMoveSpeed: 0,
    ...overrides,
  };
}

test('map dimensions and outer wall enclosure are valid', () => {
  assert.equal(MAP_COLS, 30);
  assert.equal(MAP_ROWS, 26);
  for (let c = 0; c < MAP_COLS; c++) {
    assert.equal(isWallTile(c, 0), true);
    assert.equal(isWallTile(c, MAP_ROWS - 1), true);
  }
  for (let r = 0; r < MAP_ROWS; r++) {
    assert.equal(isWallTile(0, r), true);
    assert.equal(isWallTile(MAP_COLS - 1, r), true);
  }
});

test('all player spawns are on clear floor facing north with open corridor ahead', () => {
  const doors = createInitialDoors();
  for (const sp of PLAYER_SPAWNS) {
    const cell = worldToTile(sp.x, sp.z);
    assert.equal(isWallTile(cell.col, cell.row), false, `Spawn (${cell.col},${cell.row}) is in a wall`);
  }
  // Straight north of spawn (col 14, rows 22 -> 17) must be open
  assert.equal(hasLineOfSight(PLAYER_SPAWNS[0].x, PLAYER_SPAWNS[0].z, 14.0 * TILE_SIZE, 17.5 * TILE_SIZE, doors), true);
});

test('every facility room is reachable from Reception via BFS pathfinding', () => {
  const doors = createInitialDoors();
  // Unlock doors to confirm geometric connectivity
  for (const d of doors) {
    d.unlocked = true;
    d.open = true;
  }
  const start = worldToTile(PLAYER_SPAWNS[0].x, PLAYER_SPAWNS[0].z);
  for (const room of ROOM_CENTERS) {
    const path = findPath(start, { col: Math.floor(room.col), row: Math.floor(room.row) }, doors, true);
    assert.ok(path.length > 0 || room.zone === 'reception', `Room ${room.zone} is unreachable!`);
  }
});

test('collision solver pushes players out of walls', () => {
  const doors = createInitialDoors();
  const pushed = resolveCircleMapCollision(0.1 * TILE_SIZE, 0.1 * TILE_SIZE, 0.42, doors);
  assert.ok(pushed.x >= TILE_SIZE * 0.6);
  assert.ok(pushed.z >= TILE_SIZE * 0.6);
});

test('line of sight is blocked by solid walls and closed doors', () => {
  const doors = createInitialDoors();
  // Wall blocks horizontal view through row 0
  assert.equal(hasLineOfSight(2 * TILE_SIZE, 2 * TILE_SIZE, 18 * TILE_SIZE, 2 * TILE_SIZE, doors), false);
  // Closed security door blocks LOS between (3,3) and (3,5)
  assert.equal(hasLineOfSight(3 * TILE_SIZE, 3 * TILE_SIZE, 3 * TILE_SIZE, 5 * TILE_SIZE, doors, true), false);
  // Open security door allows LOS
  const secDoor = doors.find((d) => d.id === 'door_security')!;
  secDoor.open = true;
  assert.equal(hasLineOfSight(3 * TILE_SIZE, 3 * TILE_SIZE, 3 * TILE_SIZE, 5 * TILE_SIZE, doors, true), true);
});

test('randomized missions are always solvable without circular locks', () => {
  for (let i = 0; i < 30; i++) {
    const code = generateExitCode();
    assert.equal(code.length, 4);
    assert.match(code, /^[1-9]{4}$/);
    const items = createRandomizedItems(code);
    const access = items.find((it) => it.kind === 'access_card')!;
    const genKey = items.find((it) => it.kind === 'generator_key')!;
    const exitNote = items.find((it) => it.kind === 'exit_code')!;
    assert.ok(access && genKey && exitNote);
    // Access card & generator key must never spawn behind locked rooms (security / lab_beta / exit)
    assert.ok(!['security', 'lab_beta', 'exit'].includes(access.zone));
    assert.ok(!['security', 'lab_beta', 'exit'].includes(genKey.zone));
    assert.equal(exitNote.codeValue, code);
  }
});

test('door lock, 3-exit-keys rule, device activation, and keypad code validation rules', () => {
  const doors = createInitialDoors();
  const inv = createInitialInventory('4827');
  const obj = createInitialObjectives();
  const devices = createInitialDevices();

  const secDoor = doors.find((d) => d.id === 'door_security')!;
  assert.equal(canUnlockDoor(secDoor, inv, obj).allowed, false);
  inv.hasAccessCard = true;
  assert.equal(canUnlockDoor(secDoor, inv, obj).allowed, true);

  const genDev = devices.find((d) => d.kind === 'generator')!;
  assert.equal(canActivateDevice(genDev, inv, obj).allowed, false);
  inv.hasGeneratorKey = true;
  assert.equal(canActivateDevice(genDev, inv, obj).allowed, true);

  const exitDoor = doors.find((d) => d.id === 'door_exit_l')!;
  const exitKeypad = devices.find((d) => d.kind === 'exit_keypad')!;
  obj.powerRestored = true;
  obj.switchAActivated = true;
  obj.switchBActivated = true;

  // 0/3 keys -> denied
  assert.equal(countExitKeys(inv), 0);
  assert.deepEqual(canUnlockDoor(exitDoor, inv, obj), { allowed: false, reasonKey: 'need_exit_keys' });
  assert.deepEqual(canActivateDevice(exitKeypad, inv, obj), { allowed: false, reasonKey: 'need_exit_keys' });

  // 1/3 and 2/3 keys -> still denied
  inv.exitKeys.key1 = true;
  assert.equal(countExitKeys(inv), 1);
  assert.deepEqual(canUnlockDoor(exitDoor, inv, obj), { allowed: false, reasonKey: 'need_exit_keys' });
  inv.exitKeys.key2 = true;
  assert.equal(countExitKeys(inv), 2);
  assert.deepEqual(canActivateDevice(exitKeypad, inv, obj), { allowed: false, reasonKey: 'need_exit_keys' });

  // 3/3 keys collected, missing power -> denied for power reason
  inv.exitKeys.key3 = true;
  assert.equal(countExitKeys(inv), 3);
  obj.powerRestored = false;
  assert.deepEqual(canActivateDevice(exitKeypad, inv, obj), { allowed: false, reasonKey: 'need_power' });

  // 3/3 keys + power + switches -> keypad allowed; door still awaits keypad code
  obj.powerRestored = true;
  assert.equal(canActivateDevice(exitKeypad, inv, obj).allowed, true);
  assert.deepEqual(canUnlockDoor(exitDoor, inv, obj), { allowed: false, reasonKey: 'need_exit_code' });
  obj.exitUnlocked = true;
  assert.equal(canUnlockDoor(exitDoor, inv, obj).allowed, true);

  assert.equal(validateExitCode('1111', '4827'), false);
  assert.equal(validateExitCode('4827', '4827'), true);
});

test('stamina and flashlight battery drain correctly', () => {
  const p = makePlayer({ moving: true, sprinting: true, stamina: 50, battery: 50 });
  applyStaminaTick(p, 1.0);
  assert.ok(p.stamina < 50);
  applyBatteryTick(p, 1.0);
  assert.ok(p.battery < 50);

  p.sprinting = false;
  const sAfter = p.stamina;
  applyStaminaTick(p, 1.0);
  assert.ok(p.stamina > sAfter);
});

test('monster reacts to sound levels, hiding lockers, and transitions cleanly across states', () => {
  const doors = createInitialDoors();
  const monster = createInitialMonster();
  const sprintingPlayer = makePlayer({ moving: true, sprinting: true, x: monster.x + 12, z: monster.z });
  const crouchingPlayer = makePlayer({ moving: true, crouching: true, x: monster.x + 12, z: monster.z });
  const hidingPlayer = makePlayer({ moving: false, hidingLockerId: 'locker_med' });

  assert.ok(getPlayerNoiseRadius(sprintingPlayer) > getPlayerNoiseRadius(crouchingPlayer));
  assert.equal(getPlayerNoiseRadius(hidingPlayer), 0);
  assert.equal(getPlayerSightRange(hidingPlayer, true), 0);

  // Sound notification transitions patrol -> investigation
  const heard = notifyMonsterSound(monster, monster.x + 6, monster.z, 10);
  assert.equal(heard, true);
  assert.equal(monster.state, 'INVESTIGATION');

  // Direct clear line-of-sight detection -> chase -> attack windup -> hit
  monster.x = 10 * TILE_SIZE;
  monster.z = 5 * TILE_SIZE;
  monster.yaw = -Math.PI / 2; // facing +X
  monster.state = 'PATROL';
  const closeVictim = makePlayer({
    x: 10 * TILE_SIZE + 1.4,
    z: 5 * TILE_SIZE,
    flashlightOn: true,
    moving: false,
  });

  // Step through detection grace into chase
  let sawDetect = false;
  let sawChase = false;
  let sawWindup = false;
  let hitFired = false;

  for (let i = 0; i < 60; i++) {
    const ev = tickMonsterAI(monster, [closeVictim], doors, false, 20 + i * 0.1, 0.1);
    const st: string = monster.state;
    if (st === 'DETECTION') sawDetect = true;
    if (st === 'CHASE') sawChase = true;
    if (ev.attackWindupStarted) sawWindup = true;
    if (ev.hitPlayerId === closeVictim.id) hitFired = true;
  }

  assert.equal(sawDetect, true, 'Monster should enter DETECTION before CHASE');
  assert.equal(sawChase, true, 'Monster should enter CHASE');
  assert.equal(sawWindup, true, 'Monster should telegraph ATTACK windup');
  assert.equal(hitFired, true, 'Monster attack should connect after windup');
});

test('victory and defeat match outcome evaluation', () => {
  const code = '2584';
  const p = makePlayer({ x: 11 * TILE_SIZE, z: 2 * TILE_SIZE, escaped: true });
  const snap: MatchSnapshot = {
    roomCode: 'TEST01',
    visibility: 'private',
    mode: 'solo',
    phase: 'playing',
    layoutSeed: 21709,
    elapsedSeconds: 125,
    players: [p],
    doors: createInitialDoors(),
    lockers: createInitialLockers(),
    items: createRandomizedItems(code),
    devices: createInitialDevices(),
    inventory: createInitialInventory(code),
    objectives: { ...createInitialObjectives(), exitUnlocked: true },
    monster: createInitialMonster(),
    pings: [],
    stats: null,
    lastEventSeq: 0,
    serverTime: Date.now(),
  };

  assert.equal(isEscapeZone(14 * TILE_SIZE, 2 * TILE_SIZE), true);
  assert.equal(isEscapeZone(14 * TILE_SIZE, 22 * TILE_SIZE), false);

  const win = evaluateMatchOutcome(snap, 25, 4);
  assert.ok(win && win.outcome === 'victory');

  p.escaped = false;
  p.downed = true;
  snap.objectives.exitUnlocked = false;
  const loss = evaluateMatchOutcome(snap, 100, 1);
  assert.ok(loss && loss.outcome === 'defeat');
});

test('procedural facility generator creates varied, strictly solvable 12-room layouts with 3 exit keys across 25 seeds', () => {
  const exitSlots = new Set<string>();
  for (let i = 0; i < 25; i++) {
    const seed = 100100 + i * 7919;
    const layout = buildProceduralFacility(seed);
    assert.equal(validateLayoutSolvability(layout), true, `Seed ${seed} failed solvability`);
    assert.equal(layout.placements.length, 12, 'Expanded facility must have 12 rooms');
    assert.equal(layout.zones.length, 26);
    assert.equal(layout.zones[0].length, 30);

    const reception = layout.placements.find((pl) => pl.zone === 'reception')!;
    assert.equal(reception.slot.id, 'S_C');

    const exit = layout.placements.find((pl) => pl.zone === 'exit')!;
    assert.ok(['N_W', 'N_C', 'N_E'].includes(exit.slot.id), 'Exit must be in north wing');
    exitSlots.add(exit.slot.id);

    const micItem = layout.items.find((it) => it.kind === 'microphone');
    assert.ok(micItem && micItem.zone === 'reception', 'Microphone item should spawn in Reception');

    const access = layout.items.find((it) => it.kind === 'access_card')!;
    const genKey = layout.items.find((it) => it.kind === 'generator_key')!;
    const k1 = layout.items.find((it) => it.kind === 'exit_key_1')!;
    const k2 = layout.items.find((it) => it.kind === 'exit_key_2')!;
    const k3 = layout.items.find((it) => it.kind === 'exit_key_3')!;
    assert.ok(k1 && k2 && k3, 'All 3 exit keys must spawn');
    assert.equal(new Set([k1.zone, k2.zone, k3.zone]).size, 3, 'All 3 exit keys must spawn in 3 distinct rooms');
    for (const req of [access, genKey, k1, k2, k3]) {
      assert.ok(!['security', 'lab_beta', 'exit'].includes(req.zone), `${req.kind} spawned in locked zone ${req.zone}`);
    }

    const mDist = Math.hypot(
      layout.monsterSpawn.x - layout.playerSpawns[0].x,
      layout.monsterSpawn.z - layout.playerSpawns[0].z,
    );
    assert.ok(mDist >= 25, `Monster spawn too close: ${mDist.toFixed(1)}m`);
  }
  assert.ok(exitSlots.size >= 2, 'Procedural seeds should vary Exit room slot placement');
});

test('microphone detects small sounds and exposes players hiding in lockers', () => {
  const silent = makePlayer({ micActive: true, micLevel: 0.01 });
  const whisper = makePlayer({ micActive: true, micLevel: 0.06, hidingLockerId: 'locker_med' });
  const loud = makePlayer({ micActive: true, micLevel: 0.5 });

  assert.equal(getMicNoiseRadius(silent), 0);
  assert.ok(getMicNoiseRadius(whisper) >= 7.5, 'Small sound / whisper must register >= 7.5m');
  assert.ok(getMicNoiseRadius(loud) > getMicNoiseRadius(whisper));
  assert.equal(getPlayerNoiseRadius(whisper), getMicNoiseRadius(whisper));

  const layout = buildProceduralFacility(224466);
  const monster = createInitialMonster(
    { x: whisper.x + 5, z: whisper.z },
    layout.patrolWaypoints,
  );
  whisper.x = monster.x - 4;
  whisper.z = monster.z;

  const ev = tickMonsterAI(
    monster,
    [whisper],
    layout.doors,
    false,
    18,
    0.1,
    { zones: layout.zones, propBoxes: layout.propColliders, waypoints: layout.patrolWaypoints },
  );
  assert.equal(ev.heardMic, true, 'Monster should hear small microphone sounds even in a locker');
  assert.equal(monster.state, 'INVESTIGATION');
});
