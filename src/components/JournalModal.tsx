import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, CheckCircle2, Circle, Eye, FileText, Package, Search, X } from 'lucide-react';
import type { InventoryItem, Language, TimelineFlags } from '../types/game';
import { CLUES_CATALOG, ITEMS_CATALOG, computeMissions } from '../engine/butterflyEngine';
import { getUiText } from '../i18n/translations';

interface JournalModalProps {
  language: Language;
  inventory: string[];
  clues: string[];
  flags: TimelineFlags;
  onClose: () => void;
}

const ProceduralDocumentCanvas: React.FC<{ visual: NonNullable<InventoryItem['inspectVisual']> }> = ({ visual }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (visual === 'photo_1994') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#c2b29b');
      grad.addColorStop(1, '#5d4d3c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#efe5d5';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);

      ctx.fillStyle = '#3b3026';
      ctx.beginPath();
      ctx.moveTo(18, h - 20);
      ctx.lineTo(130, h - 55);
      ctx.lineTo(165, h - 20);
      ctx.fill();

      ctx.fillStyle = '#e6dac5';
      ctx.fillRect(72, 44, 24, 90);
      ctx.fillStyle = '#6f3229';
      ctx.fillRect(72, 74, 24, 22);
      ctx.fillStyle = '#2a221b';
      ctx.fillRect(68, 36, 32, 10);

      for (const cx of [195, 232, 268]) {
        ctx.fillStyle = '#2d251e';
        ctx.beginPath();
        ctx.arc(cx, 106, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(cx - 8, 115, 16, 38);
      }

      ctx.fillStyle = '#1d1610';
      ctx.font = 'bold 16px monospace';
      ctx.fillText('LENS FREQ: 4 - 7 - 2', 142, 38);
      ctx.font = '11px serif';
      ctx.fillText('Qazvin Bazaar · Oct 1994', 176, h - 22);
    } else if (visual === 'blueprint_fresnel') {
      ctx.fillStyle = '#0f2847';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.18)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 20) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, w - 48, h - 48);

      const freqs = [4, 7, 2];
      freqs.forEach((f, idx) => {
        const cx = 82 + idx * 88;
        const cy = 96;
        ctx.beginPath();
        ctx.arc(cx, cy, 28, 0, Math.PI * 2);
        ctx.stroke();
        const ang = -Math.PI / 2 + (f / 9) * Math.PI * 1.6;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * 24, cy + Math.sin(ang) * 24);
        ctx.stroke();
        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 14px monospace';
        ctx.fillText(`${['A', 'B', 'C'][idx]}: ${f} Hz`, cx - 26, cy + 48);
      });
    } else {
      ctx.fillStyle = '#0b141d';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d99b38';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#a5f3fc';
      ctx.font = '12px monospace';
      ctx.fillText('CHRONOS RESONANCE SEAL', 88, 28);
      ctx.fillText('HARMONIC LOCK: 4.72 Hz', 94, h - 18);
    }
  }, [visual]);

  return (
    <canvas
      ref={canvasRef}
      width={340}
      height={185}
      className="w-full rounded border border-slate-700 bg-slate-950"
    />
  );
};

