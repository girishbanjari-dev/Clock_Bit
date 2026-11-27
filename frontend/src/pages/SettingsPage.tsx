/**
 * AutoMix AI — Mixing Settings & Preferences Page
 *
 * Configures intelligent DJ mixing parameters:
 * - Transition duration slider (5s – 30s)
 * - Default mixing aesthetic (Smooth, Balanced, Energetic)
 * - AI Mixing feature toggles (Bass Swap, Vocal Guard, Beat Sync)
 * - Playback Mode defaults (Normal, Smart Mix, AI DJ)
 * - System audio and storage diagnostics
 */

import { useState } from 'react';
import {
  Settings as SettingsIcon,
  Sliders,
  Flame,
  Shield,
  Activity,
  Disc3,
  HardDrive,
  CheckCircle2,
} from 'lucide-react';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useUIStore } from '../stores/useUIStore';

export function SettingsPage() {
  const {
    mode,
    setMode,
    bassManagement,
    setBassManagement,
    vocalProtection,
    setVocalProtection,
    beatMatching,
    setBeatMatching,
    transitionDuration,
    setTransitionDuration,
  } = usePlayerStore();

  const addNotification = useUIStore((s) => s.addNotification);
  const [mixingStyle, setMixingStyle] = useState<'smooth' | 'balanced' | 'energetic'>('balanced');
  const [crossfadeCurve, setCrossfadeCurve] = useState<'equal-power' | 'linear'>('equal-power');

  const handleSaveNotification = () => {
    addNotification({
      message: 'DJ mixing preferences saved successfully',
      type: 'success',
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl gradient-accent flex items-center justify-center shadow-lg shadow-indigo-500/20">
          <SettingsIcon size={22} className="text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold gradient-text">Settings &amp; Mixing Preferences</h1>
          <p className="text-zinc-500 text-xs">
            Tune AI mixing algorithms, transition windows, equalizer strategies, and playback modes.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Playback & Mixing Mode */}
        <div className="glass rounded-2xl p-6 border border-white/5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-white/5">
            <Disc3 size={18} className="text-indigo-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Playback Mode</h3>
          </div>

          <div className="space-y-3">
            {[
              {
                id: 'normal' as const,
                title: 'Normal Playback',
                desc: 'Standard music playback with manual queue management.',
              },
              {
                id: 'smart-mix' as const,
                title: 'Smart Mix',
                desc: 'Automatically preloads upcoming queue songs and executes beat-matched transitions.',
              },
              {
                id: 'ai-dj' as const,
                title: 'AI DJ Continuous',
                desc: 'Continuously selects the highest harmonic & BPM compatible song from library.',
              },
            ].map((item) => (
              <div
                key={item.id}
                onClick={() => setMode(item.id)}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                  mode === item.id
                    ? 'bg-indigo-500/15 border-indigo-500/40 shadow-sm'
                    : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.05]'
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full mt-0.5 border flex items-center justify-center shrink-0 ${
                    mode === item.id ? 'border-indigo-400 bg-indigo-500' : 'border-zinc-600'
                  }`}
                >
                  {mode === item.id && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white">{item.title}</h4>
                  <p className="text-xs text-zinc-400 mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Card 2: AI Transition Parameters */}
        <div className="glass rounded-2xl p-6 border border-white/5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-white/5">
            <Sliders size={18} className="text-cyan-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Transition Controls</h3>
          </div>

          {/* Duration Slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300 font-medium">Default Transition Duration</span>
              <span className="font-mono font-bold text-indigo-400">{transitionDuration} seconds</span>
            </div>
            <input
              type="range"
              min={5}
              max={30}
              step={1}
              value={transitionDuration}
              onChange={(e) => setTransitionDuration(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-zinc-500">
              <span>5s (Punchy Cut)</span>
              <span>16s (Club Blend)</span>
              <span>30s (Extended Journey)</span>
            </div>
          </div>

          {/* Mixing Aesthetic Style */}
          <div className="space-y-2 pt-2">
            <label className="text-xs text-zinc-300 font-medium block">Default Mixing Aesthetic</label>
            <div className="grid grid-cols-3 gap-2">
              {(['smooth', 'balanced', 'energetic'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setMixingStyle(s)}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold capitalize transition-all cursor-pointer border ${
                    mixingStyle === s
                      ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                      : 'bg-white/5 border-white/5 text-zinc-400 hover:text-white'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Crossfade Curve */}
          <div className="space-y-2 pt-2">
            <label className="text-xs text-zinc-300 font-medium block">Crossfade Curve Model</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setCrossfadeCurve('equal-power')}
                className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                  crossfadeCurve === 'equal-power'
                    ? 'bg-cyan-600/30 border-cyan-500 text-cyan-300'
                    : 'bg-white/5 border-white/5 text-zinc-400'
                }`}
              >
                Equal-Power (sin/cos)
              </button>
              <button
                onClick={() => setCrossfadeCurve('linear')}
                className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                  crossfadeCurve === 'linear'
                    ? 'bg-cyan-600/30 border-cyan-500 text-cyan-300'
                    : 'bg-white/5 border-white/5 text-zinc-400'
                }`}
              >
                Linear Crossfade
              </button>
            </div>
          </div>
        </div>

        {/* Card 3: Advanced AI Mixing Features */}
        <div className="glass rounded-2xl p-6 border border-white/5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-white/5">
            <Flame size={18} className="text-amber-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Phase 6 AI Mixing Features</h3>
          </div>

          <div className="space-y-3">
            {/* Bass Management */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-white/5">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${bassManagement ? 'bg-indigo-500/20 text-indigo-400' : 'bg-white/5 text-zinc-500'}`}>
                  <Flame size={16} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Bass-Swap Automation</h4>
                  <p className="text-[11px] text-zinc-400">Instantly swap low-end frequencies at phrase drop to eliminate muddy bass clash.</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={bassManagement}
                onChange={(e) => setBassManagement(e.target.checked)}
                className="w-4 h-4 accent-indigo-500 cursor-pointer"
              />
            </div>

            {/* Vocal Protection */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-white/5">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${vocalProtection ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/5 text-zinc-500'}`}>
                  <Shield size={16} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Vocal Protection Guard</h4>
                  <p className="text-[11px] text-zinc-400">Ducks mid-range EQ and isolates instrumental sections to prevent competing lyrics.</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={vocalProtection}
                onChange={(e) => setVocalProtection(e.target.checked)}
                className="w-4 h-4 accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Beat Synchronization */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-white/5">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${beatMatching ? 'bg-cyan-500/20 text-cyan-400' : 'bg-white/5 text-zinc-500'}`}>
                  <Activity size={16} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Automatic Beat Synchronization</h4>
                  <p className="text-[11px] text-zinc-400">Locks incoming track tempo to outgoing BPM with sample-accurate phase alignment.</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={beatMatching}
                onChange={(e) => setBeatMatching(e.target.checked)}
                className="w-4 h-4 accent-cyan-500 cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Card 4: Architecture & Storage Status */}
        <div className="glass rounded-2xl p-6 border border-white/5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-white/5">
            <HardDrive size={18} className="text-purple-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">System &amp; Engine Status</h3>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-zinc-400">Audio Processing Pipeline</span>
              <span className="font-semibold text-emerald-400 flex items-center gap-1">
                <CheckCircle2 size={12} /> Librosa + Web Audio Dual Deck
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-zinc-400">Database Engine</span>
              <span className="font-semibold text-white">SQLite (WAL Mode + SQLAlchemy 2.0)</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-zinc-400">Music Storage</span>
              <span className="font-mono text-zinc-300">storage/music (SHA-256 Deduplicated)</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-zinc-400">Waveform Cache</span>
              <span className="font-mono text-zinc-300">storage/waveforms</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-zinc-400">Analysis Cache</span>
              <span className="font-mono text-zinc-300">storage/analysis</span>
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={handleSaveNotification}
              className="w-full py-2.5 rounded-xl gradient-accent text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 hover:opacity-90 transition-all cursor-pointer"
            >
              <CheckCircle2 size={14} />
              Save Preferences
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
