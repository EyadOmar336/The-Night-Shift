import { useEffect, useState } from 'react';
import { Copy, Check, Link2, RefreshCw, Play, LogOut, Shield } from 'lucide-react';
import { t } from '../shared/i18n';
import {
  Language,
  MatchSnapshot,
  PublicRoomSummary,
  RoomVisibility,
  TEAMMATE_COLORS,
} from '../shared/types';

interface RoomEntryModalProps {
  mode: 'create' | 'join';
  language: Language;
  defaultName: string;
  initialCode?: string;
  errorMsg: string | null;
  connecting: boolean;
  onClose: () => void;
  onCreate: (name: string, visibility: RoomVisibility) => void;
  onJoin: (name: string, code: string) => void;
  onQuickMatch: (name: string) => void;
}

export function RoomEntryModal({
  mode,
  language,
  defaultName,
  initialCode = '',
  errorMsg,
  connecting,
  onClose,
  onCreate,
  onJoin,
  onQuickMatch,
}: RoomEntryModalProps) {
  const [name, setName] = useState(defaultName);
  const [code, setCode] = useState(initialCode);
  const [visibility, setVisibility] = useState<RoomVisibility>('private');
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  const fetchRooms = async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = (await res.json()) as { rooms: PublicRoomSummary[] };
        setPublicRooms(data.rooms || []);
      }
    } catch {
      // ignore fetch error when offline
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (mode === 'join') {
      void fetchRooms();
    }
  }, [mode]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/75">
      <div className="ns-panel w-full max-w-md rounded-md p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display text-2xl font-bold tracking-wide text-[#edf0f2]">
            {mode === 'create' ? t(language, 'create_room') : t(language, 'join_room')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-[#8b96a0] hover:text-[#edf0f2] px-2 py-1 cursor-pointer"
          >
            {t(language, 'close')}
          </button>
        </div>

        <label className="block mb-4">
          <span className="block text-xs text-[#9aa4ad] mb-1.5">{t(language, 'player_name')}</span>
          <input
            type="text"
            value={name}
            maxLength={18}
            onChange={(e) => setName(e.target.value)}
            placeholder="Researcher"
            className="w-full h-10 px-3 rounded bg-[#0a0d10] border border-white/15 text-sm text-[#edf0f2]"
          />
        </label>

        {mode === 'create' ? (
          <>
            <div className="mb-5">
              <span className="block text-xs text-[#9aa4ad] mb-1.5">{t(language, 'visibility')}</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setVisibility('private')}
                  className={`h-10 rounded text-xs font-medium cursor-pointer border ${
                    visibility === 'private'
                      ? 'bg-[#d69e48]/20 border-[#d69e48] text-[#edf0f2]'
                      : 'bg-[#0a0d10] border-white/15 text-[#9aa4ad]'
                  }`}
                >
                  {t(language, 'private_room')}
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('public')}
                  className={`h-10 rounded text-xs font-medium cursor-pointer border ${
                    visibility === 'public'
                      ? 'bg-[#4da3a6]/20 border-[#4da3a6] text-[#edf0f2]'
                      : 'bg-[#0a0d10] border-white/15 text-[#9aa4ad]'
                  }`}
                >
                  {t(language, 'public_room')}
                </button>
              </div>
            </div>

            {errorMsg && <p className="text-xs text-[#e06060] mb-3">{errorMsg}</p>}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={connecting}
                onClick={() => onCreate(name.trim() || 'Researcher', visibility)}
                className="ns-btn-primary flex-1 h-11 rounded text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {connecting ? t(language, 'reconnecting') : t(language, 'create_room')}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="ns-btn-secondary px-4 h-11 rounded text-sm cursor-pointer"
              >
                {t(language, 'cancel')}
              </button>
            </div>
          </>
        ) : (
          <>
            <label className="block mb-4">
              <span className="block text-xs text-[#9aa4ad] mb-1.5">{t(language, 'room_code')}</span>
              <input
                type="text"
                value={code}
                maxLength={6}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="ABC123"
                className="w-full h-11 px-3 rounded bg-[#0a0d10] border border-white/15 font-mono-tech text-lg tracking-[0.25em] uppercase text-[#edf0f2]"
              />
            </label>

            {errorMsg && <p className="text-xs text-[#e06060] mb-3">{errorMsg}</p>}

            <div className="flex gap-2 mb-5">
              <button
                type="button"
                disabled={connecting || code.trim().length < 4}
                onClick={() => onJoin(name.trim() || 'Researcher', code.trim().toUpperCase())}
                className="ns-btn-primary flex-1 h-11 rounded text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {connecting ? t(language, 'reconnecting') : t(language, 'join_room')}
              </button>
              <button
                type="button"
                disabled={connecting}
                onClick={() => onQuickMatch(name.trim() || 'Researcher')}
                className="ns-btn-secondary px-4 h-11 rounded text-xs font-medium whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {t(language, 'quick_match')}
              </button>
            </div>

            <div className="border-t border-white/10 pt-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-[#9aa4ad]">{t(language, 'public_rooms')}</span>
                <button
                  type="button"
                  onClick={() => void fetchRooms()}
                  className="text-xs text-[#9aa4ad] hover:text-[#edf0f2] flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingRooms ? 'animate-spin' : ''}`} />
                </button>
              </div>
              {publicRooms.length === 0 ? (
                <p className="text-xs text-[#737e88] py-2">{t(language, 'no_public_rooms')}</p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {publicRooms.map((r) => (
                    <div
                      key={r.code}
                      className="flex items-center justify-between px-3 py-2 rounded bg-[#0a0d10] border border-white/10"
                    >
                      <div className="text-xs">
                        <span className="font-mono-tech text-[#d69e48] mr-2">{r.code}</span>
                        <span className="text-[#c7cfd6]">{r.hostName}</span>
                        <span className="text-[#737e88] ml-2 tabular-nums">
                          {r.playerCount}/{r.maxPlayers}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJoin(name.trim() || 'Researcher', r.code)}
                        className="text-xs font-medium text-[#4da3a6] hover:text-[#7ad1d4] cursor-pointer"
                      >
                        {t(language, 'join_room')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface LobbyScreenProps {
  language: Language;
  snapshot: MatchSnapshot;
  localPlayerId: string;
  onToggleReady: () => void;
  onToggleVisibility: () => void;
  onStartMatch: () => void;
  onLeave: () => void;
}

export function LobbyScreen({
  language,
  snapshot,
  localPlayerId,
  onToggleReady,
  onToggleVisibility,
  onStartMatch,
  onLeave,
}: LobbyScreenProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const me = snapshot.players.find((p) => p.id === localPlayerId);
  const isHost = Boolean(me?.isHost);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(snapshot.roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const copyInvite = async () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${snapshot.roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/70">
      <div className="ns-panel w-full max-w-xl rounded-md p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4 mb-5">
          <div>
            <div className="text-xs text-[#9aa4ad] mb-1">{t(language, 'room_code')}</div>
            <div className="font-mono-tech text-3xl font-semibold tracking-[0.25em] text-[#d69e48]">
              {snapshot.roomCode}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void copyCode()}
              className="ns-btn-secondary h-9 px-3 rounded text-xs flex items-center gap-1.5 cursor-pointer"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-[#4ab578]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? t(language, 'copied') : t(language, 'copy_code')}</span>
            </button>
            <button
              type="button"
              onClick={() => void copyInvite()}
              className="ns-btn-secondary h-9 px-3 rounded text-xs flex items-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-[#4ab578]" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{copiedLink ? t(language, 'copied') : t(language, 'share_link')}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[#9aa4ad] mb-3">
          <span>
            {t(language, 'waiting_players')} ({snapshot.players.filter((p) => p.connected).length}/4)
          </span>
          {isHost && (
            <button
              type="button"
              onClick={onToggleVisibility}
              className="flex items-center gap-1.5 text-[#c7cfd6] hover:text-[#d69e48] cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>{snapshot.visibility === 'public' ? t(language, 'public_room') : t(language, 'private_room')}</span>
            </button>
          )}
        </div>

        <div className="space-y-2 mb-6">
          {snapshot.players.map((p) => {
            const accent = TEAMMATE_COLORS[p.colorIndex % TEAMMATE_COLORS.length].hex;
            return (
              <div
                key={p.id}
                className="flex items-center justify-between px-3.5 py-2.5 rounded bg-[#0a0d10] border border-white/10"
              >
                <div className="flex items-center gap-3">
                  <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: accent }} />
                  <span className="text-sm font-medium text-[#edf0f2]">{p.name}</span>
                  {p.isHost && (
                    <span className="text-[11px] font-mono-tech text-[#d69e48]">{t(language, 'host')}</span>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className={p.connected ? 'text-[#9aa4ad]' : 'text-[#c23b3b]'}>
                    {p.connected ? t(language, 'connected') : t(language, 'disconnected')}
                  </span>
                  <span className={p.ready ? 'text-[#4ab578] font-medium' : 'text-[#737e88]'}>
                    {p.ready ? t(language, 'ready') : t(language, 'not_ready')}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isHost ? (
            <button
              type="button"
              data-start="true"
              onClick={onStartMatch}
              className="ns-btn-primary flex-1 h-11 px-5 rounded text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t(language, 'start_match')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleReady}
              className={`${me?.ready ? 'ns-btn-secondary' : 'ns-btn-primary'} flex-1 h-11 px-5 rounded text-sm font-semibold cursor-pointer`}
            >
              {me?.ready ? t(language, 'not_ready') : t(language, 'ready')}
            </button>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="ns-btn-secondary h-11 px-4 rounded text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t(language, 'leave_room')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
