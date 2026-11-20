import { AppLayout } from './components/layout/AppLayout';
import { useUIStore } from './stores/useUIStore';
import { DashboardPage } from './pages/DashboardPage';
import { LibraryPage } from './pages/LibraryPage';
import { PlaylistsPage } from './pages/PlaylistsPage';
import { AutoMixPage } from './pages/AutoMixPage';

function CurrentPage() {
  const activeView = useUIStore((s) => s.activeView);

  switch (activeView) {
    case 'dashboard':
      return <DashboardPage />;
    case 'library':
      return <LibraryPage />;
    case 'playlists':
      return <PlaylistsPage />;
    case 'automix':
      return <AutoMixPage />;
    case 'settings':
      return (
        <div className="text-zinc-500 text-sm py-20 text-center">
          Settings — coming soon.
        </div>
      );
    default:
      return <DashboardPage />;
  }
}

export default function App() {
  return (
    <AppLayout>
      <CurrentPage />
    </AppLayout>
  );
}
