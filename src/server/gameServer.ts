import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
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
  ClientMessage,
  GameEvent,
  INTERACT_DISTANCE,
  MatchSnapshot,
  MAX_PLAYERS,
  PlayerState,
  PublicRoomSummary,
  RoomVisibility,
  ServerMessage,
} from '../shared/types';

interface ConnectedClient {
  ws: WebSocket;
  playerId: string;
  token: string;
  roomCode: string | null;
}

interface GameRoom {
  code: string;
  visibility: RoomVisibility;
  phase: 'lobby' | 'playing' | 'victory' | 'defeat';
  elapsedSeconds: number;
  layout: ProceduralFacilityLayout;
  players: PlayerState[];
  playerTokens: Map<string, string>; // token -> playerId
  doors: MatchSnapshot['doors'];
  lockers: MatchSnapshot['lockers'];
  items: MatchSnapshot['items'];
  devices: MatchSnapshot['devices'];
  inventory: MatchSnapshot['inventory'];
  objectives: MatchSnapshot['objectives'];
  monster: MatchSnapshot['monster'];
  pings: MatchSnapshot['pings'];
  stats: MatchSnapshot['stats'];
  eventSeq: number;
  pendingEvents: GameEvent[];
  damageTaken: number;
  itemsFound: number;
  lastBroadcast: number;
  emptySince: number | null;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRoomCode(existing: Map<string, GameRoom>): string {
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!existing.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

function sanitizeName(raw: string): string {
  const cleaned = String(raw || '').trim().replace(/[^\p{L}\p{N}\s_-]/gu, '');
  return (cleaned || 'Researcher').slice(0, 18);
}

export class FacilityGameServer {
  private wss: WebSocketServer;
  private rooms = new Map<string, GameRoom>();
  private clients = new Map<WebSocket, ConnectedClient>();
  private tickHandle: NodeJS.Timeout;
  private lastTick = Date.now();

  constructor(server: HttpServer) {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.wss.on('connection', (ws: WebSocket, _req: IncomingMessage) => this.handleConnection(ws));
    // 10 Hz authoritative simulation tick
    this.tickHandle = setInterval(() => this.tickAllRooms(), 100);
  }

  public getPublicRooms(): PublicRoomSummary[] {
    const out: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.visibility !== 'public') continue;
      if (room.phase !== 'lobby' && room.phase !== 'playing') continue;
      const connectedCount = room.players.filter((p) => p.connected).length;
      if (connectedCount === 0 || connectedCount >= MAX_PLAYERS) continue;
      const host = room.players.find((p) => p.isHost) ?? room.players[0];
      out.push({
        code: room.code,
        hostName: host?.name ?? 'Host',
        playerCount: connectedCount,
        maxPlayers: MAX_PLAYERS,
        phase: room.phase,
      });
    }
    return out;
  }

