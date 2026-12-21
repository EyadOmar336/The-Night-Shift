import {
  isEscapeZone,
  resolveCircleMapCollision,
} from '../shared/mapData';
import {
  canActivateDevice,
  canUnlockDoor,
  countExitKeys,
  createInitialInventory,
  createInitialObjectives,
  evaluateMatchOutcome,
  validateExitCode,
} from '../shared/missionLogic';
import {
  createInitialMonster,
  notifyMonsterSound,
  tickMonsterAI,
} from '../shared/monsterAI';
import {
  buildProceduralFacility,
  makeRandomSeed,
  ProceduralFacilityLayout,
} from '../shared/proceduralMap';
import {
  GameEvent,
  INTERACT_DISTANCE,
  MatchSnapshot,
  PlayerState,
} from '../shared/types';

// Authoritative local runner for solo mode so gameplay works reliably even if WS drops
export class LocalSoloHost {
  public snapshot: MatchSnapshot;
  private layout!: ProceduralFacilityLayout;
  private eventSeq = 0;
  private damageTaken = 0;
  private itemsFound = 0;
  private lastMicToastAt = 0;

  constructor(playerName = 'Researcher') {
    this.snapshot = this.createFreshSnapshot(playerName);
  }

  private createFreshSnapshot(playerName: string): MatchSnapshot {
    const layout = buildProceduralFacility(makeRandomSeed());
    this.layout = layout;
    const sp = layout.playerSpawns[0];
    const player: PlayerState = {
      id: 'local_p1',
      name: playerName || 'Researcher',
      colorIndex: 0,
      isHost: true,
      ready: true,
      connected: true,
      x: sp.x,
      z: sp.z,
      yaw: sp.yaw,
      pitch: 0,
      crouching: false,
      sprinting: false,
      moving: false,
      flashlightOn: false,
      hasFlashlight: false,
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
    };

    return {
      roomCode: 'SOLO',
      visibility: 'private',
      mode: 'solo',
      phase: 'playing',
      layoutSeed: layout.seed,
      elapsedSeconds: 0,
      players: [player],
      doors: layout.doors,
      lockers: layout.lockers,
      items: layout.items,
      devices: layout.devices,
      inventory: createInitialInventory(layout.exitCode),
      objectives: createInitialObjectives(),
      monster: createInitialMonster(layout.monsterSpawn, layout.patrolWaypoints),
      pings: [],
      stats: null,
      lastEventSeq: 0,
      serverTime: Date.now(),
    };
  }

  public restart(playerName?: string): MatchSnapshot {
    this.damageTaken = 0;
    this.itemsFound = 0;
    this.eventSeq = 0;
    this.snapshot = this.createFreshSnapshot(playerName ?? this.snapshot.players[0].name);
    return this.snapshot;
  }

  private emit(events: GameEvent[], ev: Omit<GameEvent, 'seq'>): void {
    this.eventSeq += 1;
    this.snapshot.lastEventSeq = this.eventSeq;
    events.push({ ...ev, seq: this.eventSeq });
  }

  public tick(dt: number): GameEvent[] {
    const events: GameEvent[] = [];
    if (this.snapshot.phase !== 'playing') return events;
    this.snapshot.elapsedSeconds += dt;
    this.snapshot.serverTime = Date.now();

    const p = this.snapshot.players[0];
    if (this.snapshot.objectives.exitUnlocked && !p.escaped && isEscapeZone(p.x, p.z, this.layout.zones)) {
      p.escaped = true;
      this.emit(events, { type: 'player_escaped', playerId: p.id, playerName: p.name, x: p.x, z: p.z });
      this.checkEnd(events);
      return events;
    }

    const mEvents = tickMonsterAI(
      this.snapshot.monster,
      this.snapshot.players,
      this.snapshot.doors,
      this.snapshot.objectives.powerRestored,
      this.snapshot.elapsedSeconds,
      dt,
      {
        zones: this.layout.zones,
        propBoxes: this.layout.propColliders,
        waypoints: this.layout.patrolWaypoints,
      },
    );

    if (mEvents.heardMic && Date.now() - this.lastMicToastAt > 3500) {
      this.lastMicToastAt = Date.now();
      this.emit(events, { type: 'monster_heard_mic', x: this.snapshot.monster.x, z: this.snapshot.monster.z, textKey: 'mic_heard_monster' });
    } else if (mEvents.alerted) {
      this.emit(events, { type: 'monster_alert', x: this.snapshot.monster.x, z: this.snapshot.monster.z });
    }
    if (mEvents.roared) this.emit(events, { type: 'monster_roar', x: this.snapshot.monster.x, z: this.snapshot.monster.z });
    if (mEvents.attackWindupStarted) this.emit(events, { type: 'monster_attack_windup', x: this.snapshot.monster.x, z: this.snapshot.monster.z });
    if (mEvents.openedDoorId) this.emit(events, { type: 'door_toggle', x: this.snapshot.monster.x, z: this.snapshot.monster.z, value: 'open' });
    if (mEvents.hitPlayerId && !p.downed && !p.escaped) {
      p.health = Math.max(0, p.health - 40);
      this.damageTaken += 40;
      this.emit(events, { type: 'player_hit', playerId: p.id, x: p.x, z: p.z });
      if (p.health <= 0) {
        p.downed = true;
        this.emit(events, { type: 'player_downed', playerId: p.id, x: p.x, z: p.z });
        this.checkEnd(events);
      }
    }

    const now = Date.now();
    this.snapshot.pings = this.snapshot.pings.filter((pg) => now - pg.createdAt < 8000);
    return events;
  }

