import { Volume2, VolumeX, Globe, HelpCircle, Settings, Users, KeyRound } from 'lucide-react';
import { t } from '../shared/i18n';
import { Language } from '../shared/types';

interface TitleOverlayProps {
  language: Language;
  muted: boolean;
  onToggleLanguage: () => void;
  onToggleMute: () => void;
  onPlaySolo: () => void;
  onOpenCreate: () => void;
  onOpenJoin: () => void;
  onOpenSettings: () => void;
  onOpenHowToPlay: () => void;
  onOpenCredits: () => void;
}

export function TitleOverlay({
  language,
  muted,
  onToggleLanguage,
  onToggleMute,
  onPlaySolo,
  onOpenCreate,
  onOpenJoin,
  onOpenSettings,
  onOpenHowToPlay,
  onOpenCredits,
}: TitleOverlayProps) {
  const isRtl = language === 'ar';

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-12 pointer-events-none"
      style={{
        background: isRtl
          ? 'linear-gradient(to left, rgba(7,10,13,0.92) 0%, rgba(7,10,13,0.68) 42%, rgba(7,10,13,0.16) 75%, rgba(7,10,13,0.45) 100%)'
          : 'linear-gradient(to right, rgba(7,10,13,0.92) 0%, rgba(7,10,13,0.68) 42%, rgba(7,10,13,0.16) 75%, rgba(7,10,13,0.45) 100%)',
      }}
    >
      {/* Top minimal utility row */}
      <div className="flex items-center justify-between w-full pointer-events-auto">
        <div className="flex items-center gap-3 text-xs font-mono-tech tracking-widest text-[#9aa4ad]">
          <span>02:17 AM</span>
          <span aria-hidden="true">·</span>
          <span>{language === 'ar' ? '1–4 لاعبين' : '1–4 PLAYERS'}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="ns-btn-secondary h-9 px-3 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            aria-label="Toggle language"
          >
            <Globe className="w-3.5 h-3.5 text-[#d69e48]" />
            <span>{language === 'en' ? 'العربية' : 'English'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="ns-btn-secondary h-9 w-9 rounded flex items-center justify-center cursor-pointer"
            aria-label={muted ? t(language, 'sound_off') : t(language, 'sound_on')}
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#c23b3b]" /> : <Volume2 className="w-4 h-4 text-[#d69e48]" />}
          </button>
        </div>
      </div>

      {/* Main focal lockup anchored over negative space */}
      <div className="max-w-lg my-auto pointer-events-auto">
        {/* Bespoke inline SVG Title Emblem */}
        <div className="mb-3">
          <svg
            viewBox="0 0 420 96"
            className="w-full max-w-[400px] h-auto overflow-visible"
            role="img"
            aria-label={t(language, 'game_title')}
          >
            <g>
              <rect x="0" y="14" width="6" height="68" fill="#d69e48" />
              <line x1="18" y1="82" x2="290" y2="82" stroke="rgba(214,158,72,0.45)" strokeWidth="1.5" />
              <text
                x="20"
                y="62"
                fill="#edf0f2"
                fontFamily={isRtl ? '"Cairo", sans-serif' : '"Barlow Condensed", sans-serif'}
                fontWeight="700"
                fontSize={isRtl ? '50' : '64'}
                letterSpacing={isRtl ? '0' : '6'}
                style={{ paintOrder: 'stroke fill', stroke: 'rgba(0,0,0,0.8)', strokeWidth: '4px' }}
              >
                {t(language, 'game_title')}
              </text>
              <circle cx="308" cy="82" r="3" fill="#c23b3b" />
              <text
                x="20"
                y="97"
                fill="#d69e48"
                fontFamily={isRtl ? '"Cairo", sans-serif' : '"IBM Plex Mono", monospace'}
                fontSize="12"
                fontWeight="500"
                letterSpacing={isRtl ? '0' : '4.5'}
              >
                {t(language, 'game_subtitle')}
              </text>
            </g>
          </svg>
        </div>

        <p className="text-[#b5bec6] text-base md:text-lg mb-8 ns-text-shadow">
          {t(language, 'game_tagline')}
        </p>

        {/* Primary menu actions (<= 3 primary buttons) */}
        <div className="flex flex-col gap-3 max-w-xs">
          <button
            type="button"
            data-start="true"
            onClick={onPlaySolo}
            className="ns-btn-primary h-12 px-6 rounded text-sm font-semibold tracking-wide flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <span>{t(language, 'play_solo')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCreate}
            className="ns-btn-secondary h-11 px-5 rounded text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Users className="w-4 h-4 text-[#d69e48]" />
            <span>{t(language, 'create_room')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenJoin}
            className="ns-btn-secondary h-11 px-5 rounded text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-[#4da3a6]" />
            <span>{t(language, 'join_room')}</span>
          </button>
        </div>

        {/* Secondary quiet links */}
        <div className="flex items-center flex-wrap gap-5 mt-7 text-xs text-[#9aa4ad]">
          <button
            type="button"
            onClick={onOpenSettings}
            className="hover:text-[#edf0f2] flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{t(language, 'settings')}</span>
          </button>
          <button
            type="button"
            onClick={onOpenHowToPlay}
            className="hover:text-[#edf0f2] flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>{t(language, 'how_to_play')}</span>
          </button>
          <button
            type="button"
            onClick={onOpenCredits}
            className="hover:text-[#edf0f2] transition-colors whitespace-nowrap cursor-pointer"
          >
            {t(language, 'credits')}
          </button>
        </div>
      </div>

      {/* Single flat borderless control hint line */}
      <div className="w-full flex items-center justify-between text-[11px] text-[#8b96a0] tracking-wide ns-text-shadow">
        <span className="truncate">{t(language, 'control_hint')}</span>
      </div>
    </div>
  );
}
