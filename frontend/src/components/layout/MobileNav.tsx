import { useUIStore } from '../../stores/useUIStore';
import { NAV_ITEMS } from './navigation';

/** Bottom tab bar that replaces the sidebar on narrow screens. */
export function MobileNav() {
  const { activeView, setActiveView } = useUIStore();

  return (
    <nav aria-label="Main" className="md:hidden flex bg-[#101018] border-t border-white/[0.06]">
      {NAV_ITEMS.map(({ view, icon: Icon, label }) => (
        <button
          key={view}
          type="button"
          onClick={() => setActiveView(view)}
          aria-current={activeView === view ? 'page' : undefined}
          className={`flex-1 flex flex-col items-center gap-1 py-2 text-[11px] font-medium ${
            activeView === view ? 'text-indigo-300' : 'text-zinc-500'
          }`}
        >
          <Icon size={20} />
          {label}
        </button>
      ))}
    </nav>
  );
}
