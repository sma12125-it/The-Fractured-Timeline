import React, { useState } from 'react';
import { MessageSquare, Sliders, Sparkles, X, Zap } from 'lucide-react';
import type { Language, TimelineFlags } from '../types/game';
import { getNpcDialogue } from '../engine/npcSystem';
import { getInteriorNpcDialogue } from '../engine/interiorBuilder';
import { getUiText } from '../i18n/translations';

interface DialogueModalProps {
  language: Language;
  npcId: string;
  flags: TimelineFlags;
  inventory: string[];
  clues: string[];
  memories: string[];
  onReward: (action: 'give_item' | 'give_clue', payload: string) => void;
  onClose: () => void;
}

export const DialogueModal: React.FC<DialogueModalProps> = ({
  language,
  npcId,
  flags,
  inventory,
  clues,
  memories,
  onReward,
  onClose,
}) => {
  const [nodeId, setNodeId] = useState('root');
  const isFa = language === 'fa';
  const tree =
    getInteriorNpcDialogue(npcId, language) ||
    getNpcDialogue(npcId, language, flags, inventory, clues, memories);
  const node = tree[nodeId] || tree.root;

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="fixed inset-x-0 bottom-6 z-30 flex justify-center px-4">
      <div className="w-full max-w-2xl rounded-lg border border-amber-500/40 bg-[#0b121c]/95 text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800 bg-[#101a28]">
          <div className="flex items-center gap-2.5">
            <MessageSquare className="w-4 h-4 text-amber-300" />
            <div>
              <span className="text-sm font-bold text-amber-200">{node.speaker}</span>
              <span className="text-xs text-slate-400 ms-2">· {node.role}</span>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-800 text-slate-400 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-100 leading-relaxed">{node.text}</p>
          <div className="flex flex-col gap-2">
            {node.choices.map((c, idx) => (
              <button
                key={idx}
                onClick={() => {
                  if (c.action === 'close') {
                    onClose();
                  } else if ((c.action === 'give_clue' || c.action === 'give_item') && c.payload) {
                    onReward(c.action, c.payload);
                    if (c.nextNodeId) setNodeId(c.nextNodeId);
                    else setNodeId('root');
                  } else if (c.nextNodeId) {
                    setNodeId(c.nextNodeId);
                  }
                }}
                className="text-start px-3.5 py-2 rounded border border-slate-700 bg-slate-900/80 hover:border-cyan-400 hover:bg-cyan-950/40 text-xs text-slate-100 transition-colors cursor-pointer"
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface RegulatorPuzzleModalProps {
  language: Language;
  hasFreqClue: boolean;
  onSolved: () => void;
  onClose: () => void;
}

export const RegulatorPuzzleModal: React.FC<RegulatorPuzzleModalProps> = ({
  language,
  hasFreqClue,
  onSolved,
  onClose,
}) => {
  const [dials, setDials] = useState<[number, number, number]>([1, 2, 6]);
  const target: [number, number, number] = [4, 7, 2];
  const isFa = language === 'fa';
  const t = getUiText(language);

  const isMatched = dials[0] === target[0] && dials[1] === target[1] && dials[2] === target[2];

  const stepDial = (idx: 0 | 1 | 2, delta: number) => {
    setDials((prev) => {
      const next: [number, number, number] = [...prev] as [number, number, number];
      next[idx] = ((next[idx] - 1 + delta + 9) % 9) + 1;
      return next;
    });
  };

  const wavePoints = Array.from({ length: 60 }, (_, i) => {
    const x = (i / 59) * 320;
    const y1 = Math.sin((i / 59) * Math.PI * dials[0]) * 14;
    const y2 = Math.cos((i / 59) * Math.PI * dials[1]) * 10;
    const y3 = Math.sin((i / 59) * Math.PI * dials[2] + 1) * 8;
    return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${(38 + (y1 + y2 + y3) * 0.65).toFixed(1)}`;
  }).join(' ');

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-lg rounded-lg border border-cyan-500/40 bg-[#0b121c] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#101a28]">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-cyan-200">{t.regulatorTitle}</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-800 text-slate-400 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-300 leading-relaxed">{t.regulatorDesc}</p>

          {hasFreqClue ? (
            <div className="px-3 py-2 rounded border border-emerald-500/40 bg-emerald-950/30 text-xs text-emerald-200 font-mono">
              {t.regulatorCodeFound}
            </div>
          ) : (
            <div className="px-3 py-2 rounded border border-amber-500/40 bg-amber-950/25 text-xs text-amber-200">
              {t.regulatorNoCode}
            </div>
          )}

          {/* Oscilloscope waveform */}
          <div className="rounded border border-slate-800 bg-[#060b11] p-2" dir="ltr">
            <svg viewBox="0 0 320 76" className="w-full h-20">
              <line x1="0" y1="38" x2="320" y2="38" stroke="rgba(148,163,184,0.2)" strokeDasharray="4 4" />
              <path d={wavePoints} fill="none" stroke={isMatched ? '#34d399' : '#38bdf8'} strokeWidth="2.2" />
            </svg>
          </div>

          {/* 3 Tactile Brass Dials */}
          <div className="grid grid-cols-3 gap-3" dir="ltr">
            {([0, 1, 2] as const).map((idx) => {
              const aligned = dials[idx] === target[idx];
              return (
                <div
                  key={idx}
                  className={`p-3 rounded border text-center ${
                    aligned ? 'border-emerald-400/60 bg-emerald-950/20' : 'border-slate-700 bg-slate-900/70'
                  }`}
                >
                  <div className="text-[10px] uppercase tracking-widest text-slate-400">
                    {t.oscillator} {['A', 'B', 'C'][idx]}
                  </div>
                  <div className="text-2xl font-mono font-bold my-2 text-amber-200 tabular-nums">
                    {dials[idx]} <span className="text-xs text-slate-400">Hz</span>
                  </div>
                  <div className="flex justify-center gap-2">
                    <button
                      onClick={() => stepDial(idx, -1)}
                      className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold cursor-pointer"
                    >
                      −
                    </button>
                    <button
                      onClick={() => stepDial(idx, 1)}
                      className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              disabled={!isMatched}
              onClick={() => {
                onSolved();
                onClose();
              }}
              className="px-5 py-2 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-35 text-slate-950 font-bold text-xs tracking-wide cursor-pointer"
            >
              {isMatched ? t.lockCalibration : t.unaligned}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface LighthouseChoiceModalProps {
  language: Language;
  onSelect: (mode: 'grid' | 'resonance') => void;
  onClose: () => void;
}

export const LighthouseChoiceModal: React.FC<LighthouseChoiceModalProps> = ({ language, onSelect, onClose }) => {
  const isFa = language === 'fa';
  const t = getUiText(language);

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-xl rounded-lg border border-amber-400/50 bg-[#0b121c] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#101a28]">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-300" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-amber-200">{t.lhChoiceTitle}</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-800 text-slate-400 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-300 leading-relaxed">{t.lhChoiceDesc}</p>

          <div className="grid grid-cols-1 gap-3">
            <button
              onClick={() => {
                onSelect('grid');
                onClose();
              }}
              className="text-start p-4 rounded border border-amber-400/50 bg-amber-950/20 hover:bg-amber-950/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-amber-200">{t.choiceGridTitle}</span>
                <Sparkles className="w-4 h-4 text-amber-300" />
              </div>
              <p className="text-xs text-slate-300 mt-1">{t.choiceGridDesc}</p>
            </button>

            <button
              onClick={() => {
                onSelect('resonance');
                onClose();
              }}
              className="text-start p-4 rounded border border-cyan-400/50 bg-cyan-950/20 hover:bg-cyan-950/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-cyan-200">{t.choiceResTitle}</span>
                <Zap className="w-4 h-4 text-cyan-300" />
              </div>
              <p className="text-xs text-slate-300 mt-1">{t.choiceResDesc}</p>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
