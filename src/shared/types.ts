export type Language = 'en' | 'ar';

export type GamePhase = 'title' | 'lobby' | 'loading' | 'playing' | 'paused' | 'victory' | 'defeat';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type RoomVisibility = 'private' | 'public';

export type SurfaceType = 'tile' | 'concrete' | 'metal' | 'clinical' | 'hazard';

export type RoomZone =
  | 'wall'
  | 'corridor'
  | 'reception'
  | 'security'
  | 'medical'
  | 'lab_alpha'
  | 'lab_beta'
  | 'storage'
  | 'generator'
  | 'maintenance'
  | 'archive'
  | 'cryo'
  | 'control'
  | 'exit';

export type ItemKind =
  | 'flashlight'
  | 'microphone'
  | 'access_card'
  | 'generator_key'
  | 'exit_key_1'
  | 'exit_key_2'
  | 'exit_key_3'
  | 'battery'
  | 'exit_code'
  | 'medkit';

export type DoorLockKind = 'none' | 'access_card' | 'power' | 'exit_keypad';

export type MonsterStateName =
  | 'PATROL'
  | 'INVESTIGATION'
  | 'DETECTION'
  | 'CHASE'
  | 'SEARCH'
  | 'ATTACK'
  | 'COOLDOWN';

export interface Vec2 {
  x: number;
  z: number;
}

export interface GridCell {
  col: number;
  row: number;
}

export interface DoorState {
  id: string;
  col: number;
  row: number;
  orientation: 'h' | 'v'; // 'h' spans X axis (blocks north/south), 'v' spans Z axis (blocks east/west)
  zone: RoomZone;
  labelKey: string;
  lock: DoorLockKind;
  unlocked: boolean;
  open: boolean;
  openProgress: number; // 0 closed, 1 open (interpolated client-side)
}

export interface LockerDef {
  id: string;
  x: number;
  z: number;
  facingYaw: number; // direction player faces when inside/exiting
  zone: RoomZone;
  occupantId: string | null;
}

export interface PickupItem {
  id: string;
  kind: ItemKind;
  x: number;
  z: number;
  zone: RoomZone;
  collected: boolean;
  collectedBy: string | null;
  codeValue?: string; // populated for exit_code note
}

export interface InteractableObjectState {
  id: string;
  kind: 'generator' | 'switch_a' | 'switch_b' | 'exit_keypad';
  x: number;
  z: number;
  facingYaw: number;
  zone: RoomZone;
  activated: boolean;
  labelKey: string;
}

export interface PlayerIdentity {
  id: string;
  name: string;
  colorIndex: number; // 0..3
  isHost: boolean;
  ready: boolean;
  connected: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  colorIndex: number;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  sprinting: boolean;
  moving: boolean;
  flashlightOn: boolean;
  hasFlashlight: boolean;
  hasMicrophone: boolean;
  micActive: boolean;
  micLevel: number; // 0..1 live voice/noise level
  battery: number; // 0..100
  stamina: number; // 0..100
  health: number; // 0..100
  maxHealth: number;
  downed: boolean;
  reviveProgress: number; // 0..1
  hidingLockerId: string | null;
  escaped: boolean;
  lastMoveSpeed: number;
}

export interface SharedInventory {
  hasAccessCard: boolean;
  hasGeneratorKey: boolean;
  exitKeys: {
    key1: boolean;
    key2: boolean;
    key3: boolean;
  };
  exitCodeDiscovered: boolean;
  exitCode: string;
  batteriesCollected: number;
  medkitsAvailable: number;
}

export interface ObjectiveState {
  foundFlashlight: boolean;
  foundMicrophone: boolean;
  foundAccessCard: boolean;
  foundGeneratorKey: boolean;
  exitKeysCollected: number; // 0..3
  powerRestored: boolean;
  switchAActivated: boolean;
  switchBActivated: boolean;
  exitCodeFound: boolean;
  exitUnlocked: boolean;
}

export interface MonsterState {
  x: number;
  z: number;
  yaw: number;
  state: MonsterStateName;
  targetPlayerId: string | null;
  investigateX: number;
  investigateZ: number;
  stateTimer: number;
  detectionMeter: number; // 0..1
  attackWindup: number; // 0..1 (telegraph before hit!)
  attackCooldown: number;
  speed: number;
  patrolIndex: number;
  path: GridCell[];
  threatLevel: number; // 0..1 escalates across match
  stepPhase: number;
  lastKnownX: number;
  lastKnownZ: number;
  searchAngle: number;
}

export interface PingMarker {
  id: string;
  playerId: string;
  playerName: string;
  colorIndex: number;
  x: number;
  z: number;
  kind: 'alert' | 'item' | 'regroup';
  createdAt: number;
}

