import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldAlert,
  Plus,
  RefreshCw,
  Trash2,
  Swords,
  Clock,
  Share2,
  Check,
  Loader2,
  Users,
  Zap,
  ArrowDownToLine,
  AlertCircle,
  Radio,
  Copy,
  LogOut,
  Eye,
  Lock,
} from 'lucide-react';
import { BattleStats, InactiveTarget, SpyReport, WarClaim, WatchedFaction } from '../types/torn';
import { scanFactionMembers } from '../services/tornApi';
import {
  applySpyOverride,
  calculateChainRespect,
  formatDiscordShare,
  getHospitalStatus,
  simulateCombatOdds,
} from '../utils/combatScouting';
import { formatStatNumber, getDifficultyBadgeStyle } from '../utils/ffscouter';
import {
  claimWarTarget,
  createOrUpdateWarRoom,
  fetchWarRoom,
  generateWarRoomCode,
  releaseWarTargetClaim,
  subscribeToWarRoomClaims,
} from '../services/firebaseService';

interface WarRoomPanelProps {
  apiKey: string;
  playerStats: BattleStats | null;
  watchedFactions: WatchedFaction[];
  onUpdateWatchedFactions: (next: WatchedFaction[]) => void;
  onAddTargets: (targets: InactiveTarget[]) => void;
  spyMap?: Record<number, SpyReport>;
  joinedWarRoomCode?: string;
  onJoinedWarRoomChange?: (code: string) => void;
  isSignedIn?: boolean;
  currentUserUid?: string | null;
  onOpenBackupModal?: () => void;
}

