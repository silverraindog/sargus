import React from 'react';
import { Shield, Key, Crosshair, Bookmark, Search, History, Globe, Timer, Cloud, Keyboard, Flame } from 'lucide-react';
import { PlayerProfile, BattleStats } from '../types/torn';
import { formatStatNumber } from '../utils/ffscouter';
import { AutoRefreshDropdown } from './AutoRefreshDropdown';

interface HeaderProps {
  apiKey: string;
  onOpenKeyModal: () => void;
  playerProfile: PlayerProfile | null;
  playerStats: BattleStats | null;
  activeTab: 'targets' | 'scanner' | 'bookmarks' | 'history' | 'abroad';
  setActiveTab: (tab: 'targets' | 'scanner' | 'bookmarks' | 'history' | 'abroad') => void;
  bookmarkCount: number;
  historyCount: number;
  unreadAbroadAlertCount?: number;
  autoRefreshInterval: number;
  onAutoRefreshIntervalChange: (seconds: number) => void;
  onManualRefresh: () => Promise<void> | void;
  isRefreshing?: boolean;
  lastRefreshedAt?: number;
  onOpenChainTimer?: () => void;
  chainCount?: number;
  isChainTimerOpen?: boolean;
  onOpenBackupModal?: () => void;
  onOpenShortcutsModal?: () => void;
  isWarMode?: boolean;
  onToggleWarMode?: () => void;
  cloudSyncState?: 'off' | 'syncing' | 'synced' | 'error';
}

