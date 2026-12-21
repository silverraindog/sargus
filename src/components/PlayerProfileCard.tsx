import React, { useEffect, useState } from 'react';
import {
  Shield,
  Zap,
  Flame,
  Award,
  Heart,
  Activity,
  Key,
  Sparkles,
  Plane,
  Pill,
  Cross,
  Timer,
  Bell,
  BellOff,
  Lock,
  Smile,
} from 'lucide-react';
import { PlayerProfile, BattleStats, LiveBar } from '../types/torn';
import { formatStatNumber, getCountryFlag } from '../utils/ffscouter';

interface PlayerProfileCardProps {
  profile: PlayerProfile | null;
  battleStats: BattleStats | null;
  profileError?: string | null;
  onOpenKeyModal?: () => void;
  energyAlertEnabled?: boolean;
  xanaxAlertEnabled?: boolean;
  onToggleEnergyAlert?: () => void;
  onToggleXanaxAlert?: () => void;
}

function formatDurationShort(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  if (sec <= 0) return '0s';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

export const PlayerProfileCard: React.FC<PlayerProfileCardProps> = ({
  profile,
  battleStats,
  profileError,
  onOpenKeyModal,
  energyAlertEnabled = false,
  xanaxAlertEnabled = false,
  onToggleEnergyAlert,
  onToggleXanaxAlert,
}) => {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    setElapsedSec(0);
    if (!profile?.telemetryUpdatedAt) return;
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - (profile.telemetryUpdatedAt || Date.now())) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [profile?.telemetryUpdatedAt]);

  if (!profile || !battleStats) {
    return (
      <div className="bg-slate-900/90 border border-amber-500/30 rounded-xl p-5 shadow-xl text-slate-100 mb-6 flex flex-col sm:flex-row items-center justify-between gap-4 font-mono">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center font-bold text-amber-400 shrink-0">
            <Key className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              Torn Profile Not Connected
              <span className="px-2 py-0.5 rounded text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30">
                SETUP REQUIRED
              </span>
            </h3>
            <p className="text-xs text-slate-400 font-sans mt-0.5">
              {profileError ||
                'Enter your official Torn API key to load your live player name, level, rank, and battle stats for accurate target difficulty estimates.'}
            </p>
          </div>
        </div>
        {onOpenKeyModal && (
          <button
            onClick={onOpenKeyModal}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-red-600 hover:from-amber-400 hover:to-red-500 text-slate-950 font-extrabold text-xs uppercase tracking-wider shrink-0 transition-all shadow-md shadow-amber-950/50 flex items-center gap-1.5"
          >
            <Key className="w-3.5 h-3.5" />
            <span>Configure Key</span>
          </button>
        )}
      </div>
    );
  }

  const currentXp = profile.currentXp ?? profile.current_xp ?? 0;
  const xpRequired = profile.xpRequired ?? profile.next_level_xp ?? profile.xp_required ?? 1000;
  const levelProgress = profile.levelProgress ?? (xpRequired > 0 ? Math.min(100, Math.round((currentXp / xpRequired) * 100)) : 0);
  const xpRemaining = Math.max(0, xpRequired - currentXp);
  const isMaxLevel = profile.level >= 100;

  const bars = profile.bars;
  const cooldowns = profile.cooldowns;
  const travel = profile.travel;

  const travelRemaining = travel
    ? Math.max(0, (travel.time_left || 0) - elapsedSec)
    : 0;
  const isTraveling = Boolean(travel && travelRemaining > 0 && travel.destination && travel.destination.toLowerCase() !== 'torn');

  const drugLeft = cooldowns ? Math.max(0, cooldowns.drug - elapsedSec) : 0;
  const medLeft = cooldowns ? Math.max(0, cooldowns.medical - elapsedSec) : 0;
  const boosterLeft = cooldowns ? Math.max(0, cooldowns.booster - elapsedSec) : 0;

  const barConfigs: Array<{
    key: 'energy' | 'nerve' | 'happy' | 'life';
    label: string;
    bar?: LiveBar;
    color: string;
    textColor: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'energy',
      label: 'Energy',
      bar: bars?.energy,
      color: 'from-emerald-500 to-lime-400',
      textColor: 'text-emerald-400',
      icon: <Zap className="w-3 h-3 text-emerald-400" />,
    },
    {
      key: 'nerve',
      label: 'Nerve',
      bar: bars?.nerve,
      color: 'from-rose-500 to-orange-400',
      textColor: 'text-rose-400',
      icon: <Flame className="w-3 h-3 text-rose-400" />,
    },
    {
      key: 'happy',
      label: 'Happy',
      bar: bars?.happy,
      color: 'from-amber-500 to-yellow-300',
      textColor: 'text-amber-300',
      icon: <Smile className="w-3 h-3 text-amber-300" />,
    },
    {
      key: 'life',
      label: 'Life',
      bar: bars?.life,
      color: 'from-sky-500 to-cyan-300',
      textColor: 'text-sky-300',
      icon: <Heart className="w-3 h-3 text-sky-400" />,
    },
  ];

  const hasAnyTelemetry = Boolean(bars?.energy || bars?.nerve || bars?.happy || bars?.life || cooldowns || isTraveling);

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 sm:p-5 shadow-xl text-slate-100 mb-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-red-600 to-amber-700 flex items-center justify-center font-bold text-lg text-white border border-red-500/30 shadow-lg shrink-0">
            {profile.level}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-white tracking-wide">{profile.name}</h2>
              <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono border border-slate-700">
                ID: {profile.player_id}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400 mt-0.5 flex-wrap">
              <span className="flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-amber-400" />
                {profile.rank}
              </span>
              <span className="text-slate-600">·</span>
              <span>Age: {profile.age} days</span>
              {profile.faction && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-red-400 font-medium">{profile.faction.faction_name}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Total Battle Stats Banner */}
        <div className="flex items-center gap-4 bg-slate-950/80 px-4 py-2.5 rounded-lg border border-slate-800/80 font-mono">
          <div>
            <span className="text-[10px] text-slate-400 uppercase tracking-widest block">YOUR TOTAL BATTLE STATS</span>
            <span className="text-xl font-extrabold text-emerald-400 tracking-tight">
              {formatStatNumber(battleStats.total)}
            </span>
            <span className="text-xs text-slate-500 ml-1">BS</span>
          </div>
          <div className="h-8 w-[1px] bg-slate-800" />
          <div className="text-xs space-y-0.5">
            <div className="text-slate-400">
              STR/DEF: <span className="text-slate-200 font-bold">{formatStatNumber(battleStats.strength)}</span> /{' '}
              <span className="text-slate-200 font-bold">{formatStatNumber(battleStats.defense)}</span>
            </div>
            <div className="text-slate-400">
              SPD/DEX: <span className="text-slate-200 font-bold">{formatStatNumber(battleStats.speed)}</span> /{' '}
              <span className="text-slate-200 font-bold">{formatStatNumber(battleStats.dexterity)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Live Travel Banner */}
      {isTraveling && travel && (
        <div className="mt-3 px-3.5 py-2 rounded-lg bg-sky-950/60 border border-sky-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-mono text-xs">
          <div className="flex items-center gap-2 text-sky-200">
            <Plane className="w-4 h-4 text-sky-400 animate-pulse shrink-0" />
            <span>
              In flight to{' '}
              <strong className="text-white">
                {getCountryFlag(travel.destination)} {travel.destination}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2 text-sky-300 font-bold tabular-nums">
            <Timer className="w-3.5 h-3.5" />
            <span>Landing in {formatDurationShort(travelRemaining)}</span>
            {travel.timestamp > 0 && (
              <span className="text-[10px] text-slate-400 font-normal">
                (ETA {new Date(travel.timestamp * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
              </span>
            )}
          </div>
        </div>
      )}

      {/* Live Bars & Cooldowns */}
      {hasAnyTelemetry ? (
        <div className="py-3 border-b border-slate-800/80 space-y-3 font-mono">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {barConfigs.map(({ key, label, bar, color, textColor, icon }) => {
              if (!bar) return null;
              const pct = bar.maximum > 0 ? Math.min(100, Math.round((bar.current / bar.maximum) * 100)) : 0;
              const fulltimeLeft = Math.max(0, (bar.fulltime || 0) - elapsedSec);
              const isFull = bar.current >= bar.maximum || fulltimeLeft === 0;
              return (
                <div
                  key={key}
                  className="bg-slate-950/70 border border-slate-800/80 rounded-lg p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1 font-bold text-slate-200">
                      {icon}
                      {label}
                    </span>
                    <span className={`font-bold tabular-nums ${textColor}`}>
                      {bar.current.toLocaleString()}/{bar.maximum.toLocaleString()}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${color} transition-all duration-500`}
                      style={{ width: `${Math.max(isFull ? 100 : 2, pct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className={isFull ? 'text-emerald-400 font-bold' : 'text-slate-400 tabular-nums'}>
                      {isFull ? 'FULL' : `Full in ${formatDurationShort(fulltimeLeft)}`}
                    </span>
                    {key === 'energy' && onToggleEnergyAlert && (
                      <button
                        type="button"
                        onClick={onToggleEnergyAlert}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-bold transition-colors ${
                          energyAlertEnabled
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : 'bg-slate-900 text-slate-500 border-slate-800 hover:text-slate-300'
                        }`}
                        title="Toggle Energy Full alert"
                      >
                        {energyAlertEnabled ? <Bell className="w-2.5 h-2.5" /> : <BellOff className="w-2.5 h-2.5" />}
                        <span>Alert</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {cooldowns && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <div
                className={`flex items-center gap-2 px-2.5 py-1 rounded-lg border ${
                  drugLeft > 0
                    ? 'bg-amber-950/40 border-amber-500/30 text-amber-300'
                    : 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                }`}
              >
                <Pill className="w-3.5 h-3.5 shrink-0" />
                <span className="text-slate-400">Drug / Xanax:</span>
                <strong className="tabular-nums">
                  {drugLeft > 0 ? formatDurationShort(drugLeft) : 'READY'}
                </strong>
                {onToggleXanaxAlert && (
                  <button
                    type="button"
                    onClick={onToggleXanaxAlert}
                    className={`ml-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[9px] font-bold transition-colors ${
                      xanaxAlertEnabled
                        ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                        : 'bg-slate-900/80 text-slate-500 border-slate-700 hover:text-slate-300'
                    }`}
                    title="Toggle Xanax / Drug Ready alert"
                  >
                    {xanaxAlertEnabled ? <Bell className="w-2.5 h-2.5" /> : <BellOff className="w-2.5 h-2.5" />}
                    <span>Alert</span>
                  </button>
                )}
              </div>

              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                  medLeft > 0
                    ? 'bg-slate-950/70 border-rose-500/30 text-rose-300'
                    : 'bg-slate-950/70 border-slate-800 text-emerald-300'
                }`}
              >
                <Cross className="w-3.5 h-3.5 shrink-0" />
                <span className="text-slate-400">Medical:</span>
                <strong className="tabular-nums">
                  {medLeft > 0 ? formatDurationShort(medLeft) : 'READY'}
                </strong>
              </div>

              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                  boosterLeft > 0
                    ? 'bg-slate-950/70 border-indigo-500/30 text-indigo-300'
                    : 'bg-slate-950/70 border-slate-800 text-emerald-300'
                }`}
              >
                <Timer className="w-3.5 h-3.5 shrink-0" />
                <span className="text-slate-400">Booster:</span>
                <strong className="tabular-nums">
                  {boosterLeft > 0 ? formatDurationShort(boosterLeft) : 'READY'}
                </strong>
              </div>
            </div>
          )}
        </div>
      ) : (
        profile.telemetryRestricted && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-800 text-[11px] font-mono text-slate-400 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>
              Live bars, drug/medical/booster cooldowns, and flight countdown require a{' '}
              <strong className="text-amber-300">Limited Access</strong> Torn API key.
            </span>
          </div>
        )
      )}

      {/* Level XP Progress Bar */}
      <div className="py-3 border-b border-slate-800/80 font-mono">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-1.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-amber-400 font-bold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Level {profile.level} XP Progress
            </span>
            <span className="text-slate-600">→</span>
            <span className="text-slate-300 font-medium">
              {isMaxLevel ? 'Max Level Reached' : `Next: Level ${profile.level + 1}`}
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
              {levelProgress}%
            </span>
          </div>
          <div className="text-[11px] text-slate-400 flex items-center gap-2">
            <span>
              <strong className="text-emerald-400">{currentXp.toLocaleString()}</strong> / {xpRequired.toLocaleString()} XP
            </span>
            {!isMaxLevel && (
              <span className="text-slate-500 hidden sm:inline">
                ({xpRemaining.toLocaleString()} XP to level up)
              </span>
            )}
          </div>
        </div>

        {/* Progress Bar Track */}
        <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden p-0.5 border border-slate-800/90 shadow-inner relative">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-400 shadow-md shadow-amber-500/20 transition-all duration-700 ease-out"
            style={{ width: `${Math.max(2, Math.min(100, levelProgress))}%` }}
          />
        </div>
      </div>

      {/* Sub-stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 text-xs font-mono">
        <div className="bg-slate-950/40 p-2 rounded border border-slate-800/60 flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-rose-500" /> Strength:
          </span>
          <span className="text-slate-200 font-bold">{formatStatNumber(battleStats.strength)}</span>
        </div>
        <div className="bg-slate-950/40 p-2 rounded border border-slate-800/60 flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1">
            <Shield className="w-3.5 h-3.5 text-blue-400" /> Defense:
          </span>
          <span className="text-slate-200 font-bold">{formatStatNumber(battleStats.defense)}</span>
        </div>
        <div className="bg-slate-950/40 p-2 rounded border border-slate-800/60 flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-amber-400" /> Speed:
          </span>
          <span className="text-slate-200 font-bold">{formatStatNumber(battleStats.speed)}</span>
        </div>
        <div className="bg-slate-950/40 p-2 rounded border border-slate-800/60 flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1">
            <Activity className="w-3.5 h-3.5 text-emerald-400" /> Dexterity:
          </span>
          <span className="text-slate-200 font-bold">{formatStatNumber(battleStats.dexterity)}</span>
        </div>
      </div>
    </div>
  );
};


