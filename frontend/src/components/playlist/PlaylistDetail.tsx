import { ArrowLeft, Music } from 'lucide-react';
import type { Playlist } from '../../types';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { usePlayerStore } from '../../stores/usePlayerStore';

interface PlaylistDetailProps {
  playlist: Playlist;
  onBack: () => void;
}

export function PlaylistDetail({ playlist, onBack }: PlaylistDetailProps) {
  const play = usePlayerStore((s) => s.play);

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft size={16} />
          Back
        </Button>
        <h1 className="text-2xl font-bold">{playlist.name}</h1>
      </div>

      {playlist.description && (
        <p className="text-sm text-zinc-400 mb-6">{playlist.description}</p>
      )}

      {(!playlist.tracks || playlist.tracks.length === 0) ? (
        <Card>
          <p className="text-zinc-500 text-sm text-center py-10">
            This playlist is empty. Add tracks from the Library.
          </p>
        </Card>
      ) : (
        <div className="space-y-2">
          {playlist.tracks.map((entry, i) => {
            const t = (entry as any).track || entry;
            return (
              <Card
                key={t.id || i}
                onClick={() => play(t)}
                className="flex items-center gap-4 cursor-pointer hover:border-indigo-500/30"
              >
                <span className="text-xs text-zinc-500 w-6 text-right">{i + 1}</span>
                <div className="w-9 h-9 rounded-lg bg-white/5 flex items-center justify-center">
                  <Music size={16} className="text-zinc-600" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{t.title}</p>
                  <p className="text-xs text-zinc-500 truncate">{t.artist || 'Unknown Artist'}</p>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
