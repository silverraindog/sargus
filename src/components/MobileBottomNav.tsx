import React from 'react';
import { Search, Shield, Globe, Bookmark, Flame } from 'lucide-react';
import { ChainHudMode } from './ChainRunBar';

interface MobileBottomNavProps {
  activeTab: 'targets' | 'scanner' | 'bookmarks' | 'history' | 'abroad';
  setActiveTab: (tab: 'targets' | 'scanner' | 'bookmarks' | 'history' | 'abroad') => void;
  bookmarkCount: number;
  unreadAbroadAlertCount: number;
  hudMode: ChainHudMode;
  onCycleHudMode: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
  bookmarkCount,
  unreadAbroadAlertCount,
  hudMode,
  onCycleHudMode,
}) => {
  return (
    <nav
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 px-2 py-1.5 flex items-center justify-around text-[10px] font-mono shadow-2xl"
      aria-label="Mobile quick navigation"
    >
      <button
        type="button"
        onClick={() => setActiveTab('targets')}
        className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg transition-colors ${
          activeTab === 'targets' ? 'text-red-400 bg-red-500/10' : 'text-slate-400'
        }`}
      >
        <Search className="w-4 h-4" />
        <span>Targets</span>
      </button>

      <button
        type="button"
        onClick={() => setActiveTab('scanner')}
        className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg transition-colors ${
          activeTab === 'scanner' ? 'text-red-400 bg-red-500/10' : 'text-slate-400'
        }`}
      >
        <Shield className="w-4 h-4" />
        <span>War Room</span>
      </button>

      <button
        type="button"
        onClick={() => setActiveTab('abroad')}
        className={`relative flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg transition-colors ${
          activeTab === 'abroad' ? 'text-indigo-300 bg-indigo-500/15' : 'text-slate-400'
        }`}
      >
        <Globe className="w-4 h-4" />
        <span>Abroad</span>
        {unreadAbroadAlertCount > 0 && (
          <span className="absolute -top-0.5 right-0.5 px-1 rounded-full bg-amber-500 text-slate-950 font-bold text-[9px]">
            {unreadAbroadAlertCount}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={() => setActiveTab('bookmarks')}
        className={`relative flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg transition-colors ${
          activeTab === 'bookmarks' ? 'text-amber-300 bg-amber-500/15' : 'text-slate-400'
        }`}
      >
        <Bookmark className="w-4 h-4" />
        <span>Saved</span>
        {bookmarkCount > 0 && (
          <span className="absolute -top-0.5 right-0.5 px-1 rounded-full bg-red-600 text-white font-bold text-[9px]">
            {bookmarkCount}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={onCycleHudMode}
        className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg transition-colors ${
          hudMode !== 'closed' ? 'text-red-300 bg-red-500/15' : 'text-slate-400'
        }`}
      >
        <Flame className={`w-4 h-4 ${hudMode === 'expanded' ? 'text-amber-300' : ''}`} />
        <span>{hudMode === 'closed' ? 'Chain HUD' : hudMode === 'mini' ? 'HUD Mini' : 'HUD Full'}</span>
      </button>
    </nav>
  );
};
