import { Search, Bell } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useUIStore } from '../../stores/useUIStore';

export function TopBar() {
  const { searchQuery, setSearchQuery, fetchTracks } = useLibraryStore();
  const notifications = useUIStore((s) => s.notifications);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchTracks();
  };

  return (
    <header className="h-16 flex items-center justify-between px-6 border-b border-white/5 bg-[#12121a]/60 backdrop-blur-lg">
      {/* Search */}
      <form onSubmit={handleSearch} className="flex items-center gap-2 flex-1 max-w-md">
        <div className="relative w-full">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            placeholder="Search tracks…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/50 transition-colors"
          />
        </div>
      </form>

      {/* Right */}
      <div className="flex items-center gap-4">
        <button className="relative text-zinc-400 hover:text-white transition-colors cursor-pointer">
          <Bell size={20} />
          {notifications.length > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-indigo-500 text-[10px] flex items-center justify-center">
              {notifications.length}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
