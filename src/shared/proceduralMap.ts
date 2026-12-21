import {
  DoorLockKind,
  DoorState,
  GridCell,
  InteractableObjectState,
  LockerDef,
  PickupItem,
  RoomZone,
  SurfaceType,
  TILE_SIZE,
  Vec2,
} from './types';

export const PROC_MAP_COLS = 30;
export const PROC_MAP_ROWS = 26;

export interface SolidPropBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type SlotId =
  | 'N_W'
  | 'N_C'
  | 'N_E'
  | 'U_W'
  | 'U_C'
  | 'U_E'
  | 'L_W'
  | 'L_C'
  | 'L_E'
  | 'S_W'
  | 'S_E'
  | 'S_C';

export interface RoomSlotDef {
  id: SlotId;
  colStart: number;
  colEnd: number; // inclusive
  rowStart: number;
  rowEnd: number; // inclusive
  doorCol: number;
  doorRow: number;
  doorOrientation: 'h' | 'v';
  centerCol: number;
  centerRow: number;
  lockerX: number;
  lockerZ: number;
  lockerYaw: number;
  signRotY: number;
  signX: number;
  signZ: number;
}

export interface RoomPlacement {
  slot: RoomSlotDef;
  zone: RoomZone;
}

export interface ProceduralSignDef {
  x: number;
  z: number;
  rotY: number;
  text: string;
  accent: string;
  zone: RoomZone;
}

export interface ProceduralLightDef {
  x: number;
  z: number;
  color: number;
  intensity: number;
  emergency?: boolean;
  zone: RoomZone;
}

export interface ProceduralPropDef {
  kind:
    | 'reception_desk'
    | 'specimen_tank'
    | 'security_console'
    | 'medical_bed'
    | 'storage_rack'
    | 'debris_cluster'
    | 'barrel_hazard'
    | 'pipe_run';
  x: number;
  z: number;
  rotY: number;
  zone: RoomZone;
}

export interface ProceduralFacilityLayout {
  seed: number;
  zones: RoomZone[][];
  placements: RoomPlacement[];
  doors: DoorState[];
  lockers: LockerDef[];
  devices: InteractableObjectState[];
  items: PickupItem[];
  propColliders: SolidPropBox[];
  signs: ProceduralSignDef[];
  lights: ProceduralLightDef[];
  props: ProceduralPropDef[];
  playerSpawns: Array<{ x: number; z: number; yaw: number }>;
  monsterSpawn: Vec2;
  patrolWaypoints: GridCell[];
  exitCode: string;
  exitDoorCells: GridCell[];
  exitRoomCenter: Vec2;
  receptionCenter: Vec2;
}

