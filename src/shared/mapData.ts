import {
  DoorLockKind,
  DoorState,
  GridCell,
  InteractableObjectState,
  LockerDef,
  PLAYER_RADIUS,
  RoomZone,
  SurfaceType,
  TILE_SIZE,
  Vec2,
} from './types';

// 30 columns x 26 rows (90m x 78m abandoned research facility)
// Legend:
// # wall
// . corridor
// R reception (player spawn faces North down the central spine!)
// S security control room
// M medical bay
// L laboratory alpha
// B laboratory beta
// T storage room
// G generator room
// U maintenance tunnel
// A archives
// C cryo chamber
// P pump control
// E emergency exit airlock / escape zone
const RAW_MAP: string[] = [
  '##############################', // 00
  '#SSSSSS####EEEEEEEE####GGGGGG#', // 01
  '#SSSSSS####EEEEEEEE####GGGGGG#', // 02
  '#SSSSSS####EEEEEEEE####GGGGGG#', // 03
  '###.##########..##########.###', // 04
  '#............................#', // 05
  '#............................#', // 06
  '#MMMMMM#..#LLLLLLLL#..#TTTTTT#', // 07
  '#MMMMMM#..#LLLLLLLL#..#TTTTTT#', // 08
  '#MMMMMM#..#LLLLLLLL#..#TTTTTT#', // 09
  '###.####..####.#####..####.###', // 10
  '#............................#', // 11
  '#............................#', // 12
  '#AAAAAA#..#CCCCCCCC#..#PPPPPP#', // 13
  '#AAAAAA#..#CCCCCCCC#..#PPPPPP#', // 14
  '#AAAAAA#..#CCCCCCCC#..#PPPPPP#', // 15
  '###.####..####.#####..####.###', // 16
  '#............................#', // 17
  '#............................#', // 18
  '###.####..####..####..####.###', // 19
  '#UUUUUU#...RRRRRRRR...#BBBBBB#', // 20
  '#UUUUUU#..#RRRRRRRR#..#BBBBBB#', // 21
  '#UUUUUU#..#RRRRRRRR#..#BBBBBB#', // 22
  '#UUUUUU#..#RRRRRRRR#..#BBBBBB#', // 23
  '#UUUUUU#..#RRRRRRRR#..#BBBBBB#', // 24
  '##############################', // 25
];

export const MAP_ROWS = RAW_MAP.length; // 26
export const MAP_COLS = RAW_MAP[0].length; // 30

function charToZone(ch: string): RoomZone {
  switch (ch) {
    case '#':
      return 'wall';
    case 'R':
      return 'reception';
    case 'S':
      return 'security';
    case 'M':
      return 'medical';
    case 'L':
      return 'lab_alpha';
    case 'B':
      return 'lab_beta';
    case 'T':
      return 'storage';
    case 'G':
      return 'generator';
    case 'U':
      return 'maintenance';
    case 'A':
      return 'archive';
    case 'C':
      return 'cryo';
    case 'P':
      return 'control';
    case 'E':
      return 'exit';
    default:
      return 'corridor';
  }
}

export let MAP_ZONES: RoomZone[][] = RAW_MAP.map((rowStr) =>
  rowStr.split('').map(charToZone),
);

let activePropColliders: SolidPropBox[] | null = null;
let activePatrolWaypoints: GridCell[] | null = null;

export function setActiveMapLayout(
  zones: RoomZone[][],
  propColliders: SolidPropBox[],
  patrolWaypoints?: GridCell[],
): void {
  MAP_ZONES = zones;
  activePropColliders = propColliders;
  if (patrolWaypoints) activePatrolWaypoints = patrolWaypoints;
}

export function getActivePatrolWaypoints(): GridCell[] {
  return activePatrolWaypoints ?? MONSTER_PATROL_WAYPOINTS;
}

export function getZoneAt(col: number, row: number, zones: RoomZone[][] = MAP_ZONES): RoomZone {
  const rows = zones.length;
  const cols = rows > 0 ? zones[0].length : 0;
  if (row < 0 || row >= rows || col < 0 || col >= cols) return 'wall';
  return zones[row][col];
}

