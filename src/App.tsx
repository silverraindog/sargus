/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Header } from './components/Header';
import { KeyModal } from './components/KeyModal';
import { PlayerProfileCard } from './components/PlayerProfileCard';
import { TargetFilterBar } from './components/TargetFilterBar';
import { TargetTable } from './components/TargetTable';
import { TargetGrid } from './components/TargetGrid';
import { TargetDetailModal } from './components/TargetDetailModal';
import { FactionScannerModal } from './components/FactionScannerModal';
import { BookmarksDrawer } from './components/BookmarksDrawer';
import { AttackHistoryTab } from './components/AttackHistoryTab';
import { AutoCrawlerWidget } from './components/AutoCrawlerWidget';
import { TargetDifficultyChart } from './components/TargetDifficultyChart';
import { ChainRespectAnalytics } from './components/ChainRespectAnalytics';
import { ChainHudMode, ChainRunBar } from './components/ChainRunBar';
import { WarRoomPanel } from './components/WarRoomPanel';
import { AbroadStockTab } from './components/AbroadStockTab';
import { AbroadAlertToastContainer, GenericAlertToastContainer } from './components/AbroadAlertToast';
import { BackupModal } from './components/BackupModal';
import { SpyImportModal } from './components/SpyImportModal';
import { TargetComparisonModal } from './components/TargetComparisonModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { formatBBCodeShare, formatDiscordShare } from './utils/combatScouting';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  auth,
  saveCloudBackup,
  subscribeToCloudBackup,
  testFirestoreConnection,
} from './services/firebaseService';

import {
  AbroadAlertEvent,
  AbroadAlertRule,
  AbroadItem,
  AbroadStockResponse,
  AttackHistoryItem,
  BattleStats,
  FavoriteFlightRoute,
  FilterOptions,
  FilterPreset,
  FlightLogEntry,
  GenericAlertToast,
  InactiveTarget,
  PlayerProfile,
  SpyReport,
  TargetActivitySample,
  UserBackupData,
  WatchedFaction,
} from './types/torn';
import {
  clearStoredApiKey,
  fetchRecentAttacks,
  fetchSelfProfile,
  getStoredApiKey,
  loadInitialTargets,
  refreshTargetProfile,
  setStoredApiKey,
} from './services/tornApi';
import { calculateDaysOffline, calculateFFScouterEstimate, extractTargetCountry } from './utils/ffscouter';
import { safeFetchJson } from './utils/apiClient';
import {
  DEFAULT_STARTER_ALERT_RULES,
  doesRuleMatchItem,
  meetsThreshold,
  playStockAlertChime,
  sendBrowserStockNotification,
} from './utils/abroadNotifications';
import { Key, Keyboard, X } from 'lucide-react';

const BOOKMARKS_STORAGE_KEY = 'torn_scouter_bookmarks';
const NOTES_STORAGE_KEY = 'torn_scouter_notes';
const TAGS_STORAGE_KEY = 'torn_scouter_tags';
const HISTORY_STORAGE_KEY = 'sargus_attack_history';
const ARCHIVE_STORAGE_KEY = 'sargus_archived_attack_history';
const AUTO_REFRESH_STORAGE_KEY = 'sargus_auto_refresh_sec';
const ABROAD_ALERT_RULES_KEY = 'sargus_abroad_alert_rules';
const ABROAD_ALERT_EVENTS_KEY = 'sargus_abroad_alert_events';
const PLAYER_ALERTS_KEY = 'sargus_player_alerts';
const HOSP_WATCH_IDS_KEY = 'sargus_hosp_watch_ids';
const WATCHED_FACTIONS_KEY = 'sargus_watched_factions';
const FLIGHT_LOGS_KEY = 'sargus_flight_logs';
const FAVORITE_ROUTES_KEY = 'sargus_favorite_routes';
const WAR_MODE_KEY = 'sargus_war_mode';
const CHAIN_HUD_MODE_KEY = 'sargus_chain_hud_mode';
const SPY_MAP_KEY = 'sargus_spy_map';
const FILTER_PRESETS_KEY = 'sargus_filter_presets';
const WAR_ROOM_CODE_KEY = 'sargus_war_room_code';

