import { useEffect, useState } from 'react';
import {
  Disc3,
  Music,
  ListMusic,
  Clock,
  Upload,
  Plus,
  Zap,
  Heart,
  Activity,
} from 'lucide-react';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { useUIStore } from '../../stores/useUIStore';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { getHealth } from '../../services/api';
import type { HealthResponse } from '../../types';

export function DashboardView() {
  const setActiveView = useUIStore((s) => s.setActiveView);
  const tracks = useLibraryStore((s) => s.tracks);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);

  useEffect(() => {
    getHealth()
      .then(setHealth)
      .catch(() => setHealthError(true));
  }, []);

  const stats = [
    { icon: Music, label: 'Total Tracks', value: tracks.length.toString(), color: 'text-indigo-400' },
    { icon: ListMusic, label: 'Playlists', value: '0', color: 'text-cyan-400' },
    { icon: Clock, label: 'Listening Time', value: '0h', color: 'text-purple-400' },
    { icon: Heart, label: 'Favorites', value: '0', color: 'text-pink-400' },
  ];

  const quickActions = [
    { icon: Upload, label: 'Import Music', view: 'library' as const },
    { icon: Plus, label: 'Create Playlist', view: 'playlists' as const },
    { icon: Zap, label: 'Start AutoMix', view: 'automix' as const },
  ];

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="flex items-center gap-5">
        <div className="w-16 h-16 rounded-2xl gradient-accent flex items-center justify-center shadow-lg shadow-indigo-500/30">
          <Disc3 size={32} className="text-white" />
        </div>
        <div>
          <h1 className="text-3xl font-bold gradient-text">AutoMix AI</h1>
          <p className="text-zinc-400 text-sm mt-0.5">
            Intelligent Music Mixing &amp; DJ-Style Playback
          </p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center ${s.color}`}>
                <s.icon size={20} />
              </div>
              <div>
                <p className="text-2xl font-bold">{s.value}</p>
                <p className="text-xs text-zinc-500">{s.label}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Quick Actions */}
      <div>
        <h2 className="text-lg font-semibold mb-3">Quick Actions</h2>
        <div className="flex flex-wrap gap-3">
          {quickActions.map((a) => (
            <Button
              key={a.label}
              variant="secondary"
              onClick={() => setActiveView(a.view)}
            >
              <a.icon size={16} />
              {a.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Recent Tracks */}
      <div>
        <h2 className="text-lg font-semibold mb-3">Recent Tracks</h2>
        {tracks.length === 0 ? (
          <Card>
            <p className="text-zinc-500 text-sm text-center py-6">
              No tracks imported yet. Click &ldquo;Import Music&rdquo; to get started.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {tracks.slice(0, 6).map((t) => (
              <Card key={t.id} className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center shrink-0">
                  <Music size={18} className="text-zinc-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{t.title}</p>
                  <p className="text-xs text-zinc-500 truncate">{t.artist}</p>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Health */}
      <Card className="flex items-center gap-3">
        <Activity size={18} className={health ? 'text-green-400' : healthError ? 'text-red-400' : 'text-yellow-400'} />
        <div>
          <p className="text-sm font-medium">
            Backend Status:{' '}
            <span className={health ? 'text-green-400' : healthError ? 'text-red-400' : 'text-yellow-400'}>
              {health ? 'Connected' : healthError ? 'Offline' : 'Checking…'}
            </span>
          </p>
          {health && (
            <p className="text-xs text-zinc-500">
              v{health.version} · {new Date(health.timestamp).toLocaleString()}
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
