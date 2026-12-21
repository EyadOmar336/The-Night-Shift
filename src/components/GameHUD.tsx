import { Volume2, VolumeX, Pause, Wifi, CheckSquare, Square, Radio, BatteryCharging, HeartPulse, Mic, MicOff, Backpack, KeyRound } from 'lucide-react';
import { HudTelemetry } from '../game/HorrorEngine';
import { t } from '../shared/i18n';
import { countExitKeys } from '../shared/missionLogic';
import { Language, MatchSnapshot, TEAMMATE_COLORS } from '../shared/types';

interface GameHUDProps {
  language: Language;
  hud: HudTelemetry;
  snapshot: MatchSnapshot;
  localPlayerId: string;
  muted: boolean;
  toast: string | null;
  connectionStatus: string;
  onToggleMute: () => void;
  onToggleMic: () => void;
  onOpenBackpack: () => void;
  onPause: () => void;
  onUseBattery: () => void;
  onUseMedkit: () => void;
  onInteractClick: () => void;
}

function formatClock(elapsedSeconds: number): string {
  const totalMin = 137 + Math.floor(elapsedSeconds / 60); // starts at 02:17 AM
  const hh = Math.floor((totalMin / 60) % 24);
  const mm = totalMin % 60;
  const ss = Math.floor(elapsedSeconds % 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function GameHUD({
  language,
  hud,
  snapshot,
  localPlayerId,
  muted,
  toast,
  connectionStatus,
  onToggleMute,
  onToggleMic,
  onOpenBackpack,
  onPause,
  onUseBattery,
  onUseMedkit,
  onInteractClick,
}: GameHUDProps) {
  const obj = snapshot.objectives;
  const inv = snapshot.inventory;
  const exitKeysCount = countExitKeys(inv);
  const backpackCount =
    exitKeysCount +
    (hud.hasFlashlight ? 1 : 0) +
    (hud.hasMicrophone ? 1 : 0) +
    (inv.hasAccessCard ? 1 : 0) +
    (inv.hasGeneratorKey ? 1 : 0) +
    (inv.exitCodeDiscovered ? 1 : 0) +
    inv.batteriesCollected +
    inv.medkitsAvailable;

  const objectiveList: Array<{ done: boolean; label: string }> = [
    { done: exitKeysCount >= 3, label: `${t(language, 'obj_exit_keys')} (${exitKeysCount}/3)` },
    { done: obj.foundAccessCard, label: t(language, 'obj_access_card') },
    { done: obj.foundGeneratorKey, label: t(language, 'obj_gen_key') },
    { done: obj.powerRestored, label: t(language, 'obj_power') },
    { done: obj.switchAActivated, label: t(language, 'obj_switch_a') },
    { done: obj.switchBActivated, label: t(language, 'obj_switch_b') },
    { done: obj.exitCodeFound, label: t(language, 'obj_exit_code') },
    { done: obj.exitUnlocked, label: t(language, 'obj_escape') },
  ];

  const zoneKey = `room_${hud.zone}`;
  const zoneLabel = hud.zone === 'corridor' ? (language === 'ar' ? 'الممر الرئيسي' : 'Main Corridor') : t(language, zoneKey);

  const threatLabel = hud.isChasing
    ? t(language, 'monster_status_chase')
    : hud.monsterState === 'DETECTION' || hud.monsterState === 'INVESTIGATION'
      ? t(language, 'monster_status_alert')
      : t(language, 'monster_status_patrol');

  const threatColor = hud.isChasing
    ? 'text-[#ff5952]'
    : hud.monsterState === 'DETECTION' || hud.monsterState === 'INVESTIGATION'
      ? 'text-[#d69e48]'
      : 'text-[#8b96a0]';

  const healthPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const micPct = Math.round(Math.max(0, Math.min(1, hud.micLevel)) * 100);
  const micStatusLabel = !hud.micActive
    ? t(language, 'mic_off')
    : hud.micLevel >= 0.35
      ? t(language, 'mic_loud')
      : hud.micLevel >= 0.04
        ? t(language, 'mic_whisper')
        : t(language, 'mic_listening');
  const micBarColor = hud.micLevel >= 0.35 ? '#c23b3b' : hud.micLevel >= 0.04 ? '#d69e48' : '#4ab578';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
      {/* Atmospheric vignette & conditional states */}
      <div className="fixed inset-0 ns-vignette-horror pointer-events-none" />
      {hud.isChasing && <div className="fixed inset-0 ns-chase-vignette pointer-events-none" />}
      {hud.damageFlash > 0.02 && (
        <div
          className="fixed inset-0 ns-damage-flash pointer-events-none"
          style={{ opacity: Math.min(1, hud.damageFlash) }}
        />
      )}
      {hud.hiding && <div className="fixed inset-0 ns-locker-slats pointer-events-none" />}

      {/* World-projected teammate & ping labels */}
      {hud.tags.map((tag) => (
        <div
          key={tag.id}
          className="fixed pointer-events-none -translate-x-1/2 -translate-y-full text-center"
          style={{ left: `${tag.x}px`, top: `${tag.y}px` }}
        >
          {tag.kind === 'ping' ? (
            <div className="flex flex-col items-center">
              <Radio className="w-4 h-4" style={{ color: tag.color }} />
              <span className="text-[10px] font-mono-tech ns-text-shadow" style={{ color: tag.color }}>
                {tag.name}
              </span>
            </div>
          ) : (
            <span
              className="text-[11px] font-medium ns-text-shadow whitespace-nowrap"
              style={{ color: tag.downed ? '#ff5952' : tag.color }}
            >
              {tag.name}
              {tag.downed ? ` (${t(language, 'downed')})` : ''}
            </span>
          )}
        </div>
      ))}

      {/* Subtle center crosshair */}
      <div
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        style={{ opacity: hud.prompt ? 0.95 : 0.45 }}
      >
        <div className={`w-1.5 h-1.5 rounded-full ${hud.prompt ? 'bg-[#d69e48]' : 'bg-[#e6e9ec]'}`} />
      </div>

      {/* Center-bottom world interaction prompt */}
      {hud.prompt && (
        <div className="fixed left-1/2 bottom-[22%] md:bottom-[20%] -translate-x-1/2 pointer-events-auto">
          <button
            type="button"
            onClick={onInteractClick}
            className="flex flex-col items-center gap-0.5 px-4 py-2 rounded bg-black/75 border border-white/20 text-center cursor-pointer"
          >
            <div className="flex items-center gap-2 text-sm text-[#edf0f2] font-medium whitespace-nowrap">
              <span className="font-mono-tech text-xs px-1.5 py-0.5 bg-[#d69e48] text-[#0a0c0e] rounded-sm font-semibold">
                E
              </span>
              <span>
                {t(language, hud.prompt.labelKey)}
                {hud.prompt.subKey ? ` · ${t(language, hud.prompt.subKey)}` : ''}
              </span>
            </div>
            {hud.prompt.lockedReasonKey && (
              <span className="text-[11px] text-[#e06060]">{t(language, hud.prompt.lockedReasonKey)}</span>
            )}
          </button>
        </div>
      )}

      {/* Toast feedback */}
      {toast && (
        <div className="fixed left-1/2 top-16 -translate-x-1/2 px-4 py-2 rounded bg-black/82 border border-[#d69e48]/40 text-xs text-[#edf0f2] ns-text-shadow max-w-[90vw] text-center">
          {toast}
        </div>
      )}

      {/* Top-Left Cluster: Zone, Clock & Objectives */}
      <div className="fixed top-4 start-4 max-w-[240px] md:max-w-[280px] space-y-2.5">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 ns-text-shadow">
          <span className="font-display text-xl font-bold tracking-wide text-[#edf0f2]">{zoneLabel}</span>
          <span className="font-mono-tech text-[11px] text-[#9aa4ad]">{formatClock(hud.elapsedSeconds)}</span>
          <span className="font-mono-tech text-[10px] text-[#7a8792]">
            {t(language, 'sector_seed')} #{hud.layoutSeed}
          </span>
        </div>

        <div className="space-y-1 text-[11px] md:text-xs ns-text-shadow">
          {objectiveList.slice(0, 4).map((o, i) => (
            <div
              key={i}
              className={`flex items-center gap-1.5 ${o.done ? 'text-[#6c7a82] line-through' : 'text-[#dce2e6]'}`}
            >
              {o.done ? (
                <CheckSquare className="w-3.5 h-3.5 text-[#4ab578] shrink-0" />
              ) : (
                <Square className="w-3.5 h-3.5 text-[#d69e48] shrink-0" />
              )}
              <span className="truncate">{o.label}</span>
            </div>
          ))}
          {objectiveList.slice(4).map((o, i) => (
            <div
              key={`b-${i}`}
              className={`hidden md:flex items-center gap-1.5 ${o.done ? 'text-[#6c7a82] line-through' : 'text-[#dce2e6]'}`}
            >
              {o.done ? (
                <CheckSquare className="w-3.5 h-3.5 text-[#4ab578] shrink-0" />
              ) : (
                <Square className="w-3.5 h-3.5 text-[#d69e48] shrink-0" />
              )}
              <span className="truncate">{o.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Top-Right Cluster: Utility Controls, Threat & Teammates */}
      <div className="fixed top-4 end-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <span className={`font-mono-tech text-[11px] font-semibold tracking-wider me-2 ns-text-shadow ${threatColor}`}>
            {threatLabel}
          </span>
          {snapshot.mode === 'online' && (
            <span className="text-[11px] font-mono-tech text-[#8b96a0] flex items-center gap-1 me-1 ns-text-shadow">
              <Wifi className={`w-3.5 h-3.5 ${connectionStatus === 'connected' ? 'text-[#4ab578]' : 'text-[#d69e48]'}`} />
              <span className="hidden sm:inline">{snapshot.roomCode}</span>
            </span>
          )}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-8 h-8 rounded bg-black/65 border border-white/15 flex items-center justify-center cursor-pointer hover:border-[#d69e48]/60"
            aria-label={muted ? t(language, 'sound_off') : t(language, 'sound_on')}
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#c23b3b]" /> : <Volume2 className="w-4 h-4 text-[#e6e9ec]" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-8 h-8 rounded bg-black/65 border border-white/15 flex items-center justify-center cursor-pointer hover:border-[#d69e48]/60"
            aria-label={t(language, 'pause_btn')}
          >
            <Pause className="w-4 h-4 text-[#e6e9ec]" />
          </button>
        </div>

        {/* Teammate list (online multiplayer) */}
        {snapshot.players.length > 1 && (
          <div className="space-y-1 text-[11px] ns-text-shadow text-end">
            {snapshot.players
              .filter((p) => p.id !== localPlayerId)
              .map((p) => (
                <div key={p.id} className="flex items-center justify-end gap-2">
                  <span className="text-[#c7cfd6]">{p.name}</span>
                  <span className={p.escaped ? 'text-[#4ab578]' : p.downed ? 'text-[#ff5952]' : 'text-[#8b96a0]'}>
                    {p.escaped ? t(language, 'escaped') : p.downed ? t(language, 'downed') : `${Math.round(p.health)}%`}
                  </span>
                  <span
                    className="w-2 h-2 rounded-sm"
                    style={{ backgroundColor: TEAMMATE_COLORS[p.colorIndex % TEAMMATE_COLORS.length].hex }}
                  />
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Bottom-Left Cluster: Vitals & Inventory */}
      <div className="hidden md:flex fixed bottom-5 start-5 flex-col gap-2.5 w-60">
        {/* Vitality, Stamina, Battery meters */}
        <div className="space-y-1.5 bg-black/60 border border-white/10 rounded p-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#9aa4ad]">{t(language, 'health')}</span>
            <span className="font-mono-tech text-[#edf0f2] tabular-nums">{hud.health}</span>
          </div>
          <div className="h-1.5 bg-white/10 rounded-sm overflow-hidden">
            <div
              className="h-full transition-transform duration-150 origin-left"
              style={{
                width: `${healthPct}%`,
                backgroundColor: healthPct <= 40 ? '#c23b3b' : '#d69e48',
              }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] pt-1">
            <span className="text-[#9aa4ad]">{t(language, 'stamina')}</span>
            <span className="font-mono-tech text-[#edf0f2] tabular-nums">{hud.stamina}</span>
          </div>
          <div className="h-1 bg-white/10 rounded-sm overflow-hidden">
            <div className="h-full bg-[#8fb1c9]" style={{ width: `${hud.stamina}%` }} />
          </div>

          <div className="flex items-center justify-between text-[11px] pt-1">
            <span className="text-[#9aa4ad]">
              {t(language, 'battery')} {hud.hasFlashlight ? (hud.flashlightOn ? '· ON' : '· OFF') : ''}
            </span>
            <span className="font-mono-tech text-[#edf0f2] tabular-nums">
              {hud.hasFlashlight ? `${hud.battery}%` : '—'}
            </span>
          </div>
          <div className="h-1 bg-white/10 rounded-sm overflow-hidden">
            <div
              className="h-full"
              style={{
                width: `${hud.hasFlashlight ? hud.battery : 0}%`,
                backgroundColor: hud.battery < 20 ? '#c23b3b' : '#4ab578',
              }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] pt-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMic();
              }}
              className="flex items-center gap-1.5 text-[#dce2e6] hover:text-[#d69e48] cursor-pointer"
            >
              {hud.micActive ? (
                <Mic className="w-3.5 h-3.5" style={{ color: micBarColor }} />
              ) : (
                <MicOff className="w-3.5 h-3.5 text-[#8b96a0]" />
              )}
              <span>{t(language, 'mic_label')}</span>
            </button>
            <span
              className="font-mono-tech text-[10px]"
              style={{ color: hud.micActive ? micBarColor : '#8b96a0' }}
            >
              {micStatusLabel}
            </span>
          </div>
          <div className="h-1 bg-white/10 rounded-sm overflow-hidden">
            <div
              className="h-full transition-all duration-75"
              style={{
                width: `${hud.micActive ? Math.max(4, micPct) : 0}%`,
                backgroundColor: micBarColor,
              }}
            />
          </div>
        </div>

        {/* Inventory strip */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            data-testid="backpack-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenBackpack();
            }}
            className="px-2.5 py-1 rounded bg-[#d69e48]/22 border border-[#d69e48]/55 text-[#f7e5c3] flex items-center gap-1.5 cursor-pointer hover:bg-[#d69e48]/35"
          >
            <Backpack className="w-3.5 h-3.5 text-[#d69e48]" />
            <span>{t(language, 'backpack_btn')}</span>
            <span className="font-mono-tech text-[10px] px-1 rounded bg-black/45 text-[#d69e48] tabular-nums">
              {backpackCount}
            </span>
          </button>
          <span
            className={`px-2 py-1 rounded border flex items-center gap-1 font-mono-tech ${
              exitKeysCount >= 3
                ? 'bg-[#4ab578]/20 border-[#4ab578]/50 text-[#c9f0d8]'
                : 'bg-black/65 border-white/15 text-[#dce2e6]'
            }`}
          >
            <KeyRound className="w-3 h-3 text-[#f0b13a]" />
            <span className="tabular-nums">{exitKeysCount}/3</span>
          </span>
          {hud.hasMicrophone && (
            <span className="px-2 py-1 rounded bg-[#d69e48]/20 border border-[#d69e48]/45 text-[#f7e5c3]">
              {t(language, 'item_microphone')}
            </span>
          )}
          {inv.hasAccessCard && (
            <span className="px-2 py-1 rounded bg-[#4da3a6]/25 border border-[#4da3a6]/50 text-[#d8f3f4]">
              {t(language, 'item_access_card')}
            </span>
          )}
          {inv.hasGeneratorKey && (
            <span className="px-2 py-1 rounded bg-[#d69e48]/25 border border-[#d69e48]/50 text-[#f7e5c3]">
              {t(language, 'item_generator_key')}
            </span>
          )}
          {inv.exitCodeDiscovered && (
            <span className="px-2 py-1 rounded bg-black/75 border border-[#d69e48]/60 font-mono-tech text-[#d69e48]">
              {inv.exitCode}
            </span>
          )}
          {inv.batteriesCollected > 0 && (
            <button
              type="button"
              tabIndex={-1}
              onClick={onUseBattery}
              className="px-2 py-1 rounded bg-[#3b8f5e]/25 border border-[#4ab578]/50 text-[#c9f0d8] flex items-center gap-1 cursor-pointer"
            >
              <BatteryCharging className="w-3 h-3" />
              <span className="tabular-nums">{inv.batteriesCollected} [R]</span>
            </button>
          )}
          {inv.medkitsAvailable > 0 && (
            <button
              type="button"
              tabIndex={-1}
              onClick={onUseMedkit}
              className="px-2 py-1 rounded bg-[#c23b3b]/25 border border-[#c23b3b]/50 text-[#f7cfcf] flex items-center gap-1 cursor-pointer"
            >
              <HeartPulse className="w-3 h-3" />
              <span className="tabular-nums">{inv.medkitsAvailable} [H]</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile vital bar strip */}
      <div className="flex md:hidden fixed top-16 start-4 items-center gap-2.5 text-[11px] font-mono-tech ns-text-shadow">
        <span className={healthPct <= 40 ? 'text-[#ff5952]' : 'text-[#edf0f2]'}>HP {hud.health}</span>
        <span className="text-[#8fb1c9]">ST {hud.stamina}</span>
        <span className="text-[#f0b13a]">K {exitKeysCount}/3</span>
        {hud.hasFlashlight && <span className="text-[#4ab578]">BAT {hud.battery}%</span>}
        {hud.micActive && <span style={{ color: micBarColor }}>MIC {micPct}%</span>}
        {inv.exitCodeDiscovered && <span className="text-[#d69e48]">{inv.exitCode}</span>}
      </div>

      {/* Stance indicator */}
      {(hud.crouching || hud.hiding) && (
        <div className="fixed bottom-5 end-5 text-xs font-mono-tech text-[#d69e48] ns-text-shadow hidden md:block">
          {hud.hiding ? t(language, 'hiding') : t(language, 'crouch_btn')}
        </div>
      )}
    </div>
  );
}