export function isWallTile(col: number, row: number, zones: RoomZone[][] = MAP_ZONES): boolean {
  return getZoneAt(col, row, zones) === 'wall';
}

export function tileToWorld(col: number, row: number): Vec2 {
  return {
    x: col * TILE_SIZE,
    z: row * TILE_SIZE,
  };
}

export function worldToTile(x: number, z: number): GridCell {
  return {
    col: Math.round(x / TILE_SIZE),
    row: Math.round(z / TILE_SIZE),
  };
}

export function getZoneAtWorld(x: number, z: number, zones: RoomZone[][] = MAP_ZONES): RoomZone {
  const { col, row } = worldToTile(x, z);
  return getZoneAt(col, row, zones);
}

export function getSurfaceAtWorld(x: number, z: number, zones: RoomZone[][] = MAP_ZONES): SurfaceType {
  const zone = getZoneAtWorld(x, z, zones);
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

export interface RoomLabelDef {
  zone: RoomZone;
  col: number;
  row: number;
  nameKey: string;
}

export const ROOM_CENTERS: RoomLabelDef[] = [
  { zone: 'reception', col: 14.5, row: 22.0, nameKey: 'room_reception' },
  { zone: 'security', col: 3.5, row: 2.0, nameKey: 'room_security' },
  { zone: 'exit', col: 14.5, row: 2.0, nameKey: 'room_exit' },
  { zone: 'generator', col: 25.5, row: 2.0, nameKey: 'room_generator' },
  { zone: 'medical', col: 3.5, row: 8.0, nameKey: 'room_medical' },
  { zone: 'lab_alpha', col: 14.5, row: 8.0, nameKey: 'room_lab_alpha' },
  { zone: 'storage', col: 25.5, row: 8.0, nameKey: 'room_storage' },
  { zone: 'archive', col: 3.5, row: 14.0, nameKey: 'room_archive' },
  { zone: 'cryo', col: 14.5, row: 14.0, nameKey: 'room_cryo' },
  { zone: 'control', col: 25.5, row: 14.0, nameKey: 'room_control' },
  { zone: 'maintenance', col: 3.5, row: 22.0, nameKey: 'room_maintenance' },
  { zone: 'lab_beta', col: 25.5, row: 22.0, nameKey: 'room_lab_beta' },
];

export const PLAYER_SPAWNS: Array<{ x: number; z: number; yaw: number }> = [
  { ...tileToWorld(14.0, 22.8), yaw: 0 },
  { ...tileToWorld(15.0, 22.8), yaw: 0 },
  { ...tileToWorld(14.0, 23.7), yaw: 0 },
  { ...tileToWorld(15.0, 23.7), yaw: 0 },
];

// Default fallback doorway definitions mapped onto the 30x26 grid
export function createInitialDoors(): DoorState[] {
  const defs: Array<{
    id: string;
    col: number;
    row: number;
    orientation: 'h' | 'v';
    zone: RoomZone;
    labelKey: string;
    lock: DoorLockKind;
  }> = [
    { id: 'door_security', col: 3, row: 4, orientation: 'h', zone: 'security', labelKey: 'door_security', lock: 'access_card' },
    { id: 'door_exit_l', col: 14, row: 4, orientation: 'h', zone: 'exit', labelKey: 'door_exit', lock: 'exit_keypad' },
    { id: 'door_exit_r', col: 15, row: 4, orientation: 'h', zone: 'exit', labelKey: 'door_exit', lock: 'exit_keypad' },
    { id: 'door_generator', col: 26, row: 4, orientation: 'h', zone: 'generator', labelKey: 'door_generator', lock: 'none' },
    { id: 'door_medical', col: 3, row: 10, orientation: 'h', zone: 'medical', labelKey: 'door_medical', lock: 'none' },
    { id: 'door_lab_alpha', col: 14, row: 10, orientation: 'h', zone: 'lab_alpha', labelKey: 'door_lab_alpha', lock: 'none' },
    { id: 'door_storage', col: 26, row: 10, orientation: 'h', zone: 'storage', labelKey: 'door_storage', lock: 'none' },
    { id: 'door_archive', col: 3, row: 16, orientation: 'h', zone: 'archive', labelKey: 'door_archive', lock: 'none' },
    { id: 'door_cryo', col: 14, row: 16, orientation: 'h', zone: 'cryo', labelKey: 'door_cryo', lock: 'none' },
    { id: 'door_control', col: 26, row: 16, orientation: 'h', zone: 'control', labelKey: 'door_control', lock: 'none' },
    { id: 'door_maintenance', col: 3, row: 19, orientation: 'h', zone: 'maintenance', labelKey: 'door_maintenance', lock: 'none' },
    { id: 'door_lab_beta', col: 26, row: 19, orientation: 'h', zone: 'lab_beta', labelKey: 'door_lab_beta', lock: 'power' },
    { id: 'door_reception_w', col: 10, row: 20, orientation: 'v', zone: 'reception', labelKey: 'door_reception', lock: 'none' },
    { id: 'door_reception_e', col: 19, row: 20, orientation: 'v', zone: 'reception', labelKey: 'door_reception', lock: 'none' },
  ];

  return defs.map((d) => ({
    ...d,
    unlocked: d.lock === 'none',
    open: false,
    openProgress: 0,
  }));
}

export function createInitialLockers(): LockerDef[] {
  const half = TILE_SIZE * 0.5;
  return [
    { id: 'locker_med', x: 1 * TILE_SIZE - half + 0.55, z: 8 * TILE_SIZE, facingYaw: -Math.PI / 2, zone: 'medical', occupantId: null },
    { id: 'locker_stor', x: 28 * TILE_SIZE + half - 0.55, z: 8 * TILE_SIZE, facingYaw: Math.PI / 2, zone: 'storage', occupantId: null },
    { id: 'locker_sec', x: 1 * TILE_SIZE - half + 0.55, z: 2 * TILE_SIZE, facingYaw: -Math.PI / 2, zone: 'security', occupantId: null },
    { id: 'locker_gen', x: 28 * TILE_SIZE + half - 0.55, z: 2 * TILE_SIZE, facingYaw: Math.PI / 2, zone: 'generator', occupantId: null },
    { id: 'locker_archive', x: 1 * TILE_SIZE - half + 0.55, z: 14 * TILE_SIZE, facingYaw: -Math.PI / 2, zone: 'archive', occupantId: null },
    { id: 'locker_cryo', x: 11 * TILE_SIZE - half + 0.55, z: 14 * TILE_SIZE, facingYaw: -Math.PI / 2, zone: 'cryo', occupantId: null },
    { id: 'locker_control', x: 28 * TILE_SIZE + half - 0.55, z: 14 * TILE_SIZE, facingYaw: Math.PI / 2, zone: 'control', occupantId: null },
    { id: 'locker_maint', x: 1 * TILE_SIZE - half + 0.55, z: 22 * TILE_SIZE, facingYaw: -Math.PI / 2, zone: 'maintenance', occupantId: null },
    { id: 'locker_lab_b', x: 28 * TILE_SIZE + half - 0.55, z: 22 * TILE_SIZE, facingYaw: Math.PI / 2, zone: 'lab_beta', occupantId: null },
    { id: 'locker_hall_n', x: 18 * TILE_SIZE, z: 5 * TILE_SIZE - half + 0.55, facingYaw: Math.PI, zone: 'corridor', occupantId: null },
    { id: 'locker_hall_m', x: 10 * TILE_SIZE, z: 11 * TILE_SIZE - half + 0.55, facingYaw: Math.PI, zone: 'corridor', occupantId: null },
  ];
}

export function createInitialDevices(): InteractableObjectState[] {
  return [
    {
      id: 'device_generator',
      kind: 'generator',
      x: 26.4 * TILE_SIZE,
      z: 1.7 * TILE_SIZE,
      facingYaw: Math.PI,
      zone: 'generator',
      activated: false,
      labelKey: 'device_generator',
    },
    {
      id: 'device_switch_a',
      kind: 'switch_a',
      x: 2.3 * TILE_SIZE,
      z: 1.5 * TILE_SIZE,
      facingYaw: Math.PI,
      zone: 'security',
      activated: false,
      labelKey: 'device_switch_a',
    },
    {
      id: 'device_switch_b',
      kind: 'switch_b',
      x: 26.5 * TILE_SIZE,
      z: 23.5 * TILE_SIZE,
      facingYaw: 0,
      zone: 'lab_beta',
      activated: false,
      labelKey: 'device_switch_b',
    },
    {
      id: 'device_exit_keypad',
      kind: 'exit_keypad',
      x: 16.15 * TILE_SIZE,
      z: 4.55 * TILE_SIZE,
      facingYaw: Math.PI,
      zone: 'exit',
      activated: false,
      labelKey: 'device_exit_keypad',
    },
  ];
}

export interface SolidPropBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const PROP_COLLIDERS: SolidPropBox[] = [
  { minX: 13.2 * TILE_SIZE, maxX: 15.8 * TILE_SIZE, minZ: 20.82 * TILE_SIZE, maxZ: 21.38 * TILE_SIZE },
];

export const MONSTER_PATROL_WAYPOINTS: GridCell[] = [
  { col: 8, row: 5 },
  { col: 14, row: 5 },
  { col: 20, row: 5 },
  { col: 26, row: 5 },
  { col: 20, row: 11 },
  { col: 14, row: 11 },
  { col: 8, row: 11 },
  { col: 4, row: 11 },
  { col: 8, row: 17 },
  { col: 14, row: 17 },
  { col: 20, row: 17 },
  { col: 25, row: 17 },
];

export const MONSTER_SPAWN: Vec2 = tileToWorld(20.5, 5.5);

export function isDoorBlockingTile(
  col: number,
  row: number,
  doors: DoorState[],
): DoorState | null {
  for (let i = 0; i < doors.length; i++) {
    const d = doors[i];
    if (d.col === col && d.row === row && !d.open && d.openProgress < 0.7) {
      return d;
    }
  }
  return null;
}

export function isEscapeZone(x: number, z: number, zones: RoomZone[][] = MAP_ZONES): boolean {
  const { col, row } = worldToTile(x, z);
  return getZoneAt(col, row, zones) === 'exit' && row <= 3;
}

// Fast circle-vs-AABB push-out against walls, closed doors, and props
export function resolveCircleMapCollision(
  x: number,
  z: number,
  radius: number = PLAYER_RADIUS,
  doors: DoorState[] = [],
  ignoreDoorIds?: Set<string>,
  zones: RoomZone[][] = MAP_ZONES,
  propBoxes: SolidPropBox[] = activePropColliders ?? PROP_COLLIDERS,
): Vec2 {
  const rows = zones.length;
  const cols = rows > 0 ? zones[0].length : MAP_COLS;
  let rx = x;
  let rz = z;
  const half = TILE_SIZE * 0.5;
  const centerCol = Math.round(rx / TILE_SIZE);
  const centerRow = Math.round(rz / TILE_SIZE);

  // Check 3x3 surrounding wall tiles
  for (let r = centerRow - 1; r <= centerRow + 1; r++) {
    for (let c = centerCol - 1; c <= centerCol + 1; c++) {
      let solid = isWallTile(c, r, zones);
      if (!solid) {
        const door = isDoorBlockingTile(c, r, doors);
        if (door && (!ignoreDoorIds || !ignoreDoorIds.has(door.id))) {
          solid = true;
        }
      }
      if (!solid) continue;

      const minX = c * TILE_SIZE - half;
      const maxX = c * TILE_SIZE + half;
      const minZ = r * TILE_SIZE - half;
      const maxZ = r * TILE_SIZE + half;

      const closestX = Math.max(minX, Math.min(rx, maxX));
      const closestZ = Math.max(minZ, Math.min(rz, maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Inside tile fallback: push toward nearest edge
          const left = rx - minX;
          const right = maxX - rx;
          const top = rz - minZ;
          const bottom = maxZ - rz;
          const m = Math.min(left, right, top, bottom);
          if (m === left) rx = minX - radius;
          else if (m === right) rx = maxX + radius;
          else if (m === top) rz = minZ - radius;
          else rz = maxZ + radius;
        }
      }
    }
  }

  // Check static prop colliders
  for (let i = 0; i < propBoxes.length; i++) {
    const b = propBoxes[i];
    const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius && distSq > 0.00001) {
      const dist = Math.sqrt(distSq);
      const push = radius - dist;
      rx += (dx / dist) * push;
      rz += (dz / dist) * push;
    }
  }

  // Clamp strictly inside facility outer walls
  const worldMinX = TILE_SIZE * 0.6;
  const worldMaxX = (cols - 1.6) * TILE_SIZE;
  const worldMinZ = TILE_SIZE * 0.6;
  const worldMaxZ = (rows - 1.6) * TILE_SIZE;
  rx = Math.max(worldMinX, Math.min(worldMaxX, rx));
  rz = Math.max(worldMinZ, Math.min(worldMaxZ, rz));

  return { x: rx, z: rz };
}

