import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  getSurfaceAtWorld,
  getZoneAt,
  MAP_COLS,
  MAP_ROWS,
  PLAYER_SPAWNS,
  resolveCircleMapCollision,
  setActiveMapLayout,
} from '../shared/mapData';
import {
  buildProceduralFacility,
  ProceduralFacilityLayout,
} from '../shared/proceduralMap';
import {
  applyBatteryTick,
  applyStaminaTick,
  canActivateDevice,
  canUnlockDoor,
} from '../shared/missionLogic';
import {
  GameEvent,
  GamePhase,
  GraphicsQuality,
  INTERACT_DISTANCE,
  MatchSnapshot,
  PLAYER_CROUCH_SPEED,
  PLAYER_EYE_CROUCH,
  PLAYER_EYE_STAND,
  PLAYER_RADIUS,
  PLAYER_SPRINT_SPEED,
  PLAYER_WALK_SPEED,
  SettingsState,
  TEAMMATE_COLORS,
  TILE_SIZE,
  WALL_HEIGHT,
} from '../shared/types';
import { HorrorAudioEngine } from './audio';
import {
  buildDebrisClusterProp,
  buildGeneratorModel,
  buildHazardBarrelProp,
  buildItemModel,
  buildKeypadModel,
  buildLockerModel,
  buildMonsterModel,
  buildSwitchModel,
  buildTeammateModel,
  MonsterRig,
  TeammateRig,
} from './models';
import { createFacilityTextures, createRoomSignTexture, FacilityTextures } from './textures';

export interface InteractPrompt {
  targetType: 'item' | 'door' | 'device' | 'locker' | 'revive';
  targetId: string;
  labelKey: string;
  subKey?: string;
  kind?: string;
  lockedReasonKey?: string;
}

export interface ProjectedTag {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  kind: 'teammate' | 'ping';
  downed?: boolean;
  pingKind?: 'alert' | 'item' | 'regroup';
}

export interface HudTelemetry {
  health: number;
  maxHealth: number;
  stamina: number;
  battery: number;
  flashlightOn: boolean;
  hasFlashlight: boolean;
  hasMicrophone: boolean;
  micActive: boolean;
  micLevel: number;
  layoutSeed: number;
  crouching: boolean;
  sprinting: boolean;
  hiding: boolean;
  downed: boolean;
  escaped: boolean;
  zone: string;
  elapsedSeconds: number;
  monsterState: string;
  monsterDist: number;
  damageFlash: number;
  prompt: InteractPrompt | null;
  tags: ProjectedTag[];
  audioUnlocked: boolean;
  pointerLocked: boolean;
  isChasing: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudTelemetry) => void;
  onPlayerMoveSync: (payload: {
    x: number;
    z: number;
    yaw: number;
    pitch: number;
    crouching: boolean;
    sprinting: boolean;
    moving: boolean;
    flashlightOn: boolean;
    battery: number;
  }) => void;
  onInteract: (prompt: InteractPrompt) => void;
  onOpenKeypad: () => void;
  onUseBattery: () => void;
  onUseMedkit: () => void;
  onToggleMic: () => void;
  onToggleBackpack: () => void;
  onSendPing: (x: number, z: number, kind: 'alert' | 'item' | 'regroup') => void;
  onPauseRequest: () => void;
}

