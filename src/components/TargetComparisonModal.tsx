import React from 'react';
import { X, Swords, Scale, Eye, Award, DollarSign, Clock } from 'lucide-react';
import { BattleStats, InactiveTarget, SpyReport } from '../types/torn';
import {
  calculateChainRespect,
  calculateEstimatedMug,
  getHospitalStatus,
  simulateCombatOdds,
} from '../utils/combatScouting';
import { formatStatNumber, getDifficultyBadgeStyle } from '../utils/ffscouter';

interface TargetComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  targets: InactiveTarget[];
  playerStats: BattleStats | null;
  spyMap: Record<number, SpyReport>;
  onRemoveCompare: (id: number) => void;
  onMarkAttacked: (id: number) => void;
}

export const TargetComparisonModal: React.FC<TargetComparisonModalProps> = ({
  isOpen,
  onClose,
  targets,
  playerStats,
  spyMap,
  onRemoveCompare,
  onMarkAttacked,
}) => {
  if (!isOpen || targets.length === 0) return null;

  const sims = targets.map((t) => simulateCombatOdds(playerStats, t, spyMap[t.player_id]));
  const bestWinPct = Math.max(...sims.map((s) => s.winProbability));
  const bestRoi = Math.max(...sims.map((s) => s.energyRoi));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto font-mono"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-amber-500/40 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Target Side-by-Side Comparison ({targets.length})</h2>
              <p className="text-[11px] text-slate-400">
                Compare win probability, energy ROI, expected turns, and loot side-by-side before attacking.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          {targets.map((target, idx) => {
            const spy = spyMap[target.player_id];
            const sim = sims[idx];
            const respect = calculateChainRespect(target);
            const mug = calculateEstimatedMug(target);
            const hosp = getHospitalStatus(target);
            const diffStyle = getDifficultyBadgeStyle(target.ffScouter.difficulty);
            const isBestOdds = sim.winProbability === bestWinPct && targets.length > 1;
            const isBestRoi = sim.energyRoi === bestRoi && targets.length > 1;

            return (
              <div
                key={target.player_id}
                className={`bg-slate-950/90 border rounded-xl p-4 flex flex-col justify-between gap-3 ${
                  isBestRoi ? 'border-emerald-500/60 ring-1 ring-emerald-500/30' : 'border-slate-800'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-800">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-sans font-bold text-white">{target.name}</span>
                        {spy && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 inline-flex items-center gap-0.5 font-bold">
                            <Eye className="w-2.5 h-2.5" />
                            SPIED
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Lv.{target.level} · #{target.player_id}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveCompare(target.player_id)}
                      className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                      title="Remove from comparison"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Win Probability Meter */}
                  <div className="bg-slate-900 border border-slate-800 rounded-lg p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Win Odds</span>
                      <span
                        className={`font-extrabold ${
                          sim.winProbability >= 75
                            ? 'text-emerald-400'
                            : sim.winProbability >= 48
                            ? 'text-amber-300'
                            : 'text-rose-400'
                        }`}
                      >
                        {sim.winProbability}% ({sim.verdict})
                        {isBestOdds ? ' ★' : ''}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          sim.winProbability >= 75
                            ? 'bg-emerald-500'
                            : sim.winProbability >= 48
                            ? 'bg-amber-400'
                            : 'bg-rose-500'
                        }`}
                        style={{ width: `${sim.winProbability}%` }}
                      />
                    </div>
                    <div className="text-[10px] text-slate-400 flex items-center justify-between">
                      <span>Est. {sim.expectedTurns} turns</span>
                      <span className={isBestRoi ? 'text-emerald-300 font-bold' : 'text-slate-300'}>
                        ROI: {sim.energyRoi.toFixed(1)} rep/100E
                      </span>
                    </div>
                  </div>

                  {/* Key Metrics */}
                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">{spy ? 'Exact Spied BS' : 'Est. Battle Stats'}</span>
                      <span className="text-white font-bold">
                        {spy ? '' : '~'}
                        {formatStatNumber(target.ffScouter.estimatedTotalStats)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Difficulty</span>
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${diffStyle.badgeBg}`}>
                        {target.ffScouter.difficultyLabel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 flex items-center gap-1">
                        <Award className="w-3 h-3 text-purple-400" /> Chain Respect
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${respect.badgeBg}`}>
                        {respect.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 flex items-center gap-1">
                        <DollarSign className="w-3 h-3 text-emerald-400" /> Mug Est.
                      </span>
                      <span className="text-emerald-400 font-bold">{mug.label}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-amber-400" /> Status
                      </span>
                      <span className={hosp.isHospital ? 'text-rose-400' : 'text-emerald-300'}>
                        {hosp.isHospital ? hosp.formatted : `${target.status.state} · ${target.country || 'Torn'}`}
                      </span>
                    </div>
                  </div>
                </div>

                <a
                  href={target.attackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onMarkAttacked(target.player_id)}
                  className="w-full py-2 rounded-lg bg-gradient-to-r from-red-600 to-rose-700 hover:from-red-500 hover:to-rose-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-red-950/60 border border-red-500/40"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>ATTACK {target.name}</span>
                </a>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
