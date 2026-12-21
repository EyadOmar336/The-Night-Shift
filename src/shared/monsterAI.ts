import {
  findPath,
  getActivePatrolWaypoints,
  hasLineOfSight,
  MAP_ZONES,
  MONSTER_SPAWN,
  PROP_COLLIDERS,
  resolveCircleMapCollision,
  SolidPropBox,
  tileToWorld,
  worldToTile,
} from './mapData';
import {
  DoorState,
  GridCell,
  MonsterState,
  PlayerState,
  RoomZone,
  TILE_SIZE,
} from './types';

export interface MonsterTickEvents {
  alerted?: boolean;
  heardMic?: boolean;
  roared?: boolean;
  attackWindupStarted?: boolean;
  hitPlayerId?: string;
  openedDoorId?: string;
}

export function createInitialMonster(spawnOverride?: { x: number; z: number }, waypoints?: GridCell[]): MonsterState {
  const firstWp = (waypoints ?? getActivePatrolWaypoints())[0];
  const sx = spawnOverride?.x ?? MONSTER_SPAWN.x;
  const sz = spawnOverride?.z ?? MONSTER_SPAWN.z;
  return {
    x: sx,
    z: sz,
    yaw: Math.PI / 2,
    state: 'PATROL',
    targetPlayerId: null,
    investigateX: firstWp.col * TILE_SIZE,
    investigateZ: firstWp.row * TILE_SIZE,
    stateTimer: 0,
    detectionMeter: 0,
    attackWindup: 0,
    attackCooldown: 0,
    speed: 2.05,
    patrolIndex: 0,
    path: [],
    threatLevel: 0,
    stepPhase: 0,
    lastKnownX: sx,
    lastKnownZ: sz,
    searchAngle: 0,
  };
}

// Converts real microphone RMS level into Monster hearing distance.
// Even SMALL sounds (whispers ~0.04-0.12) carry up to 7-12m and draw Subject 09!
export function getMicNoiseRadius(player: PlayerState): number {
  if (!player.connected || player.downed || player.escaped) return 0;
  if (!player.micActive || player.micLevel < 0.04) return 0;
  if (player.micLevel < 0.14) return 7.5 + player.micLevel * 32; // small sounds / whispers
  if (player.micLevel < 0.35) return 13.5 + player.micLevel * 24; // normal voice
  return Math.min(30, 20 + player.micLevel * 18); // loud voice / scream
}

export function getPlayerNoiseRadius(player: PlayerState): number {
  if (player.downed || player.escaped) return 0;
  const micRadius = getMicNoiseRadius(player);
  if (player.hidingLockerId) return micRadius; // talking inside a locker can STILL expose you!
  let moveRadius = 0;
  if (player.moving) {
    if (player.sprinting) moveRadius = 18.0;
    else if (player.crouching) moveRadius = 2.8;
    else moveRadius = 7.5;
  }
  return Math.max(moveRadius, micRadius);
}

