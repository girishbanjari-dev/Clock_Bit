import { ChevronLeft, ChevronRight, Disc3 } from 'lucide-react';
import { useUIStore } from '../../stores/useUIStore';
import { NAV_ITEMS } from './navigation';

export function Sidebar() {
  const { activeView, setActiveView, sidebarOpen, toggleSidebar } = useUIStore();

  return (
    <aside
      className={`hidden md:flex flex-col shrink-0 bg-[#101018] border-r border-white/[0.06] transition-[width] duration-200 ${
        sidebarOpen ? 'w-56' : 'w-[4.5rem]'
      }`}
    >
      <div className="flex items-center gap-3 h-16 px-5">
        <Disc3 className="text-indigo-400 shrink-0" size={28} />
        {sidebarOpen && (
          <span className="text-lg font-semibold tracking-tight whitespace-nowrap">AutoMix AI</span>
        )}
      </div>

      <nav aria-label="Main" className="flex-1 px-3 py-2 space-y-1">
        {NAV_ITEMS.map(({ view, icon: Icon, label }) => {
          const active = activeView === view;
          return (
            <button
              key={view}
              type="button"
              onClick={() => setActiveView(view)}
              aria-current={active ? 'page' : undefined}
              title={sidebarOpen ? undefined : label}
              aria-label={label}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                active
                  ? 'bg-indigo-500/15 text-indigo-200'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon size={20} className="shrink-0" />
              {sidebarOpen && <span className="whitespace-nowrap">{label}</span>}
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={toggleSidebar}
        aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
        className="mx-3 mb-3 flex items-center justify-center h-9 rounded-lg text-zinc-500 hover:text-white hover:bg-white/5 transition-colors"
      >
        {sidebarOpen ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
      </button>
    </aside>
  );
}