  public close(): void {
    clearInterval(this.tickHandle);
    this.wss.close();
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  private sendError(ws: WebSocket, code: string, message: string): void {
    this.send(ws, { type: 'error', code, message });
  }

  private pushEvent(room: GameRoom, ev: Omit<GameEvent, 'seq'>): void {
    room.eventSeq += 1;
    room.pendingEvents.push({ ...ev, seq: room.eventSeq });
  }

  private toSnapshot(room: GameRoom): MatchSnapshot {
    return {
      roomCode: room.code,
      visibility: room.visibility,
      mode: 'online',
      phase: room.phase,
      layoutSeed: room.layout.seed,
      elapsedSeconds: room.elapsedSeconds,
      players: room.players,
      doors: room.doors,
      lockers: room.lockers,
      items: room.items,
      devices: room.devices,
      inventory: room.inventory,
      objectives: room.objectives,
      monster: room.monster,
      pings: room.pings,
      stats: room.stats,
      lastEventSeq: room.eventSeq,
      serverTime: Date.now(),
    };
  }

  private broadcastRoom(room: GameRoom): void {
    const snap = this.toSnapshot(room);
    const events = room.pendingEvents;
    room.pendingEvents = [];
    const payload = JSON.stringify({ type: 'snapshot', snapshot: snap, events } satisfies ServerMessage);
    for (const client of this.clients.values()) {
      if (client.roomCode === room.code && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(payload);
      }
    }
    room.lastBroadcast = Date.now();
  }

  private createFreshRoom(visibility: RoomVisibility): GameRoom {
    const layout = buildProceduralFacility(makeRandomSeed());
    const room: GameRoom = {
      code: makeRoomCode(this.rooms),
      visibility,
      phase: 'lobby',
      elapsedSeconds: 0,
      layout,
      players: [],
      playerTokens: new Map(),
      doors: layout.doors,
      lockers: layout.lockers,
      items: layout.items,
      devices: layout.devices,
      inventory: createInitialInventory(layout.exitCode),
      objectives: createInitialObjectives(),
      monster: createInitialMonster(layout.monsterSpawn, layout.patrolWaypoints),
      pings: [],
      stats: null,
      eventSeq: 0,
      pendingEvents: [],
      damageTaken: 0,
      itemsFound: 0,
      lastBroadcast: Date.now(),
      emptySince: null,
    };
    this.rooms.set(room.code, room);
    return room;
  }

  private resetRoomForNewMatch(room: GameRoom): void {
    const layout = buildProceduralFacility(makeRandomSeed());
    room.layout = layout;
    room.phase = 'playing';
    room.elapsedSeconds = 0;
    room.doors = layout.doors;
    room.lockers = layout.lockers;
    room.items = layout.items;
    room.devices = layout.devices;
    room.inventory = createInitialInventory(layout.exitCode);
    room.objectives = createInitialObjectives();
    room.monster = createInitialMonster(layout.monsterSpawn, layout.patrolWaypoints);
    room.pings = [];
    room.stats = null;
    room.damageTaken = 0;
    room.itemsFound = 0;
    room.players.forEach((p, idx) => {
      const sp = layout.playerSpawns[idx % layout.playerSpawns.length];
      p.x = sp.x;
      p.z = sp.z;
      p.yaw = sp.yaw;
      p.pitch = 0;
      p.crouching = false;
      p.sprinting = false;
      p.moving = false;
      p.flashlightOn = false;
      p.hasFlashlight = false;
      p.hasMicrophone = false;
      p.micActive = false;
      p.micLevel = 0;
      p.battery = 100;
      p.stamina = 100;
      p.health = p.maxHealth;
      p.downed = false;
      p.reviveProgress = 0;
      p.hidingLockerId = null;
      p.escaped = false;
    });
    this.pushEvent(room, { type: 'match_start' });
  }

  private addPlayerToRoom(
    room: GameRoom,
    client: ConnectedClient,
    name: string,
    token: string,
  ): PlayerState {
    const usedColors = new Set(room.players.map((p) => p.colorIndex));
    let colorIndex = 0;
    while (usedColors.has(colorIndex) && colorIndex < MAX_PLAYERS) colorIndex++;
    const sp = room.layout.playerSpawns[room.players.length % room.layout.playerSpawns.length];
    const id = randomUUID().slice(0, 8);
    const isHost = room.players.filter((p) => p.connected).length === 0;
    const player: PlayerState = {
      id,
      name: sanitizeName(name),
      colorIndex: colorIndex % MAX_PLAYERS,
      isHost,
      ready: isHost,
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
    room.players.push(player);
    room.playerTokens.set(token, id);
    room.emptySince = null;
    client.playerId = id;
    client.token = token;
    client.roomCode = room.code;
    return player;
  }

  private handleConnection(ws: WebSocket): void {
    const client: ConnectedClient = {
      ws,
      playerId: '',
      token: '',
      roomCode: null,
    };
    this.clients.set(ws, client);

    ws.on('message', (raw: Buffer | string) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientMessage;
      } catch {
        return;
      }
      this.handleMessage(client, msg);
    });

    ws.on('close', () => {
      this.handleDisconnect(client);
      this.clients.delete(ws);
    });
  }