  public updateLocalPlayer(
    x: number,
    z: number,
    yaw: number,
    pitch: number,
    crouching: boolean,
    sprinting: boolean,
    moving: boolean,
    flashlightOn: boolean,
    battery: number,
  ): void {
    const p = this.snapshot.players[0];
    if (p.hidingLockerId) {
      p.yaw = yaw;
      p.pitch = pitch;
      return;
    }
    const r = resolveCircleMapCollision(
      x,
      z,
      0.42,
      this.snapshot.doors,
      undefined,
      this.layout.zones,
      this.layout.propColliders,
    );
    p.x = r.x;
    p.z = r.z;
    p.yaw = yaw;
    p.pitch = pitch;
    p.crouching = crouching;
    p.sprinting = sprinting && !crouching;
    p.moving = moving;
    p.flashlightOn = p.hasFlashlight ? flashlightOn : false;
    p.battery = battery;
  }

  public updateMicState(active: boolean, level: number): void {
    const p = this.snapshot.players[0];
    p.micActive = Boolean(active);
    p.micLevel = p.micActive && Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
  }

  public interact(targetType: 'item' | 'door' | 'device' | 'locker' | 'revive', targetId: string): GameEvent[] {
    const events: GameEvent[] = [];
    const p = this.snapshot.players[0];
    const snap = this.snapshot;

    if (targetType === 'locker') {
      if (p.hidingLockerId) {
        const cur = snap.lockers.find((l) => l.id === p.hidingLockerId);
        if (cur) cur.occupantId = null;
        p.hidingLockerId = null;
        this.emit(events, { type: 'locker_exit', playerId: p.id, x: p.x, z: p.z });
        return events;
      }
      const locker = snap.lockers.find((l) => l.id === targetId);
      if (!locker || Math.hypot(p.x - locker.x, p.z - locker.z) > INTERACT_DISTANCE + 0.8) return events;
      locker.occupantId = p.id;
      p.hidingLockerId = locker.id;
      p.flashlightOn = false;
      this.emit(events, { type: 'locker_enter', playerId: p.id, x: locker.x, z: locker.z });
      return events;
    }

    if (targetType === 'item') {
      const item = snap.items.find((it) => it.id === targetId && !it.collected);
      if (!item || Math.hypot(p.x - item.x, p.z - item.z) > INTERACT_DISTANCE + 0.9) return events;
      item.collected = true;
      item.collectedBy = p.id;
      this.itemsFound += 1;
      if (item.kind === 'flashlight') {
        p.hasFlashlight = true;
        p.flashlightOn = true;
        p.battery = 100;
        snap.objectives.foundFlashlight = true;
      } else if (item.kind === 'microphone') {
        p.hasMicrophone = true;
        snap.objectives.foundMicrophone = true;
      } else if (item.kind === 'access_card') {
        snap.inventory.hasAccessCard = true;
        snap.objectives.foundAccessCard = true;
      } else if (item.kind === 'generator_key') {
        snap.inventory.hasGeneratorKey = true;
        snap.objectives.foundGeneratorKey = true;
      } else if (item.kind === 'exit_key_1') {
        snap.inventory.exitKeys.key1 = true;
        snap.objectives.exitKeysCollected = countExitKeys(snap.inventory);
      } else if (item.kind === 'exit_key_2') {
        snap.inventory.exitKeys.key2 = true;
        snap.objectives.exitKeysCollected = countExitKeys(snap.inventory);
      } else if (item.kind === 'exit_key_3') {
        snap.inventory.exitKeys.key3 = true;
        snap.objectives.exitKeysCollected = countExitKeys(snap.inventory);
      } else if (item.kind === 'exit_code') {
        snap.inventory.exitCodeDiscovered = true;
        snap.objectives.exitCodeFound = true;
      } else if (item.kind === 'battery') {
        snap.inventory.batteriesCollected += 1;
      } else if (item.kind === 'medkit') {
        snap.inventory.medkitsAvailable += 1;
      }
      this.emit(events, { type: 'pickup', playerId: p.id, x: item.x, z: item.z, textKey: `item_${item.kind}`, value: item.kind });
      return events;
    }

    if (targetType === 'door') {
      const door = snap.doors.find((d) => d.id === targetId);
      if (!door) return events;
      if (!door.unlocked) {
        const check = canUnlockDoor(door, snap.inventory, snap.objectives);
        if (!check.allowed) {
          this.emit(events, { type: 'exit_denied', playerId: p.id, textKey: check.reasonKey });
          return events;
        }
        door.unlocked = true;
        this.emit(events, { type: 'door_unlock', playerId: p.id, textKey: door.labelKey });
      }
      door.open = !door.open;
      door.openProgress = door.open ? 1 : 0;
      notifyMonsterSound(snap.monster, door.col * 3, door.row * 3, 12.5);
      this.emit(events, { type: 'door_toggle', playerId: p.id, x: door.col * 3, z: door.row * 3, value: door.open ? 'open' : 'close' });
      return events;
    }

    if (targetType === 'device') {
      const dev = snap.devices.find((d) => d.id === targetId);
      if (!dev || dev.kind === 'exit_keypad') return events;
      const check = canActivateDevice(dev, snap.inventory, snap.objectives);
      if (!check.allowed) {
        this.emit(events, { type: 'exit_denied', playerId: p.id, textKey: check.reasonKey });
        return events;
      }
      dev.activated = true;
      if (dev.kind === 'generator') {
        snap.objectives.powerRestored = true;
        snap.doors.filter((d) => d.lock === 'power').forEach((d) => (d.unlocked = true));
        notifyMonsterSound(snap.monster, dev.x, dev.z, 30);
        this.emit(events, { type: 'generator_on', playerId: p.id, textKey: 'power_restored_msg' });
      } else if (dev.kind === 'switch_a') {
        snap.objectives.switchAActivated = true;
        notifyMonsterSound(snap.monster, dev.x, dev.z, 18);
        this.emit(events, { type: 'switch_on', playerId: p.id, textKey: 'switch_on_msg' });
      } else if (dev.kind === 'switch_b') {
        snap.objectives.switchBActivated = true;
        notifyMonsterSound(snap.monster, dev.x, dev.z, 18);
        this.emit(events, { type: 'switch_on', playerId: p.id, textKey: 'switch_on_msg' });
      }
    }
    return events;
  }

