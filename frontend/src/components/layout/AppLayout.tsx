import type React from 'react';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { PlayerBar } from '../player/PlayerBar';

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <div className="flex h-screen bg-[#0a0a0f]">
      <Sidebar />

      <div className="flex flex-col flex-1 min-w-0">
        <TopBar />

        {/* Main content — leave room for the player bar */}
        <main className="flex-1 overflow-y-auto p-6 pb-28">{children}</main>
      </div>

      <PlayerBar />
    </div>
  );
}