  private leaveCurrentRoom(client: ConnectedClient): void {
    if (!client.roomCode) return;
    const room = this.rooms.get(client.roomCode);
    if (room) {
      const p = room.players.find((pl) => pl.id === client.playerId);
      if (p) {
        p.connected = false;
        if (p.hidingLockerId) {
          const locker = room.lockers.find((l) => l.id === p.hidingLockerId);
          if (locker) locker.occupantId = null;
          p.hidingLockerId = null;
        }
      }
      // Remove disconnected players completely while in lobby so slots free up
      if (room.phase === 'lobby') {
        room.players = room.players.filter((pl) => pl.id !== client.playerId);
        room.playerTokens.delete(client.token);
      }
      this.reassignHost(room);
      const anyConnected = room.players.some((pl) => pl.connected);
      if (!anyConnected) {
        room.emptySince = Date.now();
      }
      this.broadcastRoom(room);
    }
    client.roomCode = null;
  }

  private handleDisconnect(client: ConnectedClient): void {
    this.leaveCurrentRoom(client);
  }

  private reassignHost(room: GameRoom): void {
    const active = room.players.filter((p) => p.connected);
    if (active.length === 0) return;
    if (!active.some((p) => p.isHost)) {
      room.players.forEach((p) => (p.isHost = false));
      active[0].isHost = true;
    }
  }

