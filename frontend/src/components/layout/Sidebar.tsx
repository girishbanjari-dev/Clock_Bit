import { useEffect } from 'react';
import { Disc3, ListMusic, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { usePlaylistStore } from '../../stores/usePlaylistStore';
import { useUIStore } from '../../stores/useUIStore';
import type { ActiveView } from '../../types';
import { IconButton } from '../common/IconButton';
import { BackgroundStatus } from './BackgroundStatus';
import { NAV_ITEMS } from './navigation';
import { SearchField } from './SearchField';

interface RowProps {
  icon: LucideIcon;
  label: string;
  active: boolean;
  compact: boolean;
  onClick: () => void;
}

function Row({ icon: Icon, label, active, compact, onClick }: RowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      aria-label={label}
      title={compact ? label : undefined}
      className={`w-full h-9 flex items-center gap-3 px-3 rounded-[10px] text-sm transition-colors ${
        active ? 'bg-white/[0.16] text-white font-medium' : 'text-zinc-200 hover:bg-white/[0.08]'
      } ${compact ? 'justify-center' : ''}`}
    >
      <Icon size={17} strokeWidth={2.1} className={`shrink-0 ${active ? 'text-indigo-200' : 'text-zinc-300'}`} />
      {!compact && <span className="truncate">{label}</span>}
    </button>
  );
}

const item = (view: ActiveView) => NAV_ITEMS.find((i) => i.view === view)!;

export function Sidebar() {
  const { activeView, playlistId, setActiveView, openPlaylist, sidebarOpen, toggleSidebar } = useUIStore();
  const playlists = usePlaylistStore((s) => s.playlists);
  const fetchPlaylists = usePlaylistStore((s) => s.fetchPlaylists);
  const compact = !sidebarOpen;

  useEffect(() => {
    void fetchPlaylists();
  }, [fetchPlaylists]);

  const row = (view: ActiveView) => (
    <Row
      key={view}
      {...item(view)}
      compact={compact}
      active={activeView === view && (view !== 'playlists' || playlistId === null)}
      onClick={() => setActiveView(view)}
    />
  );
  const heading = (text: string) =>
    compact ? (
      <hr className="my-3 mx-3 border-white/10" />
    ) : (
      <h2 className="mt-5 mb-1.5 px-3 text-xs font-semibold text-zinc-400">{text}</h2>
    );

  return (
    <aside
      className={`hidden md:flex flex-col shrink-0 bg-black/[0.22] border-r border-white/[0.07] transition-[width] duration-200 ${
        compact ? 'w-[4.25rem]' : 'w-60'
      }`}
    >
      <div className={`flex items-center h-16 shrink-0 ${compact ? 'justify-center' : 'gap-2.5 pl-5 pr-3'}`}>
        {!compact && (
          <>
            <Disc3 className="text-indigo-300 shrink-0" size={25} strokeWidth={2.2} />
            <span className="flex-1 text-lg font-bold tracking-tight whitespace-nowrap">AutoMix</span>
          </>
        )}
        <IconButton label={compact ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleSidebar}>
          {compact ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </IconButton>
      </div>

      <nav aria-label="Main" className="flex-1 min-h-0 overflow-y-auto px-2.5 pb-3">
        {!compact && (
          <div className="mb-3 px-0.5">
            <SearchField />
          </div>
        )}
        <div className="space-y-0.5">{(['dashboard', 'automix'] as const).map(row)}</div>
        {heading('Library')}
        <div className="space-y-0.5">{(['library', 'playlists'] as const).map(row)}</div>
        {playlists.length > 0 && !compact && (
          <>
            {heading('Your playlists')}
            <div className="space-y-0.5">
              {playlists.map((p) => (
                <Row
                  key={p.id}
                  icon={ListMusic}
                  label={p.name}
                  compact={compact}
                  active={activeView === 'playlists' && playlistId === p.id}
                  onClick={() => openPlaylist(p.id)}
                />
              ))}
            </div>
          </>
        )}
      </nav>

      <div className="px-2.5 pb-3 space-y-2">
        {!compact && (
          <div className="px-3 empty:hidden">
            <BackgroundStatus />
          </div>
        )}
        {row('settings')}
      </div>
    </aside>
  );
}
