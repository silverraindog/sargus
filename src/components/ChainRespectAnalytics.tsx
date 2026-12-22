import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  Flame,
  TrendingUp,
  Shield,
  Award,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
  Crosshair,
  Filter,
  Users,
  Activity,
} from 'lucide-react';
import { InactiveTarget } from '../types/torn';
import { calculateChainRespect } from '../utils/combatScouting';

interface ChainRespectAnalyticsProps {
  targets: InactiveTarget[];
  onFilterByFaction?: (factionName: string) => void;
  onSelectTarget?: (target: InactiveTarget) => void;
}

type FactionSortKey = 'totalRespect' | 'count' | 'readyCount' | 'avgRespect' | 'avgMultiplier';

interface FactionSummary {
  name: string;
  factionId: number | null;
  count: number;
  readyCount: number;
  hospitalCount: number;
  totalRespect: number;
  avgRespect: number;
  avgMultiplier: number;
  multSampleCount: number;
  topRespect: number;
  sharePct: number;
}

interface RespectTierDatum {
  tier: string;
  range: string;
  count: number;
  color: string;
  respectSum: number;
}

const FACTION_BAR_COLORS = [
  '#10b981',
  '#34d399',
  '#6366f1',
  '#8b5cf6',
  '#a855f7',
  '#06b6d4',
  '#f59e0b',
  '#ec4899',
];

function isTargetReadyInTorn(target: InactiveTarget): boolean {
  const state = (target.status?.state || '').toLowerCase();
  const country = (target.country || 'Torn').toLowerCase();
  return state === 'okay' && (country === 'torn' || country === '');
}

const FactionTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ payload: FactionSummary }>;
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const f = payload[0].payload;
  return (
    <div className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 shadow-xl text-xs">
      <div className="font-semibold text-slate-100 mb-1.5 flex items-center gap-1.5">
        <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span className="truncate max-w-[180px]">{f.name}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px]">
        <span className="text-slate-400">Total Rep:</span>
        <span className="text-emerald-300 text-right font-semibold">{f.totalRespect.toFixed(2)}</span>
        <span className="text-slate-400">Targets:</span>
        <span className="text-slate-200 text-right">{f.count} ({f.readyCount} ready)</span>
        <span className="text-slate-400">Avg Rep:</span>
        <span className="text-purple-300 text-right">{f.avgRespect.toFixed(2)}</span>
        <span className="text-slate-400">Avg FF Mult:</span>
        <span className="text-amber-300 text-right">
          {f.multSampleCount > 0 ? `${f.avgMultiplier.toFixed(2)}x` : 'N/A'}
        </span>
        <span className="text-slate-400">Share:</span>
        <span className="text-indigo-300 text-right">{f.sharePct.toFixed(1)}%</span>
      </div>
    </div>
  );
};

const TierTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ payload: RespectTierDatum }>;
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const t = payload[0].payload;
  return (
    <div className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 shadow-xl text-xs">
      <div className="font-semibold text-slate-100 mb-1">{t.tier} ({t.range})</div>
      <div className="font-mono text-[11px] space-y-0.5">
        <div className="text-slate-300">Targets: <span className="text-white font-semibold">{t.count}</span></div>
        <div className="text-slate-300">Total Rep: <span className="text-emerald-300 font-semibold">{t.respectSum.toFixed(2)}</span></div>
      </div>
    </div>
  );
};

