import {
  DoorState,
  InteractableObjectState,
  MatchSnapshot,
  MatchStats,
  ObjectiveState,
  PickupItem,
  PlayerState,
  RoomZone,
  SharedInventory,
  TILE_SIZE,
} from './types';

function pickRandom<T>(list: T[], rng: () => number): T {
  return list[Math.floor(rng() * list.length)];
}

export function generateExitCode(rng: () => number = Math.random): string {
  const digits: string[] = [];
  for (let i = 0; i < 4; i++) {
    digits.push(String(Math.floor(rng() * 9) + 1)); // digits 1..9 for tactile keypad clarity
  }
  return digits.join('');
}

// Guaranteed-solvable randomized item placement across valid accessible rooms
// (No item ever spawns behind a door that requires that very item!)
export function createRandomizedItems(
  exitCode: string,
  rng: () => number = Math.random,
): PickupItem[] {
  const items: PickupItem[] = [];

  // Flashlight sits right on the Reception desk/counter so players find it immediately
  items.push({
    id: 'item_flashlight',
    kind: 'flashlight',
    x: 11.5 * TILE_SIZE,
    z: 14.95 * TILE_SIZE,
    zone: 'reception',
    collected: false,
    collectedBy: null,
  });

  // Access Card must be outside Security & Lab Beta (accessible immediately)
  const accessSpawns: Array<{ x: number; z: number; zone: RoomZone }> = [
    { x: 11.5 * TILE_SIZE, z: 9.2 * TILE_SIZE, zone: 'lab_alpha' },
    { x: 19.2 * TILE_SIZE, z: 8.5 * TILE_SIZE, zone: 'storage' },
    { x: 4.1 * TILE_SIZE, z: 9.1 * TILE_SIZE, zone: 'medical' },
  ];
  const accessPos = pickRandom(accessSpawns, rng);
  items.push({
    id: 'item_access_card',
    kind: 'access_card',
    x: accessPos.x,
    z: accessPos.z,
    zone: accessPos.zone,
    collected: false,
    collectedBy: null,
  });

  // Generator Key must be accessible without power/exit (Lab Alpha, Medical, Storage, Maintenance)
  const genKeySpawns: Array<{ x: number; z: number; zone: RoomZone }> = [
    { x: 12.6 * TILE_SIZE, z: 7.4 * TILE_SIZE, zone: 'lab_alpha' },
    { x: 10.1 * TILE_SIZE, z: 7.6 * TILE_SIZE, zone: 'lab_alpha' },
    { x: 3.4 * TILE_SIZE, z: 15.8 * TILE_SIZE, zone: 'maintenance' },
    { x: 1.8 * TILE_SIZE, z: 7.4 * TILE_SIZE, zone: 'medical' },
  ];
  const genPos = pickRandom(genKeySpawns, rng);
  items.push({
    id: 'item_generator_key',
    kind: 'generator_key',
    x: genPos.x,
    z: genPos.z,
    zone: genPos.zone,
    collected: false,
    collectedBy: null,
  });

  // Exit Code Note spawns inside Security Control or Storage/Lab Alpha after exploration
  const codeSpawns: Array<{ x: number; z: number; zone: RoomZone }> = [
    { x: 4.1 * TILE_SIZE, z: 2.3 * TILE_SIZE, zone: 'security' },
    { x: 2.5 * TILE_SIZE, z: 2.6 * TILE_SIZE, zone: 'security' },
    { x: 21.8 * TILE_SIZE, z: 7.4 * TILE_SIZE, zone: 'storage' },
  ];
  const codePos = pickRandom(codeSpawns, rng);
  items.push({
    id: 'item_exit_code',
    kind: 'exit_code',
    x: codePos.x,
    z: codePos.z,
    zone: codePos.zone,
    collected: false,
    collectedBy: null,
    codeValue: exitCode,
  });

  // Spare Batteries scattered across the facility
  const batterySpawns: Array<{ x: number; z: number; zone: RoomZone }> = [
    { x: 9.8 * TILE_SIZE, z: 17.5 * TILE_SIZE, zone: 'reception' },
    { x: 19.3 * TILE_SIZE, z: 7.4 * TILE_SIZE, zone: 'storage' },
    { x: 4.2 * TILE_SIZE, z: 14.3 * TILE_SIZE, zone: 'maintenance' },
    { x: 18.2 * TILE_SIZE, z: 2.9 * TILE_SIZE, zone: 'generator' },
    { x: 10.6 * TILE_SIZE, z: 5.8 * TILE_SIZE, zone: 'corridor' },
  ];
  batterySpawns.forEach((b, idx) => {
    items.push({
      id: `item_battery_${idx}`,
      kind: 'battery',
      x: b.x,
      z: b.z,
      zone: b.zone,
      collected: false,
      collectedBy: null,
    });
  });

  // Medkits in Medical Bay and Storage
  items.push({
    id: 'item_medkit_0',
    kind: 'medkit',
    x: 4.9 * TILE_SIZE,
    z: 9.2 * TILE_SIZE,
    zone: 'medical',
    collected: false,
    collectedBy: null,
  });
  items.push({
    id: 'item_medkit_1',
    kind: 'medkit',
    x: 19.6 * TILE_SIZE,
    z: 14.4 * TILE_SIZE,
    zone: 'lab_beta',
    collected: false,
    collectedBy: null,
  });

  return items;
}

