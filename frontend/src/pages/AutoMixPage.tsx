import { Disc3, Sparkles } from 'lucide-react';
import { Card } from '../components/common/Card';

export function AutoMixPage() {
  return (
    <div className="flex flex-col items-center justify-center py-20">
      <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 flex items-center justify-center mb-6">
        <Disc3 size={40} className="text-indigo-400" />
      </div>
      <h1 className="text-2xl font-bold mb-2 gradient-text">AutoMix</h1>
      <p className="text-zinc-400 text-sm mb-8">
        Intelligent music mixing is coming in Phase 4
      </p>
      <Card className="max-w-md text-center">
        <div className="flex items-center justify-center gap-2 mb-3">
          <Sparkles size={16} className="text-indigo-400" />
          <span className="text-sm font-medium">What to expect</span>
        </div>
        <ul className="text-xs text-zinc-400 space-y-2 text-left list-disc list-inside">
          <li>Automatic beat matching &amp; BPM sync</li>
          <li>Phrase-aware transitions</li>
          <li>Harmonic compatibility analysis</li>
          <li>Bass-aware &amp; vocal-aware mixing</li>
          <li>Dual-deck audio engine</li>
        </ul>
      </Card>
    </div>
  );
}
