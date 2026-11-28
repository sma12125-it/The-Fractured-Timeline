import React, { useState } from 'react';
import { Compass, Globe, Info, Play, RotateCcw, Save, Settings, Shield, Sliders, Users, X } from 'lucide-react';
import type { GameSettings, GraphicsQuality, Language, MultiplayerMode } from '../types/game';
import { getUiText } from '../i18n/translations';

interface PauseModalProps {
  language: Language;
  onResume: () => void;
  onSave: () => void;
  onOpenSettings: () => void;
  onOpenMultiplayer: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  language,
  onResume,
  onSave,
  onOpenSettings,
  onOpenMultiplayer,
  onReturnTitle,
}) => {
  const isFa = language === 'fa';
  const t = getUiText(language);

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/70">
      <div className="w-full max-w-sm rounded-lg border border-slate-700 bg-[#0b121b] p-6 text-slate-100 shadow-2xl space-y-4">
        <div className="text-center">
          <h2 className="text-base font-bold tracking-widest uppercase text-amber-200">{t.pausedTitle}</h2>
          <p className="text-xs text-slate-400 mt-1">{t.pausedSub}</p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            onClick={onResume}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs tracking-wide cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            {t.resume}
          </button>
          <button
            onClick={onSave}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-emerald-400" />
            {t.saveProgress}
          </button>
          <button
            onClick={onOpenMultiplayer}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-cyan-400" />
            {t.coopNetworking}
          </button>
          <button
            onClick={onOpenSettings}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 text-amber-400" />
            {t.settingsGraphics}
          </button>
          <button
            onClick={onReturnTitle}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/30 text-rose-200 text-xs font-medium cursor-pointer mt-1"
          >
            {t.returnTitle}
          </button>
        </div>
      </div>
    </div>
  );
};

