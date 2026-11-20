import {
  LayoutDashboard,
  Library,
  ListMusic,
  Disc3,
  Settings,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useUIStore } from '../../stores/useUIStore';
import type { ActiveView } from '../../types';

const NAV_ITEMS: { view: ActiveView; icon: typeof LayoutDashboard; label: string }[] = [
  { view: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { view: 'library', icon: Library, label: 'Library' },
  { view: 'playlists', icon: ListMusic, label: 'Playlists' },
  { view: 'automix', icon: Disc3, label: 'AutoMix' },
  { view: 'settings', icon: Settings, label: 'Settings' },
];

export function Sidebar() {
  const { activeView, setActiveView, sidebarOpen, toggleSidebar } = useUIStore();

  return (
    <aside
      className={`flex flex-col bg-[#12121a] border-r border-white/5 transition-all duration-300 ${
        sidebarOpen ? 'w-56' : 'w-16'
      }`}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 h-16 border-b border-white/5">
        <Disc3 className="text-indigo-500 shrink-0" size={28} />
        {sidebarOpen && (
          <span className="text-lg font-bold gradient-text whitespace-nowrap">AutoMix AI</span>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 space-y-1 px-2">
        {NAV_ITEMS.map(({ view, icon: Icon, label }) => {
          const active = activeView === view;
          return (
            <button
              key={view}
              onClick={() => setActiveView(view)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer ${
                active
                  ? 'bg-indigo-500/15 text-indigo-400'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon size={20} className="shrink-0" />
              {sidebarOpen && <span>{label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Collapse toggle */}
      <button
        onClick={toggleSidebar}
        className="mx-2 mb-4 flex items-center justify-center h-8 rounded-lg text-zinc-500 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
      >
        {sidebarOpen ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
      </button>
    </aside>
  );
}
