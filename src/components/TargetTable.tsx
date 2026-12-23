import React from 'react';
import { ExternalLink, Swords, Bookmark, Copy, Check, AlertTriangle, DollarSign, Zap, ShieldAlert, Eye, Scale } from 'lucide-react';
import { BattleStats, InactiveTarget, SpyReport } from '../types/torn';
import { formatStatNumber, getDifficultyBadgeStyle, getCountryFlag } from '../utils/ffscouter';
import { calculateEstimatedMug, getHospitalStatus, calculateChainRespect, simulateCombatOdds } from '../utils/combatScouting';

interface TargetTableProps {
  targets: InactiveTarget[];
  onSelectTarget: (target: InactiveTarget) => void;
  onToggleBookmark: (targetId: number) => void;
  onMarkAttacked: (targetId: number) => void;
  targetRecordsMap?: Record<number, { wins: number; losses: number; total: number; lastResult?: string }>;
  compact?: boolean;
  spyMap?: Record<number, SpyReport>;
  playerStats?: BattleStats | null;
  compareIds?: number[];
  onToggleCompare?: (targetId: number) => void;
}

export const TargetTable: React.FC<TargetTableProps> = ({
  targets,
  onSelectTarget,
  onToggleBookmark,
  onMarkAttacked,
  targetRecordsMap,
  compact = false,
  spyMap = {},
  playerStats = null,
  compareIds = [],
  onToggleCompare,
}) => {
  const [copiedId, setCopiedId] = React.useState<number | null>(null);

  const handleCopyLink = (target: InactiveTarget, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(target.attackUrl);
    setCopiedId(target.player_id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (targets.length === 0) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center text-slate-400 my-6">
        <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-3 opacity-80" />
        <h3 className="text-lg font-bold text-white mb-1">No Inactive Targets Match Your Filters</h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto mb-4">
          Try adjusting the offline duration threshold, broadening level ranges, or running a custom faction scan.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl mb-6">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs font-mono">
          <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase tracking-wider text-[11px]">
            <tr>
              <th className="py-3.5 px-4 font-semibold">Target Player</th>
              <th className="py-3.5 px-3 font-semibold">Status &amp; Location</th>
              <th className="py-3.5 px-3 font-semibold">Offline Time</th>
              <th className="py-3.5 px-3 font-semibold">Est. Battle Stats</th>
              <th className="py-3.5 px-3 font-semibold">FFScouter Difficulty</th>
              <th className="py-3.5 px-4 text-right font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {targets.map((target) => {
              const diffStyle = getDifficultyBadgeStyle(target.ffScouter.difficulty);
              const isHospital = target.status.state === 'Hospital';
              const isJail = target.status.state === 'Jail';
              const isTraveling = target.status.state === 'Traveling';
              const country = target.country || 'Torn';
              const flag = getCountryFlag(country);
              const isAbroad = target.status.state === 'Abroad' || country.toLowerCase() !== 'torn';
              const hosp = getHospitalStatus(target);
              const mug = calculateEstimatedMug(target);
              const spy = spyMap[target.player_id];
              const sim = simulateCombatOdds(playerStats, target, spy);
              const isComparing = compareIds.includes(target.player_id);

              return (
                <tr
                  key={target.player_id}
                  onClick={() => onSelectTarget(target)}
                  className="hover:bg-slate-800/50 transition-colors cursor-pointer group"
                >
                  {/* Target Player Column */}
                  <td className={compact ? 'py-1.5 px-3' : 'py-2.5 px-4'}>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleBookmark(target.player_id);
                        }}
                        className={`text-slate-600 hover:text-amber-400 transition-colors ${
                          target.isBookmarked ? 'text-amber-400' : ''
                        }`}
                        title="Bookmark target"
                      >
                        <Bookmark className="w-4 h-4 fill-current" />
                      </button>

                      <div className="w-7 h-7 rounded bg-slate-950 border border-slate-800 flex items-center justify-center font-bold text-amber-400 shrink-0">
                        {target.level}
                      </div>

                      <div>
                        <div className="flex items-center gap-1.5 font-sans font-bold text-slate-100 text-sm group-hover:text-red-400 transition-colors">
                          <span>{target.name}</span>
                          {spy && (
                            <span
                              className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 inline-flex items-center gap-0.5"
                              title="Verified spy battle stats"
                            >
                              <Eye className="w-2.5 h-2.5" />
                              SPIED
                            </span>
                          )}
                          <a
                            href={target.profileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-slate-500 hover:text-slate-300 transition-colors"
                            title="Open Torn Profile"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                          <span>ID: {target.player_id}</span>
                          <span>· Age: {target.age}d</span>
                          <span className="text-emerald-400 font-bold inline-flex items-center gap-0.5">
                            <DollarSign className="w-3 h-3 text-emerald-400" />
                            Mug: {mug.label}
                          </span>
                          {(() => {
                            const rec = targetRecordsMap?.[target.player_id];
                            if (!rec || rec.total <= 0) return null;
                            const isRisky = rec.losses > rec.wins || rec.losses >= 2;
                            return (
                              <span
                                className={`px-1.5 py-0.2 rounded text-[10px] font-bold border inline-flex items-center gap-0.5 ${
                                  isRisky
                                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                }`}
                                title={
                                  isRisky
                                    ? `Risky target: ${rec.wins}W-${rec.losses}L recorded`
                                    : `Attack record: ${rec.wins}W-${rec.losses}L`
                                }
                              >
                                {isRisky && <ShieldAlert className="w-2.5 h-2.5" />}
                                {rec.wins}W-{rec.losses}L{isRisky ? ' Risky' : ''}
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Status & Location Column */}
                  <td className={compact ? 'py-1.5 px-2.5' : 'py-2.5 px-3'}>
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isHospital && (
                          <div className="flex items-center gap-1">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-950/80 text-rose-400 border border-rose-800/80">
                              HOSPITAL
                            </span>
                            <span className="text-[10px] font-mono text-rose-300">
                              {hosp.formatted}
                            </span>
                            {hosp.readySoon && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 inline-flex items-center gap-0.5 animate-pulse">
                                <Zap className="w-2.5 h-2.5" /> Ready Soon
                              </span>
                            )}
                          </div>
                        )}
                        {isJail && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-950/80 text-amber-400 border border-amber-800/80">
                            JAIL
                          </span>
                        )}
                        {isTraveling && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-950/80 text-blue-400 border border-blue-800/80">
                            TRAVELING
                          </span>
                        )}
                        {isAbroad && !isTraveling && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-950/80 text-sky-400 border border-sky-800/80">
                            ABROAD
                          </span>
                        )}
                        {!isHospital && !isJail && !isTraveling && !isAbroad && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950/80 text-emerald-400 border border-emerald-800/80">
                            OKAY
                          </span>
                        )}

                        {/* Location / Country Tag */}
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-1 border ${
                            isAbroad
                              ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                              : 'bg-slate-800/80 text-slate-300 border-slate-700/80'
                          }`}
                          title={isAbroad ? `Abroad in ${country} (Cannot attack from Torn)` : 'In Torn City'}
                        >
                          <span>{flag}</span>
                          <span>{country}</span>
                        </span>
                      </div>

                      <div className="text-slate-400 text-[11px] truncate max-w-[150px]">
                        {target.faction ? target.faction.faction_name : 'No Faction'}
                      </div>
                    </div>
                  </td>

                  {/* Offline Time */}
                  <td className={compact ? 'py-1.5 px-2.5' : 'py-2.5 px-3'}>
                    <div className="font-bold text-amber-400 text-xs">
                      {target.daysOffline} days
                    </div>
                    {!compact && (
                      <div className="text-[10px] text-slate-500">
                        {target.last_action.relative || `${target.daysOffline}d ago`}
                      </div>
                    )}
                  </td>

                  {/* Estimated Battle Stats */}
                  <td className={compact ? 'py-1.5 px-2.5' : 'py-2.5 px-3'}>
                    <div className="font-bold text-slate-200 flex items-center gap-1.5">
                      <span>
                        {spy ? '' : '~'}
                        {formatStatNumber(target.ffScouter.estimatedTotalStats)}{' '}
                        <span className="text-slate-500 font-normal">BS</span>
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded border font-bold ${
                          sim.winProbability >= 75
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : sim.winProbability >= 48
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        }`}
                        title={`Estimated Win Probability: ${sim.winProbability}% (${sim.verdict})`}
                      >
                        {sim.winProbability}%
                      </span>
                    </div>
                    {!compact && (
                      <div className="text-[10px] text-slate-500">
                        {spy
                          ? `Spied · ~${sim.expectedTurns} turns`
                          : `Range: ${formatStatNumber(target.ffScouter.minEstStats)} - ${formatStatNumber(target.ffScouter.maxEstStats)}`}
                      </div>
                    )}
                  </td>

                  {/* Difficulty Badge */}
                  <td className={compact ? 'py-1.5 px-2.5' : 'py-2.5 px-3'}>
                    <div className={`inline-flex items-center gap-1.5 ${compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'} rounded-md border font-bold ${diffStyle.badgeBg}`}>
                      <span>{target.ffScouter.difficultyLabel}</span>
                    </div>
                    <div className={`${compact ? 'inline-flex ml-1.5' : 'mt-1 flex'} items-center gap-1.5 text-[10px] font-mono`}>
                      {(() => {
                        const respect = calculateChainRespect(target);
                        return (
                          <span className={`px-1.5 py-0.5 rounded font-bold border ${respect.badgeBg}`}>
                            {respect.label}
                          </span>
                        );
                      })()}
                    </div>
                  </td>

                  {/* Direct Attack Button */}
                  <td className={`${compact ? 'py-1.5 px-3' : 'py-2.5 px-4'} text-right`}>
                    <div className="flex items-center justify-end gap-1.5">
                      {onToggleCompare && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleCompare(target.player_id);
                          }}
                          className={`p-1.5 rounded border transition-colors cursor-pointer ${
                            isComparing
                              ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                              : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                          title={isComparing ? 'Remove from comparison' : 'Compare side-by-side (up to 3)'}
                        >
                          <Scale className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        onClick={(e) => handleCopyLink(target, e)}
                        className="p-1.5 rounded bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 transition-colors"
                        title="Copy direct attack link"
                      >
                        {copiedId === target.player_id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <a
                        href={target.attackUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkAttacked(target.player_id);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-red-600 to-rose-700 hover:from-red-500 hover:to-rose-600 text-white font-bold text-xs shadow-md shadow-red-950/60 border border-red-500/40 flex items-center gap-1.5 transition-all transform active:scale-95 whitespace-nowrap"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        <span>ATTACK</span>
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