  private handleMessage(client: ConnectedClient, msg: ClientMessage): void {
    switch (msg.type) {
      case 'heartbeat': {
        this.send(client.ws, { type: 'pong', ts: msg.ts });
        return;
      }

      case 'create_room': {
        this.leaveCurrentRoom(client);
        const room = this.createFreshRoom(msg.visibility === 'public' ? 'public' : 'private');
        const token = msg.token || randomUUID();
        const player = this.addPlayerToRoom(room, client, msg.name, token);
        this.send(client.ws, {
          type: 'room_joined',
          code: room.code,
          playerId: player.id,
          snapshot: this.toSnapshot(room),
        });
        return;
      }

      case 'join_room': {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = this.rooms.get(code);
        if (!room) {
          this.sendError(client.ws, 'room_not_found', 'Room not found.');
          return;
        }
        const token = msg.token || randomUUID();
        // Check reconnect by token first
        const existingId = room.playerTokens.get(token);
        if (existingId) {
          const existingPlayer = room.players.find((p) => p.id === existingId);
          if (existingPlayer) {
            this.leaveCurrentRoom(client);
            existingPlayer.connected = true;
            existingPlayer.name = sanitizeName(msg.name || existingPlayer.name);
            client.playerId = existingPlayer.id;
            client.token = token;
            client.roomCode = room.code;
            room.emptySince = null;
            this.send(client.ws, {
              type: 'room_joined',
              code: room.code,
              playerId: existingPlayer.id,
              snapshot: this.toSnapshot(room),
            });
            this.broadcastRoom(room);
            return;
          }
        }
        if (room.phase !== 'lobby') {
          this.sendError(client.ws, 'match_in_progress', 'Match already in progress.');
          return;
        }
        if (room.players.filter((p) => p.connected).length >= MAX_PLAYERS) {
          this.sendError(client.ws, 'room_full', 'Room is full.');
          return;
        }
        this.leaveCurrentRoom(client);
        const player = this.addPlayerToRoom(room, client, msg.name, token);
        this.send(client.ws, {
          type: 'room_joined',
          code: room.code,
          playerId: player.id,
          snapshot: this.toSnapshot(room),
        });
        this.broadcastRoom(room);
        return;
      }

      case 'quick_match': {
        const openRoom = this.getPublicRooms().find((r) => r.phase === 'lobby');
        if (openRoom) {
          this.handleMessage(client, {
            type: 'join_room',
            code: openRoom.code,
            name: msg.name,
            token: msg.token,
          });
        } else {
          this.handleMessage(client, {
            type: 'create_room',
            name: msg.name,
            visibility: 'public',
            token: msg.token,
          });
        }
        return;
      }

      case 'reconnect': {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = this.rooms.get(code);
        if (!room) {
          this.sendError(client.ws, 'room_not_found', 'Session expired.');
          return;
        }
        const existingId = room.playerTokens.get(msg.token);
        const existingPlayer = existingId ? room.players.find((p) => p.id === existingId) : null;
        if (!existingPlayer) {
          this.sendError(client.ws, 'room_not_found', 'Session not found.');
          return;
        }
        existingPlayer.connected = true;
        client.playerId = existingPlayer.id;
        client.token = msg.token;
        client.roomCode = room.code;
        room.emptySince = null;
        this.send(client.ws, {
          type: 'room_joined',
          code: room.code,
          playerId: existingPlayer.id,
          snapshot: this.toSnapshot(room),
        });
        this.broadcastRoom(room);
        return;
      }

      case 'leave_room': {
        this.leaveCurrentRoom(client);
        return;
      }

      case 'set_ready': {
        const room = client.roomCode ? this.rooms.get(client.roomCode) : null;
        if (!room || room.phase !== 'lobby') return;
        const player = room.players.find((p) => p.id === client.playerId);
        if (player) {
          player.ready = Boolean(msg.ready);
          this.broadcastRoom(room);
        }
        return;
      }

      case 'set_visibility': {
        const room = client.roomCode ? this.rooms.get(client.roomCode) : null;
        if (!room || room.phase !== 'lobby') return;
        const player = room.players.find((p) => p.id === client.playerId);
        if (player?.isHost) {
          room.visibility = msg.visibility === 'public' ? 'public' : 'private';
          this.broadcastRoom(room);
        }
        return;
      }

      case 'start_match':
      case 'restart_match': {
        const room = client.roomCode ? this.rooms.get(client.roomCode) : null;
        if (!room) return;
        const player = room.players.find((p) => p.id === client.playerId);
        if (!player?.isHost) return;
        this.resetRoomForNewMatch(room);
        this.broadcastRoom(room);
        return;
      }

      case 'player_input': {
        const room = client.roomCode ? this.rooms.get(client.roomCode) : null;
        if (!room || room.phase !== 'playing') return;
        const player = room.players.find((p) => p.id === client.playerId);
        if (!player || player.downed || player.escaped) return;
        if (player.hidingLockerId) {
          player.yaw = Number.isFinite(msg.yaw) ? msg.yaw : player.yaw;
          player.pitch = Number.isFinite(msg.pitch) ? Math.max(-1.4, Math.min(1.4, msg.pitch)) : player.pitch;
          return;
        }
        // Authoritative wall & closed door validation (anti-clipping!)
        const nextX = Number.isFinite(msg.x) ? msg.x : player.x;
        const nextZ = Number.isFinite(msg.z) ? msg.z : player.z;
        const maxJump = 3.5; // ignore absurd teleports
        if (Math.hypot(nextX - player.x, nextZ - player.z) <= maxJump) {
          const resolved = resolveCircleMapCollision(
            nextX,
            nextZ,
            0.42,
            room.doors,
            undefined,
            room.layout.zones,
            room.layout.propColliders,
          );
          player.x = resolved.x;
          player.z = resolved.z;
        }
        player.yaw = Number.isFinite(msg.yaw) ? msg.yaw : player.yaw;
        player.pitch = Number.isFinite(msg.pitch) ? Math.max(-1.4, Math.min(1.4, msg.pitch)) : player.pitch;
        player.crouching = Boolean(msg.crouching);
        player.sprinting = Boolean(msg.sprinting) && !player.crouching;
        player.moving = Boolean(msg.moving);
        player.flashlightOn = player.hasFlashlight ? Boolean(msg.flashlightOn) : false;
        if (Number.isFinite(msg.battery)) {
          player.battery = Math.max(0, Math.min(100, msg.battery));
        }

        // Check escape zone
        if (room.objectives.exitUnlocked && isEscapeZone(player.x, player.z, room.layout.zones)) {
          player.escaped = true;
          this.pushEvent(room, {
            type: 'player_escaped',
            playerId: player.id,
            playerName: player.name,
            x: player.x,
            z: player.z,
          });
          this.checkMatchEnd(room);
        }
        return;
      }

      case 'interact': {
        const room = client.roomCode ? this.rooms.get(client.roomCode) : null;
        if (!room || room.phase !== 'playing') return;
        const player = room.players.find((p) => p.id === client.playerId);
        if (!player || player.downed || player.escaped) return;
        this.handleInteract(room, player, msg.targetType, msg.targetId);
        return;
      }

      case 'submit_keypad': {
        const room = client.roomCode ? this.rooms.get(client.roomCode) : null;
        if (!room || room.phase !== 'playing') return;
        const player = room.players.find((p) => p.id === client.playerId);
        if (!player || player.downed || player.escaped) return;
        const keypad = room.devices.find((d) => d.kind === 'exit_keypad');
        if (!keypad || Math.hypot(player.x - keypad.x, player.z - keypad.z) > INTERACT_DISTANCE + 1.5) return;
        const check = canActivateDevice(keypad, room.inventory, room.objectives);
        if (!check.allowed) {
          this.pushEvent(room, { type: 'exit_denied', playerId: player.id, textKey: check.reasonKey });
          this.broadcastRoom(room);
          return;
        }
        if (validateExitCode(msg.code, room.inventory.exitCode)) {
          keypad.activated = true;
          room.objectives.exitUnlocked = true;
          room.doors
            .filter((d) => d.lock === 'exit_keypad')
            .forEach((d) => {
              d.unlocked = true;
              d.open = true;
              d.openProgress = 1;
            });
          this.pushEvent(room, {
            type: 'exit_unlocked',
            playerId: player.id,
            playerName: player.name,
            x: keypad.x,
            z: keypad.z,
            textKey: 'code_accepted',
          });
          notifyMonsterSound(room.monster, keypad.x, keypad.z, 26);
        } else {
          this.pushEvent(room, {
            type: 'exit_denied',
            playerId: player.id,
            textKey: 'wrong_code',
          });
          notifyMonsterSound(room.monster, keypad.x, keypad.z, 18);
        }
        this.broadcastRoom(room);
        return;
      }

      case 'use_battery': {
        const room = client.roomCode ? this.rooms.get(client.roomCode) : null;
        if (!room || room.phase !== 'playing') return;
        const player = room.players.find((p) => p.id === client.playerId);
        if (!player || player.downed || room.inventory.batteriesCollected <= 0) return;
        room.inventory.batteriesCollected -= 1;
        player.battery = 100;
        this.pushEvent(room, { type: 'battery_use', playerId: player.id, playerName: player.name });
        this.broadcastRoom(room);
        return;
      }

      case 'use_medkit': {
        const room = client.roomCode ? this.rooms.get(client.roomCode) : null;
        if (!room || room.phase !== 'playing') return;
        const player = room.players.find((p) => p.id === client.playerId);
        if (!player || player.downed || room.inventory.medkitsAvailable <= 0) return;
        if (player.health >= player.maxHealth) return;
        room.inventory.medkitsAvailable -= 1;
        player.health = player.maxHealth;
        this.pushEvent(room, { type: 'heal', playerId: player.id, playerName: player.name });
        this.broadcastRoom(room);
        return;
      }

      case 'send_ping': {
        const room = client.roomCode ? this.rooms.get(client.roomCode) : null;
        if (!room || room.phase !== 'playing') return;
        const player = room.players.find((p) => p.id === client.playerId);
        if (!player) return;
        const ping = {
          id: randomUUID().slice(0, 6),
          playerId: player.id,
          playerName: player.name,
          colorIndex: player.colorIndex,
          x: Number.isFinite(msg.x) ? msg.x : player.x,
          z: Number.isFinite(msg.z) ? msg.z : player.z,
          kind: msg.kind,
          createdAt: Date.now(),
        };
        room.pings = [...room.pings.slice(-4), ping];
        this.pushEvent(room, { type: 'ping', playerId: player.id, playerName: player.name, x: ping.x, z: ping.z });
        this.broadcastRoom(room);
        return;
      }

      case 'mic_state': {
        const room = client.roomCode ? this.rooms.get(client.roomCode) : null;
        if (!room || room.phase !== 'playing') return;
        const player = room.players.find((p) => p.id === client.playerId);
        if (!player || player.downed || player.escaped) return;
        player.micActive = Boolean(msg.active);
        player.micLevel = player.micActive && Number.isFinite(msg.level)
          ? Math.max(0, Math.min(1, msg.level))
          : 0;
        return;
      }

      case 'rtc_signal': {
        const room = client.roomCode ? this.rooms.get(client.roomCode) : null;
        if (!room) return;
        for (const peer of this.clients.values()) {
          if (peer.roomCode === room.code && peer.playerId === msg.targetId) {
            this.send(peer.ws, {
              type: 'rtc_signal',
              fromId: client.playerId,
              signal: msg.signal,
            });
            break;
          }
        }
        return;
      }
    }
  }

