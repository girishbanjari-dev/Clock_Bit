import type React from 'react';
import { usePlaybackShortcuts } from '../../hooks/usePlaybackShortcuts';
import { Toaster } from '../common/Toaster';
import { AssistBar } from '../player/AssistBar';
import { ExpandedLyrics } from '../player/ExpandedLyrics';
import { PlayerBar } from '../player/PlayerBar';
import { QueueDrawer } from '../player/QueueDrawer';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

export function AppLayout({ children }: { children: React.ReactNode }) {
  usePlaybackShortcuts();

  return (
    <div className="flex flex-col h-dvh">
      <div className="flex flex-1 min-h-0">
        <Sidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <TopBar />
          <main className="flex-1 overflow-y-auto px-4 sm:px-8 pt-4 pb-10">{children}</main>
        </div>
      </div>

      <AssistBar />
      <PlayerBar />
      <MobileNav />

      <QueueDrawer />
      <ExpandedLyrics />
      <Toaster />
    </div>
  );
}