// Reusable scratch math objects (zero GC in loop)
const _v3 = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _proj = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class HorrorEngine {
  private mount: HTMLElement;
  private callbacks: EngineCallbacks;
  private audio: HorrorAudioEngine;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: FacilityTextures;
  private isSoftwareGl: boolean;
  private resizeObserver: ResizeObserver;

  private phase: GamePhase = 'title';
  private snapshot: MatchSnapshot | null = null;
  private localPlayerId: string | null = null;
  private settings: SettingsState;

  // Player kinematic state
  private px = PLAYER_SPAWNS[0].x;
  private pz = PLAYER_SPAWNS[0].z;
  private pyaw = PLAYER_SPAWNS[0].yaw;
  private ppitch = 0;
  private eyeY = PLAYER_EYE_STAND;
  private crouching = false;
  private sprinting = false;
  private flashlightOn = false;
  private hasFlashlight = false;
  private battery = 100;
  private stamina = 100;
  private bobPhase = 0;
  private stepAccum = 0;
  private cameraTrauma = 0;
  private hitstopTimer = 0;
  private damageFlash = 0;

  // Input state (separated held vs edge-triggered)
  private keys = new Set<string>();
  private virtualMove = { x: 0, y: 0 };
  private virtualSprint = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerLocked = false;

  // Scene object registries
  private activeLayout: ProceduralFacilityLayout;
  private currentSeed = 21709;
  private facilityGroup: THREE.Group;
  private dynamicGroup: THREE.Group;
  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private smoothLightTarget = new THREE.Vector3(43.5, 1.5, 50);
  private ambientLamp: THREE.PointLight;
  private hemiLight: THREE.HemisphereLight;
  private fluorescentLights: Array<{ light: THREE.PointLight; bulbMat: THREE.MeshStandardMaterial; baseIntensity: number; flickerSeed: number }> = [];
  private redBeacons: Array<{ light: THREE.PointLight; bulbMat: THREE.MeshStandardMaterial; seed: number }> = [];
  private doorMeshes = new Map<string, { group: THREE.Group; panel: THREE.Mesh; lockMat: THREE.MeshStandardMaterial; baseX: number; baseZ: number; orientation: 'h' | 'v' }>();
  private itemMeshes = new Map<string, THREE.Group>();
  private lockerMeshes = new Map<string, THREE.Group>();
  private teammateRigs = new Map<string, TeammateRig>();
  private generatorRig: { group: THREE.Group; rotor: THREE.Group; lampMat: THREE.MeshStandardMaterial } | null = null;
  private switchARig: { group: THREE.Group; lever: THREE.Mesh; lampMat: THREE.MeshStandardMaterial } | null = null;
  private switchBRig: { group: THREE.Group; lever: THREE.Mesh; lampMat: THREE.MeshStandardMaterial } | null = null;
  private keypadRig: { group: THREE.Group; lampMat: THREE.MeshStandardMaterial } | null = null;
  private monsterRig: MonsterRig;
  private monsterVisual = { x: 61.5, z: 16.5, yaw: 0 };
  private lastMonsterStepIdx = 0;
  private currentFov = 72;
  private dustPoints: THREE.Points | null = null;
  private signTextures: THREE.CanvasTexture[] = [];

  // Loop & timing
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private titleTime = 0;
  private lastSyncSent = 0;
  private lastHudPush = 0;
  private activePrompt: InteractPrompt | null = null;
  private lastMonsterState = '';
  private prevDoorStates = new Map<string, boolean>();
  private prevItemCollected = new Map<string, boolean>();

  constructor(mount: HTMLElement, settings: SettingsState, callbacks: EngineCallbacks) {
    this.mount = mount;
    this.settings = { ...settings };
    this.callbacks = callbacks;
    this.audio = new HorrorAudioEngine();
    this.audio.setVolumes(settings.masterVolume, settings.sfxVolume, settings.ambienceVolume, settings.muted);

    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(1, mount.clientWidth || window.innerWidth);
    const height = Math.max(1, mount.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.setSize(width, height);
    this.applyQuality(settings.graphicsQuality);

    mount.innerHTML = '';
    mount.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('tabindex', '-1');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06090c);
    this.scene.fog = new THREE.FogExp2(0x06090c, 0.068);

    // Zero-dependency procedural studio environment map for metallic realism
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(72, width / height, 0.1, 125);
    this.camera.rotation.order = 'YXZ';

    // Moody atmospheric horror hemisphere fill (dramatic dark corridors, readable near-field)
    this.hemiLight = new THREE.HemisphereLight(0x3f5769, 0x121619, 0.40);
    this.scene.add(this.hemiLight);

    // Player flashlight & soft close-range ambient lantern glow
    this.flashlight = new THREE.SpotLight(0xfff0cc, 0, 26, Math.PI / 5.2, 0.62, 1.35);
    this.flashlight.castShadow = false;
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight, this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // Very soft player eye bounce so walls close to player stay readable even without flashlight
    this.ambientLamp = new THREE.PointLight(0x7d99ad, 0.9, 7.5, 1.8);
    this.scene.add(this.ambientLamp);

    this.textures = createFacilityTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.facilityGroup = new THREE.Group();
    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.facilityGroup, this.dynamicGroup);
    this.activeLayout = buildProceduralFacility(this.currentSeed);
    setActiveMapLayout(this.activeLayout.zones, this.activeLayout.propColliders, this.activeLayout.patrolWaypoints);
    this.buildFacilityGeometry(this.activeLayout);
    this.buildDustParticles();

    this.monsterRig = buildMonsterModel(this.textures.contactShadow);
    this.monsterRig.group.position.set(this.monsterVisual.x, 0, this.monsterVisual.z);
    this.scene.add(this.monsterRig.group);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.mount);

    this.lastTime = performance.now();
    this.tick();
  }

  public applySettings(next: SettingsState): void {
    const qChanged = next.graphicsQuality !== this.settings.graphicsQuality;
    this.settings = { ...next };
    this.audio.setVolumes(next.masterVolume, next.sfxVolume, next.ambienceVolume, next.muted);
    if (qChanged) {
      this.applyQuality(next.graphicsQuality);
    }
  }

  private applyQuality(quality: GraphicsQuality): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      return;
    }
    const maxDpr = quality === 'low' ? 1 : quality === 'medium' ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = quality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public setPhase(phase: GamePhase): void {
    const prev = this.phase;
    this.phase = phase;
    if (phase === 'playing') {
      this.keys.clear();
      this.virtualMove = { x: 0, y: 0 };
      this.virtualSprint = false;
      if (prev !== 'paused') {
        this.damageFlash = 0;
        this.cameraTrauma = 0;
        this.hitstopTimer = 0;
      }
      this.audio.unlock();
    } else {
      this.keys.clear();
      this.virtualMove = { x: 0, y: 0 };
      this.virtualSprint = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
  }

  public syncSnapshot(snap: MatchSnapshot, localPlayerId: string, events: GameEvent[] = []): void {
    const seedChanged = snap.layoutSeed !== this.currentSeed;
    const isFirstSnap = !this.snapshot || this.snapshot.roomCode !== snap.roomCode || seedChanged;
    this.snapshot = snap;
    this.localPlayerId = localPlayerId;

    if (seedChanged) {
      this.rebuildFacilityForSeed(snap.layoutSeed);
    }

    const me = snap.players.find((p) => p.id === localPlayerId);
    if (me && (isFirstSnap || Math.hypot(me.x - this.px, me.z - this.pz) > 6)) {
      this.px = me.x;
      this.pz = me.z;
      this.pyaw = me.yaw;
      this.ppitch = me.pitch;
      this.hasFlashlight = me.hasFlashlight;
      this.flashlightOn = me.flashlightOn;
      this.battery = me.battery;
      this.stamina = me.stamina;
      this.monsterVisual.x = snap.monster.x;
      this.monsterVisual.z = snap.monster.z;
      this.lastMonsterStepIdx = Math.floor(snap.monster.stepPhase / Math.PI);
    } else if (me) {
      this.hasFlashlight = me.hasFlashlight;
      if (!me.hasFlashlight) this.flashlightOn = false;
      if (me.battery > this.battery + 15) this.battery = me.battery; // synced battery reload
    }

    // Ensure doors & items exist in 3D scene
    this.ensureDynamicSceneObjects(snap);

    // Process discrete server events for audio & juice
    for (const ev of events) {
      this.handleGameEvent(ev, snap);
    }

    // Detect door toggles cleanly even on snapshots without event stream
    for (const d of snap.doors) {
      const wasOpen = this.prevDoorStates.get(d.id);
      if (wasOpen !== undefined && wasOpen !== d.open) {
        this.audio.playDoor(d.open);
      }
      this.prevDoorStates.set(d.id, d.open);
    }
    for (const it of snap.items) {
      const was = this.prevItemCollected.get(it.id);
      if (was === false && it.collected && it.collectedBy === localPlayerId) {
        this.audio.playPickup();
      }
      this.prevItemCollected.set(it.id, it.collected);
    }
  }

  private handleGameEvent(ev: GameEvent, snap: MatchSnapshot): void {
    const monsterDist = Math.hypot(snap.monster.x - this.px, snap.monster.z - this.pz);
    switch (ev.type) {
      case 'pickup':
        if (ev.playerId === this.localPlayerId) {
          this.audio.playPickup();
          if (ev.value === 'flashlight') {
            this.hasFlashlight = true;
            this.flashlightOn = true;
            this.battery = 100;
            this.audio.playFlashlightClick(true);
          }
        }
        break;
      case 'generator_on':
        this.audio.playGeneratorStart();
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.45);
        break;
      case 'switch_on':
        this.audio.playSwitch();
        break;
      case 'exit_unlocked':
        this.audio.playKeypadBeep(true);
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.35);
        break;
      case 'exit_denied':
        this.audio.playKeypadBeep(false);
        break;
      case 'monster_heard_mic':
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.14);
        break;
      case 'monster_roar':
        this.audio.playMonsterRoar(monsterDist, this.computeStereoPan(snap.monster.x, snap.monster.z));
        this.cameraTrauma = Math.min(1, this.cameraTrauma + Math.max(0.15, 0.55 - monsterDist * 0.02));
        break;
      case 'monster_attack_windup':
        if (monsterDist < 8) {
          this.audio.playMonsterRoar(2, this.computeStereoPan(snap.monster.x, snap.monster.z));
        }
        break;
      case 'player_hit':
        if (ev.playerId === this.localPlayerId) {
          this.audio.playAttackHit();
          this.hitstopTimer = 0.065;
          this.cameraTrauma = 0.95;
          this.damageFlash = 1.0;
        }
        break;
      case 'player_downed':
        if (ev.playerId === this.localPlayerId) {
          this.audio.playOutcomeSting(false);
        }
        break;
      case 'ping':
        this.audio.playPing();
        break;
      case 'match_end':
        this.audio.playOutcomeSting(ev.value === 'victory');
        break;
      case 'locker_enter':
      case 'locker_exit':
        this.audio.playDoor(ev.type === 'locker_exit');
        break;
    }
  }

  // Mobile / External controls
  public setVirtualMove(x: number, y: number): void {
    this.virtualMove.x = Math.max(-1, Math.min(1, x));
    this.virtualMove.y = Math.max(-1, Math.min(1, y));
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.phase !== 'playing') return;
    const sens = 0.0048 * this.settings.mouseSensitivity;
    this.pyaw -= dx * sens;
    this.ppitch = Math.max(-1.25, Math.min(1.25, this.ppitch - dy * sens));
  }

  public setVirtualSprint(active: boolean): void {
    this.virtualSprint = active;
  }

  public toggleCrouch(): void {
    if (this.phase !== 'playing') return;
    this.crouching = !this.crouching;
  }

  public toggleFlashlight(): void {
    if (this.phase !== 'playing') return;
    if (!this.hasFlashlight || this.battery <= 0) return;
    this.flashlightOn = !this.flashlightOn;
    this.audio.unlock();
    this.audio.playFlashlightClick(this.flashlightOn);
  }

  public triggerInteract(): void {
    if (this.phase !== 'playing' || !this.activePrompt) return;
    this.audio.unlock();
    if (this.activePrompt.targetType === 'device' && this.activePrompt.kind === 'exit_keypad') {
      this.callbacks.onOpenKeypad();
      return;
    }
    this.callbacks.onInteract(this.activePrompt);
  }

  public triggerPing(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    const dist = 4.0;
    const tx = this.px - Math.sin(this.pyaw) * dist;
    const tz = this.pz - Math.cos(this.pyaw) * dist;
    this.callbacks.onSendPing(tx, tz, 'alert');
  }

  public requestPointerLock(): void {
    if (this.phase !== 'playing') return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Fallback drag-look works seamlessly if blocked
    }
  }

  private computeStereoPan(worldX: number, worldZ: number): number {
    const dx = worldX - this.px;
    const dz = worldZ - this.pz;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) return 0;
    // Right vector in Three.js YXZ yaw convention
    const rightX = Math.cos(this.pyaw);
    const rightZ = -Math.sin(this.pyaw);
    const dot = (dx * rightX + dz * rightZ) / dist;
    return Math.max(-1, Math.min(1, dot));
  }

  private clearGroup(group: THREE.Group): void {
    const toRemove = [...group.children];
    for (const child of toRemove) {
      group.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
  }

  private rebuildFacilityForSeed(seed: number): void {
    this.currentSeed = seed;
    this.activeLayout = buildProceduralFacility(seed);
    setActiveMapLayout(
      this.activeLayout.zones,
      this.activeLayout.propColliders,
      this.activeLayout.patrolWaypoints,
    );

    this.signTextures.forEach((t) => t.dispose());
    this.signTextures = [];
    this.fluorescentLights = [];
    this.redBeacons = [];
    this.doorMeshes.clear();
    this.itemMeshes.clear();
    this.lockerMeshes.clear();
    this.generatorRig = null;
    this.switchARig = null;
    this.switchBRig = null;
    this.keypadRig = null;
    this.prevDoorStates.clear();
    this.prevItemCollected.clear();

    this.clearGroup(this.facilityGroup);
    this.clearGroup(this.dynamicGroup);
    this.buildFacilityGeometry(this.activeLayout);
  }

  private buildFacilityGeometry(layout: ProceduralFacilityLayout): void {
    const floorGroup = new THREE.Group();
    const wallGroup = new THREE.Group();
    const propGroup = new THREE.Group();

    const floorMats = {
      concrete: new THREE.MeshStandardMaterial({
        map: this.textures.floorConcrete,
        roughnessMap: this.textures.floorConcreteRough,
        roughness: 0.85,
        metalness: 0.08,
      }),
      tile: new THREE.MeshStandardMaterial({
        map: this.textures.floorTile,
        roughness: 0.38,
        metalness: 0.14,
      }),
      clinical: new THREE.MeshStandardMaterial({
        map: this.textures.floorClinical,
        roughness: 0.45,
        metalness: 0.1,
      }),
      metal: new THREE.MeshStandardMaterial({
        map: this.textures.floorMetal,
        roughness: 0.48,
        metalness: 0.65,
      }),
      hazard: new THREE.MeshStandardMaterial({
        map: this.textures.floorHazard,
        roughness: 0.62,
        metalness: 0.18,
      }),
    };

    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallPanel,
      bumpMap: this.textures.wallPanelBump,
      bumpScale: 0.04,
      roughness: 0.78,
      metalness: 0.08,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      map: this.textures.ceilingGrid,
      roughness: 0.9,
      metalness: 0.05,
    });

    const floorGeo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);
    floorGeo.rotateX(-Math.PI / 2);
    const ceilGeo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);
    ceilGeo.rotateX(Math.PI / 2);
    const wallGeo = new THREE.BoxGeometry(TILE_SIZE, WALL_HEIGHT, TILE_SIZE);

    const rows = layout.zones.length;
    const cols = rows > 0 ? layout.zones[0].length : MAP_COLS;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const zone = getZoneAt(c, r, layout.zones);
        const wx = c * TILE_SIZE;
        const wz = r * TILE_SIZE;

        if (zone === 'wall') {
          const wall = new THREE.Mesh(wallGeo, wallMat);
          wall.position.set(wx, WALL_HEIGHT / 2, wz);
          wall.receiveShadow = true;
          wallGroup.add(wall);
          continue;
        }

        const surface = getSurfaceAtWorld(wx, wz, layout.zones);
        const fMesh = new THREE.Mesh(floorGeo, floorMats[surface]);
        fMesh.position.set(wx, 0, wz);
        fMesh.receiveShadow = true;
        floorGroup.add(fMesh);

        const cMesh = new THREE.Mesh(ceilGeo, ceilingMat);
        cMesh.position.set(wx, WALL_HEIGHT, wz);
        floorGroup.add(cMesh);
      }
    }

    // Ceiling fluorescent light fixtures driven by procedural layout (lean <= 6 dynamic point lights!)
    const fixtureHousingMat = new THREE.MeshStandardMaterial({ color: 0x22272c, roughness: 0.4, metalness: 0.75 });
    for (let i = 0; i < layout.lights.length; i++) {
      const lc = layout.lights[i];
      const housing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.35), fixtureHousingMat);
      housing.position.set(lc.x, WALL_HEIGHT - 0.04, lc.z);
      propGroup.add(housing);

      const bulbMat = new THREE.MeshStandardMaterial({
        color: lc.color,
        emissive: lc.color,
        emissiveIntensity: lc.emergency ? 2.4 : 1.5,
        roughness: 0.2,
      });
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.2), bulbMat);
      bulb.position.set(lc.x, WALL_HEIGHT - 0.09, lc.z);
      propGroup.add(bulb);

      const pLight = new THREE.PointLight(lc.color, lc.intensity, 18, 1.4);
      pLight.position.set(lc.x, WALL_HEIGHT - 0.45, lc.z);
      this.facilityGroup.add(pLight);

      if (lc.emergency) {
        this.redBeacons.push({ light: pLight, bulbMat, seed: i * 3.1 });
      } else {
        this.fluorescentLights.push({ light: pLight, bulbMat, baseIntensity: lc.intensity, flickerSeed: i * 2.7 });
      }
    }

    // Dynamic room signage matched to shuffled rooms
    for (const s of layout.signs) {
      const tex = createRoomSignTexture(s.text, s.accent);
      this.signTextures.push(tex);
      const plate = new THREE.Mesh(
        new THREE.PlaneGeometry(2.05, 0.45),
        new THREE.MeshStandardMaterial({ map: tex, emissive: 0x222222, emissiveIntensity: 0.48, roughness: 0.42 }),
      );
      plate.position.set(s.x, 2.95, s.z);
      plate.rotation.y = s.rotY;
      propGroup.add(plate);
    }

    // Shared prop materials
    const deskMat = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.65, metalness: 0.15 });
    const topMat = new THREE.MeshStandardMaterial({ color: 0x625a4d, roughness: 0.35, metalness: 0.25 });
    const tankCapMat = new THREE.MeshStandardMaterial({ color: 0x2b3338, roughness: 0.35, metalness: 0.8 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x70e3b2,
      emissive: 0x237552,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.55,
      roughness: 0.1,
      metalness: 0.1,
      depthWrite: false,
    });
    const bedFrameMat = new THREE.MeshStandardMaterial({ color: 0x808c96, roughness: 0.35, metalness: 0.75 });
    const mattressMat = new THREE.MeshStandardMaterial({ color: 0x5c686e, roughness: 0.9 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x594a36, roughness: 0.88 });
    const rackMat = new THREE.MeshStandardMaterial({ color: 0x353c42, roughness: 0.5, metalness: 0.7 });
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x383e42, roughness: 0.38, metalness: 0.78 });

    // Place procedural storytelling props inside their shuffled rooms
    for (const p of layout.props) {
      if (p.kind === 'reception_desk') {
        const g = new THREE.Group();
        const shadowPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(8.1, 2.0),
          new THREE.MeshBasicMaterial({ map: this.textures.contactShadow, transparent: true, opacity: 0.72, depthWrite: false }),
        );
        shadowPlane.rotation.x = -Math.PI / 2;
        shadowPlane.position.y = 0.012;
        const kickMat = new THREE.MeshStandardMaterial({ color: 0x1a1e22, roughness: 0.55, metalness: 0.45 });
        const kickPlate = new THREE.Mesh(new THREE.BoxGeometry(7.28, 0.14, 1.14), kickMat);
        kickPlate.position.set(0, 0.07, 0);
        const deskBase = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.78, 1.1), deskMat);
        deskBase.position.set(0, 0.53, 0);
        const trimBand = new THREE.Mesh(
          new THREE.BoxGeometry(7.26, 0.055, 1.13),
          new THREE.MeshStandardMaterial({ color: 0x996f32, roughness: 0.48, metalness: 0.35 }),
        );
        trimBand.position.set(0, 0.74, 0);
        for (const px of [-3.56, -1.2, 1.2, 3.56]) {
          const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 1.16), kickMat);
          pilaster.position.set(px, 0.45, 0);
          g.add(pilaster);
        }
        const deskTop = new THREE.Mesh(new THREE.BoxGeometry(7.46, 0.1, 1.28), topMat);
        deskTop.position.set(0, 0.96, 0);
        const crt = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.44, 0.42), new THREE.MeshStandardMaterial({ color: 0x242a2e, roughness: 0.5 }));
        crt.position.set(-2.4, 1.22, -0.1);
        const crtScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshStandardMaterial({ color: 0x1a302d, emissive: 0x2f8572, emissiveIntensity: 0.85 }));
        crtScreen.position.set(-2.4, 1.24, 0.12);
        g.add(shadowPlane, kickPlate, deskBase, trimBand, deskTop, crt, crtScreen);
        g.position.set(p.x, 0, p.z);
        propGroup.add(g);
      } else if (p.kind === 'specimen_tank') {
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.45, 16), tankCapMat);
        base.position.y = 0.225;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.4, 16), tankCapMat);
        cap.position.y = 3.05;
        const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 2.5, 16), glassMat);
        glass.position.y = 1.65;
        const core = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.8, 6, 8), new THREE.MeshStandardMaterial({ color: 0x1c2824, roughness: 0.6 }));
        core.position.y = 1.65;
        g.add(base, cap, glass, core);
        g.position.set(p.x, 0, p.z);
        propGroup.add(g);
      } else if (p.kind === 'security_console') {
        const g = new THREE.Group();
        const secDesk = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.9, 1.25), deskMat);
        secDesk.position.y = 0.45;
        g.add(secDesk);
        for (let i = 0; i < 4; i++) {
          const mx = (i - 1.5) * 1.45;
          const mon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.58, 0.22), new THREE.MeshStandardMaterial({ color: 0x1f252b, roughness: 0.4 }));
          mon.position.set(mx, 1.24, -0.1);
          const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.44), new THREE.MeshStandardMaterial({ color: 0x142630, emissive: 0x2c6f8a, emissiveIntensity: 0.95 }));
          scr.position.set(mx, 1.24, 0.02);
          g.add(mon, scr);
        }
        g.position.set(p.x, 0, p.z);
        propGroup.add(g);
      } else if (p.kind === 'medical_bed') {
        const g = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 2.3), bedFrameMat);
        frame.position.y = 0.72;
        const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 2.15), mattressMat);
        mattress.position.y = 0.86;
        const legGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.7, 6);
        for (const lx of [-0.45, 0.45]) {
          for (const lz of [-0.95, 0.95]) {
            const leg = new THREE.Mesh(legGeo, bedFrameMat);
            leg.position.set(lx, 0.35, lz);
            g.add(leg);
          }
        }
        g.add(frame, mattress);
        g.position.set(p.x, 0, p.z);
        propGroup.add(g);
      } else if (p.kind === 'storage_rack') {
        const g = new THREE.Group();
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.3, 4.2), rackMat);
        shelf.position.y = 1.15;
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.95), crateMat);
        crate.position.set(0, 0.375, -1.3);
        g.add(shelf, crate);
        g.position.set(p.x, 0, p.z);
        propGroup.add(g);
      } else if (p.kind === 'pipe_run') {
        const pipeGeo = new THREE.CylinderGeometry(0.11, 0.11, TILE_SIZE * 26, 8);
        pipeGeo.rotateZ(Math.PI / 2);
        const pipe = new THREE.Mesh(pipeGeo, pipeMat);
        pipe.position.set(p.x, WALL_HEIGHT - 0.25, p.z);
        propGroup.add(pipe);
      } else if (p.kind === 'barrel_hazard') {
        const barrels = buildHazardBarrelProp();
        barrels.position.set(p.x, 0, p.z);
        barrels.rotation.y = p.rotY;
        propGroup.add(barrels);
      } else if (p.kind === 'debris_cluster') {
        const debris = buildDebrisClusterProp();
        debris.position.set(p.x, 0, p.z);
        debris.rotation.y = p.rotY;
        propGroup.add(debris);
      }
    }

    this.facilityGroup.add(floorGroup, wallGroup, propGroup);
  }

  private buildDustParticles(): void {
    const count = 320;
    const rows = this.activeLayout.zones.length || MAP_ROWS;
    const cols = this.activeLayout.zones[0]?.length || MAP_COLS;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (1 + Math.random() * (cols - 2)) * TILE_SIZE;
      positions[i * 3 + 1] = 0.25 + Math.random() * (WALL_HEIGHT - 0.5);
      positions[i * 3 + 2] = (1 + Math.random() * (rows - 2)) * TILE_SIZE;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xaab4bd,
      size: 0.06,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
  }

  private ensureDynamicSceneObjects(snap: MatchSnapshot): void {
    // Doors with solid steel jambs
    for (const d of snap.doors) {
      if (this.doorMeshes.has(d.id)) continue;
      const group = new THREE.Group();
      const bx = d.col * TILE_SIZE;
      const bz = d.row * TILE_SIZE;
      group.position.set(bx, 0, bz);
      if (d.orientation === 'v') {
        group.rotation.y = Math.PI / 2;
      }

      const jambMat = new THREE.MeshStandardMaterial({ color: 0x22272c, roughness: 0.4, metalness: 0.78 });
      const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(0.26, WALL_HEIGHT, 0.52), jambMat);
      leftJamb.position.set(-TILE_SIZE * 0.46, WALL_HEIGHT / 2, 0);
      const rightJamb = leftJamb.clone();
      rightJamb.position.x = TILE_SIZE * 0.46;
      const header = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.65, 0.52), jambMat);
      header.position.set(0, WALL_HEIGHT - 0.325, 0);

      const panelMat = new THREE.MeshStandardMaterial({
        map: this.textures.doorSteel,
        roughness: 0.5,
        metalness: 0.55,
      });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.25, WALL_HEIGHT - 0.65, 0.22), panelMat);
      panel.position.set(0, (WALL_HEIGHT - 0.65) / 2, 0);

      const lockMat = new THREE.MeshStandardMaterial({
        color: d.unlocked ? 0x3ea868 : 0xc93636,
        emissive: d.unlocked ? 0x2a824d : 0xa62020,
        emissiveIntensity: 2.0,
      });
      const lockLight = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.32), lockMat);
      lockLight.position.set(0, 2.35, 0);

      group.add(leftJamb, rightJamb, header, panel, lockLight);
      this.dynamicGroup.add(group);
      this.doorMeshes.set(d.id, { group, panel, lockMat, baseX: bx, baseZ: bz, orientation: d.orientation });
    }

    // Lockers
    for (const l of snap.lockers) {
      if (this.lockerMeshes.has(l.id)) continue;
      const mesh = buildLockerModel();
      mesh.position.set(l.x, 0, l.z);
      mesh.rotation.y = l.facingYaw;
      this.dynamicGroup.add(mesh);
      this.lockerMeshes.set(l.id, mesh);
    }

    // Devices
    if (!this.generatorRig) {
      const gen = snap.devices.find((d) => d.kind === 'generator');
      if (gen) {
        this.generatorRig = buildGeneratorModel();
        this.generatorRig.group.position.set(gen.x, 0, gen.z);
        this.generatorRig.group.rotation.y = gen.facingYaw;
        this.dynamicGroup.add(this.generatorRig.group);
      }
    }
    if (!this.switchARig) {
      const sw = snap.devices.find((d) => d.kind === 'switch_a');
      if (sw) {
        this.switchARig = buildSwitchModel();
        this.switchARig.group.position.set(sw.x, 0, sw.z);
        this.switchARig.group.rotation.y = sw.facingYaw;
        this.dynamicGroup.add(this.switchARig.group);
      }
    }
    if (!this.switchBRig) {
      const sw = snap.devices.find((d) => d.kind === 'switch_b');
      if (sw) {
        this.switchBRig = buildSwitchModel();
        this.switchBRig.group.position.set(sw.x, 0, sw.z);
        this.switchBRig.group.rotation.y = sw.facingYaw;
        this.dynamicGroup.add(this.switchBRig.group);
      }
    }
    if (!this.keypadRig) {
      const kp = snap.devices.find((d) => d.kind === 'exit_keypad');
      if (kp) {
        this.keypadRig = buildKeypadModel();
        this.keypadRig.group.position.set(kp.x, 0, kp.z);
        this.keypadRig.group.rotation.y = kp.facingYaw;
        this.dynamicGroup.add(this.keypadRig.group);
      }
    }

    // Items (sync/reposition on match restart)
    for (const it of snap.items) {
      let mesh = this.itemMeshes.get(it.id);
      if (!mesh) {
        mesh = buildItemModel(it.kind);
        this.dynamicGroup.add(mesh);
        this.itemMeshes.set(it.id, mesh);
      }
      const initY =
        it.kind === 'flashlight' || it.kind === 'microphone'
          ? 0.99
          : it.kind.startsWith('exit_key_')
            ? 0.24
            : 0.05;
      mesh.position.set(it.x, initY, it.z);
      mesh.visible = !it.collected;
    }

    // Teammates (remove departed, spawn newly joined)
    const activeIds = new Set(snap.players.map((p) => p.id));
    for (const [id, rig] of this.teammateRigs.entries()) {
      if (!activeIds.has(id) || id === this.localPlayerId) {
        this.scene.remove(rig.group);
        this.teammateRigs.delete(id);
      }
    }
    for (const p of snap.players) {
      if (p.id === this.localPlayerId) continue;
      if (!this.teammateRigs.has(p.id)) {
        const rig = buildTeammateModel(p.colorIndex, this.textures.contactShadow);
        rig.group.position.set(p.x, 0, p.z);
        this.scene.add(rig.group);
        this.teammateRigs.set(p.id, rig);
      }
    }
  }

  private bindEvents(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const code = e.code;
      if (this.phase === 'playing') {
        if (code === 'Escape' || code === 'KeyP') {
          e.preventDefault();
          this.callbacks.onPauseRequest();
          return;
        }
        if (code === 'KeyF' && !e.repeat) {
          this.toggleFlashlight();
          return;
        }
        if (code === 'KeyC' && !e.repeat) {
          this.toggleCrouch();
          return;
        }
        if (code === 'KeyE' && !e.repeat) {
          this.triggerInteract();
          return;
        }
        if (code === 'KeyR' && !e.repeat) {
          this.callbacks.onUseBattery();
          return;
        }
        if (code === 'KeyH' && !e.repeat) {
          this.callbacks.onUseMedkit();
          return;
        }
        if (code === 'KeyQ' && !e.repeat) {
          this.triggerPing();
          return;
        }
        if (code === 'KeyV' && !e.repeat) {
          this.callbacks.onToggleMic();
          return;
        }
        if ((code === 'KeyB' || code === 'Tab') && !e.repeat) {
          e.preventDefault();
          this.callbacks.onToggleBackpack();
          return;
        }
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
          e.preventDefault();
        }
      }
      this.keys.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    const onBlur = () => {
      this.keys.clear();
      this.isDraggingLook = false;
      this.virtualMove = { x: 0, y: 0 };
      this.virtualSprint = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (this.phase !== 'playing') return;
      if (this.pointerLocked) {
        const sens = 0.0022 * this.settings.mouseSensitivity;
        this.pyaw -= e.movementX * sens;
        this.ppitch = Math.max(-1.25, Math.min(1.25, this.ppitch - e.movementY * sens));
      } else if (this.isDraggingLook) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.addLookDelta(dx, dy);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (this.phase !== 'playing') return;
      if (e.target !== this.renderer.domElement) return;
      this.audio.unlock();
      this.isDraggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.requestPointerLock();
    };

    const onMouseUp = () => {
      this.isDraggingLook = false;
    };

    const onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onBlur);
    window.addEventListener('mousemove', onMouseMove);
    this.renderer.domElement.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    document.addEventListener('pointerlockchange', onPointerLockChange);

    this.unbindListeners = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onBlur);
      window.removeEventListener('mousemove', onMouseMove);
      this.renderer.domElement.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
    };
  }

  private unbindListeners = () => {};

  private handleResize(): void {
    const w = Math.max(1, this.mount.clientWidth || window.innerWidth);
    const h = Math.max(1, this.mount.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  // Software-WebGL-safe frame pacing via fenceSync (never stalls headless Chromium!)
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateScene(dt, now);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateScene(dt: number, now: number): void {
    // Hitstop pauses gameplay simulation briefly while camera shake/flash continue!
    const simDt = this.hitstopTimer > 0 ? 0 : dt;
    if (this.hitstopTimer > 0) this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);

    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.1);
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.4);

    // Subtle floating dust
    if (this.dustPoints) {
      this.dustPoints.rotation.y += dt * 0.008;
    }

    const powerOn = this.snapshot?.objectives.powerRestored ?? false;
    const timeSec = now * 0.001;

    // Flickering fluorescent lights & emergency red beacons
    for (const fl of this.fluorescentLights) {
      const f = Math.sin(timeSec * 14 + fl.flickerSeed) * Math.sin(timeSec * 3.7 + fl.flickerSeed);
      const dim = powerOn ? (f > 0.85 ? 0.65 : 1.35) : f > 0.65 ? 0.25 : 0.72;
      fl.light.intensity = fl.baseIntensity * dim;
      fl.bulbMat.emissiveIntensity = 0.8 + dim * 1.2;
    }
    for (const rb of this.redBeacons) {
      const pulse = 0.55 + Math.abs(Math.sin(timeSec * 2.2 + rb.seed)) * 0.9;
      rb.light.intensity = 1.9 * pulse;
      rb.bulbMat.emissiveIntensity = 1.6 + pulse;
    }

    // Live World Camera Tour on Title / Lobby screens
    if (this.phase !== 'playing' && this.phase !== 'paused') {
      this.titleTime += dt;
      const t = this.titleTime;
      this.camera.position.set(
        14.5 * TILE_SIZE + Math.sin(t * 0.22) * 1.9,
        1.78 + Math.sin(t * 0.45) * 0.06,
        22.9 * TILE_SIZE - (Math.sin(t * 0.12) * 0.5 + 0.5) * 4.5,
      );
      this.camera.lookAt(
        14.5 * TILE_SIZE + Math.cos(t * 0.18) * 1.3,
        1.55,
        12.0 * TILE_SIZE,
      );
      this.flashlight.intensity = 2.9;
      this.flashlight.position.copy(this.camera.position);
      this.flashlightTarget.position.set(14.5 * TILE_SIZE, 1.4, 12.2 * TILE_SIZE);
      this.ambientLamp.position.copy(this.camera.position);
      this.animateMonster(dt, now);
      return;
    }

    if (!this.snapshot) return;
    const snap = this.snapshot;
    const me = snap.players.find((p) => p.id === this.localPlayerId);

    // Update doors smoothly
    for (const d of snap.doors) {
      const rig = this.doorMeshes.get(d.id);
      if (!rig) continue;
      const targetProg = d.open ? 1 : 0;
      const currentProg = rig.panel.userData.prog ?? 0;
      const nextProg = THREE.MathUtils.damp(currentProg, targetProg, 7.5, dt);
      rig.panel.userData.prog = nextProg;
      rig.panel.position.x = nextProg * (TILE_SIZE - 0.5);
      rig.lockMat.color.setHex(d.unlocked ? 0x3ea868 : 0xc93636);
      rig.lockMat.emissive.setHex(d.unlocked ? 0x2a824d : 0xa62020);
    }

    // Update devices
    if (this.generatorRig) {
      const active = snap.objectives.powerRestored;
      this.generatorRig.lampMat.color.setHex(active ? 0x3ea868 : 0xc93636);
      this.generatorRig.lampMat.emissive.setHex(active ? 0x2e8f55 : 0xc92626);
      if (active) {
        this.generatorRig.rotor.rotation.z += dt * 7.5;
      }
    }
    if (this.switchARig) {
      const on = snap.objectives.switchAActivated;
      this.switchARig.lever.rotation.x = THREE.MathUtils.damp(this.switchARig.lever.rotation.x, on ? -0.55 : 0.55, 8, dt);
      this.switchARig.lampMat.color.setHex(on ? 0x3ea868 : 0xd93838);
      this.switchARig.lampMat.emissive.setHex(on ? 0x2e8f55 : 0xc42222);
    }
    if (this.switchBRig) {
      const on = snap.objectives.switchBActivated;
      this.switchBRig.lever.rotation.x = THREE.MathUtils.damp(this.switchBRig.lever.rotation.x, on ? -0.55 : 0.55, 8, dt);
      this.switchBRig.lampMat.color.setHex(on ? 0x3ea868 : 0xd93838);
      this.switchBRig.lampMat.emissive.setHex(on ? 0x2e8f55 : 0xc42222);
    }
    if (this.keypadRig) {
      const open = snap.objectives.exitUnlocked;
      this.keypadRig.lampMat.color.setHex(open ? 0x3ea868 : 0xd93838);
      this.keypadRig.lampMat.emissive.setHex(open ? 0x2e8f55 : 0xc92222);
    }

    // Gentle item bob & spin
    for (const it of snap.items) {
      const mesh = this.itemMeshes.get(it.id);
      if (!mesh) continue;
      mesh.visible = !it.collected;
      if (!it.collected) {
        const baseY =
          it.kind === 'flashlight' || it.kind === 'microphone'
            ? 1.00
            : it.kind.startsWith('exit_key_')
              ? 0.24
              : 0.08;
        mesh.position.y = baseY + Math.sin(timeSec * 2.4 + it.x) * (it.kind.startsWith('exit_key_') ? 0.055 : 0.025);
        mesh.rotation.y += dt * (it.kind.startsWith('exit_key_') ? 1.45 : 0.9);
      }
    }

    // Update remote teammates smoothly
    for (const p of snap.players) {
      if (p.id === this.localPlayerId) continue;
      const rig = this.teammateRigs.get(p.id);
      if (!rig) continue;
      rig.group.visible = p.connected && !p.hidingLockerId && !p.escaped;
      rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, p.x, 12, dt);
      rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, p.z, 12, dt);
      rig.group.rotation.y = p.yaw;
      rig.body.position.y = p.downed ? -0.82 : p.crouching ? -0.35 : 0;
      rig.body.rotation.x = p.downed ? -1.1 : 0;
      const stride = p.moving ? Math.sin(timeSec * (p.sprinting ? 12 : 7)) * 0.35 : 0;
      rig.leftLeg.rotation.x = stride;
      rig.rightLeg.rotation.x = -stride;
      const lightActive = p.hasFlashlight && p.flashlightOn && p.battery > 0 && !p.downed;
      rig.flashlightCone.visible = lightActive;
      rig.flashlightSpot.intensity = lightActive ? 2.4 : 0;
    }

    // Local player movement & physics
    if (this.phase === 'playing' && me && !me.downed && !me.escaped) {
      const hiding = Boolean(me.hidingLockerId);
      let moving = false;

      if (hiding) {
        const locker = snap.lockers.find((l) => l.id === me.hidingLockerId);
        if (locker) {
          this.px = locker.x;
          this.pz = locker.z;
          this.eyeY = 1.48;
          this.camera.position.set(locker.x, this.eyeY, locker.z);
          this.camera.rotation.set(this.ppitch * 0.45, locker.facingYaw + Math.sin(this.pyaw) * 0.25, 0);
        }
        this.flashlightOn = false;
      } else {
        let forwardInput = -this.virtualMove.y;
        let strafeInput = this.virtualMove.x;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forwardInput += 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forwardInput -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafeInput += 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafeInput -= 1;

        const inputLen = Math.hypot(forwardInput, strafeInput);
        if (inputLen > 1) {
          forwardInput /= inputLen;
          strafeInput /= inputLen;
        }
        moving = inputLen > 0.08;

        const wantsSprint =
          (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint) &&
          !this.crouching &&
          this.stamina > 3;
        this.sprinting = wantsSprint && moving;

        const speed = this.crouching
          ? PLAYER_CROUCH_SPEED
          : this.sprinting
            ? PLAYER_SPRINT_SPEED
            : PLAYER_WALK_SPEED;

        if (simDt > 0 && moving) {
          const sinY = Math.sin(this.pyaw);
          const cosY = Math.cos(this.pyaw);
          const dx = (-sinY * forwardInput + cosY * strafeInput) * speed * simDt;
          const dz = (-cosY * forwardInput - sinY * strafeInput) * speed * simDt;
          const next = resolveCircleMapCollision(
            this.px + dx,
            this.pz + dz,
            PLAYER_RADIUS,
            snap.doors,
            undefined,
            this.activeLayout.zones,
            this.activeLayout.propColliders,
          );
          this.px = next.x;
          this.pz = next.z;

          // Distance-synced head bob & surface footsteps
          const stepDist = Math.hypot(dx, dz);
          this.bobPhase += stepDist * (this.sprinting ? 2.4 : 2.9);
          this.stepAccum += stepDist;
          const stepInterval = this.crouching ? 1.05 : this.sprinting ? 1.55 : 1.25;
          if (this.stepAccum >= stepInterval) {
            this.stepAccum = 0;
            this.audio.playFootstep(
              getSurfaceAtWorld(this.px, this.pz, this.activeLayout.zones),
              this.sprinting,
              this.crouching,
            );
          }
        }

        // Smooth eye height transition + subtle breathing micro-motion scaled by fatigue/chase
        const targetEye = this.crouching ? PLAYER_EYE_CROUCH : PLAYER_EYE_STAND;
        this.eyeY = THREE.MathUtils.damp(this.eyeY, targetEye, 11, dt);
        const bobOffset = moving ? Math.sin(this.bobPhase) * (this.sprinting ? 0.058 : 0.032) : 0;
        const fatigue = Math.max(0, 1 - this.stamina / 100);
        const breatheRate = snap.monster.state === 'CHASE' ? 3.2 : 1.35 + fatigue * 1.4;
        const breatheAmp = snap.monster.state === 'CHASE' ? 0.022 : 0.008 + fatigue * 0.012;
        const breatheOffset = Math.sin(timeSec * breatheRate) * breatheAmp;

        const targetFov = this.sprinting ? 78 : this.crouching ? 69 : 72;
        if (Math.abs(this.currentFov - targetFov) > 0.05) {
          this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 7, dt);
          this.camera.fov = this.currentFov;
          this.camera.updateProjectionMatrix();
        }

        const shake = this.cameraTrauma * this.cameraTrauma;
        const shakeX = (Math.random() - 0.5) * shake * 0.14;
        const shakeY = (Math.random() - 0.5) * shake * 0.14;

        this.camera.position.set(this.px, this.eyeY + bobOffset + breatheOffset, this.pz);
        this.camera.rotation.set(this.ppitch + shakeY, this.pyaw + shakeX, shakeX * 0.3);
      }

      // Tick stamina & flashlight battery locally for instant responsiveness
      const mockLocal = {
        ...me,
        moving,
        sprinting: this.sprinting,
        crouching: this.crouching,
        stamina: this.stamina,
        battery: this.battery,
        flashlightOn: this.flashlightOn,
        hasFlashlight: this.hasFlashlight,
      };
      applyStaminaTick(mockLocal, simDt);
      applyBatteryTick(mockLocal, simDt);
      this.stamina = mockLocal.stamina;
      this.sprinting = mockLocal.sprinting;
      this.battery = mockLocal.battery;
      this.flashlightOn = mockLocal.flashlightOn;

      // Sync position to server (~12 Hz)
      if (now - this.lastSyncSent > 80) {
        this.lastSyncSent = now;
        this.callbacks.onPlayerMoveSync({
          x: this.px,
          z: this.pz,
          yaw: this.pyaw,
          pitch: this.ppitch,
          crouching: this.crouching,
          sprinting: this.sprinting,
          moving,
          flashlightOn: this.flashlightOn,
          battery: this.battery,
        });
      }
    } else if (me?.downed) {
      this.camera.position.set(this.px, 0.55, this.pz);
      this.camera.rotation.set(0.25, this.pyaw, 0.35);
    }

    // Update flashlight beam with gentle handheld follow lag for tactile realism
    this.flashlight.position.copy(this.camera.position);
    this.camera.getWorldDirection(_v3);
    _v3b.copy(this.camera.position).addScaledVector(_v3, 8);
    this.smoothLightTarget.lerp(_v3b, Math.min(1, dt * 16));
    this.flashlightTarget.position.copy(this.smoothLightTarget);
    this.ambientLamp.position.copy(this.camera.position);
    const flicker = this.battery < 18 ? (Math.sin(timeSec * 31) > 0.65 ? 0.25 : 1.0) : 1.0;
    this.flashlight.intensity = this.hasFlashlight && this.flashlightOn && this.battery > 0 ? 5.6 * flicker : 0;

    // Animate Subject 09
    this.animateMonster(dt, now);

    // Update horror ambience / heartbeat
    const mDist = Math.hypot(snap.monster.x - this.px, snap.monster.z - this.pz);
    const chasing = snap.monster.state === 'CHASE' || snap.monster.state === 'ATTACK';
    this.audio.updateAmbience(dt, mDist, chasing, powerOn);

    // Determine nearest interactable prompt
    this.activePrompt = this.findNearestPrompt(snap);

    // Push throttled HUD telemetry (~10 Hz or instant on monster state change)
    if (now - this.lastHudPush > 95 || this.lastMonsterState !== snap.monster.state) {
      this.lastHudPush = now;
      this.lastMonsterState = snap.monster.state;
      this.callbacks.onHudUpdate({
        health: Math.round(me?.health ?? 100),
        maxHealth: me?.maxHealth ?? 100,
        stamina: Math.round(this.stamina),
        battery: Math.round(this.battery),
        flashlightOn: this.flashlightOn,
        hasFlashlight: this.hasFlashlight,
        hasMicrophone: Boolean(me?.hasMicrophone),
        micActive: Boolean(me?.micActive),
        micLevel: me?.micLevel ?? 0,
        layoutSeed: snap.layoutSeed,
        crouching: this.crouching,
        sprinting: this.sprinting,
        hiding: Boolean(me?.hidingLockerId),
        downed: Boolean(me?.downed),
        escaped: Boolean(me?.escaped),
        zone: getZoneAt(Math.round(this.px / TILE_SIZE), Math.round(this.pz / TILE_SIZE), this.activeLayout.zones),
        elapsedSeconds: Math.floor(snap.elapsedSeconds),
        monsterState: snap.monster.state,
        monsterDist: Math.round(mDist),
        damageFlash: this.damageFlash,
        prompt: this.activePrompt,
        tags: this.computeProjectedTags(snap),
        audioUnlocked: this.audio.isUnlocked(),
        pointerLocked: this.pointerLocked,
        isChasing: chasing,
      });
    }
  }

  private animateMonster(dt: number, now: number): void {
    const m = this.snapshot?.monster;
    const t = now * 0.001;
    if (!m) {
      // Subtle atmospheric silhouette glide across far corridor during Title Screen
      const gx = 14.5 * TILE_SIZE + Math.sin(t * 0.35) * 6.5;
      const gz = 11.5 * TILE_SIZE;
      this.monsterRig.group.position.set(gx, 0, gz);
      this.monsterRig.group.rotation.y = Math.cos(t * 0.35) > 0 ? -Math.PI / 2 : Math.PI / 2;
      this.monsterRig.leftLeg.rotation.x = Math.sin(t * 3.5) * 0.4;
      this.monsterRig.rightLeg.rotation.x = -Math.sin(t * 3.5) * 0.4;
      this.monsterRig.leftArm.rotation.x = Math.sin(t * 3.5 + 0.5) * 0.35;
      this.monsterRig.rightArm.rotation.x = -Math.sin(t * 3.5 + 0.5) * 0.35;
      return;
    }

    this.monsterVisual.x = THREE.MathUtils.damp(this.monsterVisual.x, m.x, 9, dt);
    this.monsterVisual.z = THREE.MathUtils.damp(this.monsterVisual.z, m.z, 9, dt);
    this.monsterRig.group.position.set(this.monsterVisual.x, 0, this.monsterVisual.z);
    this.monsterRig.group.rotation.y = m.yaw;

    const swing = m.speed > 0.2 ? Math.sin(m.stepPhase) * (m.state === 'CHASE' ? 0.65 : 0.38) : 0;
    this.monsterRig.leftLeg.rotation.x = swing;
    this.monsterRig.rightLeg.rotation.x = -swing;

    // Directional stereo monster footsteps synced to its physical stride!
    const stepIdx = Math.floor(m.stepPhase / Math.PI);
    if (m.speed > 0.3 && stepIdx !== this.lastMonsterStepIdx && this.phase === 'playing') {
      this.lastMonsterStepIdx = stepIdx;
      const dist = Math.hypot(m.x - this.px, m.z - this.pz);
      if (dist < 26) {
        this.audio.playMonsterFootstep(dist, this.computeStereoPan(m.x, m.z));
      }
    }

    if (m.state === 'ATTACK') {
      // Terrifying raised-claw windup telegraph!
      const raise = -1.65 * Math.min(1, m.attackWindup * 1.4);
      this.monsterRig.leftArm.rotation.x = raise;
      this.monsterRig.rightArm.rotation.x = raise;
      this.monsterRig.spineGroup.rotation.x = 0.15 - m.attackWindup * 0.25;
      this.monsterRig.eyeMat.emissiveIntensity = 7.5;
      this.monsterRig.eyeLight.intensity = 4.2;
      this.monsterRig.bodyMat.emissive.setHex(0x5a0d0d);
      this.monsterRig.bodyMat.emissiveIntensity = 0.55;
    } else if (m.state === 'CHASE') {
      this.monsterRig.leftArm.rotation.x = -0.8 + swing * 0.5;
      this.monsterRig.rightArm.rotation.x = -0.8 - swing * 0.5;
      this.monsterRig.spineGroup.rotation.x = 0.52;
      this.monsterRig.eyeMat.emissiveIntensity = 4.8;
      this.monsterRig.eyeLight.intensity = 2.6;
      this.monsterRig.bodyMat.emissiveIntensity = 0;
    } else {
      this.monsterRig.leftArm.rotation.x = swing * 0.45;
      this.monsterRig.rightArm.rotation.x = -swing * 0.45;
      this.monsterRig.spineGroup.rotation.x = 0.3;
      this.monsterRig.eyeMat.emissiveIntensity = 2.6;
      this.monsterRig.eyeLight.intensity = 1.4;
      this.monsterRig.bodyMat.emissiveIntensity = 0;
    }
    this.monsterRig.head.rotation.z = Math.sin(t * (m.state === 'SEARCH' ? 6 : 2.1)) * 0.14;
  }

  private findNearestPrompt(snap: MatchSnapshot): InteractPrompt | null {
    const me = snap.players.find((p) => p.id === this.localPlayerId);
    if (!me || me.downed || me.escaped) return null;

    if (me.hidingLockerId) {
      return {
        targetType: 'locker',
        targetId: me.hidingLockerId,
        labelKey: 'press_e_exit_locker',
      };
    }

    let best: InteractPrompt | null = null;
    let bestDist = INTERACT_DISTANCE;

    // 1. Revive downed teammates
    for (const p of snap.players) {
      if (p.id === me.id || !p.connected || !p.downed) continue;
      const d = Math.hypot(p.x - this.px, p.z - this.pz);
      if (d < bestDist) {
        bestDist = d;
        best = { targetType: 'revive', targetId: p.id, labelKey: 'press_e_revive', subKey: p.name };
      }
    }

    // 2. Collectibles
    for (const it of snap.items) {
      if (it.collected) continue;
      const d = Math.hypot(it.x - this.px, it.z - this.pz);
      if (d < bestDist) {
        bestDist = d;
        best = {
          targetType: 'item',
          targetId: it.id,
          labelKey: 'press_e_pickup',
          subKey: `item_${it.kind}`,
          kind: it.kind,
        };
      }
    }

    // 3. Objective devices
    for (const dev of snap.devices) {
      if (dev.activated) continue;
      const d = Math.hypot(dev.x - this.px, dev.z - this.pz);
      if (d < bestDist + 0.5) {
        const check = canActivateDevice(dev, snap.inventory, snap.objectives);
        bestDist = d;
        best = {
          targetType: 'device',
          targetId: dev.id,
          labelKey: dev.kind === 'exit_keypad' ? 'press_e_keypad' : 'press_e_activate',
          subKey: dev.labelKey,
          kind: dev.kind,
          lockedReasonKey: check.allowed ? undefined : check.reasonKey,
        };
      }
    }

    // 4. Doors
    for (const door of snap.doors) {
      const dx = door.col * TILE_SIZE;
      const dz = door.row * TILE_SIZE;
      const d = Math.hypot(dx - this.px, dz - this.pz);
      if (d < bestDist + 0.3) {
        const check = canUnlockDoor(door, snap.inventory, snap.objectives);
        bestDist = d;
        best = {
          targetType: 'door',
          targetId: door.id,
          labelKey: !door.unlocked ? 'press_e_unlock' : door.open ? 'press_e_close' : 'press_e_open',
          subKey: door.labelKey,
          lockedReasonKey: check.allowed ? undefined : check.reasonKey,
        };
      }
    }

    // 5. Hiding lockers
    for (const l of snap.lockers) {
      if (l.occupantId) continue;
      const d = Math.hypot(l.x - this.px, l.z - this.pz);
      if (d < bestDist) {
        bestDist = d;
        best = { targetType: 'locker', targetId: l.id, labelKey: 'press_e_hide' };
      }
    }

    return best;
  }

  private computeProjectedTags(snap: MatchSnapshot): ProjectedTag[] {
    const out: ProjectedTag[] = [];
    const w = this.mount.clientWidth || window.innerWidth;
    const h = this.mount.clientHeight || window.innerHeight;

    for (const p of snap.players) {
      if (p.id === this.localPlayerId || !p.connected || p.escaped || p.hidingLockerId) continue;
      _proj.set(p.x, p.downed ? 1.1 : 2.1, p.z).project(this.camera);
      if (_proj.z < -1 || _proj.z > 1) continue;
      out.push({
        id: p.id,
        name: p.name,
        color: TEAMMATE_COLORS[p.colorIndex % TEAMMATE_COLORS.length].hex,
        x: (_proj.x * 0.5 + 0.5) * w,
        y: (-_proj.y * 0.5 + 0.5) * h,
        kind: 'teammate',
        downed: p.downed,
      });
    }

    for (const ping of snap.pings) {
      _proj.set(ping.x, 1.5, ping.z).project(this.camera);
      if (_proj.z < -1 || _proj.z > 1) continue;
      out.push({
        id: ping.id,
        name: ping.playerName,
        color: TEAMMATE_COLORS[ping.colorIndex % TEAMMATE_COLORS.length].hex,
        x: (_proj.x * 0.5 + 0.5) * w,
        y: (-_proj.y * 0.5 + 0.5) * h,
        kind: 'ping',
        pingKind: ping.kind,
      });
    }
    return out;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindListeners();
    this.resizeObserver.disconnect();
    this.audio.dispose();
    this.textures.dispose();
    this.signTextures.forEach((t) => t.dispose());
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.renderer.dispose();
  }
}