export const JournalModal: React.FC<JournalModalProps> = ({
  language,
  inventory,
  clues,
  flags,
  onClose,
}) => {
  const [tab, setTab] = useState<'quests' | 'inventory' | 'clues'>('quests');
  const [inspectId, setInspectId] = useState<string | null>(null);

  const isFa = language === 'fa';
  const t = getUiText(language);
  const missions = computeMissions(flags, clues, inventory);
  const inspectedItem = inspectId ? ITEMS_CATALOG[inspectId] : null;

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/70">
      <div className="w-full max-w-3xl rounded-lg border border-slate-700 bg-[#0b121b] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0f1824]">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-amber-300" />
            <h2 className="text-sm font-bold tracking-wider uppercase text-slate-100">{t.journalTitle}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex border-b border-slate-800 bg-[#0d1520] px-4 gap-1 overflow-x-auto">
          {[
            { id: 'quests', label: t.tabMissions, icon: FileText },
            { id: 'inventory', label: `${t.tabInventory} (${inventory.length})`, icon: Package },
            { id: 'clues', label: `${t.tabClues} (${clues.length})`, icon: Search },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 whitespace-nowrap cursor-pointer ${
                  active ? 'border-amber-400 text-amber-200' : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="p-5 max-h-[68vh] overflow-y-auto">
          {tab === 'quests' && (
            <div className="space-y-4">
              {missions.map((m) => (
                <div
                  key={m.id}
                  className={`p-4 rounded border ${
                    m.status === 'completed'
                      ? 'border-emerald-500/40 bg-emerald-950/15'
                      : m.status === 'active'
                        ? 'border-amber-500/35 bg-[#101925]'
                        : 'border-slate-800 bg-slate-900/40 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-100">{isFa ? m.titleFa : m.title}</h3>
                    <span
                      className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded ${
                        m.status === 'completed'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : m.status === 'active'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{isFa ? m.summaryFa : m.summary}</p>
                  {m.stages.length > 0 && (
                    <div className="mt-3 space-y-2 border-t border-slate-800/80 pt-2.5">
                      {m.stages.map((s) => (
                        <div key={s.id} className="flex items-start gap-2 text-xs">
                          {s.completed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className={s.completed ? 'text-emerald-200 line-through opacity-80' : 'text-slate-100 font-medium'}>
                              {isFa ? s.titleFa : s.title}
                            </div>
                            <div className="text-[11px] text-slate-400">{isFa ? s.descriptionFa : s.description}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === 'inventory' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                {inventory.map((id) => {
                  const item = ITEMS_CATALOG[id];
                  if (!item) return null;
                  const selected = inspectId === id;
                  return (
                    <button
                      key={id}
                      onClick={() => setInspectId(id)}
                      className={`w-full text-start p-3 rounded border transition-colors cursor-pointer ${
                        selected
                          ? 'border-cyan-400 bg-cyan-950/30'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-100">{isFa ? item.nameFa : item.name}</span>
                        <span className="text-[10px] uppercase font-mono text-slate-400">{item.category}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                        {isFa ? item.descriptionFa : item.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="p-4 rounded border border-slate-800 bg-[#0d1520]">
                {inspectedItem ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-amber-200">
                        {isFa ? inspectedItem.nameFa : inspectedItem.name}
                      </h4>
                      <span className="text-[10px] font-mono uppercase text-cyan-300">
                        {t.origin}: {inspectedItem.eraOrigin === 'past' ? '1996' : inspectedItem.eraOrigin === 'present' ? '2026' : '∞'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {isFa ? inspectedItem.descriptionFa : inspectedItem.description}
                    </p>
                    {inspectedItem.inspectVisual && (
                      <div className="space-y-2 pt-2">
                        <ProceduralDocumentCanvas visual={inspectedItem.inspectVisual} />
                        {(isFa ? inspectedItem.inspectCaptionFa : inspectedItem.inspectCaption) && (
                          <div className="text-[11px] text-cyan-200 bg-slate-900/80 px-2.5 py-1.5 rounded border border-slate-800">
                            {isFa ? inspectedItem.inspectCaptionFa : inspectedItem.inspectCaption}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center py-10 text-slate-500 text-xs">
                    <Eye className="w-6 h-6 mb-2 opacity-60" />
                    {t.selectItemPrompt}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'clues' && (
            <div className="space-y-3">
              {clues.length === 0 ? (
                <div className="text-xs text-slate-400 py-8 text-center">{t.noClues}</div>
              ) : (
                clues.map((cid) => {
                  const clue = CLUES_CATALOG[cid];
                  if (!clue) return null;
                  return (
                    <div key={cid} className="p-3.5 rounded border border-slate-800 bg-slate-900/60">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-cyan-200">{isFa ? clue.titleFa : clue.title}</span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {clue.eraFound === 'past' ? '1996' : '2026'} · {isFa ? clue.locationFa : clue.location}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1">{isFa ? clue.summaryFa : clue.summary}</p>
                      {(isFa ? clue.puzzleHintFa : clue.puzzleHint) && (
                        <div className="mt-2 text-[11px] text-amber-300">
                          {isFa ? clue.puzzleHintFa : clue.puzzleHint}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