  private handleInteract(
    room: GameRoom,
    player: PlayerState,
    targetType: 'item' | 'door' | 'device' | 'locker' | 'revive',
    targetId: string,
  ): void {
    if (targetType === 'locker') {
      if (player.hidingLockerId) {
        const cur = room.lockers.find((l) => l.id === player.hidingLockerId);
        if (cur) cur.occupantId = null;
        player.hidingLockerId = null;
        this.pushEvent(room, { type: 'locker_exit', playerId: player.id, x: player.x, z: player.z });
        this.broadcastRoom(room);
        return;
      }
      const locker = room.lockers.find((l) => l.id === targetId);
      if (!locker || locker.occupantId) return;
      if (Math.hypot(player.x - locker.x, player.z - locker.z) > INTERACT_DISTANCE + 0.8) return;
      locker.occupantId = player.id;
      player.hidingLockerId = locker.id;
      player.flashlightOn = false;
      player.sprinting = false;
      player.moving = false;
      this.pushEvent(room, { type: 'locker_enter', playerId: player.id, x: locker.x, z: locker.z });
      this.broadcastRoom(room);
      return;
    }

    if (targetType === 'item') {
      const item = room.items.find((it) => it.id === targetId && !it.collected);
      if (!item) return;
      if (Math.hypot(player.x - item.x, player.z - item.z) > INTERACT_DISTANCE + 0.9) return;
      item.collected = true;
      item.collectedBy = player.id;
      room.itemsFound += 1;

      if (item.kind === 'flashlight') {
        room.players.forEach((p) => {
          p.hasFlashlight = true;
          p.battery = 100;
        });
        player.flashlightOn = true;
        room.objectives.foundFlashlight = true;
      } else if (item.kind === 'microphone') {
        room.players.forEach((p) => {
          p.hasMicrophone = true;
        });
        room.objectives.foundMicrophone = true;
      } else if (item.kind === 'access_card') {
        room.inventory.hasAccessCard = true;
        room.objectives.foundAccessCard = true;
      } else if (item.kind === 'generator_key') {
        room.inventory.hasGeneratorKey = true;
        room.objectives.foundGeneratorKey = true;
      } else if (item.kind === 'exit_key_1') {
        room.inventory.exitKeys.key1 = true;
        room.objectives.exitKeysCollected = countExitKeys(room.inventory);
      } else if (item.kind === 'exit_key_2') {
        room.inventory.exitKeys.key2 = true;
        room.objectives.exitKeysCollected = countExitKeys(room.inventory);
      } else if (item.kind === 'exit_key_3') {
        room.inventory.exitKeys.key3 = true;
        room.objectives.exitKeysCollected = countExitKeys(room.inventory);
      } else if (item.kind === 'exit_code') {
        room.inventory.exitCodeDiscovered = true;
        room.objectives.exitCodeFound = true;
      } else if (item.kind === 'battery') {
        room.inventory.batteriesCollected += 1;
      } else if (item.kind === 'medkit') {
        room.inventory.medkitsAvailable += 1;
      }

      this.pushEvent(room, {
        type: 'pickup',
        playerId: player.id,
        playerName: player.name,
        x: item.x,
        z: item.z,
        textKey: `item_${item.kind}`,
        value: item.kind,
      });
      this.broadcastRoom(room);
      return;
    }

    if (targetType === 'door') {
      const door = room.doors.find((d) => d.id === targetId);
      if (!door) return;
      const dx = player.x - door.col * 3.0;
      const dz = player.z - door.row * 3.0;
      if (Math.hypot(dx, dz) > INTERACT_DISTANCE + 1.2) return;

      if (!door.unlocked) {
        const check = canUnlockDoor(door, room.inventory, room.objectives);
        if (!check.allowed) {
          this.pushEvent(room, { type: 'exit_denied', playerId: player.id, textKey: check.reasonKey, x: door.col * 3, z: door.row * 3 });
          this.broadcastRoom(room);
          return;
        }
        door.unlocked = true;
        this.pushEvent(room, { type: 'door_unlock', playerId: player.id, x: door.col * 3, z: door.row * 3, textKey: door.labelKey });
      }
      door.open = !door.open;
      door.openProgress = door.open ? 1 : 0;
      this.pushEvent(room, {
        type: 'door_toggle',
        playerId: player.id,
        x: door.col * 3,
        z: door.row * 3,
        value: door.open ? 'open' : 'close',
      });
      notifyMonsterSound(room.monster, door.col * 3, door.row * 3, 12.5);
      this.broadcastRoom(room);
      return;
    }

    if (targetType === 'device') {
      const device = room.devices.find((d) => d.id === targetId);
      if (!device || device.kind === 'exit_keypad') return;
      if (Math.hypot(player.x - device.x, player.z - device.z) > INTERACT_DISTANCE + 1.2) return;
      const check = canActivateDevice(device, room.inventory, room.objectives);
      if (!check.allowed) {
        this.pushEvent(room, { type: 'exit_denied', playerId: player.id, textKey: check.reasonKey, x: device.x, z: device.z });
        this.broadcastRoom(room);
        return;
      }
      device.activated = true;
      if (device.kind === 'generator') {
        room.objectives.powerRestored = true;
        // Unlock power-gated Lab Beta door automatically
        room.doors
          .filter((d) => d.lock === 'power')
          .forEach((d) => (d.unlocked = true));
        this.pushEvent(room, {
          type: 'generator_on',
          playerId: player.id,
          playerName: player.name,
          x: device.x,
          z: device.z,
          textKey: 'power_restored_msg',
        });
        notifyMonsterSound(room.monster, device.x, device.z, 30);
      } else if (device.kind === 'switch_a') {
        room.objectives.switchAActivated = true;
        this.pushEvent(room, {
          type: 'switch_on',
          playerId: player.id,
          playerName: player.name,
          x: device.x,
          z: device.z,
          textKey: 'switch_on_msg',
        });
        notifyMonsterSound(room.monster, device.x, device.z, 18);
      } else if (device.kind === 'switch_b') {
        room.objectives.switchBActivated = true;
        this.pushEvent(room, {
          type: 'switch_on',
          playerId: player.id,
          playerName: player.name,
          x: device.x,
          z: device.z,
          textKey: 'switch_on_msg',
        });
        notifyMonsterSound(room.monster, device.x, device.z, 18);
      }
      this.broadcastRoom(room);
      return;
    }

    if (targetType === 'revive') {
      const target = room.players.find((p) => p.id === targetId && p.downed && p.connected);
      if (!target) return;
      if (Math.hypot(player.x - target.x, player.z - target.z) > INTERACT_DISTANCE + 0.9) return;
      target.downed = false;
      target.health = 55;
      target.reviveProgress = 0;
      this.pushEvent(room, {
        type: 'player_revived',
        playerId: target.id,
        playerName: target.name,
        x: target.x,
        z: target.z,
      });
      this.broadcastRoom(room);
    }
  }