export function getPlayerSightRange(player: PlayerState, powerRestored: boolean): number {
  if (player.downed || player.escaped || player.hidingLockerId) return 0;
  let range = powerRestored ? 15.0 : 10.5;
  if (player.flashlightOn && player.hasFlashlight && player.battery > 0) range += 5.5;
  if (player.crouching) range *= 0.68;
  return range;
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function moveTowardPoint(
  monster: MonsterState,
  tx: number,
  tz: number,
  speed: number,
  dt: number,
  doors: DoorState[],
  zones: RoomZone[][] = MAP_ZONES,
  propBoxes: SolidPropBox[] = PROP_COLLIDERS,
): { dist: number; openedDoorId?: string } {
  const dx = tx - monster.x;
  const dz = tz - monster.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return { dist: 0 };

  const dirX = dx / dist;
  const dirZ = dz / dist;
  const targetYaw = Math.atan2(-dirX, -dirZ);
  const diff = normalizeAngle(targetYaw - monster.yaw);
  monster.yaw += diff * Math.min(1, 8.0 * dt);

  const step = Math.min(dist, speed * dt);
  const nextX = monster.x + dirX * step;
  const nextZ = monster.z + dirZ * step;

  // Monster can push open unlocked closed doors in its path!
  const tile = worldToTile(nextX, nextZ);
  let openedDoorId: string | undefined;
  for (let i = 0; i < doors.length; i++) {
    const d = doors[i];
    if (d.col === tile.col && d.row === tile.row && d.unlocked && !d.open) {
      d.open = true;
      d.openProgress = 1;
      openedDoorId = d.id;
    }
  }

  const resolved = resolveCircleMapCollision(nextX, nextZ, 0.5, doors, undefined, zones, propBoxes);
  const moved = Math.hypot(resolved.x - monster.x, resolved.z - monster.z);
  monster.x = resolved.x;
  monster.z = resolved.z;
  monster.stepPhase += moved * 2.2;
  return { dist, openedDoorId };
}

function followPath(
  monster: MonsterState,
  goalCol: number,
  goalRow: number,
  speed: number,
  dt: number,
  doors: DoorState[],
  recalc: boolean,
  zones: RoomZone[][] = MAP_ZONES,
  propBoxes: SolidPropBox[] = PROP_COLLIDERS,
): { arrived: boolean; openedDoorId?: string } {
  if (recalc || monster.path.length === 0) {
    const start = worldToTile(monster.x, monster.z);
    monster.path = findPath(start, { col: goalCol, row: goalRow }, doors, true, zones);
  }
  if (monster.path.length === 0) {
    return { arrived: true };
  }
  const wp: GridCell = monster.path[0];
  const world = tileToWorld(wp.col, wp.row);
  const res = moveTowardPoint(monster, world.x, world.z, speed, dt, doors, zones, propBoxes);
  if (res.dist < 0.55) {
    monster.path.shift();
  }
  return { arrived: monster.path.length === 0, openedDoorId: res.openedDoorId };
}

export function notifyMonsterSound(
  monster: MonsterState,
  x: number,
  z: number,
  loudness: number,
): boolean {
  if (monster.state === 'CHASE' || monster.state === 'ATTACK') return false;
  const dist = Math.hypot(monster.x - x, monster.z - z);
  if (dist <= loudness) {
    monster.investigateX = x;
    monster.investigateZ = z;
    if (monster.state === 'PATROL' || monster.state === 'COOLDOWN' || monster.state === 'SEARCH') {
      monster.state = 'INVESTIGATION';
      monster.stateTimer = 0;
      monster.path = [];
      return true;
    }
  }
  return false;
}

export function tickMonsterAI(
  monster: MonsterState,
  players: PlayerState[],
  doors: DoorState[],
  powerRestored: boolean,
  elapsedSeconds: number,
  dt: number,
  layoutContext?: { zones?: RoomZone[][]; propBoxes?: SolidPropBox[]; waypoints?: GridCell[] },
): MonsterTickEvents {
  const events: MonsterTickEvents = {};
  const zones = layoutContext?.zones ?? MAP_ZONES;
  const propBoxes = layoutContext?.propBoxes ?? PROP_COLLIDERS;
  const waypoints = layoutContext?.waypoints ?? getActivePatrolWaypoints();

  // Escalating threat level over match progression (caps at 1.0 around 8 minutes)
  monster.threatLevel = Math.min(1, elapsedSeconds / 480 + (powerRestored ? 0.18 : 0));
  const patrolSpeed = 1.95 + monster.threatLevel * 0.65;
  const investigateSpeed = 2.65 + monster.threatLevel * 0.65;
  const chaseSpeed = 3.85 + monster.threatLevel * 0.9; // faster than walk, slightly slower than sprint!
  const attackRange = 1.85;
  const detectGraceSeconds = 0.65; // Fair warning before full chase!

  monster.stateTimer += dt;
  monster.attackCooldown = Math.max(0, monster.attackCooldown - dt);

  // Opening 10s safe grace period so players never get spawn-rushed instantly
  const huntingEnabled = elapsedSeconds > 8.0;

  // Sense visible and audible living players
  let bestVisiblePlayer: PlayerState | null = null;
  let bestVisibleDist = Infinity;
  let loudestPlayer: PlayerState | null = null;
  let loudestDist = Infinity;

  if (huntingEnabled) {
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (!p.connected || p.downed || p.escaped) continue;

      const dist = Math.hypot(p.x - monster.x, p.z - monster.z);
      if (!p.hidingLockerId) {
        const sightRange = getPlayerSightRange(p, powerRestored);
        if (dist <= sightRange) {
          const angleToPlayer = Math.atan2(-(p.x - monster.x), -(p.z - monster.z));
          const angleDiff = Math.abs(normalizeAngle(angleToPlayer - monster.yaw));
          const inFov = angleDiff < 1.15 || dist < 3.6; // ~132° cone or very close proximity
          if (inFov && hasLineOfSight(monster.x, monster.z, p.x, p.z, doors, true, zones)) {
            if (dist < bestVisibleDist) {
              bestVisibleDist = dist;
              bestVisiblePlayer = p;
            }
          }
        }
      }

      const noiseRadius = getPlayerNoiseRadius(p);
      if (noiseRadius > 0 && dist <= noiseRadius) {
        if (dist < loudestDist) {
          loudestDist = dist;
          loudestPlayer = p;
        }
      }
    }
  }

  // Update detection meter cleanly
  if (bestVisiblePlayer) {
    const rate = bestVisibleDist < 5 ? 2.6 : 1.5;
    monster.detectionMeter = Math.min(1, monster.detectionMeter + rate * dt);
    monster.lastKnownX = bestVisiblePlayer.x;
    monster.lastKnownZ = bestVisiblePlayer.z;
    monster.targetPlayerId = bestVisiblePlayer.id;
  } else {
    monster.detectionMeter = Math.max(0, monster.detectionMeter - 0.55 * dt);
  }

  const shouldRecalc = Math.floor(monster.stateTimer * 3) !== Math.floor((monster.stateTimer - dt) * 3);

  switch (monster.state) {
    case 'PATROL': {
      monster.speed = patrolSpeed;
      const wp = waypoints[monster.patrolIndex % waypoints.length];
      const res = followPath(monster, wp.col, wp.row, patrolSpeed, dt, doors, shouldRecalc, zones, propBoxes);
      if (res.openedDoorId) events.openedDoorId = res.openedDoorId;
      if (res.arrived) {
        monster.patrolIndex = (monster.patrolIndex + 1) % waypoints.length;
        monster.path = [];
      }

      if (bestVisiblePlayer) {
        monster.state = 'DETECTION';
        monster.stateTimer = 0;
        events.alerted = true;
      } else if (loudestPlayer) {
        monster.state = 'INVESTIGATION';
        monster.investigateX = loudestPlayer.x;
        monster.investigateZ = loudestPlayer.z;
        monster.stateTimer = 0;
        monster.path = [];
        events.alerted = true;
        if (getMicNoiseRadius(loudestPlayer) > 0) events.heardMic = true;
      }
      break;
    }

    case 'INVESTIGATION': {
      monster.speed = investigateSpeed;
      if (bestVisiblePlayer) {
        monster.state = 'DETECTION';
        monster.stateTimer = 0;
        events.alerted = true;
        break;
      }
      if (loudestPlayer) {
        monster.investigateX = loudestPlayer.x;
        monster.investigateZ = loudestPlayer.z;
        if (getMicNoiseRadius(loudestPlayer) > 0) events.heardMic = true;
      }
      const targetCell = worldToTile(monster.investigateX, monster.investigateZ);
      const res = followPath(monster, targetCell.col, targetCell.row, investigateSpeed, dt, doors, shouldRecalc, zones, propBoxes);
      if (res.openedDoorId) events.openedDoorId = res.openedDoorId;
      if (res.arrived || monster.stateTimer > 9.0) {
        monster.state = 'SEARCH';
        monster.stateTimer = 0;
        monster.searchAngle = monster.yaw;
      }
      break;
    }

    case 'DETECTION': {
      monster.speed = 0.8;
      // Turn toward detected player as a clear readable telegraph before chasing!
      if (bestVisiblePlayer) {
        const targetYaw = Math.atan2(
          -(bestVisiblePlayer.x - monster.x),
          -(bestVisiblePlayer.z - monster.z),
        );
        monster.yaw += normalizeAngle(targetYaw - monster.yaw) * Math.min(1, 10 * dt);
        if (monster.detectionMeter >= 0.85 || monster.stateTimer >= detectGraceSeconds) {
          monster.state = 'CHASE';
          monster.stateTimer = 0;
          monster.path = [];
          events.roared = true;
        }
      } else if (monster.stateTimer > 1.2) {
        monster.state = 'INVESTIGATION';
        monster.investigateX = monster.lastKnownX;
        monster.investigateZ = monster.lastKnownZ;
        monster.stateTimer = 0;
        monster.path = [];
      }
      break;
    }

    case 'CHASE': {
      monster.speed = chaseSpeed;
      const targetPlayer =
        bestVisiblePlayer ??
        players.find(
          (p) =>
            p.id === monster.targetPlayerId &&
            p.connected &&
            !p.downed &&
            !p.escaped &&
            !p.hidingLockerId,
        );

      if (bestVisiblePlayer) {
        monster.lastKnownX = bestVisiblePlayer.x;
        monster.lastKnownZ = bestVisiblePlayer.z;
        if (bestVisibleDist <= attackRange && monster.attackCooldown <= 0) {
          monster.state = 'ATTACK';
          monster.stateTimer = 0;
          monster.attackWindup = 0;
          events.attackWindupStarted = true;
          break;
        }
        // Direct pursuit if line of sight clear, else BFS path
        const directRes = moveTowardPoint(
          monster,
          bestVisiblePlayer.x,
          bestVisiblePlayer.z,
          chaseSpeed,
          dt,
          doors,
          zones,
          propBoxes,
        );
        if (directRes.openedDoorId) events.openedDoorId = directRes.openedDoorId;
      } else if (targetPlayer && hasLineOfSight(monster.x, monster.z, targetPlayer.x, targetPlayer.z, doors, true, zones)) {
        const res = moveTowardPoint(monster, targetPlayer.x, targetPlayer.z, chaseSpeed, dt, doors, zones, propBoxes);
        if (res.openedDoorId) events.openedDoorId = res.openedDoorId;
        monster.lastKnownX = targetPlayer.x;
        monster.lastKnownZ = targetPlayer.z;
      } else {
        const lastCell = worldToTile(monster.lastKnownX, monster.lastKnownZ);
        const res = followPath(monster, lastCell.col, lastCell.row, chaseSpeed * 0.95, dt, doors, shouldRecalc, zones, propBoxes);
        if (res.openedDoorId) events.openedDoorId = res.openedDoorId;
        if (res.arrived || monster.stateTimer > 12.0) {
          monster.state = 'SEARCH';
          monster.stateTimer = 0;
          monster.searchAngle = monster.yaw;
        }
      }
      break;
    }

    case 'SEARCH': {
      monster.speed = 0;
      // Sweep head side to side scanning nearby hiding spots
      monster.yaw = monster.searchAngle + Math.sin(monster.stateTimer * 1.9) * 1.3;
      if (bestVisiblePlayer) {
        monster.state = 'CHASE';
        monster.stateTimer = 0;
        events.roared = true;
        break;
      }
      if (loudestPlayer) {
        monster.state = 'INVESTIGATION';
        monster.investigateX = loudestPlayer.x;
        monster.investigateZ = loudestPlayer.z;
        monster.stateTimer = 0;
        monster.path = [];
        if (getMicNoiseRadius(loudestPlayer) > 0) events.heardMic = true;
        break;
      }
      if (monster.stateTimer > 4.2) {
        monster.state = 'COOLDOWN';
        monster.stateTimer = 0;
        monster.targetPlayerId = null;
      }
      break;
    }

    case 'ATTACK': {
      monster.speed = 0;
      const target = players.find(
        (p) => p.id === monster.targetPlayerId && p.connected && !p.downed && !p.escaped,
      );
      if (!target || target.hidingLockerId) {
        monster.state = 'SEARCH';
        monster.stateTimer = 0;
        monster.attackWindup = 0;
        break;
      }
      const targetYaw = Math.atan2(-(target.x - monster.x), -(target.z - monster.z));
      monster.yaw += normalizeAngle(targetYaw - monster.yaw) * Math.min(1, 14 * dt);

      // Visible 0.5s windup telegraph before strike connects!
      monster.attackWindup = Math.min(1, monster.attackWindup + dt / 0.5);
      if (monster.attackWindup >= 1) {
        const dist = Math.hypot(target.x - monster.x, target.z - monster.z);
        if (dist <= attackRange + 0.55) {
          events.hitPlayerId = target.id;
        }
        monster.attackCooldown = 2.6;
        monster.attackWindup = 0;
        monster.state = 'COOLDOWN';
        monster.stateTimer = 0;
      }
      break;
    }

    case 'COOLDOWN': {
      monster.speed = patrolSpeed * 0.75;
      const nextWp = waypoints[monster.patrolIndex % waypoints.length];
      const res = followPath(monster, nextWp.col, nextWp.row, monster.speed, dt, doors, shouldRecalc, zones, propBoxes);
      if (res.openedDoorId) events.openedDoorId = res.openedDoorId;
      if (monster.stateTimer > 3.2) {
        monster.state = 'PATROL';
        monster.stateTimer = 0;
        monster.patrolIndex = (monster.patrolIndex + 1) % waypoints.length;
        monster.path = [];
      }
      break;
    }
  }

  return events;
}