  public submitKeypad(code: string): GameEvent[] {
    const events: GameEvent[] = [];
    const snap = this.snapshot;
    const keypad = snap.devices.find((d) => d.kind === 'exit_keypad');
    if (!keypad) return events;
    const check = canActivateDevice(keypad, snap.inventory, snap.objectives);
    if (!check.allowed) {
      this.emit(events, { type: 'exit_denied', textKey: check.reasonKey });
      return events;
    }
    if (validateExitCode(code, snap.inventory.exitCode)) {
      keypad.activated = true;
      snap.objectives.exitUnlocked = true;
      snap.doors.filter((d) => d.lock === 'exit_keypad').forEach((d) => {
        d.unlocked = true;
        d.open = true;
        d.openProgress = 1;
      });
      notifyMonsterSound(snap.monster, keypad.x, keypad.z, 26);
      this.emit(events, { type: 'exit_unlocked', textKey: 'code_accepted' });
    } else {
      notifyMonsterSound(snap.monster, keypad.x, keypad.z, 18);
      this.emit(events, { type: 'exit_denied', textKey: 'wrong_code' });
    }
    return events;
  }

  public useBattery(): GameEvent[] {
    const events: GameEvent[] = [];
    const p = this.snapshot.players[0];
    if (this.snapshot.inventory.batteriesCollected <= 0) return events;
    this.snapshot.inventory.batteriesCollected -= 1;
    p.battery = 100;
    this.emit(events, { type: 'battery_use', playerId: p.id });
    return events;
  }

  public useMedkit(): GameEvent[] {
    const events: GameEvent[] = [];
    const p = this.snapshot.players[0];
    if (this.snapshot.inventory.medkitsAvailable <= 0 || p.health >= p.maxHealth) return events;
    this.snapshot.inventory.medkitsAvailable -= 1;
    p.health = p.maxHealth;
    this.emit(events, { type: 'heal', playerId: p.id });
    return events;
  }

  public sendPing(x: number, z: number, kind: 'alert' | 'item' | 'regroup'): void {
    const p = this.snapshot.players[0];
    this.snapshot.pings = [
      ...this.snapshot.pings.slice(-4),
      { id: String(Date.now()), playerId: p.id, playerName: p.name, colorIndex: 0, x, z, kind, createdAt: Date.now() },
    ];
  }

  private checkEnd(events: GameEvent[]): void {
    const out = evaluateMatchOutcome(this.snapshot, this.damageTaken, this.itemsFound);
    if (out) {
      this.snapshot.phase = out.outcome;
      this.snapshot.stats = out;
      this.emit(events, { type: 'match_end', value: out.outcome });
    }
  }
}