export function countExitKeys(inventory: SharedInventory): number {
  return (
    (inventory.exitKeys.key1 ? 1 : 0) +
    (inventory.exitKeys.key2 ? 1 : 0) +
    (inventory.exitKeys.key3 ? 1 : 0)
  );
}

export function createInitialInventory(exitCode: string): SharedInventory {
  return {
    hasAccessCard: false,
    hasGeneratorKey: false,
    exitKeys: { key1: false, key2: false, key3: false },
    exitCodeDiscovered: false,
    exitCode,
    batteriesCollected: 0,
    medkitsAvailable: 0,
  };
}

export function createInitialObjectives(): ObjectiveState {
  return {
    foundFlashlight: false,
    foundMicrophone: false,
    foundAccessCard: false,
    foundGeneratorKey: false,
    exitKeysCollected: 0,
    powerRestored: false,
    switchAActivated: false,
    switchBActivated: false,
    exitCodeFound: false,
    exitUnlocked: false,
  };
}

export function countCompletedObjectives(obj: ObjectiveState): { done: number; total: number } {
  const flags = [
    obj.foundAccessCard,
    obj.foundGeneratorKey,
    obj.exitKeysCollected >= 3,
    obj.powerRestored,
    obj.switchAActivated && obj.switchBActivated,
    obj.exitCodeFound,
    obj.exitUnlocked,
  ];
  return {
    done: flags.filter(Boolean).length,
    total: flags.length,
  };
}

export function canUnlockDoor(
  door: DoorState,
  inventory: SharedInventory,
  objectives: ObjectiveState,
): { allowed: boolean; reasonKey?: string } {
  if (door.unlocked) return { allowed: true };
  if (door.lock === 'access_card') {
    return inventory.hasAccessCard
      ? { allowed: true }
      : { allowed: false, reasonKey: 'need_access_card' };
  }
  if (door.lock === 'power') {
    return objectives.powerRestored
      ? { allowed: true }
      : { allowed: false, reasonKey: 'need_power' };
  }
  if (door.lock === 'exit_keypad') {
    if (countExitKeys(inventory) < 3) return { allowed: false, reasonKey: 'need_exit_keys' };
    if (!objectives.powerRestored) return { allowed: false, reasonKey: 'need_power' };
    if (!objectives.switchAActivated || !objectives.switchBActivated) {
      return { allowed: false, reasonKey: 'need_switches' };
    }
    return objectives.exitUnlocked
      ? { allowed: true }
      : { allowed: false, reasonKey: 'need_exit_code' };
  }
  return { allowed: true };
}

