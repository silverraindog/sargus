import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Flame,
  Swords,
  SkipForward,
  Play,
  Pause,
  RotateCcw,
  RefreshCw,
  Volume2,
  VolumeX,
  Zap,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  X,
  Radio,
  Minus,
  Plus,
} from 'lucide-react';
import { BattleStats, InactiveTarget, SpyReport } from '../types/torn';
import { calculateChainRespect, simulateCombatOdds } from '../utils/combatScouting';
import { formatStatNumber, getDifficultyBadgeStyle } from '../utils/ffscouter';
import { playStockAlertChime } from '../utils/abroadNotifications';
import { fetchFactionChain } from '../services/tornApi';

export type ChainHudMode = 'closed' | 'mini' | 'expanded';

interface ChainRunBarProps {
  targets: InactiveTarget[];
  hudMode: ChainHudMode;
  onHudModeChange: (mode: ChainHudMode) => void;
  onMarkAttacked: (targetId: number) => void;
  onSelectTarget: (target: InactiveTarget) => void;
  chainCount: number;
  onChainCountChange: (next: number) => void;
  apiKey?: string;
  playerStats?: BattleStats | null;
  spyMap?: Record<number, SpyReport>;
}

function isReadyInTorn(target: InactiveTarget): boolean {
  const state = (target.status?.state || 'Okay').toLowerCase();
  const country = (target.country || 'Torn').toLowerCase();
  return state === 'okay' && (country === 'torn' || country === '');
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const ChainRunBar: React.FC<ChainRunBarProps> = ({
  targets,
  hudMode,
  onHudModeChange,
  onMarkAttacked,
  onSelectTarget,
  chainCount,
  onChainCountChange,
  apiKey,
  playerStats = null,
  spyMap = {},
}) => {
  const isActive = hudMode !== 'closed';
  const [secondsLeft, setSecondsLeft] = useState<number>(300);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [skippedIds, setSkippedIds] = useState<number[]>([]);
  const [recentHitIds, setRecentHitIds] = useState<number[]>([]);
  const [queueMode, setQueueMode] = useState<'best_rep' | 'easiest' | 'saved_first'>('saved_first');
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isLiveSync, setIsLiveSync] = useState<boolean>(false);
  const [chainMod, setChainMod] = useState<number | null>(null);
  const warned90 = useRef(false);
  const warned45 = useRef(false);

  const syncLiveChain = useCallback(async () => {
    if (!apiKey) return;
    setIsSyncing(true);
    try {
      const { chain, error } = await fetchFactionChain(apiKey, true);
      if (!error && chain) {
        onChainCountChange(chain.current);
        setChainMod(chain.modifier || null);
        if (chain.cooldown > 0) {
          setSecondsLeft(chain.cooldown);
          setIsRunning(true);
        } else if (chain.timeout > 0) {
          setSecondsLeft(Math.min(300, chain.timeout));
          setIsRunning(true);
          if (chain.timeout > 90) warned90.current = false;
          if (chain.timeout > 45) warned45.current = false;
        } else {
          setIsRunning(false);
        }
      }
    } finally {
      setIsSyncing(false);
    }
  }, [apiKey, onChainCountChange]);

  // Countdown tick runs whenever HUD is active (mini or expanded)
  useEffect(() => {
    if (!isActive || !isRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        const next = Math.max(0, prev - 1);
        if (soundEnabled) {
          if (next === 90 && !warned90.current) {
            warned90.current = true;
            playStockAlertChime();
          } else if (next === 45 && !warned45.current) {
            warned45.current = true;
            playStockAlertChime();
          }
        }
        if (next === 0) setIsRunning(false);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isActive, isRunning, soundEnabled]);

  useEffect(() => {
    if (!isActive || !isLiveSync || !apiKey) return;
    syncLiveChain();
    const id = window.setInterval(syncLiveChain, 15_000);
    return () => window.clearInterval(id);
  }, [isActive, isLiveSync, apiKey, syncLiveChain]);

  const rankedQueue = useMemo(() => {
    const ready = targets.filter((t) => isReadyInTorn(t));
    const scored = ready.map((t) => {
      const rep = calculateChainRespect(t).respect;
      const isDiffSafe =
        t.ffScouter.difficulty === 'VERY_EASY' ||
        t.ffScouter.difficulty === 'EASY' ||
        t.ffScouter.difficulty === 'MEDIUM';
      const skipPenalty = skippedIds.includes(t.player_id) ? 1 : 0;
      const hitPenalty = recentHitIds.includes(t.player_id) ? 1 : 0;
      return { target: t, rep, isDiffSafe, skipPenalty, hitPenalty };
    });

    scored.sort((a, b) => {
      if (a.hitPenalty !== b.hitPenalty) return a.hitPenalty - b.hitPenalty;
      if (a.skipPenalty !== b.skipPenalty) return a.skipPenalty - b.skipPenalty;

      if (queueMode === 'saved_first') {
        const aBm = a.target.isBookmarked ? 0 : 1;
        const bBm = b.target.isBookmarked ? 0 : 1;
        if (aBm !== bBm) return aBm - bBm;
        if (a.isDiffSafe !== b.isDiffSafe) return a.isDiffSafe ? -1 : 1;
        return b.rep - a.rep;
      }
      if (queueMode === 'best_rep') {
        if (a.isDiffSafe !== b.isDiffSafe) return a.isDiffSafe ? -1 : 1;
        return b.rep - a.rep;
      }
      return a.target.ffScouter.estimatedTotalStats - b.target.ffScouter.estimatedTotalStats;
    });

    return scored.map((s) => s.target);
  }, [targets, skippedIds, recentHitIds, queueMode]);

  const currentTarget = rankedQueue[0] || null;
  const upcomingTargets = rankedQueue.slice(1, 4);

  const handleSkip = () => {
    if (!currentTarget) return;
    setSkippedIds((prev) => {
      const next = [...prev.filter((id) => id !== currentTarget.player_id), currentTarget.player_id];
      return next.length >= rankedQueue.length ? [] : next;
    });
  };

  const handleHitRecorded = (target: InactiveTarget) => {
    onMarkAttacked(target.player_id);
    setRecentHitIds((prev) => [
      target.player_id,
      ...prev.filter((id) => id !== target.player_id),
    ].slice(0, 20));
    onChainCountChange(chainCount + 1);
    setSecondsLeft(300);
    setIsRunning(true);
    warned90.current = false;
    warned45.current = false;
  };

  if (hudMode === 'closed') return null;

  const progressPct = Math.min(100, Math.max(0, (secondsLeft / 300) * 100));
  const timerUrgent = isRunning && secondsLeft <= 45;
  const timerWarn = isRunning && secondsLeft > 45 && secondsLeft <= 90;
  const barColor = timerUrgent ? '#f43f5e' : timerWarn ? '#f59e0b' : '#10b981';

  // Minimized floating timer pill + quick next-hit action
  if (hudMode === 'mini') {
    const sim = currentTarget ? simulateCombatOdds(playerStats, currentTarget, spyMap[currentTarget.player_id]) : null;
    return (
      <div className="fixed bottom-16 md:bottom-4 right-3 sm:right-5 z-40 w-[305px] max-w-[calc(100vw-24px)] bg-slate-950/95 backdrop-blur-md border border-red-500/40 rounded-2xl shadow-2xl shadow-black/80 overflow-hidden font-mono">
        <svg viewBox="0 0 100 2" preserveAspectRatio="none" className="w-full h-1 bg-slate-900 block" aria-hidden="true">
          <rect x="0" y="0" width={progressPct} height="2" fill={barColor} />
        </svg>
        <div className="p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flame className={`w-4 h-4 ${timerUrgent ? 'text-rose-400 animate-pulse' : 'text-red-400'}`} />
              <span className={`text-base font-extrabold tabular-nums ${timerUrgent ? 'text-rose-400' : timerWarn ? 'text-amber-300' : 'text-white'}`}>
                {formatClock(secondsLeft)}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/30 font-bold">
                #{chainCount}
              </span>
              {chainMod !== null && (
                <span className="text-[10px] text-purple-300 font-bold">{chainMod.toFixed(1)}x</span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsRunning((p) => !p)}
                className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
                title={isRunning ? 'Pause timer' : 'Start timer'}
              >
                {isRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 text-emerald-400" />}
              </button>
              <button
                type="button"
                onClick={() => onHudModeChange('expanded')}
                className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 cursor-pointer"
                title="Expand full War HUD"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onHudModeChange('closed')}
                className="p-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-white cursor-pointer"
                title="Close Chain HUD"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {currentTarget && (
            <div className="flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-xl px-2.5 py-1.5">
              <button
                type="button"
                onClick={() => onSelectTarget(currentTarget)}
                className="min-w-0 text-left flex-1 cursor-pointer"
              >
                <div className="text-xs font-sans font-bold text-white truncate">{currentTarget.name}</div>
                <div className="text-[10px] text-slate-400">
                  Lv.{currentTarget.level} · {sim ? `${sim.winProbability}%` : ''} · {calculateChainRespect(currentTarget).label}
                </div>
              </button>
              <a
                href={currentTarget.attackUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleHitRecorded(currentTarget)}
                className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-[10px] flex items-center gap-1 shrink-0"
              >
                <Swords className="w-3 h-3" />
                <span>Hit</span>
              </a>
            </div>
          )}
        </div>
      </div>
    );
  }

  const currentSim = currentTarget
    ? simulateCombatOdds(playerStats, currentTarget, spyMap[currentTarget.player_id])
    : null;

  return (
    <div className="fixed bottom-14 md:bottom-0 inset-x-0 z-40 px-2 pb-2 sm:px-4 sm:pb-3 pointer-events-none">
      <div className="max-w-7xl mx-auto pointer-events-auto bg-slate-950/95 backdrop-blur-md border border-red-500/40 rounded-2xl shadow-2xl shadow-black/80 overflow-hidden font-mono">
        {/* Top Timer Progress Strip */}
        <svg
          viewBox="0 0 100 1.6"
          preserveAspectRatio="none"
          className="w-full h-1.5 bg-slate-900 block"
          aria-hidden="true"
        >
          <rect x="0" y="0" width={progressPct} height="1.6" fill={barColor} />
        </svg>

        <div className="px-3 py-2.5 sm:px-4 sm:py-3 flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Zone 1: Chain Clock & Counter */}
          <div className="flex items-center justify-between lg:justify-start gap-3 shrink-0">
            <div className="flex items-center gap-2">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${
                  timerUrgent
                    ? 'bg-rose-500/20 border-rose-500/60 text-rose-400 animate-pulse'
                    : timerWarn
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-400'
                    : 'bg-red-500/15 border-red-500/40 text-red-400'
                }`}
              >
                <Flame className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-lg font-extrabold leading-none tabular-nums ${
                      timerUrgent
                        ? 'text-rose-400'
                        : timerWarn
                        ? 'text-amber-300'
                        : 'text-white'
                    }`}
                  >
                    {formatClock(secondsLeft)}
                  </span>
                  {chainMod !== null && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 font-bold">
                      {chainMod.toFixed(2)}x
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 mt-0.5 text-[10px] text-slate-400">
                  <span>CHAIN</span>
                  <button
                    type="button"
                    onClick={() => onChainCountChange(Math.max(0, chainCount - 1))}
                    className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Decrease chain count"
                  >
                    <Minus className="w-2.5 h-2.5" />
                  </button>
                  <span className="text-red-300 font-bold text-[11px] min-w-[2ch] text-center tabular-nums">
                    {chainCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => onChainCountChange(chainCount + 1)}
                    className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Increase chain count"
                  >
                    <Plus className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Timer Controls */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsRunning((p) => !p)}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
                title={isRunning ? 'Pause timer' : 'Start timer'}
              >
                {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSecondsLeft(300);
                  warned90.current = false;
                  warned45.current = false;
                }}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer"
                title="Reset timer to 5:00"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSoundEnabled((p) => !p)}
                className={`p-1.5 rounded-lg border cursor-pointer ${
                  soundEnabled
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-900 border-slate-700 text-slate-500'
                }`}
                title="Toggle 90s/45s warning chimes"
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
              {apiKey && (
                <button
                  type="button"
                  onClick={() => setIsLiveSync((p) => !p)}
                  className={`p-1.5 rounded-lg border cursor-pointer ${
                    isLiveSync
                      ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300'
                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                  }`}
                  title={isLiveSync ? 'Stop live faction chain sync' : 'Auto-sync live faction chain'}
                >
                  {isSyncing ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Radio className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="hidden lg:block h-9 w-[1px] bg-slate-800 shrink-0" />

          {/* Zone 2: Next Up Target + One-Click Attack */}
          <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-2.5">
            {currentTarget ? (
              <>
                <button
                  type="button"
                  onClick={() => onSelectTarget(currentTarget)}
                  className="flex-1 min-w-0 text-left bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 hover:border-slate-700 rounded-xl px-3 py-2 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-amber-400 font-bold text-xs shrink-0">
                    {currentTarget.level}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] uppercase tracking-wider text-emerald-400 font-bold">
                        Next Hit
                      </span>
                      {currentTarget.isBookmarked && (
                        <span className="text-[9px] px-1 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          Saved
                        </span>
                      )}
                      <span className="text-sm font-sans font-bold text-white truncate">
                        {currentTarget.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5 flex-wrap">
                      <span>
                        {spyMap[currentTarget.player_id] ? '' : '~'}
                        {formatStatNumber(currentTarget.ffScouter.estimatedTotalStats)} BS
                      </span>
                      {currentSim && (
                        <span className="text-emerald-300 font-bold">{currentSim.winProbability}% win</span>
                      )}
                      <span
                        className={`px-1.5 rounded border font-bold ${
                          getDifficultyBadgeStyle(currentTarget.ffScouter.difficulty).badgeBg
                        }`}
                      >
                        {currentTarget.ffScouter.difficultyLabel}
                      </span>
                      <span
                        className={`px-1.5 rounded border font-bold ${
                          calculateChainRespect(currentTarget).badgeBg
                        }`}
                      >
                        {calculateChainRespect(currentTarget).label}
                      </span>
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleSkip}
                    className="px-2.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white text-[11px] flex items-center gap-1 cursor-pointer"
                    title="Skip to next ready target"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Skip</span>
                  </button>

                  <a
                    href={currentTarget.attackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleHitRecorded(currentTarget)}
                    className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-extrabold text-xs border border-red-400/50 shadow-lg shadow-red-950/70 flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap"
                  >
                    <Swords className="w-4 h-4" />
                    <span>ATTACK &amp; NEXT</span>
                    <Zap className="w-3.5 h-3.5 text-amber-300" />
                  </a>
                </div>
              </>
            ) : (
              <div className="flex-1 text-xs text-slate-400 bg-slate-900/70 border border-slate-800 rounded-xl px-3 py-2.5">
                No ready targets in Torn right now. Adjust filters or scan a faction roster.
              </div>
            )}
          </div>

          {/* Zone 3: Upcoming Queue, Mode Picker & Minimize/Close */}
          <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0">
            {upcomingTargets.length > 0 && (
              <div className="hidden xl:flex items-center gap-1 text-[10px] text-slate-400">
                <ChevronRight className="w-3 h-3 text-slate-600" />
                {upcomingTargets.map((t) => (
                  <button
                    key={t.player_id}
                    type="button"
                    onClick={() => onSelectTarget(t)}
                    className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white truncate max-w-[100px] cursor-pointer"
                    title={`Lv.${t.level} ${t.name} · ${calculateChainRespect(t).label}`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            )}

            <select
              value={queueMode}
              onChange={(e) => setQueueMode(e.target.value as typeof queueMode)}
              className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-200 focus:outline-none focus:border-red-500 cursor-pointer"
              title="Queue prioritization strategy"
              aria-label="Queue prioritization strategy"
            >
              <option value="saved_first">Saved First</option>
              <option value="best_rep">Best Respect</option>
              <option value="easiest">Easiest BS</option>
            </select>

            <button
              type="button"
              onClick={() => onHudModeChange('mini')}
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              title="Minimize to compact timer pill"
              aria-label="Minimize Chain HUD"
            >
              <ChevronDown className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onHudModeChange('closed')}
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-white cursor-pointer"
              title="Exit Chain HUD (W)"
              aria-label="Close Chain HUD"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
