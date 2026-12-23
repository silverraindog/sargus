import React from 'react';
import { ExternalLink, Swords, Bookmark, Copy, Check, Clock, DollarSign, Eye, Scale } from 'lucide-react';
import { BattleStats, InactiveTarget, SpyReport } from '../types/torn';
import { formatStatNumber, getDifficultyBadgeStyle, getCountryFlag } from '../utils/ffscouter';
import { calculateEstimatedMug, getHospitalStatus, calculateChainRespect, simulateCombatOdds } from '../utils/combatScouting';

interface TargetGridProps {
  targets: InactiveTarget[];
  onSelectTarget: (target: InactiveTarget) => void;
  onToggleBookmark: (targetId: number) => void;
  onMarkAttacked: (targetId: number) => void;
  compact?: boolean;
  spyMap?: Record<number, SpyReport>;
  playerStats?: BattleStats | null;
  compareIds?: number[];
  onToggleCompare?: (targetId: number) => void;
}

export const TargetGrid: React.FC<TargetGridProps> = ({
  targets,
  onSelectTarget,
  onToggleBookmark,
  onMarkAttacked,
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

  return (
    <div className={`grid grid-cols-1 md:grid-cols-2 ${compact ? 'lg:grid-cols-4 gap-2.5' : 'lg:grid-cols-3 gap-3'} mb-6`}>
      {targets.map((target) => {
        const diffStyle = getDifficultyBadgeStyle(target.ffScouter.difficulty);
        const ps = target.personalstats || {};
        const country = target.country || 'Torn';
        const flag = getCountryFlag(country);
        const isAbroad = target.status.state === 'Abroad' || country.toLowerCase() !== 'torn';
        const hosp = getHospitalStatus(target);
        const mug = calculateEstimatedMug(target);
        const spy = spyMap[target.player_id];
        const sim = simulateCombatOdds(playerStats, target, spy);
        const isComparing = compareIds.includes(target.player_id);

        return (
          <div
            key={target.player_id}
            onClick={() => onSelectTarget(target)}
            className={`bg-slate-900 border border-slate-800 rounded-xl ${compact ? 'p-3' : 'p-3.5'} shadow-lg hover:border-slate-700 transition-all cursor-pointer flex flex-col justify-between group`}
          >
            <div>
              {/* Card Header */}
              <div className={`flex items-start justify-between gap-2.5 ${compact ? 'pb-2' : 'pb-2.5'} border-b border-slate-800`}>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center font-bold text-amber-400 text-base shrink-0">
                    {target.level}
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-base group-hover:text-red-400 transition-colors flex items-center gap-1.5 flex-wrap">
                      <span>{target.name}</span>
                      {spy && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 inline-flex items-center gap-0.5">
                          <Eye className="w-2.5 h-2.5" />
                          SPIED
                        </span>
                      )}
                      <a
                        href={target.profileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-slate-500 hover:text-slate-300"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-slate-400 font-mono mt-0.5">
                      <span>ID: {target.player_id}</span>
                      <span>·</span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] inline-flex items-center gap-1 border ${
                          isAbroad
                            ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                            : 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                        title={isAbroad ? `Abroad in ${country}` : 'In Torn City'}
                      >
                        <span>{flag}</span>
                        <span>{country}</span>
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleBookmark(target.player_id);
                  }}
                  className={`text-slate-600 hover:text-amber-400 transition-colors p-1 ${
                    target.isBookmarked ? 'text-amber-400' : ''
                  }`}
                >
                  <Bookmark className="w-5 h-5 fill-current" />
                </button>
              </div>

              {/* Status & Offline Badge */}
              <div className="flex items-center justify-between gap-2 my-3">
                <div className="flex items-center gap-1.5 text-xs text-slate-300 font-mono">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Inactive:</span>
                  <span className="font-bold text-amber-400">{target.daysOffline} days</span>
                </div>

                <div className="flex items-center gap-1.5">
                  {hosp.isHospital && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-950 text-rose-300 border border-rose-800">
                      {hosp.formatted}
                    </span>
                  )}
                  <div className={`px-2.5 py-0.5 rounded text-[10px] font-mono font-bold border ${diffStyle.badgeBg}`}>
                    {target.ffScouter.difficultyLabel}
                  </div>
                </div>
              </div>

              {/* Stat breakdown box */}
              <div className={`bg-slate-950/80 ${compact ? 'p-2 space-y-1 mb-2.5' : 'p-2.5 space-y-1.5 mb-3'} rounded-lg border border-slate-800/80 font-mono text-xs`}>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">{spy ? 'SPIED STATS:' : 'EST. BATTLE STATS:'}</span>
                  <span className="text-emerald-400 font-extrabold text-sm">
                    {spy ? '' : '~'}
                    {formatStatNumber(target.ffScouter.estimatedTotalStats)} BS · {sim.winProbability}%
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">Chain Respect:</span>
                  {(() => {
                    const respect = calculateChainRespect(target);
                    return (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${respect.badgeBg}`}>
                        {respect.label}
                      </span>
                    );
                  })()}
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">Mug Potential:</span>
                  <span className="text-emerald-400 font-bold flex items-center gap-0.5">
                    <DollarSign className="w-3 h-3 text-emerald-400" />
                    {mug.label}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">Confidence:</span>
                  <span className="text-slate-300 font-semibold">{target.ffScouter.confidence}</span>
                </div>
                {target.faction && (
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">Faction:</span>
                    <span className="text-red-400 font-semibold truncate max-w-[130px]">{target.faction.faction_name}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Attack Action Bar */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
              {onToggleCompare && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleCompare(target.player_id);
                  }}
                  className={`px-2 py-1.5 rounded-lg border text-xs font-mono flex items-center gap-1 transition-colors cursor-pointer ${
                    isComparing
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-slate-950 hover:bg-slate-800 text-slate-300 border-slate-800'
                  }`}
                  title={isComparing ? 'Remove from comparison' : 'Compare target'}
                >
                  <Scale className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                onClick={(e) => handleCopyLink(target, e)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 text-xs font-mono border border-slate-800 flex items-center gap-1 transition-colors"
                title="Copy attack link"
              >
                {copiedId === target.player_id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Link</span>
                  </>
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
                className="flex-1 py-2 rounded-lg bg-gradient-to-r from-red-600 to-rose-700 hover:from-red-500 hover:to-rose-600 text-white font-bold text-xs text-center shadow-md shadow-red-950/60 border border-red-500/40 flex items-center justify-center gap-2 transition-all transform active:scale-95"
              >
                <Swords className="w-4 h-4" />
                <span>ATTACK TARGET</span>
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
};