  private checkMatchEnd(room: GameRoom): void {
    if (room.phase !== 'playing') return;
    const outcome = evaluateMatchOutcome(this.toSnapshot(room), room.damageTaken, room.itemsFound);
    if (outcome) {
      room.phase = outcome.outcome;
      room.stats = outcome;
      this.pushEvent(room, { type: 'match_end', value: outcome.outcome });
    }
  }

  private tickAllRooms(): void {
    const now = Date.now();
    const dt = Math.min(0.15, (now - this.lastTick) / 1000);
    this.lastTick = now;

    for (const [code, room] of this.rooms.entries()) {
      // Garbage collect empty rooms after 3 minutes
      if (room.emptySince && now - room.emptySince > 180_000) {
        this.rooms.delete(code);
        continue;
      }

      if (room.phase !== 'playing') continue;

      room.elapsedSeconds += dt;

      // Expire pings older than 8 seconds
      if (room.pings.length > 0) {
        room.pings = room.pings.filter((p) => now - p.createdAt < 8000);
      }

      // Tick authoritative monster AI with this room's procedural layout
      const mEvents = tickMonsterAI(
        room.monster,
        room.players,
        room.doors,
        room.objectives.powerRestored,
        room.elapsedSeconds,
        dt,
        {
          zones: room.layout.zones,
          propBoxes: room.layout.propColliders,
          waypoints: room.layout.patrolWaypoints,
        },
      );

      if (mEvents.heardMic) {
        this.pushEvent(room, { type: 'monster_heard_mic', x: room.monster.x, z: room.monster.z, textKey: 'mic_heard_monster' });
      } else if (mEvents.alerted) {
        this.pushEvent(room, { type: 'monster_alert', x: room.monster.x, z: room.monster.z });
      }
      if (mEvents.roared) {
        this.pushEvent(room, { type: 'monster_roar', x: room.monster.x, z: room.monster.z });
      }
      if (mEvents.attackWindupStarted) {
        this.pushEvent(room, { type: 'monster_attack_windup', x: room.monster.x, z: room.monster.z });
      }
      if (mEvents.openedDoorId) {
        this.pushEvent(room, { type: 'door_toggle', x: room.monster.x, z: room.monster.z, value: 'open' });
      }
      if (mEvents.hitPlayerId) {
        const victim = room.players.find((p) => p.id === mEvents.hitPlayerId);
        if (victim && !victim.downed && !victim.escaped) {
          const dmg = 40;
          victim.health = Math.max(0, victim.health - dmg);
          room.damageTaken += dmg;
          this.pushEvent(room, {
            type: 'player_hit',
            playerId: victim.id,
            playerName: victim.name,
            x: victim.x,
            z: victim.z,
          });
          if (victim.health <= 0) {
            victim.downed = true;
            this.pushEvent(room, {
              type: 'player_downed',
              playerId: victim.id,
              playerName: victim.name,
              x: victim.x,
              z: victim.z,
            });
            this.checkMatchEnd(room);
          }
        }
      }

      this.broadcastRoom(room);
    }
  }
}
