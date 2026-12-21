import {
  Backpack,
  BatteryCharging,
  CreditCard,
  FileText,
  Flashlight,
  HeartPulse,
  KeyRound,
  Mic,
  MicOff,
  X,
} from 'lucide-react';
import { HudTelemetry } from '../game/HorrorEngine';
import { t } from '../shared/i18n';
import { countExitKeys } from '../shared/missionLogic';
import { Language, MatchSnapshot } from '../shared/types';

interface BackpackModalProps {
  language: Language;
  hud: HudTelemetry;
  snapshot: MatchSnapshot;
  onToggleFlashlight: () => void;
  onToggleMic: () => void;
  onUseBattery: () => void;
  onUseMedkit: () => void;
  onClose: () => void;
}

export function BackpackModal({
  language,
  hud,
  snapshot,
  onToggleFlashlight,
  onToggleMic,
  onUseBattery,
  onUseMedkit,
  onClose,
}: BackpackModalProps) {
  const inv = snapshot.inventory;
  const exitKeysCount = countExitKeys(inv);

  const keySlots = [
    {
      id: 'exit_key_1',
      label: t(language, 'item_exit_key_1').replace(/\s*\(I+\)$/, ''),
      numeral: 'I',
      owned: inv.exitKeys.key1,
      accent: '#f0b13a',
      glowBg: 'bg-[#2a2315] border-[#f0b13a]/60',
    },
    {
      id: 'exit_key_2',
      label: t(language, 'item_exit_key_2').replace(/\s*\(I+\)$/, ''),
      numeral: 'II',
      owned: inv.exitKeys.key2,
      accent: '#3eb3d4',
      glowBg: 'bg-[#13242b] border-[#3eb3d4]/60',
    },
    {
      id: 'exit_key_3',
      label: t(language, 'item_exit_key_3').replace(/\s*\(I+\)$/, ''),
      numeral: 'III',
      owned: inv.exitKeys.key3,
      accent: '#e04848',
      glowBg: 'bg-[#2a1617] border-[#e04848]/60',
    },
  ];

  const totalCollected =
    exitKeysCount +
    (hud.hasFlashlight ? 1 : 0) +
    (hud.hasMicrophone ? 1 : 0) +
    (inv.hasAccessCard ? 1 : 0) +
    (inv.hasGeneratorKey ? 1 : 0) +
    (inv.exitCodeDiscovered ? 1 : 0) +
    inv.batteriesCollected +
    inv.medkitsAvailable;

  const micPct = Math.round(Math.max(0, Math.min(1, hud.micLevel)) * 100);
  const micStatus = !hud.micActive
    ? t(language, 'mic_off')
    : hud.micLevel >= 0.35
      ? t(language, 'mic_loud')
      : hud.micLevel >= 0.04
        ? t(language, 'mic_whisper')
        : t(language, 'mic_listening');

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        data-testid="backpack-modal"
        className="ns-panel w-full max-w-3xl rounded-lg border border-[#d69e48]/35 p-5 md:p-6 shadow-2xl space-y-5 max-h-[88vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded bg-[#262015] border border-[#d69e48]/45 flex items-center justify-center">
              <Backpack className="w-5 h-5 text-[#d69e48]" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold tracking-wide text-[#edf0f2]">
                {t(language, 'backpack_title')}
              </h2>
              <p className="text-[11px] font-mono-tech text-[#8b96a0]">
                {t(language, 'backpack_collected')}: <span className="text-[#d69e48]">{totalCollected}</span>
                {' · '}
                {t(language, 'backpack_keys')}: <span className="text-[#edf0f2]">{exitKeysCount}/3</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded bg-[#181e24] border border-white/15 flex items-center justify-center text-[#c7cfd6] hover:border-[#d69e48]/60 hover:text-[#edf0f2] cursor-pointer"
            aria-label={t(language, 'close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Exit Keys Section (3/3 required to open Exit Airlock) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono-tech uppercase tracking-wider text-[#d69e48]">
              {t(language, 'backpack_keys')}
            </span>
            <span className="font-mono-tech text-[#c7cfd6] tabular-nums">{exitKeysCount} / 3</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {keySlots.map((slot) => (
              <div
                key={slot.id}
                className={`rounded border p-3 flex items-center gap-3 ${
                  slot.owned ? slot.glowBg : 'bg-[#13181e] border-white/10'
                }`}
              >
                <div
                  className="w-10 h-10 rounded flex items-center justify-center shrink-0 border"
                  style={{
                    borderColor: slot.owned ? slot.accent : 'rgba(255,255,255,0.1)',
                    backgroundColor: slot.owned ? `${slot.accent}26` : '#0d1116',
                  }}
                >
                  <KeyRound
                    className="w-5 h-5"
                    style={{ color: slot.owned ? slot.accent : '#56626c' }}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="font-mono-tech text-[11px] font-bold shrink-0"
                      style={{ color: slot.owned ? slot.accent : '#626f7a' }}
                    >
                      {slot.numeral}
                    </span>
                    <span className={`text-xs font-medium whitespace-nowrap ${slot.owned ? 'text-[#edf0f2]' : 'text-[#8b96a0]'}`}>
                      {slot.label}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono-tech text-[#6c7a82]">
                    {slot.owned ? t(language, 'backpack_collected') : t(language, 'backpack_missing')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Gear & Evidence Section */}
        <section className="space-y-2.5">
          <span className="font-mono-tech text-xs uppercase tracking-wider text-[#8fb1c9] block">
            {t(language, 'backpack_gear')}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Flashlight */}
            <div
              className={`rounded border p-3 flex items-center justify-between gap-2 ${
                hud.hasFlashlight
                  ? 'bg-[#251f15] border-[#d69e48]/50'
                  : 'bg-[#13181e] border-white/10'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Flashlight
                  className={`w-5 h-5 shrink-0 ${hud.hasFlashlight ? 'text-[#d69e48]' : 'text-[#56626c]'}`}
                />
                <div className="min-w-0">
                  <div className={`text-xs font-medium truncate ${hud.hasFlashlight ? 'text-[#edf0f2]' : 'text-[#8b96a0]'}`}>
                    {t(language, 'item_flashlight')}
                  </div>
                  <div className="text-[10px] font-mono-tech text-[#6c7a82]">
                    {hud.hasFlashlight
                      ? `${hud.battery}% · ${hud.flashlightOn ? 'ON' : 'OFF'}`
                      : t(language, 'backpack_missing')}
                  </div>
                </div>
              </div>
              {hud.hasFlashlight && (
                <button
                  type="button"
                  onClick={onToggleFlashlight}
                  className="px-2.5 py-1 rounded text-[11px] font-mono-tech bg-[#332818] border border-[#d69e48]/50 text-[#f7e5c3] hover:bg-[#46361f] cursor-pointer shrink-0"
                >
                  {t(language, 'backpack_toggle')}
                </button>
              )}
            </div>

            {/* Field Microphone */}
            <div
              className={`rounded border p-3 flex items-center justify-between gap-2 ${
                hud.hasMicrophone
                  ? 'bg-[#14241c] border-[#4ab578]/45'
                  : 'bg-[#13181e] border-white/10'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {hud.micActive ? (
                  <Mic className="w-5 h-5 shrink-0 text-[#4ab578]" />
                ) : (
                  <MicOff
                    className={`w-5 h-5 shrink-0 ${hud.hasMicrophone ? 'text-[#9aa4ad]' : 'text-[#56626c]'}`}
                  />
                )}
                <div className="min-w-0">
                  <div className={`text-xs font-medium truncate ${hud.hasMicrophone ? 'text-[#edf0f2]' : 'text-[#8b96a0]'}`}>
                    {t(language, 'item_microphone')}
                  </div>
                  <div className="text-[10px] font-mono-tech text-[#6c7a82]">
                    {hud.micActive
                      ? `${micStatus} · ${micPct}%`
                      : hud.hasMicrophone
                        ? t(language, 'mic_off')
                        : t(language, 'backpack_missing')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleMic}
                className="px-2.5 py-1 rounded text-[11px] font-mono-tech bg-[#1c232b] border border-white/20 text-[#dce2e6] hover:border-[#4ab578]/60 cursor-pointer shrink-0"
              >
                {t(language, 'backpack_toggle')}
              </button>
            </div>

            {/* Security Access Card */}
            <div
              className={`rounded border p-3 flex items-center gap-2.5 ${
                inv.hasAccessCard
                  ? 'bg-[#132426] border-[#4da3a6]/50'
                  : 'bg-[#13181e] border-white/10'
              }`}
            >
              <CreditCard
                className={`w-5 h-5 shrink-0 ${inv.hasAccessCard ? 'text-[#4da3a6]' : 'text-[#56626c]'}`}
              />
              <div className="min-w-0">
                <div className={`text-xs font-medium truncate ${inv.hasAccessCard ? 'text-[#edf0f2]' : 'text-[#8b96a0]'}`}>
                  {t(language, 'item_access_card')}
                </div>
                <div className="text-[10px] font-mono-tech text-[#6c7a82]">
                  {inv.hasAccessCard ? t(language, 'backpack_collected') : t(language, 'backpack_missing')}
                </div>
              </div>
            </div>

            {/* Generator Key */}
            <div
              className={`rounded border p-3 flex items-center gap-2.5 ${
                inv.hasGeneratorKey
                  ? 'bg-[#262015] border-[#d69e48]/50'
                  : 'bg-[#13181e] border-white/10'
              }`}
            >
              <KeyRound
                className={`w-5 h-5 shrink-0 ${inv.hasGeneratorKey ? 'text-[#d69e48]' : 'text-[#56626c]'}`}
              />
              <div className="min-w-0">
                <div className={`text-xs font-medium truncate ${inv.hasGeneratorKey ? 'text-[#edf0f2]' : 'text-[#8b96a0]'}`}>
                  {t(language, 'item_generator_key')}
                </div>
                <div className="text-[10px] font-mono-tech text-[#6c7a82]">
                  {inv.hasGeneratorKey ? t(language, 'backpack_collected') : t(language, 'backpack_missing')}
                </div>
              </div>
            </div>

            {/* 4-Digit Exit Code Note */}
            <div
              className={`rounded border p-3 flex items-center justify-between gap-2 sm:col-span-2 ${
                inv.exitCodeDiscovered
                  ? 'bg-[#251f15] border-[#d69e48]/50'
                  : 'bg-[#13181e] border-white/10'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText
                  className={`w-5 h-5 shrink-0 ${inv.exitCodeDiscovered ? 'text-[#d69e48]' : 'text-[#56626c]'}`}
                />
                <div className="min-w-0">
                  <div className={`text-xs font-medium truncate ${inv.exitCodeDiscovered ? 'text-[#edf0f2]' : 'text-[#8b96a0]'}`}>
                    {t(language, 'item_exit_code')}
                  </div>
                  <div className="text-[10px] font-mono-tech text-[#6c7a82]">
                    {inv.exitCodeDiscovered ? t(language, 'backpack_collected') : t(language, 'backpack_missing')}
                  </div>
                </div>
              </div>
              <span className="font-mono-tech text-lg tracking-[0.25em] text-[#d69e48]">
                {inv.exitCodeDiscovered ? inv.exitCode : '••••'}
              </span>
            </div>
          </div>
        </section>

        {/* Supplies Section */}
        <section className="space-y-2.5">
          <span className="font-mono-tech text-xs uppercase tracking-wider text-[#4ab578] block">
            {t(language, 'backpack_supplies')}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Batteries */}
            <div className="rounded border bg-white/[0.03] border-white/12 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <BatteryCharging
                  className={`w-5 h-5 ${inv.batteriesCollected > 0 ? 'text-[#4ab578]' : 'text-[#6c7a82]'}`}
                />
                <div>
                  <div className="text-xs font-medium text-[#edf0f2]">
                    {t(language, 'item_battery')}
                  </div>
                  <div className="text-[10px] font-mono-tech text-[#9aa4ad] tabular-nums">
                    ×{inv.batteriesCollected}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={inv.batteriesCollected <= 0}
                onClick={onUseBattery}
                className="px-3 py-1.5 rounded text-[11px] font-mono-tech bg-[#3b8f5e]/25 border border-[#4ab578]/50 text-[#c9f0d8] disabled:opacity-35 disabled:cursor-not-allowed hover:bg-[#3b8f5e]/40 cursor-pointer"
              >
                {t(language, 'backpack_use')} [R]
              </button>
            </div>

            {/* Medkits */}
            <div className="rounded border bg-white/[0.03] border-white/12 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <HeartPulse
                  className={`w-5 h-5 ${inv.medkitsAvailable > 0 ? 'text-[#e05252]' : 'text-[#6c7a82]'}`}
                />
                <div>
                  <div className="text-xs font-medium text-[#edf0f2]">
                    {t(language, 'item_medkit')}
                  </div>
                  <div className="text-[10px] font-mono-tech text-[#9aa4ad] tabular-nums">
                    ×{inv.medkitsAvailable}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={inv.medkitsAvailable <= 0 || hud.health >= hud.maxHealth}
                onClick={onUseMedkit}
                className="px-3 py-1.5 rounded text-[11px] font-mono-tech bg-[#c23b3b]/25 border border-[#c23b3b]/50 text-[#f7cfcf] disabled:opacity-35 disabled:cursor-not-allowed hover:bg-[#c23b3b]/40 cursor-pointer"
              >
                {t(language, 'backpack_use')} [H]
              </button>
            </div>
          </div>
        </section>

        {/* Empty state hint if nothing picked up yet */}
        {totalCollected === 0 && (
          <p className="text-center text-xs text-[#8b96a0] pt-1">
            {t(language, 'backpack_empty')}
          </p>
        )}

        {/* Footer Close */}
        <div className="flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-[#8b96a0] font-mono-tech">
          <span>[B] / [Tab] / [Esc]</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded bg-white/8 border border-white/20 text-[#edf0f2] hover:border-[#d69e48]/60 cursor-pointer"
          >
            {t(language, 'close')}
          </button>
        </div>
      </div>
    </div>
  );
}