export function createSeededRng(seed: number): () => number {
  let a = (seed >>> 0) || 1337;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRandomSeed(): number {
  return Math.floor(Math.random() * 900000) + 100000;
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const HALF = TILE_SIZE * 0.5;

// 11 randomized wing room slots across 30x26 grid (100% sealed perimeter with single door portal each,
// except N_C which supports a double exit airlock at cols 14..15 row 4).
const WING_SLOTS: RoomSlotDef[] = [
  {
    id: 'N_W',
    colStart: 1,
    colEnd: 6,
    rowStart: 1,
    rowEnd: 3,
    doorCol: 3,
    doorRow: 4,
    doorOrientation: 'h',
    centerCol: 3.5,
    centerRow: 2,
    lockerX: 1 * TILE_SIZE - HALF + 0.55,
    lockerZ: 2 * TILE_SIZE,
    lockerYaw: -Math.PI / 2,
    signRotY: 0,
    signX: 3 * TILE_SIZE,
    signZ: 4.52 * TILE_SIZE,
  },
  {
    id: 'N_C',
    colStart: 11,
    colEnd: 18,
    rowStart: 1,
    rowEnd: 3,
    doorCol: 14,
    doorRow: 4,
    doorOrientation: 'h',
    centerCol: 14.5,
    centerRow: 2,
    lockerX: 11 * TILE_SIZE - HALF + 0.55,
    lockerZ: 2 * TILE_SIZE,
    lockerYaw: -Math.PI / 2,
    signRotY: 0,
    signX: 14.5 * TILE_SIZE,
    signZ: 4.52 * TILE_SIZE,
  },
  {
    id: 'N_E',
    colStart: 23,
    colEnd: 28,
    rowStart: 1,
    rowEnd: 3,
    doorCol: 26,
    doorRow: 4,
    doorOrientation: 'h',
    centerCol: 25.5,
    centerRow: 2,
    lockerX: 28 * TILE_SIZE + HALF - 0.55,
    lockerZ: 2 * TILE_SIZE,
    lockerYaw: Math.PI / 2,
    signRotY: 0,
    signX: 26 * TILE_SIZE,
    signZ: 4.52 * TILE_SIZE,
  },
  {
    id: 'U_W',
    colStart: 1,
    colEnd: 6,
    rowStart: 7,
    rowEnd: 9,
    doorCol: 3,
    doorRow: 10,
    doorOrientation: 'h',
    centerCol: 3.5,
    centerRow: 8,
    lockerX: 1 * TILE_SIZE - HALF + 0.55,
    lockerZ: 8 * TILE_SIZE,
    lockerYaw: -Math.PI / 2,
    signRotY: 0,
    signX: 3 * TILE_SIZE,
    signZ: 10.52 * TILE_SIZE,
  },
  {
    id: 'U_C',
    colStart: 11,
    colEnd: 18,
    rowStart: 7,
    rowEnd: 9,
    doorCol: 14,
    doorRow: 10,
    doorOrientation: 'h',
    centerCol: 14.5,
    centerRow: 8,
    lockerX: 18 * TILE_SIZE + HALF - 0.55,
    lockerZ: 8 * TILE_SIZE,
    lockerYaw: Math.PI / 2,
    signRotY: 0,
    signX: 14 * TILE_SIZE,
    signZ: 10.52 * TILE_SIZE,
  },
  {
    id: 'U_E',
    colStart: 23,
    colEnd: 28,
    rowStart: 7,
    rowEnd: 9,
    doorCol: 26,
    doorRow: 10,
    doorOrientation: 'h',
    centerCol: 25.5,
    centerRow: 8,
    lockerX: 28 * TILE_SIZE + HALF - 0.55,
    lockerZ: 8 * TILE_SIZE,
    lockerYaw: Math.PI / 2,
    signRotY: 0,
    signX: 26 * TILE_SIZE,
    signZ: 10.52 * TILE_SIZE,
  },
  {
    id: 'L_W',
    colStart: 1,
    colEnd: 6,
    rowStart: 13,
    rowEnd: 15,
    doorCol: 3,
    doorRow: 16,
    doorOrientation: 'h',
    centerCol: 3.5,
    centerRow: 14,
    lockerX: 1 * TILE_SIZE - HALF + 0.55,
    lockerZ: 14 * TILE_SIZE,
    lockerYaw: -Math.PI / 2,
    signRotY: 0,
    signX: 3 * TILE_SIZE,
    signZ: 16.52 * TILE_SIZE,
  },
  {
    id: 'L_C',
    colStart: 11,
    colEnd: 18,
    rowStart: 13,
    rowEnd: 15,
    doorCol: 14,
    doorRow: 16,
    doorOrientation: 'h',
    centerCol: 14.5,
    centerRow: 14,
    lockerX: 11 * TILE_SIZE - HALF + 0.55,
    lockerZ: 14 * TILE_SIZE,
    lockerYaw: -Math.PI / 2,
    signRotY: 0,
    signX: 14 * TILE_SIZE,
    signZ: 16.52 * TILE_SIZE,
  },
  {
    id: 'L_E',
    colStart: 23,
    colEnd: 28,
    rowStart: 13,
    rowEnd: 15,
    doorCol: 26,
    doorRow: 16,
    doorOrientation: 'h',
    centerCol: 25.5,
    centerRow: 14,
    lockerX: 28 * TILE_SIZE + HALF - 0.55,
    lockerZ: 14 * TILE_SIZE,
    lockerYaw: Math.PI / 2,
    signRotY: 0,
    signX: 26 * TILE_SIZE,
    signZ: 16.52 * TILE_SIZE,
  },
  {
    id: 'S_W',
    colStart: 1,
    colEnd: 6,
    rowStart: 20,
    rowEnd: 24,
    doorCol: 3,
    doorRow: 19,
    doorOrientation: 'h',
    centerCol: 3.5,
    centerRow: 22,
    lockerX: 1 * TILE_SIZE - HALF + 0.55,
    lockerZ: 22 * TILE_SIZE,
    lockerYaw: -Math.PI / 2,
    signRotY: Math.PI,
    signX: 3 * TILE_SIZE,
    signZ: 18.48 * TILE_SIZE,
  },
  {
    id: 'S_E',
    colStart: 23,
    colEnd: 28,
    rowStart: 20,
    rowEnd: 24,
    doorCol: 26,
    doorRow: 19,
    doorOrientation: 'h',
    centerCol: 25.5,
    centerRow: 22,
    lockerX: 28 * TILE_SIZE + HALF - 0.55,
    lockerZ: 22 * TILE_SIZE,
    lockerYaw: Math.PI / 2,
    signRotY: Math.PI,
    signX: 26 * TILE_SIZE,
    signZ: 18.48 * TILE_SIZE,
  },
];

const RECEPTION_SLOT: RoomSlotDef = {
  id: 'S_C',
  colStart: 11,
  colEnd: 18,
  rowStart: 20,
  rowEnd: 24,
  doorCol: 14,
  doorRow: 19,
  doorOrientation: 'h',
  centerCol: 14.5,
  centerRow: 22,
  lockerX: 11 * TILE_SIZE - HALF + 0.55,
  lockerZ: 23.5 * TILE_SIZE,
  lockerYaw: -Math.PI / 2,
  signRotY: 0,
  signX: 14.5 * TILE_SIZE,
  signZ: 19.52 * TILE_SIZE,
};

// Strictly 30 chars x 26 rows
const BASE_TEMPLATE: string[] = [
  '##############################', // 00
  '#111111####22222222####333333#', // 01
  '#111111####22222222####333333#', // 02
  '#111111####22222222####333333#', // 03
  '###.##########..##########.###', // 04
  '#............................#', // 05
  '#............................#', // 06
  '#444444#..#55555555#..#666666#', // 07
  '#444444#..#55555555#..#666666#', // 08
  '#444444#..#55555555#..#666666#', // 09
  '###.####..####.#####..####.###', // 10
  '#............................#', // 11
  '#............................#', // 12
  '#777777#..#88888888#..#999999#', // 13
  '#777777#..#88888888#..#999999#', // 14
  '#777777#..#88888888#..#999999#', // 15
  '###.####..####.#####..####.###', // 16
  '#............................#', // 17
  '#............................#', // 18
  '###.####..####..####..####.###', // 19
  '#AAAAAA#...RRRRRRRR...#BBBBBB#', // 20
  '#AAAAAA#..#RRRRRRRR#..#BBBBBB#', // 21
  '#AAAAAA#..#RRRRRRRR#..#BBBBBB#', // 22
  '#AAAAAA#..#RRRRRRRR#..#BBBBBB#', // 23
  '#AAAAAA#..#RRRRRRRR#..#BBBBBB#', // 24
  '##############################', // 25
];

const ROOM_META: Record<
  Exclude<RoomZone, 'wall' | 'corridor'>,
  { label: string; doorKey: string; accent: string; lightColor: number; emergency?: boolean }
> = {
  reception: { label: 'SECTOR B · CORRIDOR', doorKey: 'door_reception', accent: '#d69e48', lightColor: 0xe6d6b0 },
  exit: { label: 'EMERGENCY EXIT', doorKey: 'door_exit', accent: '#c93636', lightColor: 0xd94238, emergency: true },
  security: { label: 'SECURITY CONTROL', doorKey: 'door_security', accent: '#4da3a6', lightColor: 0x7cb0cf },
  generator: { label: 'GENERATOR', doorKey: 'door_generator', accent: '#d69e48', lightColor: 0xe69f48, emergency: true },
  medical: { label: 'MEDICAL BAY', doorKey: 'door_medical', accent: '#c93636', lightColor: 0xc2d8df },
  lab_alpha: { label: 'LAB ALPHA', doorKey: 'door_lab_alpha', accent: '#4ab578', lightColor: 0x6cd4a5 },
  lab_beta: { label: 'LAB BETA', doorKey: 'door_lab_beta', accent: '#4da3a6', lightColor: 0x61b2bf },
  storage: { label: 'STORAGE', doorKey: 'door_storage', accent: '#8b96a0', lightColor: 0xb0a994 },
  maintenance: { label: 'MAINTENANCE', doorKey: 'door_maintenance', accent: '#d69e48', lightColor: 0xc98c44 },
  archive: { label: 'ARCHIVES', doorKey: 'door_archive', accent: '#c9a25e', lightColor: 0xcab080 },
  cryo: { label: 'CRYO CHAMBER', doorKey: 'door_cryo', accent: '#58b8d6', lightColor: 0x6cb8d4 },
  control: { label: 'PUMP CONTROL', doorKey: 'door_control', accent: '#d68c48', lightColor: 0xc99252 },
};

function generateExitCode(rng: () => number): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += String(Math.floor(rng() * 9) + 1);
  }
  return code;
}

