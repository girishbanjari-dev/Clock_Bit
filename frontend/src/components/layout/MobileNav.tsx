import { useLiquidGlass } from '../../hooks/useLiquidGlass';
import { useUIStore } from '../../stores/useUIStore';
import { NAV_ITEMS } from './navigation';

/** Floating tab bar that replaces the sidebar on narrow screens. */
export function MobileNav() {
  const { activeView, setActiveView } = useUIStore();
  const glass = useLiquidGlass<HTMLElement>();

  return (
    <nav ref={glass} aria-label="Main" className="liquid md:hidden flex p-1 rounded-full">
      {NAV_ITEMS.map(({ view, icon: Icon, label }) => (
        <button
          key={view}
          type="button"
          onClick={() => setActiveView(view)}
          aria-current={activeView === view ? 'page' : undefined}
          className={`flex-1 min-w-0 flex flex-col items-center gap-0.5 py-1.5 rounded-full text-[10px] font-medium transition-colors ${
            activeView === view ? 'glass-clear text-white' : 'text-zinc-300'
          }`}
        >
          <Icon size={19} />
          <span className="truncate max-w-full">{label}</span>
        </button>
      ))}
    </nav>
  );
}
