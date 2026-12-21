import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Timer,
  Swords,
  Volume2,
  VolumeX,
  Play,
  Pause,
  RotateCcw,
  ExternalLink,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  X,
  Zap,
  RefreshCw,
  Radio,
} from 'lucide-react';
import { InactiveTarget } from '../types/torn';
import { formatStatNumber } from '../utils/ffscouter';
import { playStockAlertChime } from '../utils/abroadNotifications';
import { fetchFactionChain } from '../services/tornApi';

interface ChainTimerWidgetProps {
  targets: InactiveTarget[];
  onMarkAttacked: (targetId: number) => void;
  isOpen: boolean;
  onClose: () => void;
  chainCount?: number;
  onChainCountChange?: (count: number) => void;
  apiKey?: string;
}

const STORAGE_CHAIN_KEY = 'sargus_chain_timer_state';

export const ChainTimerWidget: React.FC<ChainTimerWidgetProps> = ({
  targets,
  onMarkAttacked,
  isOpen,
  onClose,
  chainCount: externalChainCount,
  onChainCountChange,
  apiKey,
}) => {
  const [chainCount, setChainCount] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CHAIN_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return parsed.chainCount ?? 0;
      }
    } catch {
      // fallback
    }
    return externalChainCount ?? 0;
  });

  const [secondsRemaining, setSecondsRemaining] = useState<number>(300); // 5 minutes
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [isLiveSync, setIsLiveSync] = useState<boolean>(false);
  const [isSyncingChain, setIsSyncingChain] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [chainMax, setChainMax] = useState<number | null>(null);
  const [chainModifier, setChainModifier] = useState<number | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);
  const warned90sRef = useRef<boolean>(false);
  const warned45sRef = useRef<boolean>(false);

  // Sync external changes
  useEffect(() => {
    if (externalChainCount !== undefined && externalChainCount !== chainCount) {
      setChainCount(externalChainCount);
    }
  }, [externalChainCount]);

  // Persist chain count
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_CHAIN_KEY,
        JSON.stringify({ chainCount, audioEnabled })
      );
    } catch {
      // ignore
    }
  }, [chainCount, audioEnabled]);

  const syncChainNow = useCallback(async () => {
    if (!apiKey) {
      setSyncError('Set your Torn API key to sync live faction chain.');
      return;
    }
    setIsSyncingChain(true);
    setSyncError(null);
    try {
      const { chain: info, error: fetchErr } = await fetchFactionChain(apiKey, true);
      if (fetchErr || !info) {
        setSyncError(fetchErr || 'No active faction chain data available.');
        return;
      }
      setChainCount(info.current);
      onChainCountChange?.(info.current);
      setChainMax(info.max || null);
      setChainModifier(info.modifier || null);
      setCooldownSeconds(Math.max(0, info.cooldown || 0));

      if (info.cooldown > 0) {
        setSecondsRemaining(Math.max(0, info.cooldown));
        setIsRunning(true);
      } else if (info.timeout > 0) {
        setSecondsRemaining(Math.min(300, Math.max(0, info.timeout)));
        setIsRunning(true);
        if (info.timeout > 90) warned90sRef.current = false;
        if (info.timeout > 45) warned45sRef.current = false;
      } else {
        setSecondsRemaining(0);
        setIsRunning(false);
      }
    } catch (err: any) {
      setSyncError(err?.message || 'Unable to sync faction chain.');
    } finally {
      setIsSyncingChain(false);
    }
  }, [apiKey, onChainCountChange]);

  // Poll live faction chain every 20s while enabled and widget open
  useEffect(() => {
    if (!isOpen || !isLiveSync || !apiKey) return;
    syncChainNow();
    const id = window.setInterval(syncChainNow, 20000);
    return () => window.clearInterval(id);
  }, [isOpen, isLiveSync, apiKey, syncChainNow]);

  // 1-second interval ticker
  useEffect(() => {
    if (!isRunning) return;

    const timer = setInterval(() => {
      if (cooldownSeconds > 0) {
        setCooldownSeconds((c) => Math.max(0, c - 1));
      }
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          if (audioEnabled && cooldownSeconds === 0) {
            playStockAlertChime();
          }
          return 0;
        }

        // Warnings at 90s and 45s (only during active chain, not cooldown)
        if (cooldownSeconds === 0) {
          if (prev === 90 && !warned90sRef.current) {
            warned90sRef.current = true;
            if (audioEnabled) playStockAlertChime();
          } else if (prev === 45 && !warned45sRef.current) {
            warned45sRef.current = true;
            if (audioEnabled) playStockAlertChime();
          }
        }

        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isRunning, audioEnabled, cooldownSeconds]);

  const handleHit = () => {
    const nextCount = chainCount + 1;
    setChainCount(nextCount);
    onChainCountChange?.(nextCount);
    setCooldownSeconds(0);
    setSecondsRemaining(300);
    setIsRunning(true);
    warned90sRef.current = false;
    warned45sRef.current = false;
  };

  const handleResetTimer = () => {
    setCooldownSeconds(0);
    setSecondsRemaining(300);
    warned90sRef.current = false;
    warned45sRef.current = false;
  };

  const handleResetAll = () => {
    setChainCount(0);
    onChainCountChange?.(0);
    setChainMax(null);
    setChainModifier(null);
    setCooldownSeconds(0);
    setSecondsRemaining(300);
    setIsRunning(false);
    warned90sRef.current = false;
    warned45sRef.current = false;
  };

  const handleAttackChainSaver = (target: InactiveTarget) => {
    window.open(target.attackUrl, '_blank', 'noopener,noreferrer');
    onMarkAttacked(target.player_id);
    handleHit();
  };

  // Immediate Chain Savers:
  // Status: Okay (not Hospital, Jail, Traveling, or Abroad)
  // Location: Torn
  // Sorted by estimated battle stats ascending (easiest kills first)
  const chainSavers = useMemo(() => {
    return targets
      .filter((t) => {
        const state = (t.status.state || 'Okay').toLowerCase();
        if (state !== 'okay') return false;
        const country = (t.country || 'Torn').toLowerCase();
        if (country !== 'torn') return false;
        return true;
      })
      .sort((a, b) => a.ffScouter.estimatedTotalStats - b.ffScouter.estimatedTotalStats)
      .slice(0, 4);
  }, [targets]);

  if (!isOpen) return null;

  const isCooldown = cooldownSeconds > 0;
  const hours = Math.floor(secondsRemaining / 3600);
  const minutes = Math.floor((secondsRemaining % 3600) / 60);
  const seconds = secondsRemaining % 60;
  const timeFormatted =
    hours > 0
      ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
      : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const pct = isCooldown ? 100 : Math.max(0, Math.min(100, (secondsRemaining / 300) * 100));

  const isCritical = !isCooldown && secondsRemaining <= 60 && secondsRemaining > 0;
  const isWarning = !isCooldown && secondsRemaining <= 120 && secondsRemaining > 60;

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm sm:max-w-md bg-slate-950/95 backdrop-blur-md border border-red-500/40 rounded-2xl shadow-2xl overflow-hidden font-mono text-slate-100 transition-all">
      {/* Header Bar */}
      <div className="px-4 py-2.5 bg-gradient-to-r from-red-950/80 via-slate-900 to-slate-950 border-b border-red-900/50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-red-600/20 text-red-400 border border-red-500/30 shrink-0">
            <Timer className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-white tracking-wider">LIVE CHAIN</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-red-950 text-red-300 border border-red-800">
                <strong className="text-amber-400">{chainCount}</strong>
                {chainMax ? `/${chainMax}` : ''}
              </span>
              {chainModifier !== null && chainModifier > 0 && (
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 font-bold">
                  {chainModifier.toFixed(2)}x
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {apiKey && (
            <button
              onClick={() => setIsLiveSync((s) => !s)}
              className={`px-2 py-1 rounded text-[10px] font-bold border flex items-center gap-1 transition-colors ${
                isLiveSync
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
              }`}
              title="Toggle automatic live Torn faction chain sync (every 20s)"
            >
              <Radio className={`w-3 h-3 ${isLiveSync ? 'animate-pulse' : ''}`} />
              <span>{isLiveSync ? 'LIVE' : 'SYNC'}</span>
            </button>
          )}
          <button
            onClick={() => setAudioEnabled((a) => !a)}
            className={`p-1.5 rounded text-xs transition-colors ${
              audioEnabled ? 'text-amber-400 hover:text-amber-300' : 'text-slate-500 hover:text-slate-300'
            }`}
            title={audioEnabled ? 'Audio warnings ON' : 'Audio warnings MUTED'}
          >
            {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setIsMinimized((m) => !m)}
            className="p-1.5 rounded text-slate-400 hover:text-white transition-colors"
            title={isMinimized ? 'Expand' : 'Minimize'}
          >
            {isMinimized ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <button
            onClick={onClose}
            className="p-1.5 rounded text-slate-400 hover:text-rose-400 transition-colors"
            title="Close Chain Timer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Body */}
      {!isMinimized && (
        <div className="p-4 space-y-4">
          {/* Big Digital Clock & Progress Bar */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 text-center relative overflow-hidden">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-slate-400 mb-1">
              <span>{isCooldown ? 'Faction Chain Cooldown' : 'Time Remaining Until Break'}</span>
              {apiKey && (
                <button
                  onClick={syncChainNow}
                  disabled={isSyncingChain}
                  className="text-sky-400 hover:text-sky-300 flex items-center gap-1 disabled:opacity-50"
                  title="Sync chain from Torn API now"
                >
                  <RefreshCw className={`w-3 h-3 ${isSyncingChain ? 'animate-spin' : ''}`} />
                  <span>Sync</span>
                </button>
              )}
            </div>
            <div
              className={`text-4xl sm:text-5xl font-extrabold tracking-wider transition-colors tabular-nums ${
                isCooldown
                  ? 'text-sky-400'
                  : isCritical
                  ? 'text-rose-500 animate-pulse'
                  : isWarning
                  ? 'text-amber-400'
                  : 'text-emerald-400'
              }`}
            >
              {timeFormatted}
            </div>

            {/* Progress Bar */}
            <div className="w-full h-2 bg-slate-950 rounded-full mt-3 overflow-hidden border border-slate-800">
              <div
                className={`h-full transition-all duration-500 ${
                  isCooldown
                    ? 'bg-sky-500'
                    : isCritical
                    ? 'bg-rose-500'
                    : isWarning
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>

            {syncError && (
              <div className="mt-2 text-[10px] text-rose-400">
                {syncError}
              </div>
            )}

            {isCritical && (
              <div className="mt-2 text-[11px] font-bold text-rose-400 flex items-center justify-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 animate-bounce" />
                <span>CRITICAL: Hit a target now to save the chain!</span>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleHit}
              className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white font-extrabold text-xs shadow-lg shadow-red-950/60 flex items-center justify-center gap-1.5 transition-all"
            >
              <Swords className="w-4 h-4" />
              <span>HIT MADE (+1 &amp; Reset)</span>
            </button>

            <button
              onClick={() => setIsRunning((r) => !r)}
              className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                isRunning
                  ? 'bg-slate-900 hover:bg-slate-800 border-amber-500/40 text-amber-300'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
              }`}
            >
              {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isRunning ? 'Pause Timer' : 'Start Timer'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-800/80">
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-slate-500">SET COUNT:</span>
              {[10, 25, 50, 100].map((num) => (
                <button
                  key={num}
                  onClick={() => {
                    setChainCount(num);
                    onChainCountChange?.(num);
                  }}
                  className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-[10px] text-slate-300 border border-slate-800"
                >
                  {num}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleResetTimer}
                className="text-[10px] text-slate-400 hover:text-white flex items-center gap-1 transition-colors"
                title="Reset timer to 5:00"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset 5m</span>
              </button>
              <button
                onClick={handleResetAll}
                className="text-[10px] text-slate-500 hover:text-rose-400 transition-colors"
                title="Reset chain count to 0 and timer to 5:00"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Instant Chain Savers Section */}
          <div className="pt-2 border-t border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-white flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span>Instant Chain Savers (In Torn &amp; Okay)</span>
              </span>
              <span className="text-[10px] text-slate-500">Lowest Stats First</span>
            </div>

            {chainSavers.length === 0 ? (
              <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-500 text-center">
                No active targets currently marked Okay in Torn City. Check filters or run a scan.
              </div>
            ) : (
              <div className="space-y-1.5">
                {chainSavers.map((target) => (
                  <div
                    key={target.player_id}
                    className="p-2 rounded-lg bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-red-500/40 flex items-center justify-between gap-2 transition-colors text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-200 flex items-center gap-1.5">
                        <span>{target.name}</span>
                        <span className="text-[10px] px-1 py-0.2 rounded bg-slate-950 text-amber-400 border border-slate-800">
                          Lvl {target.level}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        ~{formatStatNumber(target.ffScouter.estimatedTotalStats)} BS ·{' '}
                        <span className="text-emerald-400">{target.ffScouter.difficultyLabel}</span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleAttackChainSaver(target)}
                      className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-extrabold text-[11px] flex items-center gap-1 shadow-md shadow-red-950/40 transition-colors shrink-0"
                      title="Attack now and reset chain countdown"
                    >
                      <Swords className="w-3 h-3" />
                      <span>ATTACK</span>
                      <ExternalLink className="w-2.5 h-2.5 opacity-80" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