export function getSurfaceForZone(zone: RoomZone): SurfaceType {
  switch (zone) {
    case 'reception':
    case 'archive':
      return 'tile';
    case 'medical':
    case 'lab_alpha':
    case 'lab_beta':
    case 'cryo':
      return 'clinical';
    case 'generator':
    case 'maintenance':
    case 'security':
    case 'control':
      return 'metal';
    case 'exit':
      return 'hazard';
    default:
      return 'concrete';
  }
}

export function buildProceduralFacility(rawSeed: number): ProceduralFacilityLayout {
  const seed = Math.abs(Math.floor(rawSeed)) || 21709;
  for (let attempt = 0; attempt < 12; attempt++) {
    const layout = buildCandidate(seed + attempt);
    if (validateLayoutSolvability(layout)) {
      return layout;
    }
  }
  return buildCandidate(21709);
}

function buildCandidate(seed: number): ProceduralFacilityLayout {
  const rng = createSeededRng(seed);

  // Pick a random North Wing slot for the Emergency Exit
  const northIds: SlotId[] = ['N_W', 'N_C', 'N_E'];
  const exitSlotId = northIds[Math.floor(rng() * northIds.length)];

  const nonExitSlots = WING_SLOTS.filter((s) => s.id !== exitSlotId);
  const shuffledZones = shuffle<RoomZone>(
    [
      'security',
      'generator',
      'medical',
      'lab_alpha',
      'lab_beta',
      'storage',
      'maintenance',
      'archive',
      'cryo',
      'control',
    ],
    rng,
  );

  const slotZoneMap = new Map<SlotId, RoomZone>();
  slotZoneMap.set('S_C', 'reception');
  slotZoneMap.set(exitSlotId, 'exit');
  nonExitSlots.forEach((s, idx) => {
    slotZoneMap.set(s.id, shuffledZones[idx]);
  });

  const charToSlot: Record<string, SlotId> = {
    '1': 'N_W',
    '2': 'N_C',
    '3': 'N_E',
    '4': 'U_W',
    '5': 'U_C',
    '6': 'U_E',
    '7': 'L_W',
    '8': 'L_C',
    '9': 'L_E',
    A: 'S_W',
    B: 'S_E',
  };

  const zones: RoomZone[][] = BASE_TEMPLATE.map((rowStr) =>
    rowStr.split('').map((ch) => {
      if (ch === '#') return 'wall';
      if (ch === '.') return 'corridor';
      if (ch === 'R') return 'reception';
      const sid = charToSlot[ch];
      return sid ? slotZoneMap.get(sid) ?? 'corridor' : 'corridor';
    }),
  );

  // Seal col 15 on row 4 if N_C is NOT the Exit (single-door room instead of double airlock)
  if (exitSlotId !== 'N_C') {
    zones[4][15] = 'wall';
  }

  const placements: RoomPlacement[] = [
    { slot: RECEPTION_SLOT, zone: 'reception' },
    ...WING_SLOTS.map((slot) => ({ slot, zone: slotZoneMap.get(slot.id)! })),
  ];

  const findPlacement = (z: RoomZone) => placements.find((p) => p.zone === z)!;

  // Build doors synced directly to randomized room placements
  const doors: DoorState[] = [];
  const exitDoorCells: GridCell[] = [];
  for (const p of placements) {
    if (p.zone === 'reception') {
      doors.push({
        id: 'door_reception_w',
        col: 10,
        row: 20,
        orientation: 'v',
        zone: 'reception',
        labelKey: 'door_reception',
        lock: 'none',
        unlocked: true,
        open: false,
        openProgress: 0,
      });
      doors.push({
        id: 'door_reception_e',
        col: 19,
        row: 20,
        orientation: 'v',
        zone: 'reception',
        labelKey: 'door_reception',
        lock: 'none',
        unlocked: true,
        open: false,
        openProgress: 0,
      });
      continue;
    }

    const meta = ROOM_META[p.zone as Exclude<RoomZone, 'wall' | 'corridor'>];
    const lock: DoorLockKind =
      p.zone === 'security'
        ? 'access_card'
        : p.zone === 'lab_beta'
          ? 'power'
          : p.zone === 'exit'
            ? 'exit_keypad'
            : 'none';

    if (p.zone === 'exit' && p.slot.id === 'N_C') {
      doors.push({
        id: 'door_exit_l',
        col: 14,
        row: 4,
        orientation: 'h',
        zone: 'exit',
        labelKey: meta.doorKey,
        lock: 'exit_keypad',
        unlocked: false,
        open: false,
        openProgress: 0,
      });
      doors.push({
        id: 'door_exit_r',
        col: 15,
        row: 4,
        orientation: 'h',
        zone: 'exit',
        labelKey: meta.doorKey,
        lock: 'exit_keypad',
        unlocked: false,
        open: false,
        openProgress: 0,
      });
      exitDoorCells.push({ col: 14, row: 4 }, { col: 15, row: 4 });
    } else {
      doors.push({
        id: `door_${p.zone}`,
        col: p.slot.doorCol,
        row: p.slot.doorRow,
        orientation: p.slot.doorOrientation,
        zone: p.zone,
        labelKey: meta.doorKey,
        lock,
        unlocked: lock === 'none',
        open: false,
        openProgress: 0,
      });
      if (p.zone === 'exit') {
        exitDoorCells.push({ col: p.slot.doorCol, row: p.slot.doorRow });
      }
    }
  }

  // Optional corridor bulkhead for spatial tension (never seals off rooms)
  if (rng() > 0.35) {
    doors.push({
      id: 'door_corridor_north',
      col: 9,
      row: 5,
      orientation: 'v',
      zone: 'corridor',
      labelKey: 'door_reception',
      lock: 'none',
      unlocked: true,
      open: false,
      openProgress: 0,
    });
  }

  // Lockers placed flush against interior walls of all non-reception/non-exit rooms + 2 corridor lockers
  const lockers: LockerDef[] = placements
    .filter((p) => p.zone !== 'reception' && p.zone !== 'exit')
    .map((p) => ({
      id: `locker_${p.zone}`,
      x: p.slot.lockerX,
      z: p.slot.lockerZ,
      facingYaw: p.slot.lockerYaw,
      zone: p.zone,
      occupantId: null,
    }));
  lockers.push(
    {
      id: 'locker_hall_n',
      x: 18 * TILE_SIZE,
      z: 5 * TILE_SIZE - HALF + 0.55,
      facingYaw: Math.PI,
      zone: 'corridor',
      occupantId: null,
    },
    {
      id: 'locker_hall_m',
      x: 10 * TILE_SIZE,
      z: 11 * TILE_SIZE - HALF + 0.55,
      facingYaw: Math.PI,
      zone: 'corridor',
      occupantId: null,
    },
  );

  // Objective devices inside their respective randomized rooms
  const genP = findPlacement('generator');
  const secP = findPlacement('security');
  const labBP = findPlacement('lab_beta');
  const exitP = findPlacement('exit');

  const devices: InteractableObjectState[] = [
    {
      id: 'device_generator',
      kind: 'generator',
      x: (genP.slot.centerCol + 0.9) * TILE_SIZE,
      z: (genP.slot.rowStart + 0.7) * TILE_SIZE,
      facingYaw: Math.PI,
      zone: 'generator',
      activated: false,
      labelKey: 'device_generator',
    },
    {
      id: 'device_switch_a',
      kind: 'switch_a',
      x: (secP.slot.centerCol - 1.2) * TILE_SIZE,
      z: (secP.slot.rowStart + 0.5) * TILE_SIZE,
      facingYaw: Math.PI,
      zone: 'security',
      activated: false,
      labelKey: 'device_switch_a',
    },
    {
      id: 'device_switch_b',
      kind: 'switch_b',
      x: (labBP.slot.centerCol + 1.0) * TILE_SIZE,
      z: (labBP.slot.rowEnd - 0.5) * TILE_SIZE,
      facingYaw: 0,
      zone: 'lab_beta',
      activated: false,
      labelKey: 'device_switch_b',
    },
    {
      id: 'device_exit_keypad',
      kind: 'exit_keypad',
      x: (exitP.slot.doorCol + (exitP.slot.id === 'N_C' ? 2.15 : 1.15)) * TILE_SIZE,
      z: (exitP.slot.doorRow + 0.55) * TILE_SIZE,
      facingYaw: Math.PI,
      zone: 'exit',
      activated: false,
      labelKey: 'device_exit_keypad',
    },
  ];

  // Guarantee zero circular locks: Access Card, Generator Key, and all 3 Exit Keys
  // ONLY spawn in guaranteed-open rooms (NEVER in security, lab_beta, or exit!)
  const exitCode = generateExitCode(rng);
  const openPool: RoomZone[] = shuffle<RoomZone>(
    ['medical', 'lab_alpha', 'storage', 'maintenance', 'archive', 'cryo', 'control'],
    rng,
  );
  const accessZone = openPool[0];
  const genKeyZone = openPool[1];
  // Place the 3 Exit Keys in 3 distinct open rooms!
  const key1Zone = openPool[2];
  const key2Zone = openPool[3];
  const key3Zone = openPool[4];
  const codeCandidates: RoomZone[] = ['security', 'storage', 'lab_alpha', 'archive', 'control'];
  const codeZone = codeCandidates[Math.floor(rng() * codeCandidates.length)];

  const pickSpotInRoom = (zone: RoomZone, offsetC = 0, offsetR = 0): Vec2 => {
    const pl = findPlacement(zone);
    return {
      x: (pl.slot.centerCol + offsetC) * TILE_SIZE,
      z: (pl.slot.centerRow + offsetR) * TILE_SIZE,
    };
  };

  const items: PickupItem[] = [
    // Flashlight & Field Microphone right on the Reception desk
    {
      id: 'item_flashlight',
      kind: 'flashlight',
      x: 14.1 * TILE_SIZE,
      z: 21.38 * TILE_SIZE,
      zone: 'reception',
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_microphone',
      kind: 'microphone',
      x: 14.9 * TILE_SIZE,
      z: 21.38 * TILE_SIZE,
      zone: 'reception',
      collected: false,
      collectedBy: null,
    },
    // Core Progression Items
    {
      id: 'item_access_card',
      kind: 'access_card',
      ...pickSpotInRoom(accessZone, -0.9, 0.7),
      zone: accessZone,
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_generator_key',
      kind: 'generator_key',
      ...pickSpotInRoom(genKeyZone, 0.9, -0.6),
      zone: genKeyZone,
      collected: false,
      collectedBy: null,
    },
    // 3 Distinct Exit Keys required to unlock the Exit Airlock
    {
      id: 'item_exit_key_1',
      kind: 'exit_key_1',
      ...pickSpotInRoom(key1Zone, -0.6, -0.5),
      zone: key1Zone,
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_exit_key_2',
      kind: 'exit_key_2',
      ...pickSpotInRoom(key2Zone, 0.65, 0.65),
      zone: key2Zone,
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_exit_key_3',
      kind: 'exit_key_3',
      ...pickSpotInRoom(key3Zone, -0.55, 0.65),
      zone: key3Zone,
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_exit_code',
      kind: 'exit_code',
      ...pickSpotInRoom(codeZone, 0.6, 0.45),
      zone: codeZone,
      collected: false,
      collectedBy: null,
      codeValue: exitCode,
    },
    // Spare Batteries (8 total across expanded map)
    {
      id: 'item_battery_0',
      kind: 'battery',
      x: 12.2 * TILE_SIZE,
      z: 23.4 * TILE_SIZE,
      zone: 'reception',
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_battery_1',
      kind: 'battery',
      ...pickSpotInRoom('storage', 0.4, -0.8),
      zone: 'storage',
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_battery_2',
      kind: 'battery',
      ...pickSpotInRoom('maintenance', -0.4, 0.6),
      zone: 'maintenance',
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_battery_3',
      kind: 'battery',
      ...pickSpotInRoom('generator', -1.1, 0.6),
      zone: 'generator',
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_battery_4',
      kind: 'battery',
      x: 12.5 * TILE_SIZE,
      z: 5.7 * TILE_SIZE,
      zone: 'corridor',
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_battery_5',
      kind: 'battery',
      ...pickSpotInRoom('archive', 0.8, 0.65),
      zone: 'archive',
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_battery_6',
      kind: 'battery',
      ...pickSpotInRoom('cryo', 0.9, -0.6),
      zone: 'cryo',
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_battery_7',
      kind: 'battery',
      ...pickSpotInRoom('control', -0.9, -0.65),
      zone: 'control',
      collected: false,
      collectedBy: null,
    },
    // Medkits (3 total across expanded map)
    {
      id: 'item_medkit_0',
      kind: 'medkit',
      ...pickSpotInRoom('medical', 0.9, 0.7),
      zone: 'medical',
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_medkit_1',
      kind: 'medkit',
      ...pickSpotInRoom('lab_beta', -0.8, -0.5),
      zone: 'lab_beta',
      collected: false,
      collectedBy: null,
    },
    {
      id: 'item_medkit_2',
      kind: 'medkit',
      ...pickSpotInRoom('cryo', -0.8, 0.65),
      zone: 'cryo',
      collected: false,
      collectedBy: null,
    },
  ];

  // Props, collision boxes, signs, and room-matched lighting fixtures
  const propColliders: SolidPropBox[] = [
    { minX: 13.2 * TILE_SIZE, maxX: 15.8 * TILE_SIZE, minZ: 20.82 * TILE_SIZE, maxZ: 21.38 * TILE_SIZE },
  ];
  const props: ProceduralPropDef[] = [
    { kind: 'reception_desk', x: 14.5 * TILE_SIZE, z: 21.1 * TILE_SIZE, rotY: 0, zone: 'reception' },
    { kind: 'pipe_run', x: 14.5 * TILE_SIZE, z: 5.1 * TILE_SIZE, rotY: 0, zone: 'corridor' },
    { kind: 'pipe_run', x: 14.5 * TILE_SIZE, z: 11.1 * TILE_SIZE, rotY: 0, zone: 'corridor' },
    { kind: 'pipe_run', x: 14.5 * TILE_SIZE, z: 17.1 * TILE_SIZE, rotY: 0, zone: 'corridor' },
  ];
  const signs: ProceduralSignDef[] = [];
  const lights: ProceduralLightDef[] = [
    { x: 14.5 * TILE_SIZE, z: 22.2 * TILE_SIZE, color: 0xe6d6b0, intensity: 2.3, zone: 'reception' },
    { x: 14.5 * TILE_SIZE, z: 17.5 * TILE_SIZE, color: 0xc2d8df, intensity: 1.9, zone: 'corridor' },
    { x: 14.5 * TILE_SIZE, z: 11.5 * TILE_SIZE, color: 0xc2d8df, intensity: 1.7, zone: 'corridor' },
  ];

  for (const p of placements) {
    const meta = ROOM_META[p.zone as Exclude<RoomZone, 'wall' | 'corridor'>];
    signs.push({
      x: p.slot.signX,
      z: p.slot.signZ,
      rotY: p.slot.signRotY,
      text: meta.label,
      accent: meta.accent,
      zone: p.zone,
    });

    // Lean high-impact dynamic point lights across landmark rooms (7 total)
    if (p.zone === 'exit' || p.zone === 'lab_alpha' || p.zone === 'security' || p.zone === 'cryo') {
      lights.push({
        x: p.slot.centerCol * TILE_SIZE,
        z: p.slot.centerRow * TILE_SIZE,
        color: meta.lightColor,
        intensity: p.zone === 'exit' ? 2.4 : 1.9,
        emergency: meta.emergency,
        zone: p.zone,
      });
    }

    const cx = p.slot.centerCol * TILE_SIZE;
    const cz = p.slot.centerRow * TILE_SIZE;

    if (p.zone === 'lab_alpha') {
      props.push({ kind: 'specimen_tank', x: cx - 0.95, z: cz, rotY: 0, zone: 'lab_alpha' });
      props.push({ kind: 'specimen_tank', x: cx + 0.95, z: cz, rotY: 0, zone: 'lab_alpha' });
      propColliders.push({ minX: cx - 1.6, maxX: cx + 1.6, minZ: cz - 0.65, maxZ: cz + 0.65 });
    } else if (p.zone === 'cryo') {
      props.push({ kind: 'specimen_tank', x: cx - 1.5, z: cz, rotY: 0, zone: 'cryo' });
      props.push({ kind: 'specimen_tank', x: cx + 1.5, z: cz, rotY: 0, zone: 'cryo' });
      propColliders.push({ minX: cx - 2.15, maxX: cx - 0.85, minZ: cz - 0.65, maxZ: cz + 0.65 });
      propColliders.push({ minX: cx + 0.85, maxX: cx + 2.15, minZ: cz - 0.65, maxZ: cz + 0.65 });
    } else if (p.zone === 'security' || p.zone === 'control') {
      const sz = (p.slot.rowStart + 0.35) * TILE_SIZE;
      props.push({ kind: 'security_console', x: cx, z: sz, rotY: 0, zone: p.zone });
      propColliders.push({ minX: cx - 3.2, maxX: cx + 3.2, minZ: sz - 0.7, maxZ: sz + 0.7 });
      if (p.zone === 'control') {
        props.push({ kind: 'barrel_hazard', x: cx + 2.6, z: cz + 0.7, rotY: rng() * Math.PI, zone: 'control' });
      }
    } else if (p.zone === 'medical') {
      props.push({ kind: 'medical_bed', x: cx - 2.1, z: cz, rotY: 0, zone: 'medical' });
      props.push({ kind: 'medical_bed', x: cx + 2.1, z: cz, rotY: 0, zone: 'medical' });
      propColliders.push({ minX: cx - 2.7, maxX: cx - 1.5, minZ: cz - 1.15, maxZ: cz + 1.15 });
      propColliders.push({ minX: cx + 1.5, maxX: cx + 2.7, minZ: cz - 1.15, maxZ: cz + 1.15 });
    } else if (p.zone === 'storage' || p.zone === 'archive') {
      props.push({ kind: 'storage_rack', x: cx - 2.4, z: cz, rotY: 0, zone: p.zone });
      props.push({ kind: 'storage_rack', x: cx + 2.4, z: cz, rotY: 0, zone: p.zone });
      propColliders.push({ minX: cx - 3.0, maxX: cx - 1.8, minZ: cz - 2.1, maxZ: cz + 2.1 });
      propColliders.push({ minX: cx + 1.8, maxX: cx + 3.0, minZ: cz - 2.1, maxZ: cz + 2.1 });
    } else if (p.zone === 'generator') {
      const gx = (p.slot.centerCol + 0.9) * TILE_SIZE;
      const gz = (p.slot.rowStart + 0.7) * TILE_SIZE;
      propColliders.push({ minX: gx - 1.4, maxX: gx + 1.4, minZ: gz - 0.95, maxZ: gz + 0.95 });
      props.push({ kind: 'barrel_hazard', x: cx - 3.0, z: cz + 0.6, rotY: rng() * Math.PI, zone: 'generator' });
    } else if (p.zone === 'maintenance') {
      props.push({ kind: 'barrel_hazard', x: cx - 2.6, z: cz - 1.5, rotY: rng() * Math.PI, zone: 'maintenance' });
      props.push({ kind: 'debris_cluster', x: cx + 1.2, z: cz + 1.2, rotY: rng() * Math.PI, zone: 'maintenance' });
    } else if (p.zone === 'lab_beta') {
      props.push({ kind: 'specimen_tank', x: cx - 1.8, z: cz - 0.6, rotY: 0, zone: 'lab_beta' });
      props.push({ kind: 'debris_cluster', x: cx + 1.4, z: cz + 0.9, rotY: rng() * Math.PI, zone: 'lab_beta' });
    }

    if (p.zone !== 'reception' && rng() > 0.25) {
      props.push({
        kind: 'debris_cluster',
        x: cx + (rng() - 0.5) * 4.2,
        z: cz + (rng() - 0.5) * 2.0,
        rotY: rng() * Math.PI * 2,
        zone: p.zone,
      });
    }
  }

  // Player spawns in Reception facing north straight down the facility spine
  const playerSpawns = [
    { x: 14.0 * TILE_SIZE, z: 22.8 * TILE_SIZE, yaw: 0 },
    { x: 15.0 * TILE_SIZE, z: 22.8 * TILE_SIZE, yaw: 0 },
    { x: 14.0 * TILE_SIZE, z: 23.7 * TILE_SIZE, yaw: 0 },
    { x: 15.0 * TILE_SIZE, z: 23.7 * TILE_SIZE, yaw: 0 },
  ];

  // Monster spawn in north corridor FAR from Reception (>= 50m away!)
  const monsterCandidates: Vec2[] = [
    { x: 4.5 * TILE_SIZE, z: 5.5 * TILE_SIZE },
    { x: 24.5 * TILE_SIZE, z: 5.5 * TILE_SIZE },
    { x: 20.5 * TILE_SIZE, z: 5.5 * TILE_SIZE },
    { x: 8.5 * TILE_SIZE, z: 5.5 * TILE_SIZE },
  ];
  const monsterSpawn = monsterCandidates[Math.floor(rng() * monsterCandidates.length)];

  // Dynamic patrol waypoints sweeping all 3 horizontal boulevards & vertical loops
  const patrolWaypoints: GridCell[] = shuffle(
    [
      { col: 4, row: 5 },
      { col: 8, row: 5 },
      { col: 14, row: 5 },
      { col: 20, row: 5 },
      { col: 25, row: 5 },
      { col: 8, row: 11 },
      { col: 14, row: 11 },
      { col: 20, row: 11 },
      { col: 25, row: 11 },
      { col: 8, row: 17 },
      { col: 14, row: 17 },
      { col: 20, row: 17 },
    ],
    rng,
  );

  return {
    seed,
    zones,
    placements,
    doors,
    lockers,
    devices,
    items,
    propColliders,
    signs,
    lights,
    props,
    playerSpawns,
    monsterSpawn,
    patrolWaypoints,
    exitCode,
    exitDoorCells,
    exitRoomCenter: { x: exitP.slot.centerCol * TILE_SIZE, z: exitP.slot.centerRow * TILE_SIZE },
    receptionCenter: { x: 14.5 * TILE_SIZE, z: 22.0 * TILE_SIZE },
  };
}