export const Header: React.FC<HeaderProps> = ({
  apiKey,
  onOpenKeyModal,
  playerProfile,
  playerStats,
  activeTab,
  setActiveTab,
  bookmarkCount,
  historyCount,
  unreadAbroadAlertCount = 0,
  autoRefreshInterval,
  onAutoRefreshIntervalChange,
  onManualRefresh,
  isRefreshing = false,
  lastRefreshedAt = 0,
  onOpenChainTimer,
  chainCount = 0,
  isChainTimerOpen = false,
  onOpenBackupModal,
  onOpenShortcutsModal,
  isWarMode = false,
  onToggleWarMode,
  cloudSyncState = 'off',
}) => {
  return (
    <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur-md sticky top-0 z-40 w-full">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-h-16 py-2 flex items-center justify-between flex-wrap gap-2">
        {/* Zone 1: Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-rose-600 to-red-800 flex items-center justify-center shadow-lg shadow-red-950/50 border border-red-500/30">
            <Crosshair className="w-5 h-5 text-white animate-pulse" />
          </div>
          <div>
            <a href="#" className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-red-400 transition-colors">
              SARGUS <span className="text-red-500">SCOUTER</span>
            </a>
            <p className="text-[10px] text-slate-400 -mt-1 font-mono tracking-wider">INACTIVE TARGET FINDER</p>
          </div>
        </div>

        {/* Zone 2: Navigation Links */}
        <nav className="hidden md:flex items-center gap-1 text-sm font-medium">
          <button
            onClick={() => setActiveTab('targets')}
            className={`px-3 py-1.5 rounded-md transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'targets'
                ? 'bg-red-500/10 text-red-400 border border-red-500/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Search className="w-4 h-4" />
            <span>Target Scout</span>
          </button>

          <button
            onClick={() => setActiveTab('scanner')}
            className={`px-3 py-1.5 rounded-md transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'scanner'
                ? 'bg-red-500/10 text-red-400 border border-red-500/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Faction Scanner</span>
          </button>

          <button
            onClick={() => setActiveTab('abroad')}
            className={`px-3 py-1.5 rounded-md transition-colors flex items-center gap-2 whitespace-nowrap relative ${
              activeTab === 'abroad'
                ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Globe className="w-4 h-4 text-indigo-400" />
            <span>Items Abroad</span>
            {unreadAbroadAlertCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 text-[10px] font-mono bg-amber-500 text-slate-950 font-bold rounded-full animate-pulse">
                {unreadAbroadAlertCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('bookmarks')}
            className={`px-3 py-1.5 rounded-md transition-colors flex items-center gap-2 whitespace-nowrap relative ${
              activeTab === 'bookmarks'
                ? 'bg-red-500/10 text-red-400 border border-red-500/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Bookmark className="w-4 h-4" />
            <span>Saved Hits</span>
            {bookmarkCount > 0 && (
              <span className="ml-1 px-1.5 py-0.2 text-[10px] font-mono bg-red-600 text-white rounded-full">
                {bookmarkCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`px-3 py-1.5 rounded-md transition-colors flex items-center gap-2 whitespace-nowrap relative ${
              activeTab === 'history'
                ? 'bg-red-500/10 text-red-400 border border-red-500/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <History className="w-4 h-4 text-emerald-400" />
            <span>Attack History</span>
            {historyCount > 0 && (
              <span className="ml-1 px-1.5 py-0.2 text-[10px] font-mono bg-emerald-600 text-white rounded-full">
                {historyCount}
              </span>
            )}
          </button>
        </nav>

        {/* Zone 3: Player Info, Auto Refresh & API Key Status */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Live Chain Timer Toggle */}
          {onOpenChainTimer && (
            <button
              onClick={onOpenChainTimer}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono font-bold transition-all flex items-center gap-1.5 ${
                isChainTimerOpen || chainCount > 0
                  ? 'bg-red-500/15 hover:bg-red-500/25 border-red-500/50 text-red-300 shadow-md shadow-red-950/40'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
              }`}
              title="Toggle Live 5-minute Chain Timer & Target Savers"
            >
              <Timer className="w-3.5 h-3.5 text-red-400" />
              <span className="hidden sm:inline">CHAIN</span>
              {chainCount > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-red-600 text-white text-[10px]">
                  {chainCount}
                </span>
              )}
            </button>
          )}

          {/* War Mode / Live Chain Run Toggle */}
          {onToggleWarMode && (
            <button
              onClick={onToggleWarMode}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                isWarMode
                  ? 'bg-red-600/25 hover:bg-red-600/35 border-red-400/70 text-red-200 shadow-md shadow-red-950/60'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
              }`}
              title="Toggle compact War Mode & One-Click Chain Run Bar (W)"
            >
              <Flame className={`w-3.5 h-3.5 ${isWarMode ? 'text-amber-300 animate-pulse' : 'text-red-400'}`} />
              <span className="hidden sm:inline">WAR</span>
            </button>
          )}

          {/* Cloud Backup & Sync Trigger */}
          {onOpenBackupModal && (
            <button
              onClick={onOpenBackupModal}
              className="relative p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-indigo-500/50 text-slate-300 hover:text-indigo-300 transition-colors cursor-pointer"
              title={
                cloudSyncState === 'synced'
                  ? 'Cloud auto-sync active — click to manage (B)'
                  : cloudSyncState === 'syncing'
                  ? 'Syncing changes to Firestore cloud… (B)'
                  : cloudSyncState === 'error'
                  ? 'Cloud sync issue — click to inspect (B)'
                  : 'Backup, cloud sync, and export/import data (B)'
              }
            >
              <Cloud className={`w-4 h-4 ${cloudSyncState === 'synced' ? 'text-emerald-400' : cloudSyncState === 'error' ? 'text-rose-400' : 'text-indigo-400'}`} />
              {cloudSyncState !== 'off' && (
                <span
                  className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full border border-slate-950 ${
                    cloudSyncState === 'synced'
                      ? 'bg-emerald-400'
                      : cloudSyncState === 'syncing'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-rose-400'
                  }`}
                />
              )}
            </button>
          )}

          {/* Keyboard Shortcuts Legend */}
          {onOpenShortcutsModal && (
            <button
              onClick={onOpenShortcutsModal}
              className="hidden sm:inline-flex p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-amber-500/50 text-slate-400 hover:text-amber-300 transition-colors"
              title="Keyboard shortcuts (?)"
              aria-label="Keyboard shortcuts"
            >
              <Keyboard className="w-4 h-4" />
            </button>
          )}

          {/* Auto Refresh Dropdown */}
          <AutoRefreshDropdown
            interval={autoRefreshInterval}
            onIntervalChange={onAutoRefreshIntervalChange}
            onManualRefresh={onManualRefresh}
            isRefreshing={isRefreshing}
            lastRefreshedAt={lastRefreshedAt}
          />

          {playerProfile && playerStats ? (
            <div className="hidden md:flex items-center gap-3 px-3 py-1 rounded-md bg-slate-900/80 border border-slate-800 text-xs text-slate-300 font-mono">
              <div>
                <span className="text-slate-500">PLAYER:</span>{' '}
                <span className="text-white font-semibold">{playerProfile.name}</span>{' '}
                <span className="text-amber-400 font-bold">Lvl {playerProfile.level}</span>
              </div>
              <div className="h-3 w-[1px] bg-slate-800" />
              <div>
                <span className="text-slate-500">BS:</span>{' '}
                <span className="text-emerald-400 font-bold">{formatStatNumber(playerStats.total)}</span>
              </div>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-md bg-slate-900/50 border border-slate-800 text-xs text-slate-400 font-mono">
              <span className="text-slate-500">PLAYER:</span>
              <span className="text-amber-400 font-semibold">Not Connected</span>
            </div>
          )}

          <button
            onClick={onOpenKeyModal}
            className={`px-3 py-1.5 rounded-lg border text-xs font-mono transition-all flex items-center gap-2 shrink-0 ${
              apiKey
                ? 'bg-slate-900 border-slate-700 hover:border-red-500/50 text-slate-200'
                : 'bg-gradient-to-r from-amber-600 to-red-600 border-amber-500 text-white font-extrabold shadow-lg shadow-red-950/80 animate-pulse'
            }`}
          >
            <Key className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden sm:inline">API KEY:</span>
            <span className="font-bold">
              {apiKey ? `${apiKey.substring(0, 4)}...${apiKey.slice(-3)}` : 'SET YOUR KEY'}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Navigation Bar */}
      <nav className="flex md:hidden items-center gap-1.5 overflow-x-auto px-4 pb-2 pt-0.5 text-xs font-medium border-t border-slate-900/80">
        {([
          { id: 'targets', label: 'Targets', icon: Search },
          { id: 'scanner', label: 'Faction', icon: Shield },
          { id: 'abroad', label: 'Items Abroad', icon: Globe, count: unreadAbroadAlertCount },
          { id: 'bookmarks', label: 'Saved', icon: Bookmark, count: bookmarkCount },
          { id: 'history', label: 'History', icon: History, count: historyCount },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                active
                  ? tab.id === 'abroad'
                    ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/40'
                    : 'bg-red-500/15 text-red-400 border border-red-500/40'
                  : 'text-slate-400 hover:text-white bg-slate-900/60 border border-slate-800/80'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {'count' in tab && tab.count > 0 && (
                <span className="text-[10px] font-mono bg-slate-800 text-white px-1.5 rounded-full">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