// Grid DDA Line of Sight check respecting walls & closed doors
export function hasLineOfSight(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  doors: DoorState[] = [],
  respectDoors = true,
  zones: RoomZone[][] = MAP_ZONES,
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return true;
  const step = 0.45;
  const steps = Math.ceil(dist / step);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + dx * t;
    const pz = z1 + dz * t;
    const { col, row } = worldToTile(px, pz);
    if (isWallTile(col, row, zones)) return false;
    if (respectDoors && isDoorBlockingTile(col, row, doors)) return false;
  }
  return true;
}

const CARDINAL_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

// BFS obstacle-aware grid pathfinding (guarantees shortest valid corridor route)
export function findPath(
  start: GridCell,
  goal: GridCell,
  doors: DoorState[] = [],
  canPassUnlockedDoors = true,
  zones: RoomZone[][] = MAP_ZONES,
): GridCell[] {
  const rows = zones.length;
  const cols = rows > 0 ? zones[0].length : MAP_COLS;
  const sc = Math.max(0, Math.min(cols - 1, start.col));
  const sr = Math.max(0, Math.min(rows - 1, start.row));
  const gc = Math.max(0, Math.min(cols - 1, goal.col));
  const gr = Math.max(0, Math.min(rows - 1, goal.row));
  if (sc === gc && sr === gr) return [{ col: gc, row: gr }];
  if (isWallTile(gc, gr, zones)) return [];

  const total = cols * rows;
  const visited = new Uint8Array(total);
  const parent = new Int16Array(total).fill(-1);
  const queue: number[] = [];

  const idx = (c: number, r: number) => r * cols + c;
  const startIdx = idx(sc, sr);
  const goalIdx = idx(gc, gr);

  visited[startIdx] = 1;
  queue.push(startIdx);

  let found = false;
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++];
    if (cur === goalIdx) {
      found = true;
      break;
    }
    const cr = Math.floor(cur / cols);
    const cc = cur - cr * cols;

    for (let i = 0; i < 4; i++) {
      const nc = cc + CARDINAL_DIRS[i][0];
      const nr = cr + CARDINAL_DIRS[i][1];
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nIdx = idx(nc, nr);
      if (visited[nIdx]) continue;
      if (isWallTile(nc, nr, zones)) continue;

      const blocking = isDoorBlockingTile(nc, nr, doors);
      if (blocking) {
        if (!canPassUnlockedDoors || !blocking.unlocked) {
          continue;
        }
      }

      visited[nIdx] = 1;
      parent[nIdx] = cur;
      queue.push(nIdx);
    }
  }

  if (!found) return [];
  const path: GridCell[] = [];
  let cur = goalIdx;
  while (cur !== -1 && cur !== startIdx) {
    const cr = Math.floor(cur / cols);
    const cc = cur - cr * cols;
    path.push({ col: cc, row: cr });
    cur = parent[cur];
  }
  path.reverse();
  return path;
}