// Strict BFS solvability check proving every room, key item, all 3 exit keys, and exit are reachable
export function validateLayoutSolvability(layout: ProceduralFacilityLayout): boolean {
  const start: GridCell = { col: 14, row: 22 };
  const idx = (c: number, r: number) => r * PROC_MAP_COLS + c;
  const visited = new Uint8Array(PROC_MAP_COLS * PROC_MAP_ROWS);
  const queue: GridCell[] = [start];
  visited[idx(start.col, start.row)] = 1;

  const dirs: ReadonlyArray<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const [dc, dr] of dirs) {
      const nc = cur.col + dc;
      const nr = cur.row + dr;
      if (nc < 0 || nc >= PROC_MAP_COLS || nr < 0 || nr >= PROC_MAP_ROWS) continue;
      if (layout.zones[nr][nc] === 'wall') continue;
      const i = idx(nc, nr);
      if (visited[i]) continue;
      visited[i] = 1;
      queue.push({ col: nc, row: nr });
    }
  }

  // All 12 placed room centers must be reachable
  for (const p of layout.placements) {
    const c = Math.floor(p.slot.centerCol);
    const r = Math.floor(p.slot.centerRow);
    if (!visited[idx(c, r)]) return false;
  }

  // Anti-circular-lock rule: Access card, Generator key, and all 3 Exit Keys must NOT spawn in locked rooms
  const locked = new Set<RoomZone>(['security', 'lab_beta', 'exit']);
  const access = layout.items.find((it) => it.kind === 'access_card');
  const genKey = layout.items.find((it) => it.kind === 'generator_key');
  const k1 = layout.items.find((it) => it.kind === 'exit_key_1');
  const k2 = layout.items.find((it) => it.kind === 'exit_key_2');
  const k3 = layout.items.find((it) => it.kind === 'exit_key_3');
  if (!access || !genKey || !k1 || !k2 || !k3) return false;
  for (const req of [access, genKey, k1, k2, k3]) {
    if (locked.has(req.zone)) return false;
  }

  // All 3 exit keys must be in 3 distinct rooms
  const keyZones = new Set([k1.zone, k2.zone, k3.zone]);
  if (keyZones.size !== 3) return false;

  // Monster spawn must be >= 25m from player spawn
  const mDist = Math.hypot(
    layout.monsterSpawn.x - layout.playerSpawns[0].x,
    layout.monsterSpawn.z - layout.playerSpawns[0].z,
  );
  if (mDist < 25) return false;

  return true;
}