export interface MatchStats {
  outcome: 'victory' | 'defeat';
  elapsedSeconds: number;
  playersEscaped: number;
  totalPlayers: number;
  objectivesDone: number;
  totalObjectives: number;
  damageTaken: number;
  itemsFound: number;
  exitCode: string;
  reasonKey: string;
}

export interface MatchSnapshot {
  roomCode: string;
  layoutSeed: number;
  visibility: RoomVisibility;
  mode: 'solo' | 'online';
  phase: 'lobby' | 'playing' | 'victory' | 'defeat';
  elapsedSeconds: number;
  players: PlayerState[];
  doors: DoorState[];
  lockers: LockerDef[];
  items: PickupItem[];
  devices: InteractableObjectState[];
  inventory: SharedInventory;
  objectives: ObjectiveState;
  monster: MonsterState;
  pings: PingMarker[];
  stats: MatchStats | null;
  lastEventSeq: number;
  serverTime: number;
}

export interface GameEvent {
  seq: number;
  type:
    | 'pickup'
    | 'door_toggle'
    | 'door_unlock'
    | 'generator_on'
    | 'switch_on'
    | 'exit_unlocked'
    | 'exit_denied'
    | 'player_hit'
    | 'player_downed'
    | 'player_revived'
    | 'player_escaped'
    | 'monster_alert'
    | 'monster_roar'
    | 'monster_heard_mic'
    | 'monster_attack_windup'
    | 'ping'
    | 'locker_enter'
    | 'locker_exit'
    | 'heal'
    | 'battery_use'
    | 'match_start'
    | 'match_end';
  playerId?: string;
  playerName?: string;
  x?: number;
  z?: number;
  textKey?: string;
  value?: string;
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  phase: 'lobby' | 'playing';
}

// Client -> Server WebSocket messages
export type ClientMessage =
  | { type: 'create_room'; name: string; visibility: RoomVisibility; token: string }
  | { type: 'join_room'; code: string; name: string; token: string }
  | { type: 'quick_match'; name: string; token: string }
  | { type: 'reconnect'; code: string; token: string }
  | { type: 'leave_room' }
  | { type: 'set_ready'; ready: boolean }
  | { type: 'set_visibility'; visibility: RoomVisibility }
  | { type: 'start_match' }
  | { type: 'restart_match' }
  | {
      type: 'player_input';
      x: number;
      z: number;
      yaw: number;
      pitch: number;
      crouching: boolean;
      sprinting: boolean;
      moving: boolean;
      flashlightOn: boolean;
      battery: number;
    }
  | { type: 'interact'; targetType: 'item' | 'door' | 'device' | 'locker' | 'revive'; targetId: string }
  | { type: 'submit_keypad'; code: string }
  | { type: 'use_battery' }
  | { type: 'use_medkit' }
  | { type: 'send_ping'; x: number; z: number; kind: 'alert' | 'item' | 'regroup' }
  | { type: 'mic_state'; active: boolean; level: number }
  | { type: 'rtc_signal'; targetId: string; signal: unknown }
  | { type: 'heartbeat'; ts: number };

// Server -> Client WebSocket messages
export type ServerMessage =
  | { type: 'room_joined'; code: string; playerId: string; snapshot: MatchSnapshot }
  | { type: 'snapshot'; snapshot: MatchSnapshot; events: GameEvent[] }
  | { type: 'rtc_signal'; fromId: string; signal: unknown }
  | { type: 'error'; code: string; message: string }
  | { type: 'kicked'; reason: string }
  | { type: 'pong'; ts: number };

export interface SettingsState {
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  ambienceVolume: number; // 0..1
  mouseSensitivity: number; // 0.3..2.0
  graphicsQuality: GraphicsQuality;
  language: Language;
  muted: boolean;
}

export const TILE_SIZE = 3.0;
export const WALL_HEIGHT = 3.6;
export const PLAYER_RADIUS = 0.42;
export const PLAYER_EYE_STAND = 1.62;
export const PLAYER_EYE_CROUCH = 0.95;
export const PLAYER_WALK_SPEED = 3.2;
export const PLAYER_SPRINT_SPEED = 5.4;
export const PLAYER_CROUCH_SPEED = 1.8;
export const MAX_PLAYERS = 4;
export const INTERACT_DISTANCE = 2.65;

export const TEAMMATE_COLORS = [
  { hex: '#d69e48', label: 'Amber' },
  { hex: '#4da3a6', label: 'Teal' },
  { hex: '#6c8ebd', label: 'Slate' },
  { hex: '#b86852', label: 'Rust' },
] as const;

export const DEFAULT_SETTINGS: SettingsState = {
  masterVolume: 0.75,
  sfxVolume: 0.85,
  ambienceVolume: 0.65,
  mouseSensitivity: 1.0,
  graphicsQuality: 'high',
  language: 'en',
  muted: false,
};
