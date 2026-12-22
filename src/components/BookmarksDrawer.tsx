import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Swords,
  Trash2,
  Search,
  RefreshCw,
  Bell,
  BellOff,
  Zap,
  DollarSign,
  ShieldAlert,
  Play,
} from 'lucide-react';
import { InactiveTarget } from '../types/torn';
import { formatStatNumber, getDifficultyBadgeStyle, getCountryFlag } from '../utils/ffscouter';
import { calculateEstimatedMug, getHospitalStatus, calculateChainRespect } from '../utils/combatScouting';

export interface TargetRecordSummary {
  wins: number;
  losses: number;
  total: number;
  lastResult?: string;
}

interface BookmarksDrawerProps {
  bookmarkedTargets: InactiveTarget[];
  onSelectTarget: (target: InactiveTarget) => void;
  onToggleBookmark: (targetId: number) => void;
  onClearAll: () => void;
  onMarkAttacked?: (targetId: number) => void;
  onUpdateTag?: (targetId: number, tag: InactiveTarget['tag'] | undefined) => void;
  targetRecordsMap?: Record<number, TargetRecordSummary>;
  hospWatchIds?: number[];
  onToggleHospWatch?: (targetId: number) => void;
  onRefreshSaved?: () => void;
  isRefreshingSaved?: boolean;
}

type TagFilter = 'ALL' | 'READY' | 'High Value' | 'Easy Respect' | 'Farm' | 'Caution';
type QueueSort = 'READY_EASIEST' | 'HOSP_SOON' | 'HIGHEST_MUG' | 'MOST_INACTIVE' | 'LEVEL';

const TAG_OPTIONS: Array<NonNullable<InactiveTarget['tag']>> = [
  'High Value',
  'Easy Respect',
  'Farm',
  'Caution',
];

function getTagColor(tag: InactiveTarget['tag']): string {
  switch (tag) {
    case 'High Value':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'Easy Respect':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    case 'Farm':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'Caution':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    default:
      return 'bg-slate-800 text-slate-300 border-slate-700';
  }
}