export const WarRoomPanel: React.FC<WarRoomPanelProps> = ({
  apiKey,
  playerStats,
  watchedFactions,
  onUpdateWatchedFactions,
  onAddTargets,
  spyMap = {},
  joinedWarRoomCode = '',
  onJoinedWarRoomChange,
  isSignedIn = false,
  currentUserUid = null,
  onOpenBackupModal,
}) => {
  const [newFactionId, setNewFactionId] = useState('');
  const [newFactionNote, setNewFactionNote] = useState('');
  const [activeFactionId, setActiveFactionId] = useState<number | null>(
    watchedFactions[0]?.factionId ?? null
  );
  const [rosters, setRosters] = useState<Record<number, InactiveTarget[]>>({});
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [pushedId, setPushedId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'hospital' | 'soon' | 'traveling'>('all');
  const [sortBy, setSortBy] = useState<'soonest' | 'respect' | 'easiest'>('soonest');
  const [, setTick] = useState(0);

  // Shared Firebase War Room state
  const [roomInput, setRoomInput] = useState('');
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState('');
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);
  const [warClaims, setWarClaims] = useState<Record<number, WarClaim>>({});
  const [claimingId, setClaimingId] = useState<number | null>(null);

  // Live 1s countdown ticker for hospitalized enemies & claim expiry timers
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (activeFactionId === null && watchedFactions.length > 0) {
      setActiveFactionId(watchedFactions[0].factionId);
    }
  }, [watchedFactions, activeFactionId]);

  // Subscribe to live War Room target claims
  useEffect(() => {
    if (!joinedWarRoomCode || !isSignedIn) {
      setWarClaims({});
      return;
    }
    const unsub = subscribeToWarRoomClaims(
      joinedWarRoomCode,
      (claims) => setWarClaims(claims),
      (err) => setRoomError(err.message || 'Failed to sync War Room claims.')
    );
    return () => unsub();
  }, [joinedWarRoomCode, isSignedIn]);

  const handleScanWatched = async (fid: number) => {
    if (!apiKey) {
      setErrorMsg('Add your Torn API key to scan enemy faction rosters live.');
      return;
    }
    if (!playerStats) {
      setErrorMsg('Player battle stats are needed for fair-fight estimates.');
      return;
    }
    setLoadingId(fid);
    setErrorMsg('');
    try {
      const members = await scanFactionMembers(fid, apiKey, playerStats);
      setRosters((prev) => ({ ...prev, [fid]: members }));
      const detectedName = members[0]?.faction?.faction_name || `Faction #${fid}`;
      const existing = watchedFactions.find((f) => f.factionId === fid);
      if (existing) {
        onUpdateWatchedFactions(
          watchedFactions.map((f) =>
            f.factionId === fid
              ? { ...f, name: detectedName, lastScannedAt: Date.now() }
              : f
          )
        );
      } else {
        onUpdateWatchedFactions([
          {
            factionId: fid,
            name: detectedName,
            notes: newFactionNote.trim() || undefined,
            addedAt: Date.now(),
            lastScannedAt: Date.now(),
          },
          ...watchedFactions,
        ]);
      }
      setActiveFactionId(fid);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to scan faction roster.');
    } finally {
      setLoadingId(null);
    }
  };

  const handleAddFaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const fid = parseInt(newFactionId, 10);
    if (!fid || isNaN(fid)) {
      setErrorMsg('Enter a valid numeric Faction ID.');
      return;
    }
    if (!watchedFactions.some((f) => f.factionId === fid)) {
      onUpdateWatchedFactions([
        {
          factionId: fid,
          name: `Faction #${fid}`,
          notes: newFactionNote.trim() || undefined,
          addedAt: Date.now(),
        },
        ...watchedFactions,
      ]);
    }
    setActiveFactionId(fid);
    setNewFactionId('');
    setNewFactionNote('');
    if (apiKey && playerStats) {
      await handleScanWatched(fid);
    }
  };

  const handleRemoveFaction = (fid: number) => {
    const remaining = watchedFactions.filter((f) => f.factionId !== fid);
    onUpdateWatchedFactions(remaining);
    if (activeFactionId === fid) {
      setActiveFactionId(remaining[0]?.factionId ?? null);
    }
  };

  const activeFaction = watchedFactions.find((f) => f.factionId === activeFactionId) || null;

  const handleCreateSharedRoom = async () => {
    if (!isSignedIn) {
      onOpenBackupModal?.();
      return;
    }
    const targetFactionId = activeFaction?.factionId || watchedFactions[0]?.factionId || 9999;
    const targetFactionName = activeFaction?.name || watchedFactions[0]?.name || 'Shared War Room';
    setRoomBusy(true);
    setRoomError('');
    try {
      const code = generateWarRoomCode();
      await createOrUpdateWarRoom(code, targetFactionId, targetFactionName);
      onJoinedWarRoomChange?.(code);
    } catch (err: any) {
      setRoomError(err?.message || 'Failed to create shared War Room.');
    } finally {
      setRoomBusy(false);
    }
  };

  const handleJoinSharedRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onOpenBackupModal?.();
      return;
    }
    const clean = roomInput.trim().toUpperCase();
    if (clean.length < 4) {
      setRoomError('Enter a valid War Room code.');
      return;
    }
    setRoomBusy(true);
    setRoomError('');
    try {
      const room = await fetchWarRoom(clean);
      if (!room) {
        setRoomError(`No active War Room found with code "${clean}".`);
        return;
      }
      onJoinedWarRoomChange?.(room.roomCode);
      setRoomInput('');
      if (room.factionId && room.factionId > 0) {
        if (!watchedFactions.some((f) => f.factionId === room.factionId)) {
          onUpdateWatchedFactions([
            {
              factionId: room.factionId,
              name: room.factionName || `Faction #${room.factionId}`,
              notes: `Shared Room ${room.roomCode}`,
              addedAt: Date.now(),
            },
            ...watchedFactions,
          ]);
        }
        setActiveFactionId(room.factionId);
      }
    } catch (err: any) {
      setRoomError(err?.message || 'Failed to join shared War Room.');
    } finally {
      setRoomBusy(false);
    }
  };

  const handleToggleClaim = async (member: InactiveTarget, existingClaim?: WarClaim) => {
    if (!joinedWarRoomCode || !isSignedIn) {
      onOpenBackupModal?.();
      return;
    }
    setClaimingId(member.player_id);
    setRoomError('');
    try {
      if (existingClaim && existingClaim.claimedByUid === currentUserUid) {
        await releaseWarTargetClaim(joinedWarRoomCode, member.player_id);
      } else {
        await claimWarTarget(joinedWarRoomCode, member.player_id, member.name, 'Incoming hit');
      }
    } catch (err: any) {
      setRoomError(err?.message || 'Unable to update target claim.');
    } finally {
      setClaimingId(null);
    }
  };

  const activeRoster = useMemo(() => {
    const raw = activeFactionId !== null ? rosters[activeFactionId] || [] : [];
    return raw.map((m) => applySpyOverride(m, playerStats, spyMap));
  }, [activeFactionId, rosters, playerStats, spyMap]);

  const summary = useMemo(() => {
    let ready = 0;
    let hospital = 0;
    let releasingSoon = 0;
    let traveling = 0;
    let totalRespect = 0;

    for (const m of activeRoster) {
      const state = (m.status?.state || 'Okay').toLowerCase();
      const hosp = getHospitalStatus(m);
      totalRespect += calculateChainRespect(m).respect;
      if (state === 'okay') ready += 1;
      else if (state === 'hospital') {
        hospital += 1;
        if (hosp.readySoon) releasingSoon += 1;
      } else if (state === 'traveling' || state === 'abroad') {
        traveling += 1;
      }
    }

    return {
      total: activeRoster.length,
      ready,
      hospital,
      releasingSoon,
      traveling,
      totalRespect,
      avgRespect: activeRoster.length > 0 ? totalRespect / activeRoster.length : 0,
    };
  }, [activeRoster]);

  const filteredMembers = useMemo(() => {
    const list = activeRoster.filter((m) => {
      const state = (m.status?.state || 'Okay').toLowerCase();
      const hosp = getHospitalStatus(m);
      if (statusFilter === 'ready') return state === 'okay';
      if (statusFilter === 'hospital') return state === 'hospital';
      if (statusFilter === 'soon') return state === 'hospital' && hosp.readySoon;
      if (statusFilter === 'traveling') return state === 'traveling' || state === 'abroad';
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'soonest') {
        const rank = (m: InactiveTarget) => {
          const st = (m.status?.state || 'Okay').toLowerCase();
          if (st === 'okay') return 0;
          if (st === 'hospital') return 1;
          return 2;
        };
        const ra = rank(a);
        const rb = rank(b);
        if (ra !== rb) return ra - rb;
        if (ra === 1) {
          return (a.status?.until || Number.MAX_SAFE_INTEGER) - (b.status?.until || Number.MAX_SAFE_INTEGER);
        }
        return calculateChainRespect(b).respect - calculateChainRespect(a).respect;
      }
      if (sortBy === 'respect') {
        return calculateChainRespect(b).respect - calculateChainRespect(a).respect;
      }
      return a.ffScouter.estimatedTotalStats - b.ffScouter.estimatedTotalStats;
    });
  }, [activeRoster, statusFilter, sortBy]);

  const activeClaimsCount = useMemo(() => {
    const now = Date.now();
    return Object.values(warClaims).filter((c) => c.expiresAt > now).length;
  }, [warClaims]);

  return (
    <div className="bg-slate-900 border border-red-500/30 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4 font-mono">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-red-500/15 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <span>Faction War Room</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                {watchedFactions.length} watched
              </span>
            </h3>
            <p className="text-[11px] text-slate-400">
              Pin enemy factions, track hospital release timers live, and coordinate real-time hit claims.
            </p>
          </div>
        </div>
      </div>

      {/* Shared Firebase War Room Collaboration Bar */}
      <div className="bg-slate-950/80 border border-indigo-500/30 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 shrink-0">
            <Radio className={`w-4 h-4 ${joinedWarRoomCode && isSignedIn ? 'animate-pulse text-emerald-400' : ''}`} />
          </div>
          <div className="text-xs">
            <div className="font-bold text-white flex items-center gap-2">
              <span>Shared Faction War Board</span>
              {joinedWarRoomCode && (
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px]">
                  {joinedWarRoomCode} · {activeClaimsCount} live claim{activeClaimsCount === 1 ? '' : 's'}
                </span>
              )}
            </div>
            <div className="text-[10px] text-slate-400">
              {isSignedIn
                ? joinedWarRoomCode
                  ? 'Claims sync live across every faction mate in this room for 5 minutes.'
                  : 'Create a shared room code or join one so faction mates can claim hits without double-hitting.'
                : 'Sign in with Google via Cloud Sync to create or join a live shared War Room.'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isSignedIn ? (
            <button
              type="button"
              onClick={() => onOpenBackupModal?.()}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
            >
              Sign In for Shared Board
            </button>
          ) : joinedWarRoomCode ? (
            <>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(joinedWarRoomCode);
                  setCopiedRoomCode(true);
                  setTimeout(() => setCopiedRoomCode(false), 2000);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-indigo-300 text-xs flex items-center gap-1.5 cursor-pointer"
              >
                {copiedRoomCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedRoomCode ? 'Copied Code' : `Copy ${joinedWarRoomCode}`}</span>
              </button>
              <button
                type="button"
                onClick={() => onJoinedWarRoomChange?.('')}
                className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800 text-rose-300 text-xs flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Leave Room</span>
              </button>
            </>
          ) : (
            <>
              <form onSubmit={handleJoinSharedRoom} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                  placeholder="Room code (WAR-XXXX)"
                  className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 w-36"
                />
                <button
                  type="submit"
                  disabled={roomBusy}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold cursor-pointer"
                >
                  Join
                </button>
              </form>
              <button
                type="button"
                onClick={handleCreateSharedRoom}
                disabled={roomBusy}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
              >
                {roomBusy ? 'Creating...' : 'Create Shared Room'}
              </button>
            </>
          )}
        </div>
      </div>

      {roomError && (
        <div className="p-2.5 bg-rose-950/60 border border-rose-800 rounded-lg text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{roomError}</span>
        </div>
      )}

      {/* Add Enemy Faction Form */}
      <form onSubmit={handleAddFaction} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <input
          type="number"
          value={newFactionId}
          onChange={(e) => setNewFactionId(e.target.value)}
          placeholder="Enemy Faction ID (e.g. 9812)"
          className="sm:col-span-4 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-red-500"
        />
        <input
          type="text"
          value={newFactionNote}
          onChange={(e) => setNewFactionNote(e.target.value)}
          placeholder="Optional note (e.g. Ranked War R1)"
          className="sm:col-span-5 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-red-500"
        />
        <button
          type="submit"
          disabled={loadingId !== null}
          className="sm:col-span-3 px-3 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          {loadingId !== null ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          <span>Pin &amp; Scan</span>
        </button>
      </form>

      {errorMsg && (
        <div className="p-2.5 bg-rose-950/60 border border-rose-800 rounded-lg text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Watched Faction Pills */}
      {watchedFactions.length === 0 ? (
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
          No enemy factions pinned yet. Add a Faction ID above to monitor its war status and hospital releases.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {watchedFactions.map((f) => {
              const isSelected = f.factionId === activeFactionId;
              const rosterCount = rosters[f.factionId]?.length;
              return (
                <div
                  key={f.factionId}
                  className={`flex items-center gap-1.5 rounded-lg border pl-2.5 pr-1 py-1 text-xs transition-all ${
                    isSelected
                      ? 'bg-red-500/15 border-red-500/50 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveFactionId(f.factionId)}
                    className="flex items-center gap-1.5 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 text-red-400" />
                    <span className="font-bold">{f.name}</span>
                    <span className="text-[10px] text-slate-400">#{f.factionId}</span>
                    {rosterCount !== undefined && (
                      <span className="text-[10px] px-1.5 rounded bg-slate-800 text-emerald-300">
                        {rosterCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScanWatched(f.factionId)}
                    disabled={loadingId === f.factionId}
                    className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-emerald-300 cursor-pointer"
                    title="Refresh faction live"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingId === f.factionId ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveFaction(f.factionId)}
                    className="p-1 rounded hover:bg-slate-800 text-slate-500 hover:text-rose-400 cursor-pointer"
                    title="Unpin faction"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>

          {activeFaction && (
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-white flex items-center gap-2">
                    <span>{activeFaction.name}</span>
                    {activeFaction.notes && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        {activeFaction.notes}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {activeFaction.lastScannedAt
                      ? `Last scanned ${new Date(activeFaction.lastScannedAt).toLocaleTimeString()}`
                      : 'Not scanned in this session yet — click Refresh Live'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleScanWatched(activeFaction.factionId)}
                    disabled={loadingId === activeFaction.factionId}
                    className="px-2.5 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingId === activeFaction.factionId ? 'animate-spin' : ''}`} />
                    <span>Refresh Live</span>
                  </button>

                  {activeRoster.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onAddTargets(activeRoster);
                          setPushedId(activeFaction.factionId);
                          setTimeout(() => setPushedId(null), 2000);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        {pushedId === activeFaction.factionId ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <ArrowDownToLine className="w-3 h-3" />
                        )}
                        <span>{pushedId === activeFaction.factionId ? 'Added!' : 'Send to Scout'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            formatDiscordShare(activeRoster, `War Room: ${activeFaction.name}`)
                          );
                          setCopiedId(activeFaction.factionId);
                          setTimeout(() => setCopiedId(null), 2000);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-indigo-300 text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === activeFaction.factionId ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Share2 className="w-3 h-3" />
                        )}
                        <span>{copiedId === activeFaction.factionId ? 'Copied' : 'Discord Callout'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {activeRoster.length > 0 && (
                <>
                  {/* War KPIs */}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                    <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
                      <span className="text-[10px] text-slate-400 block">Total</span>
                      <span className="text-sm font-bold text-white">{summary.total}</span>
                    </div>
                    <div className="bg-emerald-950/30 border border-emerald-500/25 rounded-lg p-2">
                      <span className="text-[10px] text-emerald-300 block">Ready</span>
                      <span className="text-sm font-bold text-emerald-300">{summary.ready}</span>
                    </div>
                    <div className="bg-rose-950/30 border border-rose-500/25 rounded-lg p-2">
                      <span className="text-[10px] text-rose-300 block">Hospital</span>
                      <span className="text-sm font-bold text-rose-300">{summary.hospital}</span>
                    </div>
                    <div className="bg-amber-950/30 border border-amber-500/25 rounded-lg p-2">
                      <span className="text-[10px] text-amber-300 block">Out &lt;3m</span>
                      <span className="text-sm font-bold text-amber-300">{summary.releasingSoon}</span>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
                      <span className="text-[10px] text-slate-400 block">Total Rep</span>
                      <span className="text-sm font-bold text-purple-300">
                        {summary.totalRespect.toFixed(1)}
                      </span>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
                      <span className="text-[10px] text-slate-400 block">Avg Rep</span>
                      <span className="text-sm font-bold text-indigo-300">
                        {summary.avgRespect.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Filter & Sort Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap gap-1">
                      {([
                        ['all', `All (${summary.total})`],
                        ['ready', `Ready (${summary.ready})`],
                        ['soon', `Out <3m (${summary.releasingSoon})`],
                        ['hospital', `Hosp (${summary.hospital})`],
                        ['traveling', `Travel (${summary.traveling})`],
                      ] as const).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setStatusFilter(key)}
                          className={`px-2 py-1 rounded border cursor-pointer ${
                            statusFilter === key
                              ? 'bg-red-500/20 text-red-200 border-red-500/40'
                              : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-200 text-[11px] cursor-pointer"
                      aria-label="Sort war room members"
                    >
                      <option value="soonest">Sort: Ready / Soonest Out</option>
                      <option value="respect">Sort: Highest Respect</option>
                      <option value="easiest">Sort: Easiest Stats</option>
                    </select>
                  </div>

                  {/* Live Member List */}
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/70 border border-slate-800 rounded-lg">
                    {filteredMembers.map((m) => {
                      const hosp = getHospitalStatus(m);
                      const rep = calculateChainRespect(m);
                      const diff = getDifficultyBadgeStyle(m.ffScouter.difficulty);
                      const isReady = (m.status?.state || 'Okay').toLowerCase() === 'okay';
                      const spy = spyMap[m.player_id];
                      const sim = simulateCombatOdds(playerStats, m, spy);
                      const claim = warClaims[m.player_id];
                      const claimSecsLeft = claim ? Math.max(0, Math.floor((claim.expiresAt - Date.now()) / 1000)) : 0;
                      const isClaimActive = Boolean(claim && claimSecsLeft > 0);
                      const isMine = Boolean(isClaimActive && claim?.claimedByUid === currentUserUid);

                      return (
                        <div
                          key={m.player_id}
                          className="px-3 py-2 flex items-center justify-between gap-2 bg-slate-900/40 hover:bg-slate-800/50 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-7 h-7 rounded bg-slate-950 border border-slate-800 flex items-center justify-center text-amber-400 font-bold text-[11px] shrink-0">
                              {m.level}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-sans font-bold text-slate-100 truncate">
                                  {m.name}
                                </span>
                                {spy && (
                                  <span className="text-[9px] px-1 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 inline-flex items-center gap-0.5 font-bold">
                                    <Eye className="w-2.5 h-2.5" />
                                    SPIED
                                  </span>
                                )}
                                <span className={`text-[10px] px-1.5 rounded border ${rep.badgeBg}`}>
                                  {rep.label}
                                </span>
                                <span className={`hidden sm:inline text-[10px] px-1.5 rounded border ${diff.badgeBg}`}>
                                  {sim.winProbability}%
                                </span>
                                {isClaimActive && claim && (
                                  <span
                                    className={`text-[10px] px-1.5 py-0.2 rounded border inline-flex items-center gap-1 font-bold ${
                                      isMine
                                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                        : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                    }`}
                                  >
                                    <Lock className="w-2.5 h-2.5" />
                                    {isMine ? 'Claimed by You' : claim.claimedByName} · {Math.floor(claimSecsLeft / 60)}m{String(claimSecsLeft % 60).padStart(2, '0')}s
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[10px] text-slate-400">
                                <span>
                                  {spy ? '' : '~'}
                                  {formatStatNumber(m.ffScouter.estimatedTotalStats)} BS
                                </span>
                                {hosp.isHospital ? (
                                  <span
                                    className={`inline-flex items-center gap-1 font-bold ${
                                      hosp.readySoon ? 'text-amber-300 animate-pulse' : 'text-rose-400'
                                    }`}
                                  >
                                    {hosp.readySoon ? <Zap className="w-2.5 h-2.5" /> : <Clock className="w-2.5 h-2.5" />}
                                    {hosp.formatted}
                                  </span>
                                ) : (
                                  <span className={isReady ? 'text-emerald-400 font-bold' : 'text-sky-400'}>
                                    {m.status?.state || 'Okay'}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {joinedWarRoomCode && isSignedIn && (
                              <button
                                type="button"
                                disabled={claimingId === m.player_id}
                                onClick={() => handleToggleClaim(m, claim)}
                                className={`px-2 py-1.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                                  isMine
                                    ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/40'
                                    : isClaimActive
                                    ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/40'
                                    : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
                                }`}
                                title={isMine ? 'Release your hit claim' : 'Claim this target for 5 minutes'}
                              >
                                {claimingId === m.player_id
                                  ? '...'
                                  : isMine
                                  ? 'Release'
                                  : isClaimActive
                                  ? 'Steal Claim'
                                  : 'Claim (5m)'}
                              </button>
                            )}

                            <a
                              href={m.attackUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 border transition-colors ${
                                isReady || (hosp.isHospital && hosp.secondsLeft === 0)
                                  ? 'bg-red-600 hover:bg-red-500 text-white border-red-400/50'
                                  : 'bg-slate-900 hover:bg-slate-800 text-slate-400 border-slate-700'
                              }`}
                            >
                              <Swords className="w-3 h-3" />
                              <span>Attack</span>
                            </a>
                          </div>
                        </div>
                      );
                    })}
                    {filteredMembers.length === 0 && (
                      <div className="py-6 text-center text-xs text-slate-500">
                        No members match this status filter.
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

