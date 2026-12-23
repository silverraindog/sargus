import React, { useState } from 'react';
import {
  Search,
  LayoutGrid,
  List,
  Clock,
  SlidersHorizontal,
  Cpu,
  Share2,
  Copy,
  Check,
  Zap,
  Bookmark,
  Plus,
  Trash2,
  Eye,
  Scale,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { FilterOptions, FilterPreset } from '../types/torn';

interface TargetFilterBarProps {
  filters: FilterOptions;
  onFilterChange: (updated: Partial<FilterOptions>) => void;
  onResetFilters: () => void;
  viewMode: 'table' | 'cards';
  setViewMode: (mode: 'table' | 'cards') => void;
  totalCount: number;
  filteredCount: number;
  onScanMoreLive?: () => void;
  isScanningLive?: boolean;
  onExportCsv?: () => void;
  onExportJson?: () => void;
  onCopyDiscord?: () => void;
  onCopyBBCode?: () => void;
  onToggleChainSaversOnly?: () => void;
  isChainSaversOnly?: boolean;
  filterPresets?: FilterPreset[];
  onApplyPreset?: (preset: FilterPreset) => void;
  onSavePreset?: (name: string) => void;
  onDeletePreset?: (id: string) => void;
  spyCount?: number;
  onOpenSpyModal?: () => void;
  compareCount?: number;
  onOpenCompareModal?: () => void;
}

export const TargetFilterBar: React.FC<TargetFilterBarProps> = ({
  filters,
  onFilterChange,
  onResetFilters,
  viewMode,
  setViewMode,
  totalCount,
  filteredCount,
  onScanMoreLive,
  isScanningLive,
  onExportCsv,
  onExportJson,
  onCopyDiscord,
  onCopyBBCode,
  onToggleChainSaversOnly,
  isChainSaversOnly = false,
  filterPresets = [],
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  spyCount = 0,
  onOpenSpyModal,
  compareCount = 0,
  onOpenCompareModal,
}) => {
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [showSavePreset, setShowSavePreset] = useState<boolean>(false);
  const [presetName, setPresetName] = useState<string>('');

  const handleCopyDiscord = () => {
    onCopyDiscord?.();
    setCopiedType('discord');
    setTimeout(() => setCopiedType(null), 2500);
  };

  const handleCopyBBCode = () => {
    onCopyBBCode?.();
    setCopiedType('bbcode');
    setTimeout(() => setCopiedType(null), 2500);
  };

  const handlePresetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = presetName.trim();
    if (!clean || !onSavePreset) return;
    onSavePreset(clean);
    setPresetName('');
    setShowSavePreset(false);
  };

  const activeAdvancedCount =
    (filters.difficultyFilter !== 'ALL' ? 1 : 0) +
    (filters.minLevel > 1 || filters.maxLevel < 100 ? 1 : 0) +
    filters.hiddenStatuses.length;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 mb-6 shadow-lg space-y-3.5 text-slate-100">
      {/* Search & Main Controls */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Search Bar */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filters.searchQuery}
            onChange={(e) => onFilterChange({ searchQuery: e.target.value })}
            placeholder="Search target by player name, User ID, or faction..."
            className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-700/80 rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-red-500 transition-colors"
          />
        </div>

        {/* Action Strip */}
        <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0 flex-wrap">
          {onToggleChainSaversOnly && (
            <button
              onClick={onToggleChainSaversOnly}
              className={`px-3 py-1.5 rounded-lg font-mono font-bold text-xs flex items-center gap-1.5 border transition-all cursor-pointer ${
                isChainSaversOnly
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md shadow-amber-950/50'
                  : 'bg-slate-950 hover:bg-slate-800 text-amber-300 border-amber-500/40'
              }`}
              title="Show only targets ready to hit right now in Torn City"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{isChainSaversOnly ? 'Chain Savers (On)' : 'Chain Savers'}</span>
            </button>
          )}

          {onOpenSpyModal && (
            <button
              type="button"
              onClick={onOpenSpyModal}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-indigo-500/40 text-indigo-300 font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              title="Import Spy Reports to override BS estimates"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Spies ({spyCount})</span>
            </button>
          )}

          {onOpenCompareModal && (
            <button
              type="button"
              onClick={onOpenCompareModal}
              disabled={compareCount < 2}
              className={`px-2.5 py-1.5 rounded-lg border font-mono text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                compareCount >= 2
                  ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400 text-amber-200'
                  : 'bg-slate-950 border-slate-800 text-slate-500 cursor-not-allowed'
              }`}
              title={
                compareCount >= 2
                  ? 'Compare selected targets side-by-side'
                  : 'Pick 2–3 targets using the scale icon in the list to compare'
              }
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Compare ({compareCount}/3)</span>
            </button>
          )}

          {onScanMoreLive && (
            <button
              onClick={onScanMoreLive}
              disabled={isScanningLive}
              className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 disabled:opacity-50 text-white font-mono font-bold text-xs flex items-center gap-1.5 shadow-md shadow-red-950/50 transition-all shrink-0 cursor-pointer"
              title="Query next batch of User IDs live from Torn API"
            >
              <Cpu className={`w-3.5 h-3.5 ${isScanningLive ? 'animate-spin' : ''}`} />
              <span>{isScanningLive ? 'Querying API...' : 'Fetch Live Targets'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            className={`px-2.5 py-1.5 rounded-lg border font-mono text-xs flex items-center gap-1.5 cursor-pointer ${
              showAdvanced || activeAdvancedCount > 0
                ? 'bg-red-500/15 border-red-500/40 text-red-200'
                : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters{activeAdvancedCount > 0 ? ` (${activeAdvancedCount})` : ''}</span>
            {showAdvanced ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
            <button
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded transition-colors ${
                viewMode === 'table' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
              title="Table View"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('cards')}
              className={`p-1.5 rounded transition-colors ${
                viewMode === 'cards' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
              title="Card View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Offline Duration & Saved Filter Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1 shrink-0 mr-1">
            <Clock className="w-3.5 h-3.5 text-red-400" /> OFFLINE:
          </span>

          {[
            { days: 30, label: '30d+' },
            { days: 60, label: '60d+' },
            { days: 90, label: '90d+' },
            { days: 180, label: '180d+' },
            { days: 365, label: '1y+' },
          ].map((item) => (
            <button
              key={item.days}
              onClick={() => onFilterChange({ minDaysOffline: item.days })}
              className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filters.minDaysOffline === item.days
                  ? 'bg-red-600 text-white font-bold shadow-md shadow-red-950/50'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-700 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}

          <div className="h-4 w-[1px] bg-slate-800 mx-1 hidden sm:block" />

          <button
            onClick={() => onFilterChange({ difficultyFilter: 'VERY_EASY' })}
            className="px-2.5 py-1 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-800 text-emerald-300 rounded-lg text-[11px] font-mono transition-colors cursor-pointer"
          >
            Very Easy
          </button>
          <button
            onClick={() => onFilterChange({ minDaysOffline: 60, difficultyFilter: 'VERY_EASY' })}
            className="px-2.5 py-1 bg-amber-950/80 hover:bg-amber-900 border border-amber-800 text-amber-300 rounded-lg text-[11px] font-mono transition-colors cursor-pointer"
          >
            Prime 60d+
          </button>

          {filterPresets.map((preset) => (
            <div
              key={preset.id}
              className="inline-flex items-center bg-slate-950 border border-indigo-500/30 rounded-lg overflow-hidden text-[11px] font-mono"
            >
              <button
                type="button"
                onClick={() => onApplyPreset?.(preset)}
                className="px-2 py-1 text-indigo-300 hover:bg-indigo-950/60 flex items-center gap-1 cursor-pointer"
              >
                <Bookmark className="w-2.5 h-2.5" />
                <span>{preset.name}</span>
              </button>
              {onDeletePreset && (
                <button
                  type="button"
                  onClick={() => onDeletePreset(preset.id)}
                  className="px-1.5 py-1 text-slate-500 hover:text-rose-400 hover:bg-slate-900 cursor-pointer"
                  title="Delete saved preset"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          ))}

          {onSavePreset && (
            <button
              type="button"
              onClick={() => setShowSavePreset((p) => !p)}
              className="px-2 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Save Preset</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 font-mono text-xs">
          <span className="text-slate-400 mr-1">
            <strong className="text-white">{filteredCount}</strong>/{totalCount}
          </span>
          {onCopyDiscord && (
            <button
              onClick={handleCopyDiscord}
              className="px-2 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-indigo-300 rounded text-[11px] flex items-center gap-1 cursor-pointer"
            >
              {copiedType === 'discord' ? <Check className="w-3 h-3 text-emerald-400" /> : <Share2 className="w-3 h-3" />}
              <span>{copiedType === 'discord' ? 'Copied' : 'Discord'}</span>
            </button>
          )}
          {onCopyBBCode && (
            <button
              onClick={handleCopyBBCode}
              className="px-2 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-amber-300 rounded text-[11px] flex items-center gap-1 cursor-pointer"
            >
              {copiedType === 'bbcode' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedType === 'bbcode' ? 'Copied' : 'BBCode'}</span>
            </button>
          )}
          {onExportCsv && (
            <button
              onClick={onExportCsv}
              className="px-2 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded text-[11px] cursor-pointer"
            >
              CSV
            </button>
          )}
          {onExportJson && (
            <button
              onClick={onExportJson}
              className="px-2 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded text-[11px] cursor-pointer"
            >
              JSON
            </button>
          )}
          <button
            onClick={onResetFilters}
            className="px-2 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded text-[11px] cursor-pointer"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Save Preset Inline Bar */}
      {showSavePreset && (
        <form onSubmit={handlePresetSubmit} className="flex items-center gap-2 pt-1 font-mono text-xs">
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Preset name (e.g. Fast Chain Savers)"
            className="flex-1 max-w-xs px-3 py-1.5 bg-slate-950 border border-indigo-500/40 rounded-lg text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-400"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
          >
            Save Current Filters
          </button>
        </form>
      )}

      {/* Collapsible Advanced Filters Grid */}
      {showAdvanced && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-800/80 text-xs">
          {/* Difficulty Filter */}
          <div>
            <label className="block text-slate-400 font-mono mb-1">FFScouter Difficulty</label>
            <select
              value={filters.difficultyFilter}
              onChange={(e) => onFilterChange({ difficultyFilter: e.target.value as any })}
              className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-red-500 font-mono"
            >
              <option value="ALL">All Difficulties</option>
              <option value="VERY_EASY">🟢 Very Easy (Free Hit)</option>
              <option value="EASY">🧪 Easy (High Respect)</option>
              <option value="MEDIUM">🟡 Medium (Fair Fight)</option>
              <option value="HARD">🟧 Hard (High Risk)</option>
              <option value="DANGER">🔴 Danger (Outmatched)</option>
            </select>
          </div>

          {/* Level Range Filter */}
          <div>
            <label className="block text-slate-400 font-mono mb-1">Target Level Range</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={100}
                value={filters.minLevel}
                onChange={(e) => onFilterChange({ minLevel: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                className="w-full px-2 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-center font-mono text-slate-200 focus:outline-none focus:border-red-500"
                placeholder="Min"
              />
              <span className="text-slate-600">-</span>
              <input
                type="number"
                min={1}
                max={100}
                value={filters.maxLevel}
                onChange={(e) => onFilterChange({ maxLevel: Math.min(100, parseInt(e.target.value, 10) || 100) })}
                className="w-full px-2 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-center font-mono text-slate-200 focus:outline-none focus:border-red-500"
                placeholder="Max"
              />
            </div>
          </div>

          {/* Hidden Statuses Filter */}
          <div className="relative">
            <label className="block text-slate-400 font-mono mb-1">Hide Statuses</label>
            <div className="flex flex-wrap gap-1">
              {(['Hospital', 'Jail', 'Traveling', 'Fallen', 'Abroad'] as const).map((status) => (
                <label key={status} className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10px] cursor-pointer hover:border-slate-600">
                  <input
                    type="checkbox"
                    checked={filters.hiddenStatuses.includes(status)}
                    onChange={(e) => {
                      const hiddenStatuses = e.target.checked
                        ? [...filters.hiddenStatuses, status]
                        : filters.hiddenStatuses.filter((s) => s !== status);
                      onFilterChange({ hiddenStatuses });
                    }}
                    className="accent-red-500"
                  />
                  {status}
                </label>
              ))}
            </div>
          </div>

          {/* Sort By Selector */}
          <div>
            <label className="block text-slate-400 font-mono mb-1 flex items-center justify-between">
              <span>Sort By</span>
              <button
                onClick={() => onFilterChange({ sortOrder: filters.sortOrder === 'asc' ? 'desc' : 'asc' })}
                className="text-red-400 hover:underline text-[10px] uppercase font-bold"
              >
                {filters.sortOrder === 'asc' ? '↑ Asc' : '↓ Desc'}
              </button>
            </label>
            <select
              value={filters.sortBy}
              onChange={(e) => onFilterChange({ sortBy: e.target.value as any })}
              className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-red-500 font-mono"
            >
              <option value="DAYS_OFFLINE">Days Offline (Longest First)</option>
              <option value="DIFFICULTY">FFScouter Difficulty (Easiest First)</option>
              <option value="EST_STATS">Estimated Stats (Lowest First)</option>
              <option value="LEVEL">Level</option>
              <option value="FAIR_FIGHT">Estimated Respect / FF Multiplier</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
};