export const BookmarksDrawer: React.FC<BookmarksDrawerProps> = ({
  bookmarkedTargets,
  onSelectTarget,
  onToggleBookmark,
  onClearAll,
  onMarkAttacked,
  onUpdateTag,
  targetRecordsMap,
  hospWatchIds = [],
  onToggleHospWatch,
  onRefreshSaved,
  isRefreshingSaved = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<TagFilter>('ALL');
  const [sortBy, setSortBy] = useState<QueueSort>('READY_EASIEST');
  const [, setTick] = useState(0);

  // Live 1s countdown ticker if any saved target is in Hospital
  const hasHospitalized = bookmarkedTargets.some((t) => t.status.state === 'Hospital');
  useEffect(() => {
    if (!hasHospitalized) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [hasHospitalized]);

  const isTargetReadyNow = (t: InactiveTarget) => {
    const state = (t.status.state || 'Okay').toLowerCase();
    const country = (t.country || 'Torn').toLowerCase();
    return state === 'okay' && country === 'torn';
  };

  const filteredTargets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookmarkedTargets
      .filter((t) => {
        if (q) {
          const matchesName = t.name.toLowerCase().includes(q);
          const matchesId = String(t.player_id).includes(q);
          const matchesFaction = (t.faction?.faction_name || '').toLowerCase().includes(q);
          const matchesNotes = (t.notes || '').toLowerCase().includes(q);
          if (!matchesName && !matchesId && !matchesFaction && !matchesNotes) return false;
        }
        if (tagFilter === 'READY') return isTargetReadyNow(t);
        if (tagFilter !== 'ALL') return t.tag === tagFilter;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'READY_EASIEST') {
          const aReady = isTargetReadyNow(a) ? 0 : 1;
          const bReady = isTargetReadyNow(b) ? 0 : 1;
          if (aReady !== bReady) return aReady - bReady;
          return a.ffScouter.estimatedTotalStats - b.ffScouter.estimatedTotalStats;
        }
        if (sortBy === 'HOSP_SOON') {
          const ah = a.status.state === 'Hospital' ? a.status.until || Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
          const bh = b.status.state === 'Hospital' ? b.status.until || Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER;
          if (ah !== bh) return ah - bh;
          return (isTargetReadyNow(a) ? 0 : 1) - (isTargetReadyNow(b) ? 0 : 1);
        }
        if (sortBy === 'HIGHEST_MUG') {
          return calculateEstimatedMug(b).maxMug - calculateEstimatedMug(a).maxMug;
        }
        if (sortBy === 'MOST_INACTIVE') {
          return b.daysOffline - a.daysOffline;
        }
        return b.level - a.level;
      });
  }, [bookmarkedTargets, searchQuery, tagFilter, sortBy]);

  const nextReadyTarget = useMemo(() => {
    return filteredTargets.find(isTargetReadyNow) || bookmarkedTargets.find(isTargetReadyNow) || null;
  }, [filteredTargets, bookmarkedTargets]);

  if (bookmarkedTargets.length === 0) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400 my-6">
        <Bookmark className="w-10 h-10 text-slate-600 mx-auto mb-3" />
        <h3 className="text-base font-bold text-white mb-1">No Saved Targets Yet</h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">
          Click the bookmark icon on any inactive target to save them to your custom attack queue.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 mb-6 text-slate-100 shadow-xl space-y-4">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2 flex-wrap">
          <Bookmark className="w-5 h-5 text-amber-400 fill-current" />
          <h3 className="text-base font-bold text-white">Saved Hit Queue</h3>
          <span className="text-xs px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/30 font-mono">
            {bookmarkedTargets.length} Targets
          </span>
          {hospWatchIds.length > 0 && (
            <span className="text-[11px] px-2 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/30 font-mono flex items-center gap-1">
              <Bell className="w-3 h-3" />
              {hospWatchIds.length} Watching
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onRefreshSaved && (
            <button
              onClick={onRefreshSaved}
              disabled={isRefreshingSaved}
              className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-mono text-sky-300 flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingSaved ? 'animate-spin' : ''}`} />
              <span>{isRefreshingSaved ? 'Refreshing...' : 'Refresh Status'}</span>
            </button>
          )}
          <button
            onClick={onClearAll}
            className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1 font-mono transition-colors px-2 py-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear All
          </button>
        </div>
      </div>

      {/* Launch Next Ready Target Bar */}
      {nextReadyTarget && (
        <div className="bg-gradient-to-r from-emerald-950/60 via-slate-950 to-red-950/50 border border-emerald-500/35 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-mono">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <Play className="w-4 h-4 text-emerald-400 fill-current" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-emerald-400 font-bold">
                Next Ready Target (Rapid Chain Launch)
              </div>
              <div className="text-sm font-bold text-white truncate">
                {nextReadyTarget.name}{' '}
                <span className="text-xs text-amber-400">Lvl {nextReadyTarget.level}</span>{' '}
                <span className="text-xs text-slate-400 font-normal">
                  · ~{formatStatNumber(nextReadyTarget.ffScouter.estimatedTotalStats)} BS · {nextReadyTarget.ffScouter.difficultyLabel}
                </span>
              </div>
            </div>
          </div>

          <a
            href={nextReadyTarget.attackUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onMarkAttacked?.(nextReadyTarget.player_id)}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-emerald-500 to-red-600 hover:from-emerald-400 hover:to-red-500 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-lg transition-all shrink-0"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>LAUNCH HIT</span>
          </a>
        </div>
      )}

      {/* Search, Tag Filters, Sort */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 font-mono">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'READY', ...TAG_OPTIONS] as TagFilter[]).map((tag) => {
            const active = tagFilter === tag;
            return (
              <button
                key={tag}
                onClick={() => setTagFilter(tag)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                  active
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {tag === 'ALL' ? 'All' : tag === 'READY' ? 'Ready Now' : tag}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search saved targets..."
              className="w-full sm:w-48 pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500/60"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as QueueSort)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-amber-500/60"
          >
            <option value="READY_EASIEST">Sort: Ready / Easiest</option>
            <option value="HOSP_SOON">Sort: Hosp Releasing Soon</option>
            <option value="HIGHEST_MUG">Sort: Highest Mug</option>
            <option value="MOST_INACTIVE">Sort: Most Inactive</option>
            <option value="LEVEL">Sort: Level</option>
          </select>
        </div>
      </div>

      {/* Cards Grid */}
      {filteredTargets.length === 0 ? (
        <div className="p-8 text-center text-xs font-mono text-slate-500 bg-slate-950/60 rounded-xl border border-slate-800">
          No saved targets match your current search or tag filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredTargets.map((target) => {
            const diffStyle = getDifficultyBadgeStyle(target.ffScouter.difficulty);
            const hosp = getHospitalStatus(target);
            const mug = calculateEstimatedMug(target);
            const isHospital = target.status.state === 'Hospital';
            const country = target.country || 'Torn';
            const isAbroad = target.status.state === 'Abroad' || country.toLowerCase() !== 'torn';
            const record = targetRecordsMap?.[target.player_id];
            const isRisky = Boolean(record && (record.losses > record.wins || record.losses >= 2));
            const isWatching = hospWatchIds.includes(target.player_id);

            return (
              <div
                key={target.player_id}
                onClick={() => onSelectTarget(target)}
                className={`bg-slate-950 p-3.5 rounded-xl border transition-colors cursor-pointer group flex flex-col justify-between ${
                  isRisky
                    ? 'border-rose-500/40 hover:border-rose-400/60'
                    : isTargetReadyNow(target)
                    ? 'border-emerald-500/25 hover:border-emerald-400/50'
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded bg-slate-900 border border-slate-800 font-bold text-amber-400 text-xs flex items-center justify-center shrink-0">
                        {target.level}
                      </span>
                      <span className="font-bold text-white text-sm group-hover:text-red-400 transition-colors truncate">
                        {target.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {onToggleHospWatch && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleHospWatch(target.player_id);
                          }}
                          className={`p-1 rounded transition-colors ${
                            isWatching
                              ? 'text-amber-300 bg-amber-500/15'
                              : 'text-slate-600 hover:text-amber-300'
                          }`}
                          title={isWatching ? 'Hospital release alert ON' : 'Alert when out of hospital'}
                        >
                          {isWatching ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleBookmark(target.player_id);
                        }}
                        className="text-slate-500 hover:text-rose-400 p-1"
                        title="Remove from Saved Hits"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Status + Location + W-L */}
                  <div className="flex items-center flex-wrap gap-1.5 text-[10px] font-mono mb-2">
                    {isHospital ? (
                      <span className="px-1.5 py-0.5 rounded bg-rose-950/80 text-rose-300 border border-rose-800/80 font-bold flex items-center gap-1">
                        HOSP · {hosp.formatted}
                        {hosp.readySoon && <Zap className="w-2.5 h-2.5 text-amber-300 animate-pulse" />}
                      </span>
                    ) : isAbroad ? (
                      <span className="px-1.5 py-0.5 rounded bg-sky-950/80 text-sky-300 border border-sky-800/80 font-bold">
                        {getCountryFlag(country)} {country}
                      </span>
                    ) : target.status.state === 'Jail' ? (
                      <span className="px-1.5 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-800/80 font-bold">
                        JAIL
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-800/80 font-bold">
                        OKAY
                      </span>
                    )}

                    {record && record.total > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded border font-bold inline-flex items-center gap-0.5 ${
                          isRisky
                            ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                            : 'bg-slate-900 text-emerald-300 border-slate-700'
                        }`}
                        title="Your recorded Win-Loss history against this target"
                      >
                        {isRisky && <ShieldAlert className="w-2.5 h-2.5" />}
                        {record.wins}-{record.losses}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-2">
                    <span>
                      Off: <strong className="text-amber-400">{target.daysOffline}d</strong>
                      {' · '}
                      <span className="text-emerald-400 inline-flex items-center gap-0.5">
                        <DollarSign className="w-3 h-3" />
                        {mug.label}
                      </span>
                    </span>
                    <div className="flex flex-col items-end gap-1">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${diffStyle.badgeBg}`}>
                        {target.ffScouter.difficultyLabel}
                      </span>
                      {(() => {
                        const respect = calculateChainRespect(target);
                        return (
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${respect.badgeBg}`}>
                            {respect.label}
                          </span>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Inline Tag Quick-Edit */}
                  {onUpdateTag && (
                    <div
                      className="mb-2 flex items-center gap-1.5 font-mono text-[10px]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        value={target.tag || ''}
                        onChange={(e) =>
                          onUpdateTag(
                            target.player_id,
                            (e.target.value || undefined) as InactiveTarget['tag'] | undefined
                          )
                        }
                        className={`px-2 py-0.5 rounded border text-[10px] font-bold focus:outline-none ${getTagColor(
                          target.tag
                        )} bg-slate-950`}
                      >
                        <option value="">No Tag</option>
                        {TAG_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                      <span className="text-slate-500">~{formatStatNumber(target.ffScouter.estimatedTotalStats)} BS</span>
                    </div>
                  )}

                  {target.notes && (
                    <p className="text-[11px] text-slate-400 italic bg-slate-900/80 p-2 rounded border border-slate-800/80 mb-2 line-clamp-2">
                      "{target.notes}"
                    </p>
                  )}
                </div>

                <a
                  href={target.attackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.stopPropagation();
                    onMarkAttacked?.(target.player_id);
                  }}
                  className="w-full py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs font-mono flex items-center justify-center gap-1.5 transition-colors shadow-md shadow-red-950/50 mt-2"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>ATTACK NOW</span>
                </a>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

