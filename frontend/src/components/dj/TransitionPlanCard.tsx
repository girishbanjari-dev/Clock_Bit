/**
 * AutoMix AI — Transition Plan & Compatibility Score Card
 *
 * Visualizes the 5-dimension musical transition analysis:
 * BPM (25%), Harmonic (20%), Phrase (25%), Energy (15%), Vocal (15%).
 * Allows triggering sample-accurate automated transitions.
 */

import { useState } from 'react';
import {
  Sparkles,
  Zap,
  Activity,
  Music2,
  Sliders,
  CheckCircle2,
  ArrowRight,
  Flame,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';

export function TransitionPlanCard() {
  const {
    deckA,
    deckB,
    activeDeckId,
    transitionPlan,
    isPlanning,
    isCrossfading,
    fetchTransitionPlan,
    executeSmartTransition,
  } = usePlayerStore();

  const [style, setStyle] = useState<'smooth' | 'balanced' | 'energetic'>('balanced');

  const outgoingDeck = activeDeckId === 'A' ? deckA : deckB;
  const incomingDeck = activeDeckId === 'A' ? deckB : deckA;

  const hasBothTracks = Boolean(outgoingDeck.track && incomingDeck.track);

  const handleCalculate = (newStyle?: 'smooth' | 'balanced' | 'energetic') => {
    const s = newStyle || style;
    void fetchTransitionPlan(s);
  };

  const handleStyleChange = (newStyle: 'smooth' | 'balanced' | 'energetic') => {
    setStyle(newStyle);
    handleCalculate(newStyle);
  };

  const getScoreColor = (score: number) => {
    if (score >= 90) return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
    if (score >= 80) return 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20';
    if (score >= 70) return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
    return 'text-rose-400 bg-rose-500/10 border-rose-500/20';
  };

  const getBarColor = (score: number) => {
    if (score >= 90) return 'bg-emerald-500';
    if (score >= 80) return 'bg-indigo-500';
    if (score >= 70) return 'bg-amber-500';
    return 'bg-rose-500';
  };

  return (
    <div className="glass rounded-2xl p-6 border border-white/5 flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/5">
        <div className="flex items-center gap-2">
          <Sparkles size={20} className="text-indigo-400" />
          <h3 className="text-base font-bold text-white">Intelligent Transition Scoring</h3>
        </div>

        {/* Style Selector */}
        <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/5 text-xs">
          {(['smooth', 'balanced', 'energetic'] as const).map((s) => (
            <button
              key={s}
              onClick={() => handleStyleChange(s)}
              className={`px-3 py-1 rounded-lg capitalize font-medium transition-all ${
                style === s
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {!hasBothTracks ? (
        <div className="flex flex-col items-center justify-center py-10 text-center text-zinc-500 gap-2">
          <Music2 size={36} className="text-zinc-600 animate-pulse" />
          <p className="text-sm font-medium">Load tracks onto both Deck A and Deck B</p>
          <p className="text-xs text-zinc-600">AutoMix will score harmonic and tempo compatibility.</p>
        </div>
      ) : !transitionPlan ? (
        <div className="flex flex-col items-center justify-center py-8 text-center gap-3">
          <div className="flex items-center gap-3 text-sm text-zinc-300 font-semibold">
            <span className="text-indigo-400">{outgoingDeck.track?.title}</span>
            <ArrowRight size={16} className="text-zinc-500" />
            <span className="text-cyan-400">{incomingDeck.track?.title}</span>
          </div>
          <button
            onClick={() => handleCalculate()}
            disabled={isPlanning}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white font-semibold text-sm shadow-lg shadow-indigo-500/20 transition-all cursor-pointer disabled:opacity-50"
          >
            {isPlanning ? (
              <RefreshCw size={16} className="animate-spin" />
            ) : (
              <Sparkles size={16} />
            )}
            {isPlanning ? 'Calculating Compatibility...' : 'Calculate Transition Plan'}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Main Score Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-white/5 border border-white/5">
            <div className="flex items-center gap-4">
              <div
                className={`w-16 h-16 rounded-2xl flex flex-col items-center justify-center border font-bold ${getScoreColor(
                  transitionPlan.overall_score
                )}`}
              >
                <span className="text-2xl leading-none">{Math.round(transitionPlan.overall_score)}</span>
                <span className="text-[10px] tracking-widest uppercase opacity-75">Score</span>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    {transitionPlan.rating}
                  </span>
                  <span className="text-xs text-zinc-400">
                    {transitionPlan.transition_type.replace('_', ' ').toUpperCase()}
                  </span>
                </div>
                <h4 className="text-sm font-semibold text-white mt-1">
                  {outgoingDeck.track?.title} &rarr; {incomingDeck.track?.title}
                </h4>
                <p className="text-xs text-zinc-400 mt-0.5">{transitionPlan.eq_strategy}</p>
              </div>
            </div>

            {/* Quick Metrics */}
            <div className="flex items-center gap-3">
              <div className="text-right">
                <span className="text-xs text-zinc-500 block">Duration</span>
                <span className="text-sm font-bold text-white">{transitionPlan.duration}s</span>
              </div>
              <div className="w-[1px] h-8 bg-white/10" />
              <div className="text-right">
                <span className="text-xs text-zinc-500 block">Camelot</span>
                <span className="text-sm font-bold text-indigo-400">
                  {transitionPlan.camelot_outgoing} &rarr; {transitionPlan.camelot_incoming}
                </span>
              </div>
              <div className="w-[1px] h-8 bg-white/10" />
              <div className="text-right">
                <span className="text-xs text-zinc-500 block">Pitch Stretch</span>
                <span className="text-sm font-bold text-cyan-400">
                  {((transitionPlan.tempo_adjustment - 1.0) * 100).toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          {/* 5-Factor Score Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            {[
              {
                label: 'BPM Match',
                score: transitionPlan.scores.bpm_score,
                weight: '25%',
                icon: Activity,
              },
              {
                label: 'Harmonic Key',
                score: transitionPlan.scores.harmonic_score,
                weight: '20%',
                icon: Music2,
              },
              {
                label: 'Phrase Align',
                score: transitionPlan.scores.phrase_score,
                weight: '25%',
                icon: Sliders,
              },
              {
                label: 'Energy Match',
                score: transitionPlan.scores.energy_score,
                weight: '15%',
                icon: Flame,
              },
              {
                label: 'Vocal Clarity',
                score: transitionPlan.scores.vocal_score,
                weight: '15%',
                icon: ShieldCheck,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3 rounded-xl bg-white/5 border border-white/5 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between text-xs text-zinc-400 mb-1">
                  <span className="flex items-center gap-1 font-medium truncate">
                    <item.icon size={13} className="text-indigo-400 shrink-0" />
                    {item.label}
                  </span>
                  <span className="font-bold text-white">{Math.round(item.score)}</span>
                </div>
                <div className="w-full bg-white/10 rounded-full h-1.5 overflow-hidden my-1">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${getBarColor(
                      item.score
                    )}`}
                    style={{ width: `${item.score}%` }}
                  />
                </div>
                <span className="text-[10px] text-zinc-500 text-right">{item.weight} weight</span>
              </div>
            ))}
          </div>

          {/* DJ Intelligence Advice */}
          <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/5">
            <h5 className="text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Zap size={14} className="text-amber-400" />
              AI DJ Mixing Strategy
            </h5>
            <ul className="space-y-1.5 text-xs text-zinc-400">
              {transitionPlan.recommendations.map((rec, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 size={13} className="text-emerald-400 shrink-0 mt-0.5" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Action Trigger */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              onClick={() => handleCalculate()}
              disabled={isPlanning || isCrossfading}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/5 transition-all cursor-pointer"
            >
              Recalculate
            </button>
            <button
              onClick={() => void executeSmartTransition()}
              disabled={isCrossfading}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-bold text-sm shadow-lg shadow-emerald-500/20 transition-all cursor-pointer disabled:opacity-50"
            >
              {isCrossfading ? (
                <RefreshCw size={16} className="animate-spin" />
              ) : (
                <Zap size={16} />
              )}
              {isCrossfading ? 'AutoMix In Progress...' : 'Execute Intelligent Transition'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
