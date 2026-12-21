import { useState } from 'react';
import { t } from '../shared/i18n';
import { GraphicsQuality, Language, MatchStats, SettingsState } from '../shared/types';

export function PauseModal({
  language,
  onResume,
  onOpenSettings,
  onRestart,
  onTitle,
}: {
  language: Language;
  onResume: () => void;
  onOpenSettings: () => void;
  onRestart: () => void;
  onTitle: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/75">
      <div className="ns-panel w-full max-w-xs rounded-md p-6 text-center">
        <h2 className="font-display text-3xl font-bold tracking-wide text-[#edf0f2] mb-6">
          {t(language, 'paused')}
        </h2>
        <div className="flex flex-col gap-2.5">
          <button type="button" onClick={onResume} className="ns-btn-primary h-11 rounded text-sm font-semibold cursor-pointer">
            {t(language, 'resume')}
          </button>
          <button type="button" onClick={onOpenSettings} className="ns-btn-secondary h-10 rounded text-sm cursor-pointer">
            {t(language, 'settings')}
          </button>
          <button type="button" onClick={onRestart} className="ns-btn-secondary h-10 rounded text-sm cursor-pointer">
            {t(language, 'restart')}
          </button>
          <button type="button" onClick={onTitle} className="ns-btn-danger h-10 rounded text-sm cursor-pointer">
            {t(language, 'return_title')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  language,
  settings,
  onChange,
  onClose,
}: {
  language: Language;
  settings: SettingsState;
  onChange: (next: SettingsState) => void;
  onClose: () => void;
}) {
  const update = <K extends keyof SettingsState>(k: K, v: SettingsState[K]) => {
    onChange({ ...settings, [k]: v });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80">
      <div className="ns-panel w-full max-w-md rounded-md p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display text-2xl font-bold tracking-wide text-[#edf0f2]">
            {t(language, 'settings')}
          </h2>
          <button type="button" onClick={onClose} className="text-xs text-[#8b96a0] hover:text-[#edf0f2] px-2 py-1 cursor-pointer">
            {t(language, 'close')}
          </button>
        </div>

        <div className="space-y-4 text-sm">
          <div>
            <div className="flex justify-between text-xs text-[#9aa4ad] mb-1.5">
              <span>{t(language, 'master_volume')}</span>
              <span className="font-mono-tech tabular-nums">{Math.round(settings.masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.masterVolume}
              onChange={(e) => update('masterVolume', Number(e.target.value))}
              className="ns-range w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-[#9aa4ad] mb-1.5">
              <span>{t(language, 'sfx_volume')}</span>
              <span className="font-mono-tech tabular-nums">{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.sfxVolume}
              onChange={(e) => update('sfxVolume', Number(e.target.value))}
              className="ns-range w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-[#9aa4ad] mb-1.5">
              <span>{t(language, 'ambience_volume')}</span>
              <span className="font-mono-tech tabular-nums">{Math.round(settings.ambienceVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.ambienceVolume}
              onChange={(e) => update('ambienceVolume', Number(e.target.value))}
              className="ns-range w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-[#9aa4ad] mb-1.5">
              <span>{t(language, 'mouse_sensitivity')}</span>
              <span className="font-mono-tech tabular-nums">{settings.mouseSensitivity.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min="0.4"
              max="2.0"
              step="0.1"
              value={settings.mouseSensitivity}
              onChange={(e) => update('mouseSensitivity', Number(e.target.value))}
              className="ns-range w-full"
            />
          </div>

          <div>
            <span className="block text-xs text-[#9aa4ad] mb-1.5">{t(language, 'graphics_quality')}</span>
            <div className="grid grid-cols-3 gap-2">
              {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => update('graphicsQuality', q)}
                  className={`h-9 rounded text-xs cursor-pointer border ${
                    settings.graphicsQuality === q
                      ? 'bg-[#d69e48]/20 border-[#d69e48] text-[#edf0f2]'
                      : 'bg-[#0a0d10] border-white/15 text-[#9aa4ad]'
                  }`}
                >
                  {t(language, `quality_${q}`)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs text-[#9aa4ad] mb-1.5">{t(language, 'language')}</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => update('language', 'en')}
                className={`h-9 rounded text-xs cursor-pointer border ${
                  settings.language === 'en'
                    ? 'bg-[#d69e48]/20 border-[#d69e48] text-[#edf0f2]'
                    : 'bg-[#0a0d10] border-white/15 text-[#9aa4ad]'
                }`}
              >
                English (LTR)
              </button>
              <button
                type="button"
                onClick={() => update('language', 'ar')}
                className={`h-9 rounded text-xs cursor-pointer border ${
                  settings.language === 'ar'
                    ? 'bg-[#d69e48]/20 border-[#d69e48] text-[#edf0f2]'
                    : 'bg-[#0a0d10] border-white/15 text-[#9aa4ad]'
                }`}
              >
                العربية (RTL)
              </button>
            </div>
          </div>
        </div>

        <button type="button" onClick={onClose} className="ns-btn-primary w-full h-10 mt-6 rounded text-sm font-semibold cursor-pointer">
          {t(language, 'close')}
        </button>
      </div>
    </div>
  );
}

export function InfoModal({
  language,
  kind,
  onClose,
}: {
  language: Language;
  kind: 'how_to_play' | 'credits';
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80">
      <div className="ns-panel w-full max-w-md rounded-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-2xl font-bold tracking-wide text-[#edf0f2]">
            {t(language, kind)}
          </h2>
          <button type="button" onClick={onClose} className="text-xs text-[#8b96a0] hover:text-[#edf0f2] px-2 py-1 cursor-pointer">
            {t(language, 'close')}
          </button>
        </div>

        {kind === 'how_to_play' ? (
          <div className="space-y-3.5 text-sm text-[#c7cfd6]">
            {[1, 2, 3, 4].map((i) => (
              <div key={i}>
                <h3 className="font-semibold text-[#d69e48] mb-0.5">{t(language, `htp_${i}_title`)}</h3>
                <p className="text-xs leading-relaxed text-[#a9b3bc]">{t(language, `htp_${i}_body`)}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm leading-relaxed text-[#c7cfd6]">{t(language, 'credits_body')}</p>
        )}

        <button type="button" onClick={onClose} className="ns-btn-secondary w-full h-10 mt-6 rounded text-sm cursor-pointer">
          {t(language, 'close')}
        </button>
      </div>
    </div>
  );
}

export function KeypadModal({
  language,
  discoveredCode,
  onSubmit,
  onClose,
}: {
  language: Language;
  discoveredCode: string | null;
  onSubmit: (code: string) => void;
  onClose: () => void;
}) {
  const [digits, setDigits] = useState('');

  const press = (d: string) => {
    if (digits.length < 4) setDigits((s) => s + d);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/80">
      <div className="ns-panel w-full max-w-xs rounded-md p-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-xl font-bold tracking-wide text-[#edf0f2]">
            {t(language, 'keypad_title')}
          </h2>
          <button type="button" onClick={onClose} className="text-xs text-[#8b96a0] hover:text-[#edf0f2] cursor-pointer">
            {t(language, 'close')}
          </button>
        </div>
        <p className="text-xs text-[#9aa4ad] mb-3">{t(language, 'keypad_hint')}</p>
        {discoveredCode && (
          <div className="text-xs font-mono-tech text-[#4ab578] mb-3">
            {t(language, 'stat_code')}: {discoveredCode}
          </div>
        )}

        <div className="h-12 mb-4 rounded bg-[#0a0d10] border border-[#4da3a6]/50 flex items-center justify-center font-mono-tech text-2xl tracking-[0.45em] text-[#7ad1d4]">
          {digits.padEnd(4, '·')}
        </div>

        <div className="grid grid-cols-3 gap-2 mb-3">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => press(d)}
              className="ns-btn-secondary h-11 rounded font-mono-tech text-lg cursor-pointer"
            >
              {d}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setDigits('')}
            className="ns-btn-secondary flex-1 h-10 rounded text-xs cursor-pointer"
          >
            {t(language, 'keypad_clear')}
          </button>
          <button
            type="button"
            disabled={digits.length !== 4}
            onClick={() => {
              onSubmit(digits);
              setDigits('');
            }}
            className="ns-btn-primary flex-1 h-10 rounded text-xs font-semibold cursor-pointer disabled:opacity-40"
          >
            {t(language, 'keypad_submit')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ResultsModal({
  language,
  stats,
  canRestart,
  onRestart,
  onTitle,
}: {
  language: Language;
  stats: MatchStats;
  canRestart: boolean;
  onRestart: () => void;
  onTitle: () => void;
}) {
  const isWin = stats.outcome === 'victory';
  const mins = Math.floor(stats.elapsedSeconds / 60);
  const secs = Math.floor(stats.elapsedSeconds % 60);
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/82">
      <div className="ns-panel w-full max-w-sm rounded-md p-7 text-center">
        <h2
          className={`font-display text-4xl font-bold tracking-wide mb-2 ${
            isWin ? 'text-[#4ab578]' : 'text-[#c23b3b]'
          }`}
        >
          {isWin ? t(language, 'victory') : t(language, 'defeat')}
        </h2>
        <p className="text-xs text-[#9aa4ad] mb-6">{t(language, stats.reasonKey)}</p>

        <div className="grid grid-cols-2 gap-3 mb-6 text-start">
          <div className="bg-[#0a0d10] border border-white/10 rounded p-3">
            <div className="text-[11px] text-[#8b96a0]">{t(language, 'stat_time')}</div>
            <div className="font-mono-tech text-lg text-[#edf0f2] tabular-nums">{timeStr}</div>
          </div>
          <div className="bg-[#0a0d10] border border-white/10 rounded p-3">
            <div className="text-[11px] text-[#8b96a0]">{t(language, 'stat_objectives')}</div>
            <div className="font-mono-tech text-lg text-[#edf0f2] tabular-nums">
              {stats.objectivesDone}/{stats.totalObjectives}
            </div>
          </div>
          <div className="bg-[#0a0d10] border border-white/10 rounded p-3">
            <div className="text-[11px] text-[#8b96a0]">{t(language, 'stat_escaped')}</div>
            <div className="font-mono-tech text-lg text-[#edf0f2] tabular-nums">
              {stats.playersEscaped}/{stats.totalPlayers}
            </div>
          </div>
          <div className="bg-[#0a0d10] border border-white/10 rounded p-3">
            <div className="text-[11px] text-[#8b96a0]">{t(language, 'stat_damage')}</div>
            <div className="font-mono-tech text-lg text-[#edf0f2] tabular-nums">{stats.damageTaken}</div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {canRestart && (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="ns-btn-primary h-11 rounded text-sm font-semibold cursor-pointer"
            >
              {isWin ? t(language, 'play_again') : t(language, 'try_again')}
            </button>
          )}
          <button type="button" onClick={onTitle} className="ns-btn-secondary h-10 rounded text-sm cursor-pointer">
            {t(language, 'return_title')}
          </button>
        </div>
      </div>
    </div>
  );
}
