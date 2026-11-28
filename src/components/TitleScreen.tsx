import React from 'react';
import { Compass, Globe, Languages, Play, RotateCcw, Settings, Sparkles } from 'lucide-react';
import type { Language, MultiplayerMode } from '../types/game';
import { getUiText } from '../i18n/translations';

interface TitleScreenProps {
  language: Language;
  hasSave: boolean;
  multiplayerMode: MultiplayerMode;
  networkStatusDetail: string;
  onChangeLanguage: (lang: Language) => void;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenMultiplayer: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  language,
  hasSave,
  multiplayerMode,
  networkStatusDetail,
  onChangeLanguage,
  onNewGame,
  onContinue,
  onOpenMultiplayer,
  onOpenSettings,
  onOpenCredits,
}) => {
  const t = getUiText(language);
  const isFa = language === 'fa';

  return (
    <div
      dir={isFa ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-12 pointer-events-none"
    >
      {/* Top edge bar with Language Switcher & Network badge */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="px-3 py-1.5 rounded border border-amber-400/25 bg-[#0b1118]/85 text-[11px] tracking-[0.14em] uppercase text-amber-200/90 font-medium">
          {t.subtitleBadge}
        </div>

        <div className="flex items-center gap-2.5 pointer-events-auto">
          {/* Prominent Language Selector at Start */}
          <div className="flex items-center rounded border border-amber-400/40 bg-[#0b1118]/90 p-0.5 text-xs">
            <span className="px-2 text-amber-300 flex items-center gap-1">
              <Languages className="w-3.5 h-3.5" />
            </span>
            <button
              onClick={() => onChangeLanguage('en')}
              className={`px-2.5 py-1 rounded-sm font-medium transition-colors cursor-pointer ${
                !isFa ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-300 hover:text-white'
              }`}
            >
              English
            </button>
            <button
              onClick={() => onChangeLanguage('fa')}
              className={`px-2.5 py-1 rounded-sm font-medium transition-colors cursor-pointer ${
                isFa ? 'bg-amber-400 text-slate-950 font-bold' : 'text-slate-300 hover:text-white'
              }`}
            >
              فارسی
            </button>
          </div>

          <div className="px-3 py-1.5 rounded border border-slate-700/80 bg-[#0b1118]/85 text-xs text-slate-300 flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              {multiplayerMode === 'online_ws'
                ? `${t.onlineRoom} · ${networkStatusDetail}`
                : multiplayerMode === 'local_sim'
                  ? t.localSimStatus
                  : t.soloMode}
            </span>
          </div>
        </div>
      </div>

      {/* Title Lockup leaving center/right 3D vista open */}
      <div className="max-w-lg pointer-events-auto my-auto">
        <div className="mb-6">
          {!isFa ? (
            <svg viewBox="0 0 460 118" className="w-full max-w-[440px] h-auto drop-shadow-[0_4px_24px_rgba(0,0,0,0.8)]">
              <defs>
                <linearGradient id="titleBrass" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="50%" stopColor="#d99b38" />
                  <stop offset="100%" stopColor="#92601a" />
                </linearGradient>
                <linearGradient id="titleCyan" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#67e8f9" />
                  <stop offset="100%" stopColor="#38bdf8" />
                </linearGradient>
              </defs>
              <circle cx="34" cy="58" r="24" fill="none" stroke="url(#titleBrass)" strokeWidth="2.2" />
              <circle cx="34" cy="58" r="15" fill="none" stroke="url(#titleCyan)" strokeWidth="1.4" strokeDasharray="5 3" />
              <line x1="34" y1="26" x2="34" y2="90" stroke="url(#titleBrass)" strokeWidth="1.4" />
              <line x1="6" y1="58" x2="62" y2="58" stroke="url(#titleBrass)" strokeWidth="1.4" />
              <polygon points="34,47 41,58 34,69 27,58" fill="url(#titleCyan)" opacity="0.85" />

              <text x="74" y="40" fill="#94a3b8" fontSize="12" fontWeight="600" letterSpacing="5.5">
                {t.titleTagline}
              </text>
              <text
                x="72"
                y="76"
                fill="url(#titleBrass)"
                fontSize="36"
                fontWeight="700"
                letterSpacing="2.2"
                style={{ fontFamily: 'Georgia, serif' }}
              >
                {t.titleLine1}
              </text>
              <text x="72" y="108" fill="#f1f5f9" fontSize="30" fontWeight="300" letterSpacing="8">
                {t.titleLine2}
              </text>
            </svg>
          ) : (
            <div className="flex items-center gap-4 drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]">
              <svg viewBox="0 0 68 68" className="w-16 h-16 shrink-0">
                <circle cx="34" cy="34" r="26" fill="none" stroke="#d99b38" strokeWidth="2.4" />
                <circle cx="34" cy="34" r="16" fill="none" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="5 3" />
                <line x1="34" y1="4" x2="34" y2="64" stroke="#d99b38" strokeWidth="1.4" />
                <line x1="4" y1="34" x2="64" y2="34" stroke="#d99b38" strokeWidth="1.4" />
                <polygon points="34,22 42,34 34,46 26,34" fill="#38bdf8" opacity="0.88" />
              </svg>
              <div>
                <div className="text-xs text-slate-400 font-medium mb-1">{t.titleTagline}</div>
                <h1 className="text-3xl md:text-4xl font-extrabold text-amber-300 tracking-tight">
                  {t.titleLine1} <span className="text-slate-100 font-light">{t.titleLine2}</span>
                </h1>
              </div>
            </div>
          )}

          <p className="mt-3 text-sm text-slate-200/95 leading-relaxed max-w-md bg-[#090f16]/80 px-4 py-3 rounded border border-slate-800/85">
            {t.titleDesc}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 max-w-xs">
          {hasSave && (
            <button
              onClick={onContinue}
              className="flex items-center justify-between px-5 py-3 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm tracking-wide transition-colors cursor-pointer shadow-lg"
            >
              <span className="flex items-center gap-2.5">
                <Play className="w-4 h-4 fill-current" />
                {t.continueExpedition}
              </span>
              <span className="text-[11px] font-mono opacity-80">ENTER</span>
            </button>
          )}

          <button
            onClick={onNewGame}
            className={`flex items-center justify-between px-5 py-3 rounded font-semibold text-sm tracking-wide transition-colors cursor-pointer ${
              hasSave
                ? 'bg-[#111924]/95 hover:bg-[#1a2636] text-slate-100 border border-slate-700'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-lg'
            }`}
          >
            <span className="flex items-center gap-2.5">
              {hasSave ? <RotateCcw className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
              {hasSave ? t.newTimeline : t.beginExpedition}
            </span>
            {!hasSave && <span className="text-[11px] font-mono opacity-80">ENTER</span>}
          </button>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              onClick={onOpenMultiplayer}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded bg-[#0f1722]/90 hover:bg-[#192638] text-slate-200 border border-slate-700/80 text-xs font-medium transition-colors cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              {t.coop}
            </button>
            <button
              onClick={onOpenSettings}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded bg-[#0f1722]/90 hover:bg-[#192638] text-slate-200 border border-slate-700/80 text-xs font-medium transition-colors cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-amber-400" />
              {t.settings}
            </button>
            <button
              onClick={onOpenCredits}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded bg-[#0f1722]/90 hover:bg-[#192638] text-slate-200 border border-slate-700/80 text-xs font-medium transition-colors cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-slate-400" />
              {t.credits}
            </button>
          </div>
        </div>
      </div>

      {/* Flat single-line control hint */}
      <div className="flex items-center justify-between text-xs text-slate-300/85 bg-[#0a1017]/85 border border-slate-800/80 rounded px-4 py-2 max-w-4xl">
        <span className="tracking-wide">{t.controlsHint}</span>
      </div>
    </div>
  );
};
