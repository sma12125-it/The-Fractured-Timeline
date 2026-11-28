import React, { useState } from 'react';
import { ArrowLeftRight, CheckCircle2, Compass, History, Radio, ShieldAlert, X, Zap } from 'lucide-react';
import type { DecisionRecord, Era, HudState, Language, TimelineFlags } from '../types/game';
import { BUTTERFLY_CONSEQUENCES, TIME_ANCHORS } from '../engine/butterflyEngine';
import { getUiText } from '../i18n/translations';

interface ChronoDeviceModalProps {
  language: Language;
  hud: HudState;
  flags: TimelineFlags;
  decisions: DecisionRecord[];
  onClose: () => void;
  onShiftEra: (targetEra: Era) => void;
  onScannerPulse: () => void;
}

export const ChronoDeviceModal: React.FC<ChronoDeviceModalProps> = ({
  language,
  hud,
  flags,
  decisions,
  onClose,
  onShiftEra,
  onScannerPulse,
}) => {
  const [tab, setTab] = useState<'timeline' | 'scanner' | 'butterfly' | 'history'>('timeline');
  const isFa = language === 'fa';
  const t = getUiText(language);
  const isPast = hud.era === 'past';
  const targetEra: Era = isPast ? 'present' : 'past';
  const canShift = Boolean(hud.nearAnchor) && hud.temporalEnergy >= 20;

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/70">
      <div className="w-full max-w-2xl rounded-lg border border-amber-500/40 bg-[#0b121b] text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0f1824]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full border border-amber-400/60 bg-amber-400/10 flex items-center justify-center">
              <Compass className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-wider uppercase text-amber-200">{t.deviceTitle}</h2>
              <p className="text-[11px] text-slate-400">
                {t.temporalEnergy}: <span className="font-mono text-cyan-300">{hud.temporalEnergy}%</span> ·{' '}
                {t.activeEraLabel}:{' '}
                <span className={isPast ? 'text-amber-300' : 'text-cyan-300'}>
                  {isPast ? t.eraPastFull : t.eraPresentFull}
                </span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-800 bg-[#0d1520] px-4 gap-1 overflow-x-auto">
          {[
            { id: 'timeline', label: t.tabEraShift, icon: ArrowLeftRight },
            { id: 'scanner', label: t.tabScanner, icon: Radio },
            { id: 'butterfly', label: t.tabButterfly, icon: Zap },
            { id: 'history', label: `${t.tabHistory} (${decisions.length})`, icon: History },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                  active ? 'border-cyan-400 text-cyan-200' : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="p-5 max-h-[65vh] overflow-y-auto">
          {tab === 'timeline' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div
                  className={`p-4 rounded border ${
                    isPast ? 'border-amber-400 bg-amber-950/30' : 'border-slate-700 bg-slate-900/60'
                  }`}
                >
                  <div className="text-[10px] uppercase tracking-widest text-amber-300 font-semibold">ERA A · 1996</div>
                  <div className="text-base font-bold mt-1">{t.eraPastFull}</div>
                  <p className="text-xs text-slate-400 mt-1">{t.eraADesc}</p>
                </div>
                <div
                  className={`p-4 rounded border ${
                    !isPast ? 'border-cyan-400 bg-cyan-950/30' : 'border-slate-700 bg-slate-900/60'
                  }`}
                >
                  <div className="text-[10px] uppercase tracking-widest text-cyan-300 font-semibold">ERA B · 2026</div>
                  <div className="text-base font-bold mt-1">{t.eraPresentFull}</div>
                  <p className="text-xs text-slate-400 mt-1">{t.eraBDesc}</p>
                </div>
              </div>

              {hud.nearAnchor ? (
                <div className="p-4 rounded border border-cyan-500/40 bg-cyan-950/20 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-cyan-200">
                      {t.lockedAnchor}: {isFa ? hud.nearAnchor.nameFa : hud.nearAnchor.name}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{t.shiftCost}</div>
                  </div>
                  <button
                    disabled={!canShift}
                    onClick={() => {
                      onShiftEra(targetEra);
                      onClose();
                    }}
                    className="px-4 py-2.5 rounded bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-bold text-xs tracking-wide cursor-pointer shrink-0"
                  >
                    {targetEra === 'past' ? t.travelToPast : t.travelToPresent}
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded border border-amber-500/35 bg-amber-950/20 flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-amber-200">{t.noAnchorTitle}</div>
                    <p className="text-xs text-slate-400 mt-1">{t.noAnchorDesc}</p>
                    <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-slate-300">
                      {TIME_ANCHORS.map((a) => {
                        const d = Math.hypot(a.x - hud.playerPos.x, a.z - hud.playerPos.z);
                        return (
                          <li key={a.id}>
                            • {isFa ? a.nameFa : a.name} ({d.toFixed(0)}m)
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'scanner' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-400">{t.scannerDesc}</p>
                <button
                  onClick={onScannerPulse}
                  className="px-3 py-1.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-medium cursor-pointer"
                >
                  {t.emitPulse}
                </button>
              </div>
              <div className="divide-y divide-slate-800 border border-slate-800 rounded">
                {hud.scannerReadings.map((r) => (
                  <div key={r.id} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                    <div>
                      <div className="font-medium text-slate-100">{isFa ? r.labelFa : r.label}</div>
                      <div className="text-[11px] text-slate-400">
                        {Math.round(r.bearingDeg)}° · {r.era === 'past' ? '1996' : r.era === 'present' ? '2026' : '1996 / 2026'}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono tabular-nums text-cyan-300">{r.distance.toFixed(0)}m</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          r.resolved
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {r.resolved ? t.stabilized : t.anomaly}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'butterfly' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">{t.butterflyDesc}</p>
              {BUTTERFLY_CONSEQUENCES.map((c) => {
                const active = flags[c.flag];
                const lines = isFa ? c.presentConsequencesFa : c.presentConsequences;
                return (
                  <div
                    key={c.flag}
                    className={`p-3.5 rounded border ${
                      active ? 'border-emerald-500/40 bg-emerald-950/20' : 'border-slate-800 bg-slate-900/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100">
                        {isFa ? c.pastActionTitleFa : c.pastActionTitle}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded shrink-0 ${
                          active ? 'bg-emerald-500/25 text-emerald-300' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {active ? t.rewritten : t.unaltered}
                      </span>
                    </div>
                    <ul className="mt-2 space-y-1">
                      {lines.map((line, i) => (
                        <li key={i} className="text-[11px] text-slate-300 flex items-center gap-1.5">
                          <CheckCircle2
                            className={`w-3 h-3 shrink-0 ${active ? 'text-emerald-400' : 'text-slate-600'}`}
                          />
                          {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-2.5">
              {decisions.length === 0 ? (
                <div className="text-xs text-slate-400 py-8 text-center">{t.noDecisions}</div>
              ) : (
                decisions.map((d) => (
                  <div key={d.id} className="p-3 rounded border border-slate-800 bg-slate-900/60">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-amber-200">
                        {isFa && d.titleFa ? d.titleFa : d.title}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 uppercase">
                        {d.era === 'past' ? '1996' : '2026'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1">{isFa && d.summaryFa ? d.summaryFa : d.summary}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
