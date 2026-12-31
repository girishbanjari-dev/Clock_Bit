import { useLayoutEffect, useRef } from 'react';
import type React from 'react';
import { usePlaybackShortcuts } from '../../hooks/usePlaybackShortcuts';
import { useUIStore } from '../../stores/useUIStore';
import { Toaster } from '../common/Toaster';
import { AssistBar } from '../player/AssistBar';
import { NowPlaying } from '../player/NowPlaying';
import { PlayerBar } from '../player/PlayerBar';
import { QueueDrawer } from '../player/QueueDrawer';
import { Ambient } from './Ambient';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

export function AppLayout({ children }: { children: React.ReactNode }) {
  usePlaybackShortcuts();
  const covered = useUIStore((s) => s.lyricsOpen);
  const page = useUIStore((s) => `${s.activeView}/${s.playlistId}`);
  const mainRef = useRef<HTMLElement>(null);

  // Every page starts at its top
  useLayoutEffect(() => {
    mainRef.current?.scrollTo(0, 0);
  }, [page]);

  return (
    <div className="relative flex h-dvh isolate">
      <Ambient />
      <div inert={covered} className="flex">
        <Sidebar />
      </div>
      <div inert={covered} className="relative flex flex-col flex-1 min-w-0">
        <TopBar />
        {/* The page runs on underneath the player, with room to scroll clear of it */}
        <main ref={mainRef} className="flex-1 overflow-y-auto px-4 sm:px-8 pt-4 md:pt-9 pb-64 md:pb-40">{children}</main>

        <div className="absolute inset-x-2.5 bottom-2.5 sm:inset-x-6 sm:bottom-5 z-30 flex flex-col gap-2 pointer-events-none *:pointer-events-auto">
          <AssistBar />
          <PlayerBar />
          <MobileNav />
        </div>
      </div>

      <QueueDrawer />
      <NowPlaying />
      <Toaster />
    </div>
  );
}