export default function App() {
  const [apiKey, setApiKey] = useState<string>(getStoredApiKey());
  // Open modal automatically on page load if user hasn't set their key yet
  const [isKeyModalOpen, setIsKeyModalOpen] = useState<boolean>(!getStoredApiKey());

  const [playerProfile, setPlayerProfile] = useState<PlayerProfile | null>(null);
  const [playerStats, setPlayerStats] = useState<BattleStats | null>(null);

  const [targets, setTargets] = useState<InactiveTarget[]>([]);
  const [selectedTarget, setSelectedTarget] = useState<InactiveTarget | null>(null);

  const [nextScanStartId, setNextScanStartId] = useState<number>(185000);
  const [isScanningLive, setIsScanningLive] = useState<boolean>(false);
  const [liveScanNotice, setLiveScanNotice] = useState<string | null>(null);

  // Auto Refresh state (default 30s, minimum 15s when enabled to respect Cloud Run rate limits)
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(AUTO_REFRESH_STORAGE_KEY);
      if (saved !== null) {
        const val = parseInt(saved, 10);
        if (val === 0) return 0; // Off
        return Math.max(15, val); // Clamp to at least 15s
      }
      return 30; // default 30s
    } catch {
      return 30;
    }
  });
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<number>(Date.now());

  const handleAutoRefreshIntervalChange = (seconds: number) => {
    const sanitized = seconds === 0 ? 0 : Math.max(15, seconds);
    setAutoRefreshInterval(sanitized);
    localStorage.setItem(AUTO_REFRESH_STORAGE_KEY, sanitized.toString());
  };

  const [bookmarkedIds, setBookmarkedIds] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [182763, 159203];
    } catch {
      return [182763, 159203];
    }
  });

  const [notesMap, setNotesMap] = useState<Record<number, string>>(() => {
    try {
      const saved = localStorage.getItem(NOTES_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [tagsMap, setTagsMap] = useState<Record<number, 'High Value' | 'Easy Respect' | 'Farm' | 'Caution'>>(() => {
    try {
      const saved = localStorage.getItem(TAGS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const handleSaveTag = (targetId: number, tag?: 'High Value' | 'Easy Respect' | 'Farm' | 'Caution') => {
    setTagsMap((prev) => {
      const updated = { ...prev };
      if (tag) {
        updated[targetId] = tag;
      } else {
        delete updated[targetId];
      }
      localStorage.setItem(TAGS_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  const [attackHistory, setAttackHistory] = useState<AttackHistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [archivedHistory, setArchivedHistory] = useState<AttackHistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(ARCHIVE_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [activeTab, setActiveTab] = useState<'targets' | 'scanner' | 'bookmarks' | 'history' | 'abroad'>('targets');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // Global Abroad Stock & Browser Notification Alert Monitor
  const [abroadStockData, setAbroadStockData] = useState<AbroadStockResponse | null>(null);
  const [abroadLoading, setAbroadLoading] = useState<boolean>(true);
  const [abroadSyncing, setAbroadSyncing] = useState<boolean>(false);
  const [abroadError, setAbroadError] = useState<string | null>(null);
  const [focusedAbroadItemKey, setFocusedAbroadItemKey] = useState<string | null>(null);
  const [alertToasts, setAlertToasts] = useState<AbroadAlertEvent[]>([]);

  const handleDismissAlertToast = useCallback((id: string) => {
    setAlertToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleInspectAlertToast = useCallback((toast: AbroadAlertEvent) => {
    setFocusedAbroadItemKey(toast.itemKey);
    setActiveTab('abroad');
    setAlertToasts((prev) => prev.filter((t) => t.id !== toast.id));
  }, []);

  const handlePushAlertToasts = useCallback((incoming: AbroadAlertEvent[]) => {
    setAlertToasts((prev) => {
      const merged = [...incoming, ...prev.filter((p) => !incoming.some((i) => i.itemKey === p.itemKey))];
      return merged.slice(0, 3);
    });
  }, []);

  const [abroadAlertRules, setAbroadAlertRules] = useState<AbroadAlertRule[]>(() => {
    try {
      const saved = localStorage.getItem(ABROAD_ALERT_RULES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_STARTER_ALERT_RULES.map((r) => ({ ...r, createdAt: Date.now() }));
  });

  // Unified Chain HUD State ('closed' | 'mini' | 'expanded')
  const [hudMode, setHudMode] = useState<ChainHudMode>(() => {
    try {
      const saved = localStorage.getItem(CHAIN_HUD_MODE_KEY);
      if (saved === 'mini' || saved === 'expanded' || saved === 'closed') {
        return saved;
      }
      if (localStorage.getItem(WAR_MODE_KEY) === 'true') {
        return 'expanded';
      }
      return 'closed';
    } catch {
      return 'closed';
    }
  });
  const [chainCount, setChainCount] = useState<number>(0);

  useEffect(() => {
    try {
      localStorage.setItem(CHAIN_HUD_MODE_KEY, hudMode);
      localStorage.setItem(WAR_MODE_KEY, String(hudMode === 'expanded'));
    } catch {
      // ignore
    }
  }, [hudMode]);

  // Spy report overrides map (manual & bulk imported)
  const [spyMap, setSpyMap] = useState<Record<number, SpyReport>>(() => {
    try {
      const saved = localStorage.getItem(SPY_MAP_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SPY_MAP_KEY, JSON.stringify(spyMap));
    } catch {
      // ignore
    }
  }, [spyMap]);

  // Saved Filter Presets
  const [filterPresets, setFilterPresets] = useState<FilterPreset[]>(() => {
    try {
      const saved = localStorage.getItem(FILTER_PRESETS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [
      {
        id: 'preset_level_holders',
        name: 'Level Holders (Lvl 50+, 90d+)',
        filters: { minLevel: 50, minDaysOffline: 90, statusFilter: 'OKAY_ONLY' },
        createdAt: Date.now(),
      },
      {
        id: 'preset_chain_ready',
        name: 'Instant Chain Savers (In Torn & Okay)',
        filters: { minDaysOffline: 30, statusFilter: 'OKAY_ONLY' },
        isChainSaversOnly: true,
        createdAt: Date.now(),
      },
    ];
  });

  useEffect(() => {
    try {
      localStorage.setItem(FILTER_PRESETS_KEY, JSON.stringify(filterPresets));
    } catch {
      // ignore
    }
  }, [filterPresets]);

  // Joined shared War Room Code
  const [joinedWarRoomCode, setJoinedWarRoomCode] = useState<string>(() => {
    try {
      return localStorage.getItem(WAR_ROOM_CODE_KEY) || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(WAR_ROOM_CODE_KEY, joinedWarRoomCode);
    } catch {
      // ignore
    }
  }, [joinedWarRoomCode]);

  // Storage & Cloud Backup Modal State
  const [isBackupModalOpen, setIsBackupModalOpen] = useState<boolean>(false);

  // Keyboard Shortcuts Legend Modal State
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState<boolean>(false);

  // Quick Filter for Chain Savers (In Torn & Okay)
  const [isChainSaversOnly, setIsChainSaversOnly] = useState<boolean>(false);

  // Side-by-side Target Comparison State (up to 3 targets)
  const [compareTargetIds, setCompareTargetIds] = useState<number[]>([]);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState<boolean>(false);

  // Bulk / Manual Spy Import Modal State
  const [isSpyModalOpen, setIsSpyModalOpen] = useState<boolean>(false);

  // Target Activity Samples History Map
  const [activitySamplesMap, setActivitySamplesMap] = useState<Record<number, TargetActivitySample[]>>({});

  // Faction War Room watched factions
  const [watchedFactions, setWatchedFactions] = useState<WatchedFaction[]>(() => {
    try {
      const saved = localStorage.getItem(WATCHED_FACTIONS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Abroad Flight Profit Ledger & Favorite Routes
  const [flightLogs, setFlightLogs] = useState<FlightLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem(FLIGHT_LOGS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [favoriteRoutes, setFavoriteRoutes] = useState<FavoriteFlightRoute[]>(() => {
    try {
      const saved = localStorage.getItem(FAVORITE_ROUTES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Silent Real-Time Firebase Cloud Auto-Sync
  const [firebaseUser, setFirebaseUser] = useState<User | null>(auth.currentUser);
  const [cloudSyncState, setCloudSyncState] = useState<'off' | 'syncing' | 'synced' | 'error'>('off');
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<number | null>(null);
  const isHydratingFromCloudRef = useRef<boolean>(false);
  const lastCloudHashRef = useRef<string>('');
  const initialCloudLoadDoneRef = useRef<boolean>(false);

  // Player Telemetry Alerts (Energy Full / Xanax Ready)
  const [playerAlerts, setPlayerAlerts] = useState<{ energyFull: boolean; xanaxReady: boolean }>(() => {
    try {
      const saved = localStorage.getItem(PLAYER_ALERTS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return { energyFull: Boolean(parsed.energyFull), xanaxReady: Boolean(parsed.xanaxReady) };
      }
    } catch {
      // ignore
    }
    return { energyFull: false, xanaxReady: false };
  });

  // Per-target Hospital Release Watch IDs
  const [hospWatchIds, setHospWatchIds] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem(HOSP_WATCH_IDS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Generic animated toast stack (Energy Full, Xanax Ready, Hospital Release)
  const [genericToasts, setGenericToasts] = useState<GenericAlertToast[]>([]);

  // Torn API Attack Log Sync state
  const [isSyncingAttacks, setIsSyncingAttacks] = useState<boolean>(false);
  const [attackSyncError, setAttackSyncError] = useState<string | null>(null);
  const [attackSyncSuccess, setAttackSyncSuccess] = useState<string | null>(null);

  // Saved Hits live status refresh state
  const [isRefreshingSaved, setIsRefreshingSaved] = useState<boolean>(false);

  const prevEnergyFullRef = useRef<boolean | null>(null);
  const prevDrugReadyRef = useRef<boolean | null>(null);
  const firedHospReleaseRef = useRef<Record<number, number>>({});

  useEffect(() => {
    try {
      localStorage.setItem(PLAYER_ALERTS_KEY, JSON.stringify(playerAlerts));
    } catch {
      // ignore
    }
  }, [playerAlerts]);

  useEffect(() => {
    try {
      localStorage.setItem(HOSP_WATCH_IDS_KEY, JSON.stringify(hospWatchIds));
    } catch {
      // ignore
    }
  }, [hospWatchIds]);

  const pushGenericToast = useCallback((toast: Omit<GenericAlertToast, 'id' | 'timestamp'>) => {
    const item: GenericAlertToast = {
      ...toast,
      id: `gt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
    };
    setGenericToasts((prev) => [item, ...prev].slice(0, 3));
  }, []);

  const dismissGenericToast = useCallback((id: string) => {
    setGenericToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleToggleHospWatch = useCallback((targetId: number) => {
    setHospWatchIds((prev) => {
      if (prev.includes(targetId)) {
        delete firedHospReleaseRef.current[targetId];
        return prev.filter((id) => id !== targetId);
      }
      return [...prev, targetId];
    });
  }, []);

  const [abroadAlertEvents, setAbroadAlertEvents] = useState<AbroadAlertEvent[]>(() => {
    try {
      const saved = localStorage.getItem(ABROAD_ALERT_EVENTS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const abroadAlertRulesRef = useRef<AbroadAlertRule[]>(abroadAlertRules);
  abroadAlertRulesRef.current = abroadAlertRules;
  const ruleMatchStateRef = useRef<Record<string, { wasMatched: boolean; lastStock: number; lastAlertedAt: number }>>({});

  useEffect(() => {
    try {
      localStorage.setItem(ABROAD_ALERT_RULES_KEY, JSON.stringify(abroadAlertRules));
    } catch {
      // ignore
    }
  }, [abroadAlertRules]);

  useEffect(() => {
    try {
      localStorage.setItem(ABROAD_ALERT_EVENTS_KEY, JSON.stringify(abroadAlertEvents.slice(0, 40)));
    } catch {
      // ignore
    }
  }, [abroadAlertEvents]);

  // Clear unread alert badges when viewing the Items Abroad tab
  useEffect(() => {
    if (activeTab === 'abroad') {
      setAbroadAlertEvents((prev) =>
        prev.some((e) => !e.read) ? prev.map((e) => (e.read ? e : { ...e, read: true })) : prev
      );
    }
  }, [activeTab]);

  const unreadAbroadAlertCount = useMemo(
    () => abroadAlertEvents.filter((e) => !e.read).length,
    [abroadAlertEvents]
  );

  const evaluateAbroadAlerts = useCallback((items: AbroadItem[], rules: AbroadAlertRule[]) => {
    if (!items.length || !rules.length) return;
    const now = Date.now();
    const RESTOCK_COOLDOWN_MS = 10 * 60 * 1000;
    const triggeredEvents: AbroadAlertEvent[] = [];
    const ruleUpdates = new Map<string, { lastTriggeredAt: number; lastTriggeredStock: number }>();
    let shouldPlaySound = false;

    const activePairKeys = new Set<string>();

    for (const rule of rules) {
      if (!rule.enabled) continue;

      for (const item of items) {
        if (!doesRuleMatchItem(rule, item)) continue;
        const pairKey = `${rule.id}:${item.key}`;
        activePairKeys.add(pairKey);

        const prev = ruleMatchStateRef.current[pairKey];
        const isAbove = meetsThreshold(item.currentStock, rule);

        let shouldFire = false;
        if (!prev) {
          // Newly added/enabled rule or fresh session: fire if currently above threshold and not triggered in last 10m
          if (isAbove && (!rule.lastTriggeredAt || now - rule.lastTriggeredAt > RESTOCK_COOLDOWN_MS)) {
            shouldFire = true;
          }
        } else if (isAbove && !prev.wasMatched) {
          // Crossed threshold from below -> above
          shouldFire = true;
        } else if (
          isAbove &&
          item.currentStock > prev.lastStock + 5 &&
          now - prev.lastAlertedAt > RESTOCK_COOLDOWN_MS
        ) {
          // Significant restock occurred while already above threshold
          shouldFire = true;
        }

        if (shouldFire) {
          const ev: AbroadAlertEvent = {
            id: `${rule.id}_${item.key}_${now}_${Math.random().toString(36).slice(2, 6)}`,
            ruleId: rule.id,
            itemKey: item.key,
            itemName: item.name,
            country: item.country,
            countryFlag: item.countryFlag,
            stock: item.currentStock,
            threshold: rule.threshold,
            timestamp: now,
            read: false,
          };
          triggeredEvents.push(ev);
          ruleUpdates.set(rule.id, { lastTriggeredAt: now, lastTriggeredStock: item.currentStock });
          if (rule.soundEnabled) shouldPlaySound = true;

          const cmpText = rule.operator === 'gte' ? `≥ ${rule.threshold}` : `> ${rule.threshold}`;
          sendBrowserStockNotification({
            title: `${item.countryFlag} ${item.name} Stock Alert (${item.country})`,
            body: `${item.currentStock.toLocaleString()} in stock (Alert rule: ${cmpText}). Cost: $${item.cost.toLocaleString()}`,
            tag: `sargus_abroad_${item.key}`,
            onClick: () => {
              setFocusedAbroadItemKey(item.key);
              setActiveTab('abroad');
            },
          });

          ruleMatchStateRef.current[pairKey] = {
            wasMatched: isAbove,
            lastStock: item.currentStock,
            lastAlertedAt: now,
          };
        } else {
          ruleMatchStateRef.current[pairKey] = {
            wasMatched: isAbove,
            lastStock: item.currentStock,
            lastAlertedAt: prev?.lastAlertedAt || 0,
          };
        }
      }
    }

    // Cleanup disabled/deleted rule state so re-enabling triggers cleanly
    for (const key of Object.keys(ruleMatchStateRef.current)) {
      if (!activePairKeys.has(key)) {
        delete ruleMatchStateRef.current[key];
      }
    }

    if (triggeredEvents.length > 0) {
      if (shouldPlaySound) {
        playStockAlertChime();
      }
      handlePushAlertToasts(triggeredEvents);
      setAbroadAlertEvents((prev) => [...triggeredEvents, ...prev].slice(0, 40));
      setAbroadAlertRules((prev) =>
        prev.map((r) => {
          const upd = ruleUpdates.get(r.id);
          return upd ? { ...r, ...upd } : r;
        })
      );
    }
  }, [handlePushAlertToasts]);

  const fetchAbroadStock = useCallback(
    async (force = false) => {
      if (force) setAbroadSyncing(true);
      else setAbroadLoading(true);
      setAbroadError(null);

      try {
        const url = force ? '/api/torn/abroad-stock?force=1' : '/api/torn/abroad-stock';
        const headers: Record<string, string> = {};
        if (apiKey) headers['x-torn-key'] = apiKey;

        const res = await fetch(url, { headers });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `Server returned HTTP ${res.status}`);
        }

        const payload = data as AbroadStockResponse;
        setAbroadStockData(payload);
        evaluateAbroadAlerts(payload.items || [], abroadAlertRulesRef.current);
      } catch (err: any) {
        setAbroadError(err?.message || 'Failed to load live abroad stock data.');
      } finally {
        setAbroadLoading(false);
        setAbroadSyncing(false);
      }
    },
    [apiKey, evaluateAbroadAlerts]
  );

  // Poll abroad stock globally every 60s
  useEffect(() => {
    fetchAbroadStock(false);
    const timer = setInterval(() => {
      fetchAbroadStock(false);
    }, 60_000);
    return () => clearInterval(timer);
  }, [fetchAbroadStock]);

  // Re-evaluate immediately whenever user adds/enables/edits a rule
  useEffect(() => {
    if (abroadStockData?.items?.length) {
      evaluateAbroadAlerts(abroadStockData.items, abroadAlertRules);
    }
  }, [abroadAlertRules, abroadStockData, evaluateAbroadAlerts]);

  // Archive logs older than 30 days
  const handleArchiveOldLogs = (): { count: number; message: string } => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const active = attackHistory.filter((item) => item.timestamp >= cutoff);
    const old = attackHistory.filter((item) => item.timestamp < cutoff);

    if (old.length === 0) {
      return { count: 0, message: 'No attack logs older than 30 days were found in your active view.' };
    }

    const updatedArchive = [...old, ...archivedHistory];
    setAttackHistory(active);
    setArchivedHistory(updatedArchive);

    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(active));
    localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(updatedArchive));

    return {
      count: old.length,
      message: `Successfully archived ${old.length} attack log(s) older than 30 days into local archive storage.`,
    };
  };

  // Restore archived logs back to active view
  const handleRestoreArchivedLogs = () => {
    if (archivedHistory.length === 0) return;
    const restored = [...attackHistory, ...archivedHistory].sort((a, b) => b.timestamp - a.timestamp);
    setAttackHistory(restored);
    setArchivedHistory([]);

    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(restored));
    localStorage.removeItem(ARCHIVE_STORAGE_KEY);
  };

  // Clear archived logs permanently
  const handleClearArchivedHistory = () => {
    setArchivedHistory([]);
    localStorage.removeItem(ARCHIVE_STORAGE_KEY);
  };

  // Filter state defaulting to >= 30 days offline (1 month or more as requested)
  const [filters, setFilters] = useState<FilterOptions>({
    minDaysOffline: 30,
    minLevel: 1,
    maxLevel: 100,
    difficultyFilter: 'ALL',
    statusFilter: 'ALL',
    hiddenStatuses: [],

    searchQuery: '',
    sortBy: 'DAYS_OFFLINE',
    sortOrder: 'desc',
    sourceCategory: 'ALL',
  });

  const [profileError, setProfileError] = useState<string | null>(null);

  // Fetch targets stored in server's persistent file database
  const fetchDbTargets = async () => {
    try {
      const result = await safeFetchJson<{ targets: any[]; totalCount: number }>('/api/torn/db-targets');
      if (result.ok && result.data?.targets && Array.isArray(result.data.targets)) {
        const parsedDbTargets: InactiveTarget[] = result.data.targets.map((u: any) => {
          const daysOffline = calculateDaysOffline(u.last_action || { relative: '0 days' });
          const country = extractTargetCountry(u);
          const rawProfile: Partial<PlayerProfile> = {
            player_id: u.player_id,
            name: u.name || `User_${u.player_id}`,
            level: u.level || 1,
            rank: u.rank || 'Civilian',
            age: u.age || 100,
            last_action: u.last_action || { status: 'Offline', relative: `${daysOffline} days ago`, timestamp: 0 },
            status: u.status || { description: 'Okay', details: '', state: 'Okay', until: 0 },
            personalstats: u.personalstats,
          };

          const ffScouter = calculateFFScouterEstimate(rawProfile, playerStats || { strength: 15000, defense: 15000, speed: 15000, dexterity: 15000, total: 60000 });

          return {
            ...rawProfile,
            daysOffline,
            ffScouter,
            country,
            attackUrl: `https://www.torn.com/page.php?sid=attack&user2ID=${u.player_id}`,
            profileUrl: `https://www.torn.com/profiles.php?XID=${u.player_id}`,
          } as InactiveTarget;
        });

        handleAddScannedTargets(parsedDbTargets);
      }
    } catch {
      // Handled cleanly by safeFetchJson
    }
  };

  // Global Refresh (manual click updates profile too, periodic auto-timer updates DB targets)
  const handleManualRefresh = async (includeProfile = true) => {
    setIsRefreshing(true);
    try {
      await fetchDbTargets();
      if (includeProfile && apiKey) {
        const { profile, battleStats, error } = await fetchSelfProfile(apiKey);
        if (profile) setPlayerProfile(profile);
        if (battleStats) setPlayerStats(battleStats);
        if (error) setProfileError(error);
      }
    } catch {
      // Handled cleanly
    } finally {
      setLastRefreshedAt(Date.now());
      setIsRefreshing(false);
    }
  };

  // Periodic Auto Refresh Timer
  useEffect(() => {
    if (autoRefreshInterval <= 0) return;

    const timer = setInterval(() => {
      // On periodic tick, only refresh DB targets to prevent rate-limiting Torn user profile
      handleManualRefresh(false);
    }, autoRefreshInterval * 1000);

    return () => clearInterval(timer);
  }, [autoRefreshInterval, apiKey]);

  // Periodic live player telemetry refresh (every 45s while API key is set)
  useEffect(() => {
    if (!apiKey) return;
    const id = window.setInterval(async () => {
      try {
        const { profile, battleStats } = await fetchSelfProfile(apiKey, false);
        if (profile) setPlayerProfile(profile);
        if (battleStats) setPlayerStats(battleStats);
      } catch {
        // silent background refresh
      }
    }, 45_000);
    return () => window.clearInterval(id);
  }, [apiKey]);

  // Edge-triggered Energy Full & Xanax/Drug Ready alerts
  useEffect(() => {
    if (!playerProfile) return;
    const energy = playerProfile.bars?.energy;
    if (energy) {
      const isFull = energy.current >= energy.maximum || energy.fulltime === 0;
      if (prevEnergyFullRef.current === false && isFull && playerAlerts.energyFull) {
        playStockAlertChime();
        pushGenericToast({
          badge: 'Energy Full',
          title: `Energy reached ${energy.current}/${energy.maximum}`,
          subtitle: 'Ready to train or launch hits.',
          detail: playerProfile.name,
          tone: 'emerald',
          actionLabel: 'View Targets',
        });
        sendBrowserStockNotification({
          title: 'Energy Full — Sargus Scouter',
          body: `${playerProfile.name}'s Energy is full (${energy.current}/${energy.maximum}).`,
          tag: 'sargus_energy_full',
        });
      }
      prevEnergyFullRef.current = isFull;
    }

    const cooldowns = playerProfile.cooldowns;
    if (cooldowns) {
      const isDrugReady = cooldowns.drug <= 0;
      if (prevDrugReadyRef.current === false && isDrugReady && playerAlerts.xanaxReady) {
        playStockAlertChime();
        pushGenericToast({
          badge: 'Xanax / Drug Ready',
          title: 'Drug cooldown has ended',
          subtitle: 'You can take another Xanax or drug.',
          detail: playerProfile.name,
          tone: 'amber',
        });
        sendBrowserStockNotification({
          title: 'Drug Cooldown Ready — Sargus Scouter',
          body: `${playerProfile.name} can take a Xanax again.`,
          tag: 'sargus_drug_ready',
        });
      }
      prevDrugReadyRef.current = isDrugReady;
    }
  }, [playerProfile, playerAlerts, pushGenericToast]);

  // Monitor watched Hospital targets every 15s for release timestamp passing
  useEffect(() => {
    if (hospWatchIds.length === 0) return;
    const check = () => {
      const nowSec = Math.floor(Date.now() / 1000);
      for (const watchId of hospWatchIds) {
        const target = targets.find((t) => t.player_id === watchId);
        if (!target) continue;
        const isHosp = target.status.state === 'Hospital';
        const until = target.status.until || 0;
        const justExpired = isHosp && until > 0 && until <= nowSec;
        const nowOkay = !isHosp && target.status.state === 'Okay';
        if ((justExpired || nowOkay) && firedHospReleaseRef.current[watchId] !== until) {
          firedHospReleaseRef.current[watchId] = until;
          playStockAlertChime();
          pushGenericToast({
            badge: 'Hospital Release',
            title: `${target.name} is out of hospital!`,
            subtitle: `Lvl ${target.level} · Ready to hit in Torn`,
            detail: 'Click Launch to jump to Saved Hits.',
            tone: 'rose',
            actionLabel: 'Open Saved Hits',
            targetId: target.player_id,
          });
          sendBrowserStockNotification({
            title: `${target.name} left Hospital!`,
            body: `Level ${target.level} is now ready to attack.`,
            tag: `sargus_hosp_${target.player_id}`,
          });
        }
      }
    };
    check();
    const id = window.setInterval(check, 15_000);
    return () => window.clearInterval(id);
  }, [hospWatchIds, targets, pushGenericToast]);

  // Global keyboard shortcuts (disabled while typing inside inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      const isTyping =
        tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(el?.isContentEditable);

      if (e.key === 'Escape') {
        setSelectedTarget(null);
        setIsBackupModalOpen(false);
        setIsKeyModalOpen(false);
        setIsShortcutsModalOpen(false);
        setIsSpyModalOpen(false);
        setIsCompareModalOpen(false);
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '1') setActiveTab('targets');
      else if (e.key === '2') setActiveTab('scanner');
      else if (e.key === '3') setActiveTab('abroad');
      else if (e.key === '4') setActiveTab('bookmarks');
      else if (e.key === '5') setActiveTab('history');
      else if (e.key.toLowerCase() === 'c') {
        setHudMode((prev) => (prev === 'mini' ? 'closed' : 'mini'));
      } else if (e.key.toLowerCase() === 'w') {
        setHudMode((prev) => (prev === 'expanded' ? 'closed' : 'expanded'));
      } else if (e.key.toLowerCase() === 'b') {
        setIsBackupModalOpen((prev) => !prev);
      } else if (e.key === '?') {
        setIsShortcutsModalOpen((prev) => !prev);
      } else if (e.key === '/') {
        e.preventDefault();
        const searchInput = document.querySelector<HTMLInputElement>(
          'input[type="text"], input[type="search"]'
        );
        searchInput?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Watched Factions, Flight Logs, and Favorite Routes locally
  useEffect(() => {
    try {
      localStorage.setItem(WATCHED_FACTIONS_KEY, JSON.stringify(watchedFactions));
    } catch {
      // ignore
    }
  }, [watchedFactions]);

  useEffect(() => {
    try {
      localStorage.setItem(FLIGHT_LOGS_KEY, JSON.stringify(flightLogs));
    } catch {
      // ignore
    }
  }, [flightLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITE_ROUTES_KEY, JSON.stringify(favoriteRoutes));
    } catch {
      // ignore
    }
  }, [favoriteRoutes]);

  // Startup Firestore connectivity check & Auth subscription
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (!user) {
        setCloudSyncState('off');
        initialCloudLoadDoneRef.current = false;
      }
    });
    return () => unsub();
  }, []);

  // Live Firestore listener (read-only inside onSnapshot; never writes back inside callback)
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    setCloudSyncState('syncing');
    const unsubscribe = subscribeToCloudBackup(
      uid,
      (backup, meta) => {
        if (meta.hasPendingWrites) return;
        if (backup && (!initialCloudLoadDoneRef.current || !meta.fromCache)) {
          const remoteHash = JSON.stringify({
            bookmarks: backup.bookmarks || [],
            tags: backup.tags || {},
            notes: backup.notes || {},
            attackHistory: (backup.attackHistory || []).slice(0, 200),
            abroadAlertRules: backup.abroadAlertRules || [],
            watchedFactions: backup.watchedFactions || [],
            flightLogs: backup.flightLogs || [],
            favoriteRoutes: backup.favoriteRoutes || [],
            hospWatchIds: backup.hospWatchIds || [],
            warMode: Boolean(backup.warMode),
            spyReports: backup.spyReports || {},
            filterPresets: backup.filterPresets || [],
            joinedWarRoomCode: backup.joinedWarRoomCode || '',
          });
          if (remoteHash !== lastCloudHashRef.current) {
            isHydratingFromCloudRef.current = true;
            lastCloudHashRef.current = remoteHash;
            handleRestoreBackup(backup);
            window.setTimeout(() => {
              isHydratingFromCloudRef.current = false;
            }, 250);
          }
          setLastCloudSyncAt(backup.timestamp || Date.now());
        }
        initialCloudLoadDoneRef.current = true;
        setCloudSyncState('synced');
      },
      () => {
        initialCloudLoadDoneRef.current = true;
        setCloudSyncState('error');
      }
    );
    return unsubscribe;
  }, [firebaseUser?.uid]);

  // Debounced silent auto-save when signed in (skips no-op writes and hydration loops)
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid || !initialCloudLoadDoneRef.current || isHydratingFromCloudRef.current) return;

    const currentSnapshotObj = {
      bookmarks: bookmarkedIds,
      tags: tagsMap,
      notes: notesMap,
      attackHistory: attackHistory.slice(0, 200),
      abroadAlertRules,
      watchedFactions,
      flightLogs: flightLogs.slice(0, 200),
      favoriteRoutes: favoriteRoutes.slice(0, 50),
      hospWatchIds,
      warMode: hudMode === 'expanded',
      spyReports: spyMap,
      filterPresets: filterPresets.slice(0, 20),
      joinedWarRoomCode,
    };
    const nextHash = JSON.stringify(currentSnapshotObj);
    if (nextHash === lastCloudHashRef.current) return;

    const timer = window.setTimeout(async () => {
      if (isHydratingFromCloudRef.current) return;
      setCloudSyncState('syncing');
      const ok = await saveCloudBackup(uid, {
        version: 2,
        timestamp: Date.now(),
        apiKey,
        ...currentSnapshotObj,
      });
      if (ok) {
        lastCloudHashRef.current = nextHash;
        setLastCloudSyncAt(Date.now());
        setCloudSyncState('synced');
      } else {
        setCloudSyncState('error');
      }
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [
    firebaseUser?.uid,
    apiKey,
    bookmarkedIds,
    tagsMap,
    notesMap,
    attackHistory,
    abroadAlertRules,
    watchedFactions,
    flightLogs,
    favoriteRoutes,
    hospWatchIds,
    hudMode,
    spyMap,
    filterPresets,
    joinedWarRoomCode,
  ]);

  // Load player profile & initialize targets
  const loadProfileAndTargets = async (key: string) => {
    try {
      const { profile, battleStats, error } = await fetchSelfProfile(key);
      setPlayerProfile(profile);
      setPlayerStats(battleStats);
      setProfileError(error || null);

      const defaultStats = battleStats || { strength: 15000, defense: 15000, speed: 15000, dexterity: 15000, total: 60000 };
      const initialTargets = loadInitialTargets(defaultStats);
      setTargets(initialTargets);
      fetchDbTargets();
    } catch (err) {
      console.error('Error initializing Sargus:', err);
    }
  };

  useEffect(() => {
    loadProfileAndTargets(apiKey);
  }, [apiKey]);

  // Handle API Key update
  const handleSaveKey = (newKey: string) => {
    setStoredApiKey(newKey);
    setApiKey(newKey);
    loadProfileAndTargets(newKey);
  };

  // Scan live User ID blocks directly from Torn API (auto-skips +500 on 10x 404s or 10s timeout)
  const handleScanMoreLive = async () => {
    if (!apiKey) {
      setIsKeyModalOpen(true);
      return;
    }

    setIsScanningLive(true);
    setLiveScanNotice(null);
    try {
      const result = await safeFetchJson<any>(`/api/torn/scan-range?startId=${nextScanStartId}&count=20&key=${encodeURIComponent(apiKey)}`);
      if (result.ok && result.data) {
        if (result.data.users && Array.isArray(result.data.users)) {
          const foundTargets: InactiveTarget[] = result.data.users.map((u: any) => {
            const daysOffline = calculateDaysOffline(u.last_action || { relative: '0 days' });
            const country = extractTargetCountry(u);
            const rawProfile: Partial<PlayerProfile> = {
              player_id: u.player_id,
              name: u.name || `User_${u.player_id}`,
              level: u.level || 1,
              rank: u.rank || 'Civilian',
              age: u.age || 100,
              last_action: u.last_action || { status: 'Offline', relative: `${daysOffline} days ago`, timestamp: 0 },
              status: u.status || { description: 'Okay', details: '', state: 'Okay', until: 0 },
              personalstats: u.personalstats,
            };

            const ffScouter = calculateFFScouterEstimate(rawProfile, playerStats || { strength: 15000, defense: 15000, speed: 15000, dexterity: 15000, total: 60000 });

            return {
              ...rawProfile,
              daysOffline,
              ffScouter,
              country,
              attackUrl: `https://www.torn.com/page.php?sid=attack&user2ID=${u.player_id}`,
              profileUrl: `https://www.torn.com/profiles.php?XID=${u.player_id}`,
            } as InactiveTarget;
          });

          if (foundTargets.length > 0) {
            handleAddScannedTargets(foundTargets);
          }
        }

        if (result.data.nextStartId) {
          setNextScanStartId(result.data.nextStartId);
        } else {
          setNextScanStartId((prev) => prev + 20);
        }

        if (result.data.skipped) {
          setLiveScanNotice(result.data.skipReason || `Auto-skipped +500 IDs to #${result.data.nextStartId} (10 404s or 10s timeout hit)`);
          setTimeout(() => setLiveScanNotice(null), 8000);
        }
      }
    } catch (err) {
      console.error('Failed to fetch live API targets:', err);
    } finally {
      setIsScanningLive(false);
    }
  };

  // Toggle Bookmark
  const handleToggleBookmark = (targetId: number) => {
    setBookmarkedIds((prev) => {
      const updated = prev.includes(targetId)
        ? prev.filter((id) => id !== targetId)
        : [...prev, targetId];
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  // Save Notes
  const handleSaveNotes = (targetId: number, notes: string) => {
    setNotesMap((prev) => {
      const updated = { ...prev, [targetId]: notes };
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  // Track Attack Action
  const handleMarkAttacked = (targetId: number) => {
    const targetObj = targets.find((t) => t.player_id === targetId);

    if (targetObj) {
      const newEntry: AttackHistoryItem = {
        id: `${targetId}_${Date.now()}`,
        targetId: targetObj.player_id,
        targetName: targetObj.name,
        targetLevel: targetObj.level,
        factionName: targetObj.faction?.faction_name,
        estimatedTotalStats: targetObj.ffScouter.estimatedTotalStats,
        difficulty: targetObj.ffScouter.difficulty,
        difficultyLabel: targetObj.ffScouter.difficultyLabel,
        estimatedFFMultiplier: targetObj.ffScouter.estimatedFFMultiplier,
        attackUrl: targetObj.attackUrl,
        timestamp: Date.now(),
        result: 'PENDING',
      };

      setAttackHistory((prev) => {
        const updated = [newEntry, ...prev];
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
        return updated;
      });
    }

    setTargets((prev) =>
      prev.map((t) =>
        t.player_id === targetId ? { ...t, lastAttackedTimestamp: Date.now() } : t
      )
    );
  };

  // Update Attack History result outcome (Success / Failure / Pending)
  const handleUpdateAttackResult = (id: string, result: 'SUCCESS' | 'FAILURE' | 'PENDING') => {
    setAttackHistory((prev) => {
      const updated = prev.map((item) =>
        item.id === id ? { ...item, result } : item
      );
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  // Handle re-attacking from History tab
  const handleAttackAgainFromHistory = (item: AttackHistoryItem) => {
    const newEntry: AttackHistoryItem = {
      ...item,
      id: `${item.targetId}_${Date.now()}`,
      timestamp: Date.now(),
      result: 'PENDING',
    };
    setAttackHistory((prev) => {
      const updated = [newEntry, ...prev];
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  // Clear attack history
  const handleClearHistory = () => {
    setAttackHistory([]);
    localStorage.removeItem(HISTORY_STORAGE_KEY);
  };

  // Remove single history item
  const handleRemoveHistoryItem = (id: string) => {
    setAttackHistory((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  // Remove multiple history items in a batch
  const handleBatchRemoveHistoryItems = (ids: string[]) => {
    const idSet = new Set(ids);
    setAttackHistory((prev) => {
      const updated = prev.filter((item) => !idSet.has(item.id));
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  // Add or update scanned targets from faction scanner or crawler
  const handleAddScannedTargets = (scanned: InactiveTarget[]) => {
    setTargets((prev) => {
      const existingIds = new Set(prev.map((p) => p.player_id));
      const newItems = scanned.filter((s) => !existingIds.has(s.player_id));
      const updatedPrev = prev.map((item) => {
        const match = scanned.find((s) => s.player_id === item.player_id);
        return match ? { ...item, ...match } : item;
      });
      return [...newItems, ...updatedPrev];
    });
  };

  // Sync recent attacks from Torn API and deduplicate by tornAttackCode
  const handleSyncTornAttacks = async () => {
    if (!apiKey) {
      setIsKeyModalOpen(true);
      return;
    }
    setIsSyncingAttacks(true);
    setAttackSyncError(null);
    setAttackSyncSuccess(null);
    try {
      const { items: incoming, error: syncErr } = await fetchRecentAttacks(
        apiKey,
        playerProfile?.player_id || 0,
        targets,
        true
      );
      if (syncErr && incoming.length === 0) {
        setAttackSyncError(syncErr);
        return;
      }
      let addedCount = 0;
      setAttackHistory((prev) => {
        const existingCodes = new Set(
          prev.map((i) => i.tornAttackCode).filter((c): c is string => Boolean(c))
        );
        const existingIds = new Set(prev.map((i) => i.id));
        const newItems = incoming.filter((item) => {
          if (item.tornAttackCode && existingCodes.has(item.tornAttackCode)) return false;
          if (existingIds.has(item.id)) return false;
          return true;
        });
        addedCount = newItems.length;
        if (newItems.length === 0) return prev;
        const merged = [...newItems, ...prev].sort((a, b) => b.timestamp - a.timestamp);
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(merged));
        return merged;
      });
      setAttackSyncSuccess(
        addedCount > 0
          ? `Synced ${addedCount} new attack${addedCount === 1 ? '' : 's'} from Torn API.`
          : 'Attack log is already up to date with Torn API.'
      );
      setTimeout(() => setAttackSyncSuccess(null), 6000);
    } catch (err: any) {
      setAttackSyncError(err?.message || 'Failed to sync attacks from Torn API.');
    } finally {
      setIsSyncingAttacks(false);
    }
  };

  // Refresh live status of bookmarked targets (sequentially to avoid rate limits)
  const handleRefreshSavedTargets = async () => {
    if (!apiKey) {
      setIsKeyModalOpen(true);
      return;
    }
    if (bookmarkedIds.length === 0) return;
    setIsRefreshingSaved(true);
    try {
      const updates: InactiveTarget[] = [];
      for (const id of bookmarkedIds.slice(0, 20)) {
        const raw = await refreshTargetProfile(id, apiKey);
        if (raw && raw.player_id) {
          const daysOffline = calculateDaysOffline(
            raw.last_action || { timestamp: 0, relative: '0 days' }
          );
          const country = extractTargetCountry(raw);
          const profileObj: Partial<PlayerProfile> = {
            player_id: raw.player_id,
            name: raw.name || `User_${raw.player_id}`,
            level: raw.level || 1,
            rank: raw.rank || 'Civilian',
            age: raw.age || 100,
            faction: raw.faction,
            last_action: raw.last_action || { status: 'Offline', relative: `${daysOffline} days ago`, timestamp: 0 },
            status: raw.status || { description: 'Okay', details: '', state: 'Okay', until: 0 },
            personalstats: raw.personalstats,
          };
          const ffScouter = calculateFFScouterEstimate(
            profileObj,
            playerStats || { strength: 15000, defense: 15000, speed: 15000, dexterity: 15000, total: 60000 }
          );
          updates.push({
            ...profileObj,
            daysOffline,
            ffScouter,
            country,
            attackUrl: `https://www.torn.com/page.php?sid=attack&user2ID=${raw.player_id}`,
            profileUrl: `https://www.torn.com/profiles.php?XID=${raw.player_id}`,
          } as InactiveTarget);
        }
      }
      if (updates.length > 0) {
        handleAddScannedTargets(updates);
        pushGenericToast({
          badge: 'Queue Refreshed',
          title: `Updated ${updates.length} saved target${updates.length === 1 ? '' : 's'}`,
          subtitle: 'Live status & hospital timers synced from Torn.',
          detail: '',
          tone: 'indigo',
        });
      }
    } finally {
      setIsRefreshingSaved(false);
    }
  };

  // Export Handlers
  const handleExportCsv = () => {
    const headers = ['Player ID', 'Name', 'Level', 'Days Offline', 'Difficulty', 'Est. Stats', 'Country', 'Attack URL'];
    const rows = filteredTargets.map(t => [
      t.player_id,
      `"${t.name}"`,
      t.level,
      t.daysOffline,
      t.ffScouter.difficultyLabel,
      t.ffScouter.estimatedTotalStats,
      t.country || 'Torn',
      t.attackUrl
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `sargus_targets_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(filteredTargets, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `sargus_targets_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.removeChild(downloadAnchor);
  };

  const handleCopyDiscord = () => {
    const text = formatDiscordShare(filteredTargets);
    navigator.clipboard.writeText(text);
  };

  const handleCopyBBCode = () => {
    const text = formatBBCodeShare(filteredTargets);
    navigator.clipboard.writeText(text);
  };

  const handleRestoreBackup = (backup: UserBackupData) => {
    if (backup.bookmarks && Array.isArray(backup.bookmarks)) {
      setBookmarkedIds(backup.bookmarks);
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(backup.bookmarks));
    }
    if (backup.tags && typeof backup.tags === 'object') {
      setTagsMap(backup.tags);
      localStorage.setItem(TAGS_STORAGE_KEY, JSON.stringify(backup.tags));
    }
    if (backup.notes && typeof backup.notes === 'object') {
      setNotesMap(backup.notes);
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(backup.notes));
    }
    if (backup.attackHistory && Array.isArray(backup.attackHistory)) {
      setAttackHistory(backup.attackHistory);
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(backup.attackHistory));
    }
    if (backup.abroadAlertRules && Array.isArray(backup.abroadAlertRules)) {
      setAbroadAlertRules(backup.abroadAlertRules);
      localStorage.setItem(ABROAD_ALERT_RULES_KEY, JSON.stringify(backup.abroadAlertRules));
    }
    if (backup.watchedFactions && Array.isArray(backup.watchedFactions)) {
      setWatchedFactions(backup.watchedFactions);
      localStorage.setItem(WATCHED_FACTIONS_KEY, JSON.stringify(backup.watchedFactions));
    }
    if (backup.flightLogs && Array.isArray(backup.flightLogs)) {
      setFlightLogs(backup.flightLogs);
      localStorage.setItem(FLIGHT_LOGS_KEY, JSON.stringify(backup.flightLogs));
    }
    if (backup.favoriteRoutes && Array.isArray(backup.favoriteRoutes)) {
      setFavoriteRoutes(backup.favoriteRoutes);
      localStorage.setItem(FAVORITE_ROUTES_KEY, JSON.stringify(backup.favoriteRoutes));
    }
    if (backup.hospWatchIds && Array.isArray(backup.hospWatchIds)) {
      setHospWatchIds(backup.hospWatchIds);
      localStorage.setItem(HOSP_WATCH_IDS_KEY, JSON.stringify(backup.hospWatchIds));
    }
    if (typeof backup.warMode === 'boolean') {
      setHudMode(backup.warMode ? 'expanded' : 'closed');
      localStorage.setItem(WAR_MODE_KEY, String(backup.warMode));
    }
    if (backup.spyReports && typeof backup.spyReports === 'object') {
      setSpyMap(backup.spyReports);
      localStorage.setItem(SPY_MAP_KEY, JSON.stringify(backup.spyReports));
    }
    if (backup.filterPresets && Array.isArray(backup.filterPresets)) {
      setFilterPresets(backup.filterPresets);
      localStorage.setItem(FILTER_PRESETS_KEY, JSON.stringify(backup.filterPresets));
    }
    if (backup.joinedWarRoomCode && typeof backup.joinedWarRoomCode === 'string') {
      setJoinedWarRoomCode(backup.joinedWarRoomCode);
      localStorage.setItem(WAR_ROOM_CODE_KEY, backup.joinedWarRoomCode);
    }
    if (backup.apiKey && !apiKey) {
      handleSaveKey(backup.apiKey);
    }
  };

  // Filter Preset Handlers
  const handleApplyFilterPreset = (preset: FilterPreset) => {
    setFilters((prev) => ({ ...prev, ...preset.filters }));
    if (typeof preset.isChainSaversOnly === 'boolean') {
      setIsChainSaversOnly(preset.isChainSaversOnly);
    }
    pushGenericToast({
      badge: 'Preset Applied',
      title: preset.name,
      subtitle: 'Target filter rules updated.',
      detail: '',
      tone: 'indigo',
    });
  };

  const handleSaveFilterPreset = (name: string) => {
    const newPreset: FilterPreset = {
      id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      filters: { ...filters },
      isChainSaversOnly,
      createdAt: Date.now(),
    };
    setFilterPresets((prev) => [newPreset, ...prev]);
    pushGenericToast({
      badge: 'Preset Saved',
      title: name,
      subtitle: 'Saved to filter presets strip.',
      detail: '',
      tone: 'emerald',
    });
  };

  const handleDeleteFilterPreset = (id: string) => {
    setFilterPresets((prev) => prev.filter((p) => p.id !== id));
  };

  // Spy report handlers
  const handleSaveSpyReports = (reports: SpyReport[]) => {
    setSpyMap((prev) => {
      const updated = { ...prev };
      for (const r of reports) {
        updated[r.playerId] = r;
      }
      return updated;
    });
  };

  const handleSaveSingleSpyReport = (report: SpyReport) => {
    setSpyMap((prev) => ({ ...prev, [report.playerId]: report }));
  };

  const handleRemoveSpyReport = (playerId: number) => {
    setSpyMap((prev) => {
      const updated = { ...prev };
      delete updated[playerId];
      return updated;
    });
  };

  const handleClearAllSpies = () => {
    setSpyMap({});
    localStorage.removeItem(SPY_MAP_KEY);
  };

  // Compare toggle handler (max 3 targets)
  const handleToggleCompare = (targetId: number) => {
    setCompareTargetIds((prev) => {
      if (prev.includes(targetId)) {
        return prev.filter((id) => id !== targetId);
      }
      if (prev.length >= 3) {
        pushGenericToast({
          badge: 'Comparison Full',
          title: 'Maximum 3 targets can be compared at once',
          subtitle: 'Deselect a target or open comparison modal.',
          detail: '',
          tone: 'amber',
        });
        return prev;
      }
      return [...prev, targetId];
    });
  };

  // Sample target online/offline activity window for detail modal timeline
  useEffect(() => {
    if (targets.length === 0) return;
    const now = Date.now();
    setActivitySamplesMap((prev) => {
      const next = { ...prev };
      for (const t of targets.slice(0, 100)) {
        const cur = next[t.player_id] || [];
        const lastActionState = t.last_action?.status || 'Offline';
        const sample: TargetActivitySample = {
          timestamp: now,
          state: t.status?.state || 'Okay',
          lastActionStatus:
            lastActionState === 'Online' || lastActionState === 'Idle'
              ? lastActionState
              : 'Offline',
        };
        next[t.player_id] = [sample, ...cur.filter((s) => now - s.timestamp < 7 * 24 * 3600 * 1000)].slice(0, 20);
      }
      return next;
    });
  }, [targets]);

  // Filtered and Sorted Targets Calculation
  const filteredTargets = useMemo(() => {
    return targets
      .map((t) => ({
        ...t,
        tag: tagsMap[t.player_id] || t.tag,
        isBookmarked: bookmarkedIds.includes(t.player_id),
        notes: notesMap[t.player_id] || t.notes || '',
        ffScouter: playerStats ? calculateFFScouterEstimate(t, playerStats) : t.ffScouter,
      }))
      .filter((target) => {
        if (isChainSaversOnly) {
          const state = (target.status.state || 'Okay').toLowerCase();
          if (state !== 'okay') return false;
          const country = (target.country || 'Torn').toLowerCase();
          if (country !== 'torn') return false;
        }
        if (target.daysOffline < filters.minDaysOffline) return false;
        if (target.level < filters.minLevel || target.level > filters.maxLevel) return false;
        if (filters.difficultyFilter !== 'ALL' && target.ffScouter.difficulty !== filters.difficultyFilter) {
          return false;
        }
        const targetState = (target.status.state || 'Okay').toLowerCase();
        if (filters.hiddenStatuses.map(s => s.toLowerCase()).includes(targetState)) {
          return false;
        }
        if (filters.statusFilter === 'OKAY_ONLY' && targetState !== 'okay') {
          return false;
        }
        if (filters.searchQuery.trim()) {
          const q = filters.searchQuery.toLowerCase();
          const nameMatch = target.name.toLowerCase().includes(q);
          const idMatch = target.player_id.toString().includes(q);
          const factionMatch = target.faction?.faction_name.toLowerCase().includes(q) || false;
          const countryMatch = target.country?.toLowerCase().includes(q) || false;
          if (!nameMatch && !idMatch && !factionMatch && !countryMatch) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let comp = 0;
        if (filters.sortBy === 'DAYS_OFFLINE') {
          comp = a.daysOffline - b.daysOffline;
        } else if (filters.sortBy === 'DIFFICULTY') {
          comp = a.ffScouter.statRatio - b.ffScouter.statRatio;
        } else if (filters.sortBy === 'EST_STATS') {
          comp = a.ffScouter.estimatedTotalStats - b.ffScouter.estimatedTotalStats;
        } else if (filters.sortBy === 'LEVEL') {
          comp = a.level - b.level;
        } else if (filters.sortBy === 'FAIR_FIGHT') {
          comp = b.ffScouter.estimatedFFMultiplier - a.ffScouter.estimatedFFMultiplier;
        }
        return filters.sortOrder === 'desc' ? -comp : comp;
      });
  }, [targets, filters, bookmarkedIds, notesMap, tagsMap, playerStats]);

  // Bookmarked targets list
  const bookmarkedTargets = useMemo(() => {
    return targets
      .filter((t) => bookmarkedIds.includes(t.player_id))
      .map((t) => ({
        ...t,
        tag: tagsMap[t.player_id] || t.tag,
        isBookmarked: true,
        notes: notesMap[t.player_id] || '',
        ffScouter: playerStats ? calculateFFScouterEstimate(t, playerStats) : t.ffScouter,
      }));
  }, [targets, bookmarkedIds, notesMap, tagsMap, playerStats]);

  // Targets selected for side-by-side comparison
  const compareTargetsList = useMemo(() => {
    return filteredTargets.filter((t) => compareTargetIds.includes(t.player_id));
  }, [filteredTargets, compareTargetIds]);

  // Per-target Win/Loss record computed from active + archived history
  const targetRecordsMap = useMemo(() => {
    const map: Record<number, { wins: number; losses: number; total: number; lastResult?: string }> = {};
    for (const item of [...attackHistory, ...archivedHistory]) {
      if (!map[item.targetId]) {
        map[item.targetId] = { wins: 0, losses: 0, total: 0 };
      }
      if (item.result === 'SUCCESS') {
        map[item.targetId].wins += 1;
        map[item.targetId].total += 1;
        if (!map[item.targetId].lastResult) map[item.targetId].lastResult = 'SUCCESS';
      } else if (item.result === 'FAILURE') {
        map[item.targetId].losses += 1;
        map[item.targetId].total += 1;
        if (!map[item.targetId].lastResult) map[item.targetId].lastResult = 'FAILURE';
      }
    }
    return map;
  }, [attackHistory, archivedHistory]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-red-500 selection:text-white flex flex-col justify-between">
      <div>
        {/* API Key Setup Banner if no key configured */}
        {!apiKey && (
          <div className="bg-gradient-to-r from-amber-950 via-slate-900 to-red-950 border-b border-amber-800/80 px-4 py-2 text-xs text-amber-200 font-mono text-center flex flex-wrap items-center justify-center gap-2 shadow-lg">
            <span className="flex items-center gap-1">
              <Key className="w-3.5 h-3.5 text-amber-400" />
              <strong>Welcome to Sargus!</strong> Setup your own Torn API Key to fetch your live level &amp; battle stats.
            </span>
            <button
              onClick={() => setIsKeyModalOpen(true)}
              className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-lg transition-colors uppercase text-[10px] shadow-sm"
            >
              Configure Your Key
            </button>
          </div>
        )}

        {/* Header Navigation */}
        <Header
          apiKey={apiKey}
          onOpenKeyModal={() => setIsKeyModalOpen(true)}
          playerProfile={playerProfile}
          playerStats={playerStats}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          bookmarkCount={bookmarkedIds.length}
          historyCount={attackHistory.length}
          unreadAbroadAlertCount={unreadAbroadAlertCount}
          autoRefreshInterval={autoRefreshInterval}
          onAutoRefreshIntervalChange={handleAutoRefreshIntervalChange}
          onManualRefresh={handleManualRefresh}
          isRefreshing={isRefreshing}
          lastRefreshedAt={lastRefreshedAt}
          onOpenChainHud={() =>
            setHudMode((prev) => (prev === 'closed' ? 'mini' : prev === 'mini' ? 'expanded' : 'closed'))
          }
          chainCount={chainCount}
          chainHudMode={hudMode}
          onOpenBackupModal={() => setIsBackupModalOpen(true)}
          onOpenShortcutsModal={() => setIsShortcutsModalOpen(true)}
          cloudSyncState={cloudSyncState}
        />

        {/* Animated Floating Toast Stack for Triggered Abroad Stock Alerts */}
        <AbroadAlertToastContainer
          toasts={alertToasts}
          durationMs={10000}
          onInspect={handleInspectAlertToast}
          onDismiss={handleDismissAlertToast}
        />

        {/* Animated Floating Toast Stack for Energy / Xanax / Hospital Alerts */}
        <GenericAlertToastContainer
          toasts={genericToasts}
          durationMs={9000}
          onAction={(toast) => {
            if (toast.targetId) setActiveTab('bookmarks');
            else setActiveTab('targets');
            dismissGenericToast(toast.id);
          }}
          onDismiss={dismissGenericToast}
        />

        <main className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 ${hudMode === 'expanded' ? 'py-4 pb-28' : 'py-6 pb-20 md:pb-6'}`}>
          {/* Authenticated Player Overview Card */}
          <PlayerProfileCard
            profile={playerProfile}
            battleStats={playerStats}
            profileError={profileError}
            onOpenKeyModal={() => setIsKeyModalOpen(true)}
            energyAlertEnabled={playerAlerts.energyFull}
            xanaxAlertEnabled={playerAlerts.xanaxReady}
            onToggleEnergyAlert={() =>
              setPlayerAlerts((prev) => ({ ...prev, energyFull: !prev.energyFull }))
            }
            onToggleXanaxAlert={() =>
              setPlayerAlerts((prev) => ({ ...prev, xanaxReady: !prev.xanaxReady }))
            }
          />

          {/* Auto-Crawler Control Bar */}
          <AutoCrawlerWidget apiKey={apiKey} onDbTargetsUpdated={fetchDbTargets} />

          {/* Tab 1: Main Target Scouting View */}
          {activeTab === 'targets' && (
            <>
              {liveScanNotice && (
                <div className="mb-4 bg-gradient-to-r from-amber-950/90 via-rose-950/80 to-amber-950/90 border border-amber-500/50 rounded-xl p-3 text-amber-200 text-xs font-mono flex items-center justify-between gap-3 shadow-lg shadow-amber-950/40 animate-pulse">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold uppercase text-[10px]">
                      ⚡ Live Scanner Auto-Jump
                    </span>
                    <span>{liveScanNotice}</span>
                  </div>
                  <button
                    onClick={() => setLiveScanNotice(null)}
                    className="text-amber-400 hover:text-white text-xs px-2 py-0.5 rounded bg-slate-900 border border-slate-700"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <TargetFilterBar
                filters={filters}
                onFilterChange={(updated) => setFilters((prev) => ({ ...prev, ...updated }))}
                onResetFilters={() =>
                  setFilters({
                    minDaysOffline: 30,
                    minLevel: 1,
                    maxLevel: 100,
                    difficultyFilter: 'ALL',
                    statusFilter: 'ALL',
                    hiddenStatuses: [],
                    searchQuery: '',
                    sortBy: 'DAYS_OFFLINE',
                    sortOrder: 'desc',
                    sourceCategory: 'ALL',
                  })
                }
                viewMode={viewMode}
                setViewMode={setViewMode}
                totalCount={targets.length}
                filteredCount={filteredTargets.length}
                onScanMoreLive={handleScanMoreLive}
                isScanningLive={isScanningLive}
                onExportCsv={handleExportCsv}
                onExportJson={handleExportJson}
                onCopyDiscord={handleCopyDiscord}
                onCopyBBCode={handleCopyBBCode}
                onToggleChainSaversOnly={() => setIsChainSaversOnly((prev) => !prev)}
                isChainSaversOnly={isChainSaversOnly}
                filterPresets={filterPresets}
                onApplyPreset={handleApplyFilterPreset}
                onSavePreset={handleSaveFilterPreset}
                onDeletePreset={handleDeleteFilterPreset}
                spyCount={Object.keys(spyMap).length}
                onOpenSpyModal={() => setIsSpyModalOpen(true)}
                compareCount={compareTargetIds.length}
                onOpenCompareModal={() => setIsCompareModalOpen(true)}
              />

              {hudMode !== 'expanded' && (
                <>
                  <ChainRespectAnalytics
                    targets={filteredTargets}
                    onSelectTarget={(t) => setSelectedTarget(t)}
                    onFilterByFaction={(name) =>
                      setFilters((prev) => ({
                        ...prev,
                        searchQuery:
                          name === 'No Faction' || prev.searchQuery === name ? '' : name,
                      }))
                    }
                  />

                  <TargetDifficultyChart targets={filteredTargets} />
                </>
              )}

              {viewMode === 'table' ? (
                <TargetTable
                  targets={filteredTargets}
                  onSelectTarget={(t) => setSelectedTarget(t)}
                  onToggleBookmark={handleToggleBookmark}
                  onMarkAttacked={handleMarkAttacked}
                  targetRecordsMap={targetRecordsMap}
                  compact={hudMode === 'expanded'}
                  spyMap={spyMap}
                  playerStats={playerStats}
                  compareIds={compareTargetIds}
                  onToggleCompare={handleToggleCompare}
                />
              ) : (
                <TargetGrid
                  targets={filteredTargets}
                  onSelectTarget={(t) => setSelectedTarget(t)}
                  onToggleBookmark={handleToggleBookmark}
                  onMarkAttacked={handleMarkAttacked}
                  compact={hudMode === 'expanded'}
                  spyMap={spyMap}
                  playerStats={playerStats}
                  compareIds={compareTargetIds}
                  onToggleCompare={handleToggleCompare}
                />
              )}
            </>
          )}

          {/* Tab 2: Faction Scanner & War Room */}
          {activeTab === 'scanner' && (
            <div className="space-y-6">
              <WarRoomPanel
                apiKey={apiKey}
                playerStats={playerStats}
                watchedFactions={watchedFactions}
                onUpdateWatchedFactions={setWatchedFactions}
                onAddTargets={handleAddScannedTargets}
                spyMap={spyMap}
                joinedWarRoomCode={joinedWarRoomCode}
                onJoinedWarRoomChange={setJoinedWarRoomCode}
                isSignedIn={Boolean(firebaseUser)}
                currentUserUid={firebaseUser?.uid}
                onOpenBackupModal={() => setIsBackupModalOpen(true)}
              />
              <FactionScannerModal
                apiKey={apiKey}
                playerStats={playerStats}
                onAddTargets={handleAddScannedTargets}
              />
            </div>
          )}

          {/* Tab 3: Saved Targets Queue */}
          {activeTab === 'bookmarks' && (
            <BookmarksDrawer
              bookmarkedTargets={bookmarkedTargets}
              onSelectTarget={(t) => setSelectedTarget(t)}
              onToggleBookmark={handleToggleBookmark}
              onClearAll={() => {
                setBookmarkedIds([]);
                localStorage.removeItem(BOOKMARKS_STORAGE_KEY);
              }}
              onMarkAttacked={handleMarkAttacked}
              onUpdateTag={handleSaveTag}
              targetRecordsMap={targetRecordsMap}
              hospWatchIds={hospWatchIds}
              onToggleHospWatch={handleToggleHospWatch}
              onRefreshSaved={handleRefreshSavedTargets}
              isRefreshingSaved={isRefreshingSaved}
            />
          )}

          {/* Tab 4: Items Abroad & 7-Day Stock History */}
          {activeTab === 'abroad' && (
            <AbroadStockTab
              apiKey={apiKey}
              onOpenKeyModal={() => setIsKeyModalOpen(true)}
              playerProfile={playerProfile}
              stockData={abroadStockData}
              loading={abroadLoading}
              syncing={abroadSyncing}
              errorMsg={abroadError}
              onRefresh={fetchAbroadStock}
              focusedItemKey={focusedAbroadItemKey}
              onClearFocusedItem={() => setFocusedAbroadItemKey(null)}
              alertRules={abroadAlertRules}
              onUpdateAlertRules={setAbroadAlertRules}
              alertEvents={abroadAlertEvents}
              onClearAlertEvents={() => setAbroadAlertEvents([])}
              onPreviewAlertToast={(ev) => handlePushAlertToasts([ev])}
              flightLogs={flightLogs}
              onUpdateFlightLogs={setFlightLogs}
              favoriteRoutes={favoriteRoutes}
              onUpdateFavoriteRoutes={setFavoriteRoutes}
            />
          )}

          {/* Tab 5: Attack History Log */}
          {activeTab === 'history' && (
            <AttackHistoryTab
              history={attackHistory}
              archivedHistory={archivedHistory}
              onClearHistory={handleClearHistory}
              onRemoveItem={handleRemoveHistoryItem}
              onBatchRemoveItems={handleBatchRemoveHistoryItems}
              onAttackAgain={handleAttackAgainFromHistory}
              onUpdateResult={handleUpdateAttackResult}
              onArchiveOldLogs={handleArchiveOldLogs}
              onRestoreArchived={handleRestoreArchivedLogs}
              onClearArchived={handleClearArchivedHistory}
              onSyncAttacks={handleSyncTornAttacks}
              isSyncingAttacks={isSyncingAttacks}
              syncError={attackSyncError}
              syncSuccess={attackSyncSuccess}
              targetRecordsMap={targetRecordsMap}
            />
          )}
        </main>
      </div>

      {/* Target Detail Modal */}
      <TargetDetailModal
        target={selectedTarget}
        playerStats={playerStats}
        spyReport={selectedTarget ? spyMap[selectedTarget.player_id] : undefined}
        activitySamples={selectedTarget ? activitySamplesMap[selectedTarget.player_id] : undefined}
        onSaveSpyReport={handleSaveSingleSpyReport}
        onRemoveSpyReport={handleRemoveSpyReport}
        onClose={() => setSelectedTarget(null)}
        onToggleBookmark={handleToggleBookmark}
        onSaveNotes={handleSaveNotes}
        onSaveTag={handleSaveTag}
      />

      {/* API Key Modal */}
      <KeyModal
        isOpen={isKeyModalOpen}
        onClose={() => setIsKeyModalOpen(false)}
        currentKey={apiKey}
        onSaveKey={handleSaveKey}
      />

      {/* Unified Live Chain HUD (Mini Floating Pill or Expanded Run Bar) */}
      <ChainRunBar
        targets={filteredTargets}
        hudMode={hudMode}
        onHudModeChange={setHudMode}
        onMarkAttacked={handleMarkAttacked}
        onSelectTarget={(t) => setSelectedTarget(t)}
        chainCount={chainCount}
        onChainCountChange={setChainCount}
        apiKey={apiKey}
        playerStats={playerStats}
        spyMap={spyMap}
      />

      {/* Storage and Cloud Backup Modal */}
      <BackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        apiKey={apiKey}
        bookmarks={bookmarkedIds}
        tags={tagsMap}
        notes={notesMap}
        attackHistory={attackHistory}
        abroadAlertRules={abroadAlertRules}
        watchedFactions={watchedFactions}
        flightLogs={flightLogs}
        favoriteRoutes={favoriteRoutes}
        hospWatchIds={hospWatchIds}
        warMode={hudMode === 'expanded'}
        spyReports={spyMap}
        filterPresets={filterPresets}
        joinedWarRoomCode={joinedWarRoomCode}
        cloudSyncState={cloudSyncState}
        lastCloudSyncAt={lastCloudSyncAt}
        onRestoreBackup={handleRestoreBackup}
      />

      {/* Bulk / Manual Spy Reports Import Modal */}
      <SpyImportModal
        isOpen={isSpyModalOpen}
        onClose={() => setIsSpyModalOpen(false)}
        spyMap={spyMap}
        onSaveSpies={handleSaveSpyReports}
        onRemoveSpy={handleRemoveSpyReport}
        onClearAllSpies={handleClearAllSpies}
      />

      {/* Side-by-side Target Comparison Modal */}
      <TargetComparisonModal
        isOpen={isCompareModalOpen}
        onClose={() => setIsCompareModalOpen(false)}
        targets={compareTargetsList}
        playerStats={playerStats}
        spyMap={spyMap}
        onRemoveCompare={handleToggleCompare}
        onMarkAttacked={handleMarkAttacked}
      />

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        bookmarkCount={bookmarkedIds.length}
        unreadAbroadAlertCount={unreadAbroadAlertCount}
        hudMode={hudMode}
        onCycleHudMode={() =>
          setHudMode((prev) => (prev === 'closed' ? 'mini' : prev === 'mini' ? 'expanded' : 'closed'))
        }
      />

      {/* Keyboard Shortcuts Legend Modal */}
      {isShortcutsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 font-mono"
          onClick={() => setIsShortcutsModalOpen(false)}
        >
          <div
            className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Keyboard className="w-4 h-4 text-amber-400" />
                <span>Keyboard Shortcuts</span>
              </div>
              <button
                onClick={() => setIsShortcutsModalOpen(false)}
                className="text-slate-400 hover:text-white p-1"
                aria-label="Close shortcuts"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 text-xs">
              {[
                ['1', 'Target Scout tab'],
                ['2', 'Faction Scanner tab'],
                ['3', 'Items Abroad tab'],
                ['4', 'Saved Hits queue'],
                ['5', 'Attack History tab'],
                ['C', 'Toggle Chain Timer Mini HUD'],
                ['W', 'Toggle Expanded Chain Run HUD'],
                ['B', 'Open Backup & Sync'],
                ['/', 'Focus search input'],
                ['?', 'Toggle this shortcuts legend'],
                ['Esc', 'Close open modal'],
              ].map(([key, desc]) => (
                <div key={key} className="flex items-center justify-between py-1 border-b border-slate-800/70 last:border-0">
                  <span className="text-slate-300">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-amber-300 font-bold text-[11px]">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-6 text-center text-xs text-slate-500 font-mono">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <span>SARGUS v2.4</span> · <span>Powered by Torn API &amp; FFScouter Stat Engine</span>
          </div>
          <div className="text-slate-600">
            Attack redirects navigate directly to official Torn City page (`page.php?sid=attack&amp;user2ID=...`)
          </div>
        </div>
      </footer>
    </div>
  );
}
