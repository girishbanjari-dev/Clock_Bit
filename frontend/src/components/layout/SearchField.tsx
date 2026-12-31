import { Search, X } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useUIStore } from '../../stores/useUIStore';

export function SearchField() {
  const searchQuery = useLibraryStore((s) => s.searchQuery);
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery);
  const setActiveView = useUIStore((s) => s.setActiveView);

  const handleChange = (query: string) => {
    setSearchQuery(query);
    // Results show among the songs, wherever the search started
    if (query) setActiveView('library');
  };

  return (
    <div className="relative w-full">
      <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
      <input
        type="text"
        aria-label="Search your library"
        placeholder="Search"
        value={searchQuery}
        onChange={(e) => handleChange(e.target.value)}
        className="w-full h-9 pl-9 pr-9 rounded-full bg-white/[0.09] text-sm placeholder:text-zinc-400 focus:outline-none focus:bg-white/[0.14] focus:ring-1 focus:ring-white/30 transition-colors"
      />
      {searchQuery && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => setSearchQuery('')}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}