export const ChainRespectAnalytics: React.FC<ChainRespectAnalyticsProps> = ({
  targets,
  onFilterByFaction,
  onSelectTarget,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [scope, setScope] = useState<'all' | 'ready'>('all');
  const [sortKey, setSortKey] = useState<FactionSortKey>('totalRespect');
  const [sortDesc, setSortDesc] = useState(true);
  const [showAllFactions, setShowAllFactions] = useState(false);

  const analytics = useMemo(() => {
    const allWithRep = targets.map((target) => ({
      target,
      repInfo: calculateChainRespect(target),
      isReady: isTargetReadyInTorn(target),
      ffMult: target.ffScouter?.estimatedFFMultiplier || 0,
      hasFaction: Boolean(target.faction && target.faction.faction_id),
    }));

    const scoped = scope === 'ready' ? allWithRep.filter((item) => item.isReady) : allWithRep;

    const totalAllRespect = allWithRep.reduce((sum, item) => sum + item.repInfo.respect, 0);
    const totalReadyRespect = allWithRep
      .filter((item) => item.isReady)
      .reduce((sum, item) => sum + item.repInfo.respect, 0);
    const readyCountTotal = allWithRep.filter((item) => item.isReady).length;

    const totalPotentialRespect = scoped.reduce((sum, item) => sum + item.repInfo.respect, 0);
    const avgRespectPerHit = scoped.length > 0 ? totalPotentialRespect / scoped.length : 0;

    const multSamples = scoped.filter((item) => item.ffMult > 0);
    const avgMultiplier =
      multSamples.length > 0
        ? multSamples.reduce((sum, item) => sum + item.ffMult, 0) / multSamples.length
        : 0;
    const unavailableMultCount = scoped.length - multSamples.length;

    const factionBonusCount = scoped.filter((item) => item.hasFaction).length;
    const factionBonusPct = scoped.length > 0 ? (factionBonusCount / scoped.length) * 100 : 0;

    let bestTargetItem: (typeof scoped)[number] | null = null;
    for (const item of scoped) {
      if (!bestTargetItem || item.repInfo.respect > bestTargetItem.repInfo.respect) {
        bestTargetItem = item;
      }
    }

    // Status counts for scoped list
    const statusCounts = {
      okay: 0,
      hospital: 0,
      abroad: 0,
      jail: 0,
      other: 0,
    };
    for (const item of scoped) {
      const st = (item.target.status?.state || 'Okay').toLowerCase();
      if (st === 'okay' && item.isReady) statusCounts.okay += 1;
      else if (st === 'hospital') statusCounts.hospital += 1;
      else if (st === 'abroad' || st === 'traveling' || (item.target.country && item.target.country.toLowerCase() !== 'torn')) {
        statusCounts.abroad += 1;
      } else if (st === 'jail') statusCounts.jail += 1;
      else statusCounts.other += 1;
    }

    // Respect tier distribution
    const tierBuckets: RespectTierDatum[] = [
      { tier: 'Standard', range: '< 2.0 rep', count: 0, color: '#f59e0b', respectSum: 0 },
      { tier: 'Strong', range: '2.0–2.99 rep', count: 0, color: '#10b981', respectSum: 0 },
      { tier: 'Prime', range: '3.0+ rep', count: 0, color: '#a855f7', respectSum: 0 },
    ];
    for (const item of scoped) {
      const r = item.repInfo.respect;
      if (r >= 3.0) {
        tierBuckets[2].count += 1;
        tierBuckets[2].respectSum += r;
      } else if (r >= 2.0) {
        tierBuckets[1].count += 1;
        tierBuckets[1].respectSum += r;
      } else {
        tierBuckets[0].count += 1;
        tierBuckets[0].respectSum += r;
      }
    }

    // Faction aggregation
    const factionMap = new Map<
      string,
      {
        name: string;
        factionId: number | null;
        count: number;
        readyCount: number;
        hospitalCount: number;
        totalRespect: number;
        multSum: number;
        multSampleCount: number;
        topRespect: number;
      }
    >();

    for (const item of scoped) {
      const factionName = item.target.faction?.faction_name?.trim() || 'No Faction';
      const factionId = item.target.faction?.faction_id || null;
      const existing = factionMap.get(factionName);
      const isHosp = (item.target.status?.state || '').toLowerCase() === 'hospital';

      if (existing) {
        existing.count += 1;
        if (item.isReady) existing.readyCount += 1;
        if (isHosp) existing.hospitalCount += 1;
        existing.totalRespect += item.repInfo.respect;
        if (item.ffMult > 0) {
          existing.multSum += item.ffMult;
          existing.multSampleCount += 1;
        }
        if (item.repInfo.respect > existing.topRespect) {
          existing.topRespect = item.repInfo.respect;
        }
      } else {
        factionMap.set(factionName, {
          name: factionName,
          factionId,
          count: 1,
          readyCount: item.isReady ? 1 : 0,
          hospitalCount: isHosp ? 1 : 0,
          totalRespect: item.repInfo.respect,
          multSum: item.ffMult > 0 ? item.ffMult : 0,
          multSampleCount: item.ffMult > 0 ? 1 : 0,
          topRespect: item.repInfo.respect,
        });
      }
    }

    const factions: FactionSummary[] = Array.from(factionMap.values()).map((f) => ({
      name: f.name,
      factionId: f.factionId,
      count: f.count,
      readyCount: f.readyCount,
      hospitalCount: f.hospitalCount,
      totalRespect: Number(f.totalRespect.toFixed(2)),
      avgRespect: f.count > 0 ? Number((f.totalRespect / f.count).toFixed(2)) : 0,
      avgMultiplier:
        f.multSampleCount > 0 ? Number((f.multSum / f.multSampleCount).toFixed(2)) : 0,
      multSampleCount: f.multSampleCount,
      topRespect: f.topRespect,
      sharePct:
        totalPotentialRespect > 0
          ? Number(((f.totalRespect / totalPotentialRespect) * 100).toFixed(1))
          : 0,
    }));

    return {
      scopedCount: scoped.length,
      totalAllRespect,
      totalReadyRespect,
      readyCountTotal,
      totalPotentialRespect,
      avgRespectPerHit,
      avgMultiplier,
      multSampleCount: multSamples.length,
      unavailableMultCount,
      factionBonusCount,
      factionBonusPct,
      bestTargetItem,
      statusCounts,
      tierBuckets,
      factions,
    };
  }, [targets, scope]);

  const sortedFactions = useMemo(() => {
    const copy = [...analytics.factions];
    copy.sort((a, b) => {
      const valA = a[sortKey];
      const valB = b[sortKey];
      return sortDesc ? valB - valA : valA - valB;
    });
    return copy;
  }, [analytics.factions, sortKey, sortDesc]);

  const chartFactions = useMemo(() => {
    return [...analytics.factions]
      .sort((a, b) => b.totalRespect - a.totalRespect)
      .slice(0, 8)
      .map((f) => ({
        ...f,
        shortName: f.name.length > 16 ? `${f.name.slice(0, 15)}…` : f.name,
      }));
  }, [analytics.factions]);

  const displayedFactions = showAllFactions ? sortedFactions : sortedFactions.slice(0, 10);

  const handleSort = (key: FactionSortKey) => {
    if (sortKey === key) {
      setSortDesc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  if (targets.length === 0) return null;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-lg mb-6 overflow-hidden">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-800/80 bg-slate-900/90">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-slate-100 tracking-tight">
                Chain Respect Analytics
              </h3>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                {analytics.scopedCount} {analytics.scopedCount === 1 ? 'target' : 'targets'}
              </span>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                {analytics.factions.length} {analytics.factions.length === 1 ? 'faction' : 'factions'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-mono truncate">
              Potential respect, fair-fight multiplier &amp; faction breakdown for the active target list
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-2.5 py-1 text-[11px] font-mono rounded-md transition-colors cursor-pointer ${
                scope === 'all'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              All ({targets.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('ready')}
              className={`px-2.5 py-1 text-[11px] font-mono rounded-md transition-colors cursor-pointer ${
                scope === 'ready'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              Ready ({analytics.readyCountTotal})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-mono text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors cursor-pointer"
            aria-expanded={isExpanded}
          >
            {isExpanded ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                Hide
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                Show
              </>
            )}
          </button>
        </div>
      </div>

      {/* Quick KPI Summary (always visible even when collapsed) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 p-4">
        <div className="bg-slate-950/70 border border-slate-800/90 rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1">
            <span>Total Respect</span>
            <Flame className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-xl font-bold font-mono text-emerald-300 tabular-nums">
            {analytics.totalPotentialRespect.toFixed(1)}
            <span className="text-xs font-normal text-slate-400 ml-1">rep</span>
          </div>
          <div className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">
            {scope === 'all'
              ? `${analytics.totalReadyRespect.toFixed(1)} ready in Torn`
              : `of ${analytics.totalAllRespect.toFixed(1)} total roster`}
          </div>
        </div>

        <div className="bg-slate-950/70 border border-slate-800/90 rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1">
            <span>Avg Multiplier</span>
            <TrendingUp className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-xl font-bold font-mono text-amber-300 tabular-nums">
            {analytics.multSampleCount > 0 ? `${analytics.avgMultiplier.toFixed(2)}x` : 'N/A'}
          </div>
          <div className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">
            {analytics.unavailableMultCount > 0
              ? `${analytics.multSampleCount} active · ${analytics.unavailableMultCount} unavail.`
              : `across ${analytics.multSampleCount} targets`}
          </div>
        </div>

        <div className="bg-slate-950/70 border border-slate-800/90 rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1">
            <span>Avg Rep / Hit</span>
            <Crosshair className="w-3.5 h-3.5 text-purple-400" />
          </div>
          <div className="text-xl font-bold font-mono text-purple-300 tabular-nums">
            {analytics.avgRespectPerHit.toFixed(2)}
            <span className="text-xs font-normal text-slate-400 ml-1">rep</span>
          </div>
          <div className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">
            {analytics.tierBuckets[2].count} prime (3.0+) targets
          </div>
        </div>

        <div className="bg-slate-950/70 border border-slate-800/90 rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1">
            <span>Faction Bonus</span>
            <Shield className="w-3.5 h-3.5 text-indigo-400" />
          </div>
          <div className="text-xl font-bold font-mono text-indigo-300 tabular-nums">
            {analytics.factionBonusCount}
            <span className="text-xs font-normal text-slate-400 ml-1">
              ({analytics.factionBonusPct.toFixed(0)}%)
            </span>
          </div>
          <div className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">
            1.3x respect bonus eligible
          </div>
        </div>

        <div className="bg-slate-950/70 border border-slate-800/90 rounded-lg p-3 col-span-2 md:col-span-1">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1">
            <span>Top Target</span>
            <Award className="w-3.5 h-3.5 text-rose-400" />
          </div>
          {analytics.bestTargetItem ? (
            <button
              type="button"
              onClick={() => onSelectTarget?.(analytics.bestTargetItem!.target)}
              className="w-full text-left group cursor-pointer"
              title="Open target details"
            >
              <div className="text-sm font-bold text-slate-100 group-hover:text-emerald-300 transition-colors truncate">
                {analytics.bestTargetItem.target.name}{' '}
                <span className="text-[11px] font-mono font-normal text-slate-400">
                  Lv.{analytics.bestTargetItem.target.level}
                </span>
              </div>
              <div className="text-[11px] font-mono text-emerald-300 mt-0.5 truncate">
                {analytics.bestTargetItem.repInfo.label}
                {analytics.bestTargetItem.ffMult > 0
                  ? ` · ${analytics.bestTargetItem.ffMult.toFixed(2)}x FF`
                  : ''}
              </div>
            </button>
          ) : (
            <div className="text-xs font-mono text-slate-500 mt-1">No matching targets</div>
          )}
        </div>
      </div>

      {/* Detailed Charts & Faction Table */}
      {isExpanded && (
        <div className="px-4 pb-4 space-y-4">
          {analytics.scopedCount === 0 ? (
            <div className="bg-slate-950/60 border border-slate-800 rounded-lg py-8 text-center">
              <p className="text-sm text-slate-400 font-mono">
                No targets are currently Okay in Torn within the filtered list.
              </p>
              <button
                type="button"
                onClick={() => setScope('all')}
                className="mt-2.5 text-xs font-mono px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition-colors cursor-pointer"
              >
                Show All {targets.length} Targets
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Faction Potential Respect Bar Chart */}
                <div className="lg:col-span-8 bg-slate-950/60 border border-slate-800/90 rounded-lg p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h4 className="text-xs font-mono font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-emerald-400" />
                      Top Factions by Potential Respect
                    </h4>
                    {onFilterByFaction && (
                      <span className="text-[10px] font-mono text-slate-500">
                        Click a bar to filter
                      </span>
                    )}
                  </div>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartFactions}
                        layout="vertical"
                        margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                        <XAxis
                          type="number"
                          tick={{ fill: '#94a3b8', fontSize: 11 }}
                          axisLine={{ stroke: '#334155' }}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="shortName"
                          width={118}
                          tick={{ fill: '#cbd5e1', fontSize: 11 }}
                          axisLine={{ stroke: '#334155' }}
                          tickLine={false}
                        />
                        <Tooltip content={<FactionTooltip />} cursor={{ fill: 'rgba(51,65,85,0.28)' }} />
                        <Bar
                          dataKey="totalRespect"
                          radius={[0, 5, 5, 0]}
                          maxBarSize={24}
                          onClick={(data) => {
                            const barData = data as unknown as {
                              payload?: FactionSummary;
                              name?: string;
                            };
                            const factionName = barData?.payload?.name ?? barData?.name;
                            if (factionName && onFilterByFaction) {
                              onFilterByFaction(factionName);
                            }
                          }}
                          className={onFilterByFaction ? 'cursor-pointer' : ''}
                        >
                          {chartFactions.map((entry, idx) => (
                            <Cell
                              key={entry.name}
                              fill={
                                entry.name === 'No Faction'
                                  ? '#64748b'
                                  : FACTION_BAR_COLORS[idx % FACTION_BAR_COLORS.length]
                              }
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Respect Tier Distribution + Status Breakdown */}
                <div className="lg:col-span-4 bg-slate-950/60 border border-slate-800/90 rounded-lg p-3.5 flex flex-col justify-between">
                  <div>
                    <h4 className="text-xs font-mono font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5 mb-3">
                      <Activity className="w-3.5 h-3.5 text-purple-400" />
                      Respect Tier Distribution
                    </h4>
                    <div className="h-40">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={analytics.tierBuckets}
                          margin={{ top: 6, right: 8, left: -18, bottom: 2 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                          <XAxis
                            dataKey="tier"
                            tick={{ fill: '#cbd5e1', fontSize: 11 }}
                            axisLine={{ stroke: '#334155' }}
                            tickLine={false}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fill: '#94a3b8', fontSize: 11 }}
                            axisLine={{ stroke: '#334155' }}
                            tickLine={false}
                          />
                          <Tooltip content={<TierTooltip />} cursor={{ fill: 'rgba(51,65,85,0.28)' }} />
                          <Bar dataKey="count" radius={[5, 5, 0, 0]} maxBarSize={42}>
                            {analytics.tierBuckets.map((entry) => (
                              <Cell key={entry.tier} fill={entry.color} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Status Mini-Breakdown */}
                  <div className="mt-3 pt-3 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-[11px] font-mono">
                    <div className="flex items-center justify-between px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/20">
                      <span className="text-emerald-300">Ready</span>
                      <span className="font-semibold text-emerald-200">{analytics.statusCounts.okay}</span>
                    </div>
                    <div className="flex items-center justify-between px-2 py-1 rounded bg-rose-500/10 border border-rose-500/20">
                      <span className="text-rose-300">Hospital</span>
                      <span className="font-semibold text-rose-200">{analytics.statusCounts.hospital}</span>
                    </div>
                    <div className="flex items-center justify-between px-2 py-1 rounded bg-amber-500/10 border border-amber-500/20">
                      <span className="text-amber-300">Abroad</span>
                      <span className="font-semibold text-amber-200">{analytics.statusCounts.abroad}</span>
                    </div>
                    <div className="flex items-center justify-between px-2 py-1 rounded bg-slate-800/80 border border-slate-700/70">
                      <span className="text-slate-300">Jail / Other</span>
                      <span className="font-semibold text-slate-200">
                        {analytics.statusCounts.jail + analytics.statusCounts.other}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Faction Breakdown Table */}
              <div className="bg-slate-950/60 border border-slate-800/90 rounded-lg overflow-hidden">
                <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-800/80">
                  <span className="text-xs font-mono font-semibold text-slate-300 uppercase tracking-wider">
                    Faction Breakdown
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    Click column headers to sort
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-800/80 text-[10px] font-mono uppercase tracking-wider text-slate-400 bg-slate-900/60">
                        <th className="py-2 px-3.5">Faction</th>
                        <th className="py-2 px-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleSort('count')}
                            className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                          >
                            Targets
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2 px-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleSort('readyCount')}
                            className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                          >
                            Ready
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2 px-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleSort('totalRespect')}
                            className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                          >
                            Total Rep
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2 px-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleSort('avgRespect')}
                            className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                          >
                            Avg Rep
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2 px-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleSort('avgMultiplier')}
                            className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                          >
                            Avg FF
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                        </th>
                        <th className="py-2 px-3.5 text-right w-36">Rep Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono">
                      {displayedFactions.map((f) => (
                        <tr
                          key={f.name}
                          className="hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2 px-3.5 font-sans">
                            <div className="flex items-center gap-2 min-w-0">
                              {onFilterByFaction ? (
                                <button
                                  type="button"
                                  onClick={() => onFilterByFaction(f.name)}
                                  className="inline-flex items-center gap-1.5 text-left text-slate-200 hover:text-emerald-300 transition-colors cursor-pointer group truncate max-w-[220px]"
                                  title={
                                    f.name === 'No Faction'
                                      ? 'Clear faction search filter'
                                      : `Filter target list by ${f.name}`
                                  }
                                >
                                  <span className="truncate font-medium">{f.name}</span>
                                  <Filter className="w-3 h-3 text-slate-500 opacity-0 group-hover:opacity-100 shrink-0 transition-opacity" />
                                </button>
                              ) : (
                                <span className="text-slate-200 font-medium truncate max-w-[220px]">
                                  {f.name}
                                </span>
                              )}
                              {f.factionId ? (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 shrink-0">
                                  1.3x
                                </span>
                              ) : (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 shrink-0">
                                  1.0x
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2.5 text-right text-slate-200 tabular-nums">
                            {f.count}
                          </td>
                          <td className="py-2 px-2.5 text-right tabular-nums">
                            <span
                              className={
                                f.readyCount > 0 ? 'text-emerald-300 font-semibold' : 'text-slate-500'
                              }
                            >
                              {f.readyCount}
                            </span>
                          </td>
                          <td className="py-2 px-2.5 text-right text-emerald-300 font-semibold tabular-nums">
                            {f.totalRespect.toFixed(2)}
                          </td>
                          <td className="py-2 px-2.5 text-right text-purple-300 tabular-nums">
                            {f.avgRespect.toFixed(2)}
                          </td>
                          <td className="py-2 px-2.5 text-right text-amber-300 tabular-nums">
                            {f.multSampleCount > 0 ? `${f.avgMultiplier.toFixed(2)}x` : '—'}
                          </td>
                          <td className="py-2 px-3.5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <svg
                                viewBox="0 0 100 8"
                                preserveAspectRatio="none"
                                className="w-16 h-2 rounded-full overflow-hidden bg-slate-800 shrink-0"
                                aria-hidden="true"
                              >
                                <rect
                                  x="0"
                                  y="0"
                                  width={Math.min(100, Math.max(0, f.sharePct))}
                                  height="8"
                                  rx="4"
                                  fill={f.factionId ? '#10b981' : '#64748b'}
                                />
                              </svg>
                              <span className="text-[11px] text-slate-300 w-10 text-right tabular-nums">
                                {f.sharePct.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {sortedFactions.length > 10 && (
                  <div className="px-3.5 py-2 border-t border-slate-800/80 text-center">
                    <button
                      type="button"
                      onClick={() => setShowAllFactions((prev) => !prev)}
                      className="text-[11px] font-mono text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer"
                    >
                      {showAllFactions
                        ? 'Show top 10 factions'
                        : `Show all ${sortedFactions.length} factions`}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
