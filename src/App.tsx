import { useCallback, useEffect, useRef, useState } from 'react';
import { BackpackModal } from './components/BackpackModal';
import { GameHUD } from './components/GameHUD';
import {
  InfoModal,
  KeypadModal,
  PauseModal,
  ResultsModal,
  SettingsModal,
} from './components/GameModals';
import { MobileControls } from './components/MobileControls';
import { LobbyScreen, RoomEntryModal } from './components/MultiplayerModals';
import { TitleOverlay } from './components/TitleOverlay';
import { HorrorEngine, HudTelemetry, InteractPrompt } from './game/HorrorEngine';
import { LocalSoloHost } from './game/localHost';
import { MicrophoneManager } from './game/microphone';
import { ConnectionStatus, MultiplayerClient } from './game/netClient';
import { t } from './shared/i18n';
import {
  DEFAULT_SETTINGS,
  GameEvent,
  GamePhase,
  MatchSnapshot,
  RoomVisibility,
  SettingsState,
} from './shared/types';

const SETTINGS_KEY = 'night_shift_settings_v1';
const NAME_KEY = 'night_shift_name_v1';
const TOKEN_KEY = 'night_shift_session_token_v1';

function loadSettings(): SettingsState {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<SettingsState>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function getOrCreateToken(): string {
  try {
    const existing = localStorage.getItem(TOKEN_KEY);
    if (existing) return existing;
    const token = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(TOKEN_KEY, token);
    return token;
  } catch {
    return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  }
}

const INITIAL_HUD: HudTelemetry = {
  health: 100,
  maxHealth: 100,
  stamina: 100,
  battery: 100,
  flashlightOn: false,
  hasFlashlight: false,
  hasMicrophone: false,
  micActive: false,
  micLevel: 0,
  layoutSeed: 21709,
  crouching: false,
  sprinting: false,
  hiding: false,
  downed: false,
  escaped: false,
  zone: 'reception',
  elapsedSeconds: 0,
  monsterState: 'PATROL',
  monsterDist: 30,
  damageFlash: 0,
  prompt: null,
  tags: [],
  audioUnlocked: false,
  pointerLocked: false,
  isChasing: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HorrorEngine | null>(null);
  const netRef = useRef<MultiplayerClient | null>(null);
  const soloHostRef = useRef<LocalSoloHost | null>(null);
  const micRef = useRef<MicrophoneManager | null>(null);
  const modeRef = useRef<'solo' | 'online'>('solo');
  const localIdRef = useRef<string>('local_p1');
  const phaseRef = useRef<GamePhase>('title');
  const toastTimerRef = useRef<number>(0);

  const [settings, setSettings] = useState<SettingsState>(loadSettings);
  const [phase, setPhase] = useState<GamePhase>('title');
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string>('local_p1');
  const [hud, setHud] = useState<HudTelemetry>(INITIAL_HUD);
  const [toast, setToast] = useState<string | null>(null);
  const [roomModal, setRoomModal] = useState<'create' | 'join' | null>(null);
  const [inviteCode, setInviteCode] = useState<string>('');
  const [roomError, setRoomError] = useState<string | null>(null);
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('idle');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<'how_to_play' | 'credits' | null>(null);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [backpackOpen, setBackpackOpen] = useState(false);
  const backpackOpenRef = useRef(false);
  backpackOpenRef.current = backpackOpen;
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem(NAME_KEY) || 'Researcher';
    } catch {
      return 'Researcher';
    }
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const syncBodyState = useCallback((nextPhase: GamePhase) => {
    const mapped =
      nextPhase === 'victory' || nextPhase === 'defeat'
        ? 'gameover'
        : nextPhase === 'lobby' || nextPhase === 'loading'
          ? 'title'
          : nextPhase;
    document.body.dataset.state = mapped;
  }, []);

  const applyPhase = useCallback(
    (next: GamePhase) => {
      phaseRef.current = next;
      setPhase(next);
      syncBodyState(next);
      engineRef.current?.setPhase(next);
      if (next !== 'playing') {
        setKeypadOpen(false);
        setBackpackOpen(false);
      }
    },
    [syncBodyState],
  );

  // Sync language direction onto <html>
  useEffect(() => {
    document.documentElement.lang = settings.language;
    document.documentElement.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
    engineRef.current?.applySettings(settings);
  }, [settings]);

  const handleServerEvents = useCallback(
    (events: GameEvent[]) => {
      const lang = settings.language;
      for (const ev of events) {
        if (ev.type === 'pickup' && ev.playerId === localIdRef.current && ev.textKey) {
          showToast(`${t(lang, 'press_e_pickup')}: ${t(lang, ev.textKey)}`);
        } else if (ev.type === 'generator_on' || ev.type === 'switch_on' || ev.type === 'exit_unlocked') {
          if (ev.textKey) showToast(t(lang, ev.textKey));
          if (ev.type === 'exit_unlocked') setKeypadOpen(false);
        } else if (ev.type === 'exit_denied' && ev.textKey) {
          if (ev.playerId === localIdRef.current || modeRef.current === 'solo') {
            showToast(t(lang, ev.textKey));
          }
        } else if (ev.type === 'monster_heard_mic' && ev.textKey) {
          showToast(t(lang, ev.textKey));
        } else if (ev.type === 'monster_roar') {
          showToast(t(lang, 'monster_nearby'));
        }
      }
    },
    [settings.language, showToast],
  );

  const handleEventsRef = useRef(handleServerEvents);
  handleEventsRef.current = handleServerEvents;

  // Start Solo Match (authoritative local simulation so solo is always instant & rock solid)
  const startSoloMatch = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    netRef.current?.disconnect();
    modeRef.current = 'solo';
    const host = new LocalSoloHost(playerName);
    soloHostRef.current = host;
    localIdRef.current = 'local_p1';
    setLocalPlayerId('local_p1');
    setSnapshot({ ...host.snapshot });
    setRoomModal(null);
    setSettingsOpen(false);
    setInfoModal(null);
    engineRef.current?.unlockAudio();
    engineRef.current?.syncSnapshot(host.snapshot, 'local_p1', []);
    applyPhase('playing');
  }, [applyPhase, playerName]);

  // Initialize Microphone + Proximity WebRTC manager once
  useEffect(() => {
    const mic = new MicrophoneManager({
      onLevel: (active, level) => {
        if (modeRef.current === 'solo') {
          soloHostRef.current?.updateMicState(active, level);
        } else {
          netRef.current?.send({ type: 'mic_state', active, level });
        }
      },
      onSignal: (targetId, signal) => {
        netRef.current?.send({ type: 'rtc_signal', targetId, signal });
      },
      onError: () => {
        showToast(t(settings.language, 'mic_denied'));
      },
    });
    micRef.current = mic;
    return () => {
      mic.dispose();
      micRef.current = null;
    };
  }, [settings.language, showToast]);

  // Mount Three.js engine once (never recreated on React HUD updates)
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new HorrorEngine(mount, loadSettings(), {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onPlayerMoveSync: (payload) => {
        if (modeRef.current === 'solo') {
          soloHostRef.current?.updateLocalPlayer(
            payload.x,
            payload.z,
            payload.yaw,
            payload.pitch,
            payload.crouching,
            payload.sprinting,
            payload.moving,
            payload.flashlightOn,
            payload.battery,
          );
        } else {
          netRef.current?.send({ type: 'player_input', ...payload });
        }
      },
      onInteract: (prompt: InteractPrompt) => {
        if (modeRef.current === 'solo' && soloHostRef.current) {
          const evs = soloHostRef.current.interact(prompt.targetType, prompt.targetId);
          setSnapshot({ ...soloHostRef.current.snapshot });
          engineRef.current?.syncSnapshot(soloHostRef.current.snapshot, 'local_p1', evs);
          handleEventsRef.current(evs);
        } else {
          netRef.current?.send({
            type: 'interact',
            targetType: prompt.targetType,
            targetId: prompt.targetId,
          });
        }
      },
      onOpenKeypad: () => {
        if (document.pointerLockElement) document.exitPointerLock?.();
        setKeypadOpen(true);
      },
      onUseBattery: () => {
        if (modeRef.current === 'solo' && soloHostRef.current) {
          const evs = soloHostRef.current.useBattery();
          if (evs.length > 0) {
            setSnapshot({ ...soloHostRef.current.snapshot });
            engineRef.current?.syncSnapshot(soloHostRef.current.snapshot, 'local_p1', evs);
          }
        } else {
          netRef.current?.send({ type: 'use_battery' });
        }
      },
      onUseMedkit: () => {
        if (modeRef.current === 'solo' && soloHostRef.current) {
          const evs = soloHostRef.current.useMedkit();
          if (evs.length > 0) {
            setSnapshot({ ...soloHostRef.current.snapshot });
            engineRef.current?.syncSnapshot(soloHostRef.current.snapshot, 'local_p1', evs);
          }
        } else {
          netRef.current?.send({ type: 'use_medkit' });
        }
      },
      onToggleMic: () => {
        void micRef.current?.toggle();
      },
      onToggleBackpack: () => {
        if (phaseRef.current !== 'playing') return;
        setBackpackOpen((open) => {
          const next = !open;
          if (next && document.pointerLockElement) {
            document.exitPointerLock?.();
          }
          return next;
        });
      },
      onSendPing: (x, z, kind) => {
        if (modeRef.current === 'solo' && soloHostRef.current) {
          soloHostRef.current.sendPing(x, z, kind);
          setSnapshot({ ...soloHostRef.current.snapshot });
          engineRef.current?.syncSnapshot(soloHostRef.current.snapshot, 'local_p1', []);
        } else {
          netRef.current?.send({ type: 'send_ping', x, z, kind });
        }
      },
      onPauseRequest: () => {
        if (backpackOpenRef.current) {
          setBackpackOpen(false);
          return;
        }
        if (phaseRef.current === 'playing') {
          applyPhase('paused');
        }
      },
    });
    engineRef.current = engine;
    document.body.dataset.state = 'title';

    // Handle ?autostart=1 and ?room=CODE query parameters
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startSoloMatch();
    } else if (params.get('room')) {
      const code = params.get('room')!.trim().toUpperCase();
      if (code) {
        setInviteCode(code);
        setRoomModal('join');
      }
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
      netRef.current?.disconnect();
    };
  }, [applyPhase, startSoloMatch]);

  // Local solo authoritative tick (10 Hz)
  useEffect(() => {
    const handle = window.setInterval(() => {
      if (modeRef.current !== 'solo' || !soloHostRef.current) return;
      if (phaseRef.current !== 'playing') return;
      const evs = soloHostRef.current.tick(0.1);
      const snap = soloHostRef.current.snapshot;
      setSnapshot({ ...snap });
      engineRef.current?.syncSnapshot(snap, 'local_p1', evs);
      if (evs.length > 0) handleEventsRef.current(evs);
      if (snap.phase === 'victory' || snap.phase === 'defeat') {
        applyPhase(snap.phase);
      }
    }, 100);
    return () => clearInterval(handle);
  }, [applyPhase]);

  // Bind Enter / Space on title screen to start
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'title' || roomModal || settingsOpen || infoModal) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        startSoloMatch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [infoModal, roomModal, settingsOpen, startSoloMatch]);

  const ensureNetClient = useCallback(() => {
    if (netRef.current) return netRef.current;
    const token = getOrCreateToken();
    const client = new MultiplayerClient(
      token,
      (msg) => {
        if (msg.type === 'room_joined') {
          modeRef.current = 'online';
          localIdRef.current = msg.playerId;
          setLocalPlayerId(msg.playerId);
          client.setRoomCode(msg.code);
          setSnapshot(msg.snapshot);
          setRoomModal(null);
          setRoomError(null);
          engineRef.current?.syncSnapshot(msg.snapshot, msg.playerId, []);
          applyPhase(msg.snapshot.phase === 'lobby' ? 'lobby' : msg.snapshot.phase);
        } else if (msg.type === 'snapshot') {
          setSnapshot(msg.snapshot);
          engineRef.current?.syncSnapshot(msg.snapshot, localIdRef.current, msg.events);
          const localP = msg.snapshot.players.find((p) => p.id === localIdRef.current);
          if (localP && msg.snapshot.phase === 'playing') {
            micRef.current?.syncTeammates(localIdRef.current, msg.snapshot.players, localP.x, localP.z);
          }
          if (msg.events.length > 0) handleEventsRef.current(msg.events);
          if (msg.snapshot.phase === 'playing' && phaseRef.current === 'lobby') {
            applyPhase('playing');
          } else if (
            (msg.snapshot.phase === 'victory' || msg.snapshot.phase === 'defeat') &&
            phaseRef.current === 'playing'
          ) {
            applyPhase(msg.snapshot.phase);
          } else if (msg.snapshot.phase === 'playing' && (phaseRef.current === 'victory' || phaseRef.current === 'defeat')) {
            applyPhase('playing');
          }
        } else if (msg.type === 'rtc_signal') {
          void micRef.current?.handleSignal(msg.fromId, msg.signal);
        } else if (msg.type === 'error') {
          const translated = t(settings.language, msg.code) !== msg.code ? t(settings.language, msg.code) : msg.message;
          setRoomError(translated);
          showToast(translated);
        }
      },
      (status, error) => {
        setConnStatus(status);
        if (status === 'error' && error) {
          setRoomError(error);
        }
      },
    );
    netRef.current = client;
    return client;
  }, [applyPhase, settings.language, showToast]);

  const handleCreateRoom = async (name: string, visibility: RoomVisibility) => {
    setRoomError(null);
    setPlayerName(name);
    try {
      localStorage.setItem(NAME_KEY, name);
    } catch {
      // ignore
    }
    const client = ensureNetClient();
    try {
      await client.connect();
      client.send({ type: 'create_room', name, visibility, token: getOrCreateToken() });
    } catch {
      setRoomError(t(settings.language, 'net_error'));
    }
  };

  const handleJoinRoom = async (name: string, code: string) => {
    setRoomError(null);
    setPlayerName(name);
    try {
      localStorage.setItem(NAME_KEY, name);
    } catch {
      // ignore
    }
    const client = ensureNetClient();
    try {
      await client.connect();
      client.send({ type: 'join_room', code, name, token: getOrCreateToken() });
    } catch {
      setRoomError(t(settings.language, 'net_error'));
    }
  };

  const handleQuickMatch = async (name: string) => {
    setRoomError(null);
    setPlayerName(name);
    try {
      localStorage.setItem(NAME_KEY, name);
    } catch {
      // ignore
    }
    const client = ensureNetClient();
    try {
      await client.connect();
      client.send({ type: 'quick_match', name, token: getOrCreateToken() });
    } catch {
      setRoomError(t(settings.language, 'net_error'));
    }
  };

  const handleRestartMatch = () => {
    if (modeRef.current === 'solo' && soloHostRef.current) {
      const next = soloHostRef.current.restart(playerName);
      setSnapshot({ ...next });
      engineRef.current?.syncSnapshot(next, 'local_p1', []);
      applyPhase('playing');
    } else {
      netRef.current?.send({ type: 'restart_match' });
    }
  };

  const handleLeaveToTitle = () => {
    micRef.current?.stopCapture();
    micRef.current?.clearPeers();
    netRef.current?.disconnect();
    soloHostRef.current = null;
    setSnapshot(null);
    applyPhase('title');
  };

  const handleKeypadSubmit = (code: string) => {
    if (modeRef.current === 'solo' && soloHostRef.current) {
      const evs = soloHostRef.current.submitKeypad(code);
      setSnapshot({ ...soloHostRef.current.snapshot });
      engineRef.current?.syncSnapshot(soloHostRef.current.snapshot, 'local_p1', evs);
      handleEventsRef.current(evs);
    } else {
      netRef.current?.send({ type: 'submit_keypad', code });
    }
  };

  const me = snapshot?.players.find((p) => p.id === localPlayerId);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#070a0d]">
      {/* Isolated WebGL Canvas Mount */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas"
        className="absolute inset-0 w-full h-full"
      />

      {/* Title Screen */}
      {phase === 'title' && (
        <TitleOverlay
          language={settings.language}
          muted={settings.muted}
          onToggleLanguage={() =>
            setSettings((s) => ({ ...s, language: s.language === 'en' ? 'ar' : 'en' }))
          }
          onToggleMute={() => setSettings((s) => ({ ...s, muted: !s.muted }))}
          onPlaySolo={startSoloMatch}
          onOpenCreate={() => {
            setRoomError(null);
            setRoomModal('create');
          }}
          onOpenJoin={() => {
            setRoomError(null);
            setRoomModal('join');
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenHowToPlay={() => setInfoModal('how_to_play')}
          onOpenCredits={() => setInfoModal('credits')}
        />
      )}

      {/* Create / Join Room Modal */}
      {roomModal && phase === 'title' && (
        <RoomEntryModal
          mode={roomModal}
          language={settings.language}
          defaultName={playerName}
          initialCode={inviteCode}
          errorMsg={roomError}
          connecting={connStatus === 'connecting'}
          onClose={() => setRoomModal(null)}
          onCreate={(name, vis) => void handleCreateRoom(name, vis)}
          onJoin={(name, code) => void handleJoinRoom(name, code)}
          onQuickMatch={(name) => void handleQuickMatch(name)}
        />
      )}

      {/* Multiplayer Lobby */}
      {phase === 'lobby' && snapshot && (
        <LobbyScreen
          language={settings.language}
          snapshot={snapshot}
          localPlayerId={localPlayerId}
          onToggleReady={() => netRef.current?.send({ type: 'set_ready', ready: !me?.ready })}
          onToggleVisibility={() =>
            netRef.current?.send({
              type: 'set_visibility',
              visibility: snapshot.visibility === 'public' ? 'private' : 'public',
            })
          }
          onStartMatch={() => {
            engineRef.current?.unlockAudio();
            netRef.current?.send({ type: 'start_match' });
          }}
          onLeave={handleLeaveToTitle}
        />
      )}

      {/* Active Gameplay HUD & Mobile Controls */}
      {(phase === 'playing' || phase === 'paused') && snapshot && (
        <>
          <GameHUD
            language={settings.language}
            hud={hud}
            snapshot={snapshot}
            localPlayerId={localPlayerId}
            muted={settings.muted}
            toast={toast}
            connectionStatus={connStatus}
            onToggleMute={() => setSettings((s) => ({ ...s, muted: !s.muted }))}
            onToggleMic={() => void micRef.current?.toggle()}
            onOpenBackpack={() => {
              if (document.pointerLockElement) document.exitPointerLock?.();
              setBackpackOpen(true);
            }}
            onPause={() => applyPhase(phase === 'paused' ? 'playing' : 'paused')}
            onUseBattery={() => {
              if (modeRef.current === 'solo' && soloHostRef.current) {
                const evs = soloHostRef.current.useBattery();
                setSnapshot({ ...soloHostRef.current.snapshot });
                engineRef.current?.syncSnapshot(soloHostRef.current.snapshot, 'local_p1', evs);
              } else {
                netRef.current?.send({ type: 'use_battery' });
              }
            }}
            onUseMedkit={() => {
              if (modeRef.current === 'solo' && soloHostRef.current) {
                const evs = soloHostRef.current.useMedkit();
                setSnapshot({ ...soloHostRef.current.snapshot });
                engineRef.current?.syncSnapshot(soloHostRef.current.snapshot, 'local_p1', evs);
              } else {
                netRef.current?.send({ type: 'use_medkit' });
              }
            }}
            onInteractClick={() => engineRef.current?.triggerInteract()}
          />
          {phase === 'playing' && !keypadOpen && !backpackOpen && (
            <MobileControls
              language={settings.language}
              visible={true}
              micActive={hud.micActive}
              onMove={(x, y) => engineRef.current?.setVirtualMove(x, y)}
              onLook={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
              onSprint={(active) => engineRef.current?.setVirtualSprint(active)}
              onCrouch={() => engineRef.current?.toggleCrouch()}
              onFlashlight={() => engineRef.current?.toggleFlashlight()}
              onToggleMic={() => void micRef.current?.toggle()}
              onOpenBackpack={() => setBackpackOpen(true)}
              onInteract={() => engineRef.current?.triggerInteract()}
              onPing={() => engineRef.current?.triggerPing()}
            />
          )}
        </>
      )}

      {/* Field Backpack Modal */}
      {backpackOpen && phase === 'playing' && snapshot && (
        <BackpackModal
          language={settings.language}
          hud={hud}
          snapshot={snapshot}
          onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
          onToggleMic={() => void micRef.current?.toggle()}
          onUseBattery={() => {
            if (modeRef.current === 'solo' && soloHostRef.current) {
              const evs = soloHostRef.current.useBattery();
              setSnapshot({ ...soloHostRef.current.snapshot });
              engineRef.current?.syncSnapshot(soloHostRef.current.snapshot, 'local_p1', evs);
            } else {
              netRef.current?.send({ type: 'use_battery' });
            }
          }}
          onUseMedkit={() => {
            if (modeRef.current === 'solo' && soloHostRef.current) {
              const evs = soloHostRef.current.useMedkit();
              setSnapshot({ ...soloHostRef.current.snapshot });
              engineRef.current?.syncSnapshot(soloHostRef.current.snapshot, 'local_p1', evs);
            } else {
              netRef.current?.send({ type: 'use_medkit' });
            }
          }}
          onClose={() => setBackpackOpen(false)}
        />
      )}

      {/* Reconnecting Overlay */}
      {connStatus === 'reconnecting' && modeRef.current === 'online' && phase === 'playing' && (
        <div className="fixed inset-x-0 top-4 z-40 flex justify-center pointer-events-none">
          <div className="ns-panel px-4 py-2 rounded text-xs text-[#d69e48]">
            {t(settings.language, 'reconnecting')}
          </div>
        </div>
      )}

      {/* Exit Keypad Puzzle */}
      {keypadOpen && snapshot && (
        <KeypadModal
          language={settings.language}
          discoveredCode={snapshot.inventory.exitCodeDiscovered ? snapshot.inventory.exitCode : null}
          onSubmit={handleKeypadSubmit}
          onClose={() => setKeypadOpen(false)}
        />
      )}

      {/* Pause Modal */}
      {phase === 'paused' && !settingsOpen && (
        <PauseModal
          language={settings.language}
          onResume={() => applyPhase('playing')}
          onOpenSettings={() => setSettingsOpen(true)}
          onRestart={handleRestartMatch}
          onTitle={handleLeaveToTitle}
        />
      )}

      {/* Results Modal (Victory / Defeat) */}
      {(phase === 'victory' || phase === 'defeat') && snapshot?.stats && (
        <ResultsModal
          language={settings.language}
          stats={snapshot.stats}
          canRestart={modeRef.current === 'solo' || Boolean(me?.isHost)}
          onRestart={handleRestartMatch}
          onTitle={handleLeaveToTitle}
        />
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          language={settings.language}
          settings={settings}
          onChange={setSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* How To Play / Credits */}
      {infoModal && (
        <InfoModal
          language={settings.language}
          kind={infoModal}
          onClose={() => setInfoModal(null)}
        />
      )}
    </main>
  );
}