export function canActivateDevice(
  device: InteractableObjectState,
  inventory: SharedInventory,
  objectives: ObjectiveState,
): { allowed: boolean; reasonKey?: string } {
  if (device.activated) return { allowed: false, reasonKey: 'already_active' };
  if (device.kind === 'generator') {
    return inventory.hasGeneratorKey
      ? { allowed: true }
      : { allowed: false, reasonKey: 'need_generator_key' };
  }
  if (device.kind === 'switch_a' || device.kind === 'switch_b') {
    return objectives.powerRestored
      ? { allowed: true }
      : { allowed: false, reasonKey: 'need_power' };
  }
  if (device.kind === 'exit_keypad') {
    if (countExitKeys(inventory) < 3) return { allowed: false, reasonKey: 'need_exit_keys' };
    if (!objectives.powerRestored) return { allowed: false, reasonKey: 'need_power' };
    if (!objectives.switchAActivated || !objectives.switchBActivated) {
      return { allowed: false, reasonKey: 'need_switches' };
    }
    return { allowed: true };
  }
  return { allowed: true };
}

export function validateExitCode(input: string, actualCode: string): boolean {
  return input.trim() === actualCode.trim();
}

export function evaluateMatchOutcome(
  snapshot: MatchSnapshot,
  damageTaken: number,
  itemsFound: number,
): MatchStats | null {
  const activePlayers = snapshot.players.filter((p) => p.connected);
  if (activePlayers.length === 0) return null;

  const escapedPlayers = activePlayers.filter((p) => p.escaped);
  const aliveNotEscaped = activePlayers.filter((p) => !p.downed && !p.escaped);
  const downedPlayers = activePlayers.filter((p) => p.downed && !p.escaped);

  const { done, total } = countCompletedObjectives(snapshot.objectives);

  // Victory: exit is unlocked and all remaining alive players have escaped
  // (or at least one escaped and no active alive teammates remain)
  if (
    snapshot.objectives.exitUnlocked &&
    escapedPlayers.length > 0 &&
    aliveNotEscaped.length === 0
  ) {
    return {
      outcome: 'victory',
      elapsedSeconds: snapshot.elapsedSeconds,
      playersEscaped: escapedPlayers.length,
      totalPlayers: activePlayers.length,
      objectivesDone: done,
      totalObjectives: total,
      damageTaken,
      itemsFound,
      exitCode: snapshot.inventory.exitCode,
      reasonKey: 'escaped_facility',
    };
  }

  // Defeat: every connected non-escaped player is downed
  if (
    escapedPlayers.length === 0 &&
    aliveNotEscaped.length === 0 &&
    downedPlayers.length > 0
  ) {
    return {
      outcome: 'defeat',
      elapsedSeconds: snapshot.elapsedSeconds,
      playersEscaped: 0,
      totalPlayers: activePlayers.length,
      objectivesDone: done,
      totalObjectives: total,
      damageTaken,
      itemsFound,
      exitCode: snapshot.inventory.exitCode,
      reasonKey: 'team_caught',
    };
  }

  return null;
}

export function applyStaminaTick(
  player: PlayerState,
  dt: number,
): void {
  if (player.downed || player.hidingLockerId) {
    player.sprinting = false;
    player.stamina = Math.min(100, player.stamina + 20 * dt);
    return;
  }
  if (player.sprinting && player.moving && !player.crouching) {
    player.stamina = Math.max(0, player.stamina - 22 * dt);
    if (player.stamina <= 0.5) {
      player.sprinting = false;
    }
  } else {
    const rate = player.moving ? 10 : 20;
    player.stamina = Math.min(100, player.stamina + rate * dt);
  }
}

export function applyBatteryTick(player: PlayerState, dt: number): void {
  if (!player.hasFlashlight || !player.flashlightOn || player.downed) return;
  player.battery = Math.max(0, player.battery - 1.35 * dt);
  if (player.battery <= 0) {
    player.flashlightOn = false;
  }
}
