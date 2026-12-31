import { Search, X } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useUIStore } from '../../stores/useUIStore';
import { BackgroundStatus } from './BackgroundStatus';

export function TopBar() {
  const searchQuery = useLibraryStore((s) => s.searchQuery);
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery);
  const setActiveView = useUIStore((s) => s.setActiveView);

  const handleChange = (query: string) => {
    setSearchQuery(query);
    // Results show in the library, wherever the search started
    if (query) setActiveView('library');
  };

  return (
    <header className="h-16 shrink-0 flex items-center justify-between gap-4 px-4 sm:px-8">
      <div className="relative w-full max-w-md">
        <Search
          size={16}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none"
        />
        <input
          type="text"
          aria-label="Search your library"
          placeholder="Search songs, artists, albums"
          value={searchQuery}
          onChange={(e) => handleChange(e.target.value)}
          className="w-full pl-10 pr-10 py-2 bg-white/[0.06] border border-transparent rounded-xl text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-400/60 focus:bg-white/[0.08] transition-colors"
        />
        {searchQuery && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setSearchQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
          >
            <X size={16} />
          </button>
        )}
      </div>
      <BackgroundStatus />
    </header>
  );
}