interface MultiplayerModalProps {
  language: Language;
  currentMode: MultiplayerMode;
  statusDetail: string;
  roomCode: string;
  playerName: string;
  onConnectMode: (mode: MultiplayerMode, roomCode: string, playerName: string) => void;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  language,
  currentMode,
  statusDetail,
  roomCode: initialRoom,
  playerName: initialName,
  onConnectMode,
  onClose,
}) => {
  const [roomCode, setRoomCode] = useState(initialRoom || 'QAZVIN-1');
  const [playerName, setPlayerName] = useState(initialName || 'Traveler');
  const [showArch, setShowArch] = useState(false);

  const isFa = language === 'fa';
  const t = getUiText(language);

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-xl rounded-lg border border-slate-700 bg-[#0b121b] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0f1824]">
          <div className="flex items-center gap-2.5">
            <Globe className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold tracking-wider uppercase">{t.mpTitle}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="px-3.5 py-2 rounded border border-slate-800 bg-slate-900/70 text-xs flex items-center justify-between">
            <span className="text-slate-400">{t.activeTransport}:</span>
            <span className="font-mono text-cyan-300">{statusDetail}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">{t.callsign}</label>
              <input
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                maxLength={20}
                className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">{t.roomCode}</label>
              <input
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                maxLength={14}
                className="w-full px-3 py-2 rounded bg-slate-900 border border-slate-700 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              onClick={() => {
                onConnectMode('online_ws', roomCode, playerName);
                onClose();
              }}
              className={`w-full text-start p-3.5 rounded border transition-colors cursor-pointer ${
                currentMode === 'online_ws'
                  ? 'border-cyan-400 bg-cyan-950/30'
                  : 'border-slate-700 bg-slate-900/60 hover:border-cyan-500/60'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-cyan-200">{t.mpOnlineTitle}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300">2–4 PLAYERS</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">{t.mpOnlineDesc}</p>
            </button>

            <button
              onClick={() => {
                onConnectMode('local_sim', roomCode, playerName);
                onClose();
              }}
              className={`w-full text-start p-3.5 rounded border transition-colors cursor-pointer ${
                currentMode === 'local_sim'
                  ? 'border-amber-400 bg-amber-950/30'
                  : 'border-slate-700 bg-slate-900/60 hover:border-amber-500/60'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-200">{t.mpSimTitle}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">SIMULATED</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">{t.mpSimDesc}</p>
            </button>

            <button
              onClick={() => {
                onConnectMode('solo', roomCode, playerName);
                onClose();
              }}
              className={`w-full text-start p-3.5 rounded border transition-colors cursor-pointer ${
                currentMode === 'solo'
                  ? 'border-slate-400 bg-slate-800/80'
                  : 'border-slate-700 bg-slate-900/60 hover:border-slate-600'
              }`}
            >
              <div className="text-xs font-bold text-slate-200">{t.mpSoloTitle}</div>
              <p className="text-[11px] text-slate-400 mt-1">{t.mpSoloDesc}</p>
            </button>
          </div>

          <button
            onClick={() => setShowArch((s) => !s)}
            className="text-xs text-cyan-300 hover:underline flex items-center gap-1.5 cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            {isFa ? 'جزئیات فنی سرور WebSocket' : showArch ? 'Hide Architecture Notes' : 'View WebSocket Architecture Notes'}
          </button>

          {showArch && (
            <div dir="ltr" className="p-3 rounded border border-slate-800 bg-slate-950 text-[11px] text-slate-300 space-y-1.5 font-mono leading-relaxed">
              <div>• Transport Layer: src/network/multiplayer.ts (NetworkTransport interface)</div>
              <div>• Server Authority: server.ts attaches ws WebSocketServer at /ws</div>
              <div>• Events: join → room:state | player:move (~15Hz) | era:switch | world:mutate</div>
              <div>• Cross-Era Rendering: Opposite-era teammates render as Temporal Echo Ghosts</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (next: GameSettings) => void;
  onResetPrototype: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdate,
  onResetPrototype,
  onClose,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const isFa = settings.language === 'fa';
  const t = getUiText(settings.language);

  const setQuality = (quality: GraphicsQuality) => onUpdate({ ...settings, quality });

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-xl rounded-lg border border-slate-700 bg-[#0b121b] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0f1824]">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-amber-300" />
            <h2 className="text-sm font-bold tracking-wider uppercase">{t.settingsTitle}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {/* Language */}
          <div>
            <div className="font-semibold text-slate-200 mb-2">{t.languageLabel}</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onUpdate({ ...settings, language: 'en' })}
                className={`py-2 rounded border font-semibold cursor-pointer ${
                  settings.language === 'en'
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : 'border-slate-700 bg-slate-900 text-slate-400'
                }`}
              >
                English
              </button>
              <button
                onClick={() => onUpdate({ ...settings, language: 'fa' })}
                className={`py-2 rounded border font-semibold cursor-pointer ${
                  settings.language === 'fa'
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-900 text-slate-400'
                }`}
              >
                فارسی (Persian)
              </button>
            </div>
          </div>

          {/* Graphics Quality */}
          <div>
            <div className="font-semibold text-slate-200 mb-2">{t.graphicsPreset}</div>
            <div className="grid grid-cols-4 gap-2" dir="ltr">
              {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  onClick={() => setQuality(q)}
                  className={`py-2 rounded border uppercase font-mono text-[11px] cursor-pointer ${
                    settings.quality === q
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200 font-bold'
                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>{t.resScale}</span>
                <span className="font-mono">{Math.round(settings.resolutionScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.0}
                step={0.1}
                value={settings.resolutionScale}
                onChange={(e) => onUpdate({ ...settings, resolutionScale: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>{t.mouseSens}</span>
                <span className="font-mono">{settings.mouseSensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.1}
                value={settings.mouseSensitivity}
                onChange={(e) => onUpdate({ ...settings, mouseSensitivity: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </label>
          </div>

          {/* Audio Volume Controls */}
          <div className="space-y-2.5 pt-2 border-t border-slate-800">
            <div className="font-semibold text-slate-200">{t.audioTitle}</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { key: 'master', label: t.masterVol },
                { key: 'ambience', label: t.ambienceVol },
                { key: 'sfx', label: t.sfxVol },
              ].map((a) => (
                <label key={a.key} className="space-y-1">
                  <div className="flex justify-between text-slate-400">
                    <span>{a.label}</span>
                    <span className="font-mono">
                      {Math.round(settings.audio[a.key as 'master' | 'ambience' | 'sfx'] * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.audio[a.key as 'master' | 'ambience' | 'sfx']}
                    onChange={(e) =>
                      onUpdate({
                        ...settings,
                        audio: { ...settings.audio, [a.key]: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-amber-400"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Accessibility & Controls */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <div className="font-semibold text-slate-200">{t.controlsAccess}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.invertY}
                  onChange={(e) => onUpdate({ ...settings, invertY: e.target.checked })}
                  className="accent-cyan-400"
                />
                <span>{t.invertY}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.reducedShake}
                  onChange={(e) => onUpdate({ ...settings, reducedShake: e.target.checked })}
                  className="accent-cyan-400"
                />
                <span>{t.reducedShake}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.highContrastHud}
                  onChange={(e) => onUpdate({ ...settings, highContrastHud: e.target.checked })}
                  className="accent-cyan-400"
                />
                <span>{t.highContrast}</span>
              </label>
              <div className="flex items-center gap-2">
                <span className="text-slate-400">{t.touchUi}:</span>
                <select
                  value={settings.showTouchControls}
                  onChange={(e) =>
                    onUpdate({ ...settings, showTouchControls: e.target.value as GameSettings['showTouchControls'] })
                  }
                  className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs"
                >
                  <option value="auto">Auto</option>
                  <option value="always">Always</option>
                  <option value="never">Hide</option>
                </select>
              </div>
            </div>
          </div>

          {/* Reset Prototype */}
          <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
            <span className="text-slate-400">{t.resetPrompt}</span>
            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-rose-500/40 text-rose-300 hover:bg-rose-950/50 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t.resetBtn}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    onResetPrototype();
                    setConfirmReset(false);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                >
                  {t.confirmReset}
                </button>
                <button
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1.5 rounded border border-slate-700 text-slate-300 cursor-pointer"
                >
                  {t.cancel}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const BriefingModal: React.FC<{ language: Language; onStart: () => void }> = ({ language, onStart }) => {
  const isFa = language === 'fa';
  const t = getUiText(language);

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/70">
      <div className="w-full max-w-lg rounded-lg border border-cyan-500/45 bg-[#0b121b] p-6 text-slate-100 shadow-2xl space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
          <Compass className="w-5 h-5 text-cyan-400" />
          <h2 className="text-base font-bold text-amber-200">{t.briefingTitle}</h2>
        </div>
        <p className="text-sm text-slate-200 leading-relaxed">{t.briefingBody}</p>
        <div className="p-3 rounded bg-slate-900/80 border border-slate-800 text-xs text-slate-300">
          {t.controlsHint}
        </div>
        <div className="flex justify-end pt-1">
          <button
            onClick={onStart}
            className="px-6 py-2.5 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm cursor-pointer"
          >
            {t.startPlaying}
          </button>
        </div>
      </div>
    </div>
  );
};

export const CreditsModal: React.FC<{ language: Language; onClose: () => void }> = ({ language, onClose }) => {
  const isFa = language === 'fa';
  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-md rounded-lg border border-slate-700 bg-[#0b121b] p-6 text-slate-100 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-amber-300" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-amber-200">
              {isFa ? 'خط زمانی شکسته' : 'The Fractured Timeline'}
            </h2>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-800 text-slate-400 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="text-xs text-slate-300 space-y-2 leading-relaxed">
          <p>
            {isFa
              ? 'نسخه سه‌بعدی تعاملی ساخته شده با Three.js، شیدرهای WebGL2، نورپردازی PBR، سنتز صوتی Web Audio و شبکه هم‌زمان WebSocket.'
              : 'Playable 3D vertical slice built with Three.js, WebGL2 PBR Materials, GLSL Shaders, Web Audio Procedural Synthesis, and Express + WebSocket Server-Authoritative Rooms.'}
          </p>
          <p className="text-slate-400">
            {isFa
              ? 'تمامی بافت‌ها، مدل‌ها، آب، درختان و صداها ۱۰۰٪ به‌صورت رویه‌ای (Procedural) و بدون فایل خارجی تولید شده‌اند.'
              : '100% Procedural Geometry, Normal Maps, Textures, Lighting & Audio — Zero external asset dependencies.'}
          </p>
        </div>
      </div>
    </div>
  );
};
