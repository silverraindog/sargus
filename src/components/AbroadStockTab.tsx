import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Globe,
  Search,
  RefreshCw,
  Package,
  Clock,
  AlertCircle,
  BarChart2,
  TrendingUp,
  ShoppingCart,
  ArrowUpCircle,
  Plane,
  LayoutGrid,
  List,
  Key,
  Calendar,
  Bell,
  BellRing,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
  CheckCircle2,
  DollarSign,
  ExternalLink,
  Flame,
  Sparkles,
  Calculator,
  Store,
} from 'lucide-react';
import { AdvancedCargoCalculatorModal } from './AdvancedCargoCalculatorModal';
import { AbroadFlightLedger } from './AbroadFlightLedger';
import { MarketDealRadar } from './MarketDealRadar';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  AbroadAlertEvent,
  AbroadAlertRule,
  AbroadItem,
  AbroadStockResponse,
  HourlyStockPoint,
} from '../types/torn';
import {
  BrowserNotificationPermission,
  doesRuleMatchItem,
  getBrowserNotificationPermission,
  meetsThreshold,
  playStockAlertChime,
  requestBrowserNotificationPermission,
  sendBrowserStockNotification,
} from '../utils/abroadNotifications';
import {
  CAPACITY_PRESETS,
  calculateRestockPrediction,
  calculateTravelRun,
  formatFlightMinutes,
  getBestAbroadRuns,
} from '../utils/travelPlanner';
import {
  FavoriteFlightRoute,
  FlightLogEntry,
  FlightSpeedMode,
  PlayerProfile,
  TravelPlannerConfig,
} from '../types/torn';

interface AbroadStockTabProps {
  apiKey?: string;
  onOpenKeyModal?: () => void;
  playerProfile?: PlayerProfile | null;
  stockData: AbroadStockResponse | null;
  loading: boolean;
  syncing: boolean;
  errorMsg: string | null;
  onRefresh: (force?: boolean) => Promise<void> | void;
  focusedItemKey?: string | null;
  onClearFocusedItem?: () => void;
  alertRules: AbroadAlertRule[];
  onUpdateAlertRules: React.Dispatch<React.SetStateAction<AbroadAlertRule[]>>;
  alertEvents: AbroadAlertEvent[];
  onClearAlertEvents: () => void;
  onPreviewAlertToast?: (event: AbroadAlertEvent) => void;
  flightLogs?: FlightLogEntry[];
  onUpdateFlightLogs?: (next: FlightLogEntry[]) => void;
  favoriteRoutes?: FavoriteFlightRoute[];
  onUpdateFavoriteRoutes?: (next: FavoriteFlightRoute[]) => void;
}

type TimeWindow = '168h' | '72h' | '24h';
type SeriesMode = 'combined' | 'stock' | 'buying' | 'restocks';
type StockFilter = 'all' | 'in_stock' | 'out_of_stock';
type SortOption =
  | 'default'
  | 'profit_hr_desc'
  | 'trip_profit_desc'
  | 'name'
  | 'stock_desc'
  | 'stock_asc'
  | 'profit_desc'
  | 'roi_desc'
  | 'cost_asc'
  | 'bought_desc'
  | 'restocked_desc';

function formatMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  return `${sign}$${Math.round(abs).toLocaleString()}`;
}

function formatRelativeTime(timestamp: number | null): string {
  if (!timestamp) return 'Not yet observed';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ${hrs % 24}h ago`;
}

function formatExactTime(timestamp: number | null): string {
  if (!timestamp) return '—';
  const d = new Date(timestamp);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const ChartTooltip = ({ active, payload }: { active?: boolean; payload?: any[] }) => {
  if (!active || !payload || payload.length === 0) return null;
  const data: HourlyStockPoint = payload[0].payload;

  return (
    <div className="bg-slate-950/95 border border-slate-700 p-3 rounded-xl shadow-2xl font-mono text-xs space-y-1.5 min-w-[205px]">
      <div className="font-bold text-white border-b border-slate-800 pb-1 flex items-center justify-between gap-2">
        <span>{data.hourLabel} UTC</span>
        <span
          className={`text-[10px] px-1.5 py-0.5 rounded border ${
            data.recorded
              ? 'bg-emerald-950/80 text-emerald-300 border-emerald-800'
              : 'bg-slate-900 text-slate-400 border-slate-700'
          }`}
        >
          {data.recorded ? `${data.samples} poll${data.samples === 1 ? '' : 's'}` : 'No data'}
        </span>
      </div>

      {data.recorded ? (
        <>
          <div className="flex items-center justify-between text-indigo-300">
            <span>Stock level:</span>
            <span className="font-bold">{data.stock?.toLocaleString() ?? '—'}</span>
          </div>
          {data.minStock !== null && data.maxStock !== null && data.minStock !== data.maxStock && (
            <div className="flex items-center justify-between text-slate-400 text-[11px]">
              <span>Hour range:</span>
              <span>
                {data.minStock.toLocaleString()} – {data.maxStock.toLocaleString()}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between text-amber-400">
            <span>Purchased (drops):</span>
            <span className="font-bold">{data.purchased.toLocaleString()}</span>
          </div>
          <div className="flex items-center justify-between text-emerald-400">
            <span>Restocked (jumps):</span>
            <span className="font-bold">+{data.restocked.toLocaleString()}</span>
          </div>
        </>
      ) : (
        <div className="text-slate-500 text-[11px]">
          Before live recording started for this hour.
        </div>
      )}
    </div>
  );
};

export const AbroadStockTab: React.FC<AbroadStockTabProps> = ({
  apiKey,
  onOpenKeyModal,
  playerProfile = null,
  stockData,
  loading,
  syncing,
  errorMsg,
  onRefresh,
  focusedItemKey,
  onClearFocusedItem,
  alertRules,
  onUpdateAlertRules,
  alertEvents,
  onClearAlertEvents,
  onPreviewAlertToast,
  flightLogs = [],
  onUpdateFlightLogs,
  favoriteRoutes = [],
  onUpdateFavoriteRoutes,
}) => {
  const items = stockData?.items || [];
  const countries = stockData?.countries || [];
  const categories = stockData?.categories || [];
  const meta = stockData?.meta || null;

  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  const [selectedItemKey, setSelectedItemKey] = useState<string | null>(null);
  const [timeWindow, setTimeWindow] = useState<TimeWindow>('168h');
  const [seriesMode, setSeriesMode] = useState<SeriesMode>('combined');

  // Advanced Cargo Calculator Modal, Flight Ledger & Market Radar State
  const [isCargoModalOpen, setIsCargoModalOpen] = useState<boolean>(false);
  const [showFlightLedger, setShowFlightLedger] = useState<boolean>(false);
  const [showMarketRadar, setShowMarketRadar] = useState<boolean>(false);
  const isActivelyFlying = Boolean(
    playerProfile?.travel?.destination &&
    (playerProfile.travel.time_left > 0 || playerProfile.travel.destination.toLowerCase() !== 'torn')
  );

  // Browser Notification & Threshold Alert Panel State
  const [showAlertsPanel, setShowAlertsPanel] = useState<boolean>(false);
  const [notifPermission, setNotifPermission] = useState<BrowserNotificationPermission>(() =>
    getBrowserNotificationPermission()
  );
  const [testNoticeMsg, setTestNoticeMsg] = useState<string | null>(null);

  const [newRuleCountryCode, setNewRuleCountryCode] = useState<string>('sou');
  const [newRuleItemName, setNewRuleItemName] = useState<string>('Xanax');
  const [newRuleOperator, setNewRuleOperator] = useState<'gt' | 'gte'>('gt');
  const [newRuleThreshold, setNewRuleThreshold] = useState<number>(50);
  const [newRuleSound, setNewRuleSound] = useState<boolean>(true);

  // Travel Run & Profit-Per-Hour Planner Configuration
  const [travelCapacity, setTravelCapacity] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('sargus_travel_capacity');
      return saved ? parseInt(saved, 10) || 19 : 19;
    } catch {
      return 19;
    }
  });

  const [flightSpeedMode, setFlightSpeedMode] = useState<FlightSpeedMode>(() => {
    try {
      const saved = localStorage.getItem('sargus_flight_speed_mode') as FlightSpeedMode;
      return saved || 'airstrip';
    } catch {
      return 'airstrip';
    }
  });

  const travelConfig: TravelPlannerConfig = useMemo(
    () => ({
      capacity: travelCapacity,
      flightSpeedMode,
    }),
    [travelCapacity, flightSpeedMode]
  );

  const handleUpdateTravelCapacity = (nextCap: number) => {
    const sanitized = Math.max(1, Math.min(100, Math.floor(nextCap) || 1));
    setTravelCapacity(sanitized);
    localStorage.setItem('sargus_travel_capacity', String(sanitized));
  };

  const handleUpdateFlightSpeedMode = (mode: FlightSpeedMode) => {
    setFlightSpeedMode(mode);
    localStorage.setItem('sargus_flight_speed_mode', mode);
  };

  const topAbroadRuns = useMemo(() => {
    return getBestAbroadRuns(items, travelConfig, 4);
  }, [items, travelConfig]);

  const detailPanelRef = useRef<HTMLDivElement | null>(null);

  // Sync default selected item when stockData arrives or focusedItemKey changes
  useEffect(() => {
    if (focusedItemKey && items.some((i) => i.key === focusedItemKey)) {
      setSelectedItemKey(focusedItemKey);
      onClearFocusedItem?.();
      setTimeout(() => {
        detailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
      return;
    }

    if (!selectedItemKey && items.length > 0) {
      const saXanax = items.find((i) => i.countryCode === 'sou' && i.itemId === 206);
      setSelectedItemKey(saXanax?.key || items[0]?.key || null);
    }
  }, [items, focusedItemKey, selectedItemKey, onClearFocusedItem]);

  const activeRuleCount = useMemo(
    () => alertRules.filter((r) => r.enabled).length,
    [alertRules]
  );

  // Items matching the currently chosen country in the rule builder
  const ruleBuilderItemOptions = useMemo(() => {
    const pool =
      newRuleCountryCode === 'all'
        ? items
        : items.filter((i) => i.countryCode === newRuleCountryCode);
    const seen = new Set<string>();
    const names: string[] = [];
    for (const item of pool) {
      if (!seen.has(item.name)) {
        seen.add(item.name);
        names.push(item.name);
      }
    }
    return names.sort((a, b) => a.localeCompare(b));
  }, [items, newRuleCountryCode]);

  const handleEnableBrowserNotifications = async () => {
    const result = await requestBrowserNotificationPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      playStockAlertChime();
      sendBrowserStockNotification({
        title: 'Sargus Stock Alerts Enabled',
        body: 'You will receive desktop notifications whenever watched abroad items exceed your stock thresholds.',
        tag: 'sargus_test_enabled',
      });
      setTestNoticeMsg('Browser notifications enabled! Future stock alerts will appear even in background tabs.');
    } else if (result === 'denied') {
      setTestNoticeMsg('Browser notifications are blocked in browser settings. In-app banners and sound chimes will still work.');
    }
    setTimeout(() => setTestNoticeMsg(null), 6000);
  };

  const handleSendTestAlert = async () => {
    let perm = getBrowserNotificationPermission();
    if (perm === 'default') {
      perm = await requestBrowserNotificationPermission();
      setNotifPermission(perm);
    }
    playStockAlertChime();
    const sent = sendBrowserStockNotification({
      title: '🇿🇦 Xanax Stock Alert (South Africa)',
      body: 'Test Alert: 150 in stock (Threshold: > 50). Click to inspect.',
      tag: 'sargus_test_alert',
    });
    const sampleItem =
      items.find((i) => i.countryCode === 'sou' && i.itemId === 206) || items[0];
    onPreviewAlertToast?.({
      id: `test_toast_${Date.now()}`,
      ruleId: 'test_rule',
      itemKey: sampleItem?.key || 'sou:206',
      itemName: sampleItem?.name || 'Xanax',
      country: sampleItem?.country || 'South Africa',
      countryFlag: sampleItem?.countryFlag || '🇿🇦',
      stock: sampleItem?.currentStock && sampleItem.currentStock > 0 ? sampleItem.currentStock : 150,
      threshold: 50,
      timestamp: Date.now(),
      read: true,
    });
    if (sent) {
      setTestNoticeMsg('Test browser notification + chime sent!');
    } else if (perm === 'denied') {
      setTestNoticeMsg('Sound chime played! Browser popup is blocked by browser permissions (check site notification settings).');
    } else {
      setTestNoticeMsg('Sound chime played! Native Notification popups may be restricted in this embedded preview frame.');
    }
    setTimeout(() => setTestNoticeMsg(null), 6000);
  };

  const ensurePermissionIfNeeded = async () => {
    const perm = getBrowserNotificationPermission();
    if (perm === 'default') {
      const next = await requestBrowserNotificationPermission();
      setNotifPermission(next);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newRuleItemName.trim();
    if (!cleanName) return;

    await ensurePermissionIfNeeded();
    const threshold = Math.max(0, Math.floor(Number(newRuleThreshold) || 0));
    const countryName =
      newRuleCountryCode === 'all'
        ? 'All Countries'
        : countries.find((c) => c.code === newRuleCountryCode)?.name || newRuleCountryCode.toUpperCase();

    const matchedItem = items.find(
      (i) =>
        (newRuleCountryCode === 'all' || i.countryCode === newRuleCountryCode) &&
        i.name.toLowerCase() === cleanName.toLowerCase()
    );

    const newRule: AbroadAlertRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      itemName: matchedItem?.name || cleanName,
      itemId: matchedItem?.itemId,
      countryCode: newRuleCountryCode,
      countryName,
      operator: newRuleOperator,
      threshold,
      enabled: true,
      soundEnabled: newRuleSound,
      createdAt: Date.now(),
    };

    onUpdateAlertRules((prev) => [newRule, ...prev]);
  };

  const handleQuickAlertForItem = async (item: AbroadItem) => {
    await ensurePermissionIfNeeded();
    const existing = alertRules.find(
      (r) =>
        r.countryCode === item.countryCode &&
        (r.itemId === item.itemId || r.itemName.toLowerCase() === item.name.toLowerCase())
    );

    if (existing) {
      onUpdateAlertRules((prev) =>
        prev.map((r) => (r.id === existing.id ? { ...r, enabled: !r.enabled } : r))
      );
      setShowAlertsPanel(true);
      return;
    }

    const suggestedThreshold = item.currentStock > 0 ? Math.max(10, Math.round(item.currentStock * 0.5)) : 50;
    const rule: AbroadAlertRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      itemName: item.name,
      itemId: item.itemId,
      countryCode: item.countryCode,
      countryName: item.country,
      operator: 'gt',
      threshold: suggestedThreshold,
      enabled: true,
      soundEnabled: true,
      createdAt: Date.now(),
    };
    onUpdateAlertRules((prev) => [rule, ...prev]);
    setShowAlertsPanel(true);
  };

  const handleQuickPreset = async (preset: {
    itemName: string;
    itemId?: number;
    countryCode: string;
    countryName: string;
    threshold: number;
  }) => {
    await ensurePermissionIfNeeded();
    const existing = alertRules.find(
      (r) =>
        r.countryCode === preset.countryCode &&
        r.itemName.toLowerCase() === preset.itemName.toLowerCase()
    );
    if (existing) {
      onUpdateAlertRules((prev) =>
        prev.map((r) =>
          r.id === existing.id ? { ...r, enabled: true, threshold: preset.threshold } : r
        )
      );
      return;
    }
    onUpdateAlertRules((prev) => [
      {
        id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemName: preset.itemName,
        itemId: preset.itemId,
        countryCode: preset.countryCode,
        countryName: preset.countryName,
        operator: 'gt',
        threshold: preset.threshold,
        enabled: true,
        soundEnabled: true,
        createdAt: Date.now(),
      },
      ...prev,
    ]);
  };

  const handleToggleRule = async (id: string) => {
    const target = alertRules.find((r) => r.id === id);
    if (target && !target.enabled) {
      await ensurePermissionIfNeeded();
    }
    onUpdateAlertRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
    );
  };

  const handleToggleRuleSound = (id: string) => {
    onUpdateAlertRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, soundEnabled: !r.soundEnabled } : r))
    );
  };

  const handleUpdateRuleThreshold = (id: string, nextVal: number) => {
    const sanitized = Math.max(0, Math.floor(nextVal) || 0);
    onUpdateAlertRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, threshold: sanitized } : r))
    );
  };

  const handleDeleteRule = (id: string) => {
    onUpdateAlertRules((prev) => prev.filter((r) => r.id !== id));
  };

  const selectedItem = useMemo(
    () => items.find((i) => i.key === selectedItemKey) || null,
    [items, selectedItemKey]
  );

  const selectedItemRun = useMemo(() => {
    if (!selectedItem) return null;
    return calculateTravelRun(selectedItem, travelConfig);
  }, [selectedItem, travelConfig]);

  const selectedItemRestock = useMemo(() => {
    if (!selectedItem) return null;
    return calculateRestockPrediction(selectedItem);
  }, [selectedItem]);

  const chartData = useMemo(() => {
    if (!selectedItem) return [];
    const sliceLen = timeWindow === '24h' ? 24 : timeWindow === '72h' ? 72 : 168;
    return selectedItem.history.slice(-sliceLen);
  }, [selectedItem, timeWindow]);

  const maxStockForAxis = useMemo(() => {
    if (!chartData.length) return 10;
    const peak = chartData.reduce((m, pt) => Math.max(m, pt.stock ?? 0, pt.maxStock ?? 0), 0);
    return Math.max(10, Math.ceil(peak * 1.12));
  }, [chartData]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (selectedCountryCode !== 'all' && item.countryCode !== selectedCountryCode) return false;
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (stockFilter === 'in_stock' && item.currentStock <= 0) return false;
      if (stockFilter === 'out_of_stock' && item.currentStock > 0) return false;
      if (q) {
        const match =
          item.name.toLowerCase().includes(q) ||
          item.country.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          String(item.itemId).includes(q);
        if (!match) return false;
      }
      return true;
    });

    if (sortBy === 'default') return list;

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'profit_hr_desc': {
          const runA = calculateTravelRun(a, travelConfig);
          const runB = calculateTravelRun(b, travelConfig);
          return runB.profitPerHour - runA.profitPerHour;
        }
        case 'trip_profit_desc': {
          const runA = calculateTravelRun(a, travelConfig);
          const runB = calculateTravelRun(b, travelConfig);
          return runB.tripProfit - runA.tripProfit;
        }
        case 'name':
          return a.name.localeCompare(b.name);
        case 'stock_desc':
          return b.currentStock - a.currentStock;
        case 'stock_asc':
          return a.currentStock - b.currentStock;
        case 'profit_desc':
          return (b.profit ?? -Infinity) - (a.profit ?? -Infinity);
        case 'roi_desc':
          return (b.roi ?? -Infinity) - (a.roi ?? -Infinity);
        case 'cost_asc':
          return a.cost - b.cost;
        case 'bought_desc':
          return b.totalPurchased7d - a.totalPurchased7d;
        case 'restocked_desc':
          return (b.lastRestockedTimestamp ?? 0) - (a.lastRestockedTimestamp ?? 0);
        default:
          return 0;
      }
    });
  }, [items, selectedCountryCode, selectedCategory, stockFilter, searchQuery, sortBy, travelConfig]);

  const handleSelectItem = (item: AbroadItem) => {
    setSelectedItemKey(item.key);
    detailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const xInterval = timeWindow === '24h' ? 2 : timeWindow === '72h' ? 8 : 23;

  return (
    <div className="space-y-6 font-sans text-slate-100">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950/80 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0 mt-0.5">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white flex flex-wrap items-center gap-2">
              <span>Items Abroad &amp; 7-Day Stock History</span>
              {meta && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-indigo-300">
                  {meta.totalItems} items · {countries.length} countries
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-400 font-mono mt-1">
              Live overseas stock feed from YATA across every Torn City destination, with hourly stock levels, player buying velocity, and restock timestamps.
            </p>
            {meta && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-slate-400 mt-2">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3 text-emerald-400" />
                  Last synced: <strong className="text-slate-200">{formatRelativeTime(meta.lastPolledAt)}</strong>
                </span>
                <span className="flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-indigo-400" />
                  Recorded history: <strong className="text-slate-200">{meta.recordedHoursSpan} / 168 hrs</strong>
                </span>
                <span className="flex items-center gap-1">
                  <Package className="w-3 h-3 text-amber-400" />
                  In stock: <strong className="text-emerald-400">{meta.totalInStock}</strong> / {meta.totalItems}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!meta?.marketPricesLoaded && onOpenKeyModal && (
            <button
              onClick={onOpenKeyModal}
              className="px-3.5 py-2 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 rounded-xl font-mono text-xs font-bold flex items-center gap-1.5 transition-all"
            >
              <Key className="w-3.5 h-3.5" />
              <span>Add Key for Profit</span>
            </button>
          )}

          <button
            onClick={() => setShowMarketRadar((prev) => !prev)}
            className={`px-3.5 py-2 rounded-xl font-mono text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
              showMarketRadar || isActivelyFlying
                ? 'bg-sky-500/20 border-sky-500/50 text-sky-200'
                : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Live Torn Bazaar/Item Market Spreads & Active Flight Assistant"
          >
            <Store className="w-3.5 h-3.5 text-sky-400" />
            <span>{isActivelyFlying ? 'Flight & Spreads' : 'Market Radar'}</span>
          </button>

          <button
            onClick={() => setShowFlightLedger((prev) => !prev)}
            className={`px-3.5 py-2 rounded-xl font-mono text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
              showFlightLedger
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Flight Profit Ledger, Favorite Routes & ETA Signals"
          >
            <Plane className="w-3.5 h-3.5 text-emerald-400" />
            <span>Flight Ledger ({flightLogs.length})</span>
          </button>

          <button
            onClick={() => setIsCargoModalOpen(true)}
            className="px-3.5 py-2 bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/40 text-indigo-300 rounded-xl font-mono text-xs font-bold flex items-center gap-1.5 transition-all"
            title="Advanced Cargo Profit & Luggage Calculator"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Cargo Calculator</span>
          </button>

          <button
            onClick={() => setShowAlertsPanel((prev) => !prev)}
            className={`px-3.5 py-2 rounded-xl font-mono text-xs font-bold flex items-center gap-2 border transition-all ${
              showAlertsPanel || activeRuleCount > 0
                ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/50 text-amber-200'
                : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            {activeRuleCount > 0 ? (
              <BellRing className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Bell className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span>Stock Alerts ({activeRuleCount} active)</span>
          </button>

          <button
            onClick={() => onRefresh(true)}
            disabled={syncing || loading}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-mono text-xs font-bold flex items-center gap-2 shadow-lg shadow-indigo-950/50 transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing || loading ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing YATA...' : 'Sync Live Stock'}</span>
          </button>
        </div>
      </div>

      {/* Live Flight Assistant & Bazaar/Item Market Spread Radar */}
      {(showMarketRadar || isActivelyFlying) && (
        <MarketDealRadar
          apiKey={apiKey}
          items={items}
          travelConfig={travelConfig}
          playerProfile={playerProfile}
          flightLogs={flightLogs}
          onUpdateFlightLogs={onUpdateFlightLogs}
          onSelectItem={(key) => {
            setSelectedItemKey(key);
            detailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }}
          onOpenKeyModal={onOpenKeyModal}
        />
      )}

      {/* Flight Profit Ledger, Favorite Routes & ETA Predictions */}
      {showFlightLedger && onUpdateFlightLogs && onUpdateFavoriteRoutes && (
        <AbroadFlightLedger
          items={items}
          travelConfig={travelConfig}
          flightLogs={flightLogs}
          onUpdateFlightLogs={onUpdateFlightLogs}
          favoriteRoutes={favoriteRoutes}
          onUpdateFavoriteRoutes={onUpdateFavoriteRoutes}
          onSelectItemInBrowser={(key) => {
            setSelectedItemKey(key);
            setShowFlightLedger(false);
          }}
        />
      )}

      {/* Browser Notification & Stock Threshold Alerts Panel */}
      {showAlertsPanel && (
        <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-5 shadow-2xl font-mono space-y-5">
          {/* Top Permission & Test Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-800">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white flex flex-wrap items-center gap-2">
                  <span>Browser Stock Alert Rules</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] border ${
                      notifPermission === 'granted'
                        ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700'
                        : notifPermission === 'denied'
                        ? 'bg-rose-950/80 text-rose-300 border-rose-700'
                        : 'bg-amber-950/80 text-amber-300 border-amber-700'
                    }`}
                  >
                    {notifPermission === 'granted'
                      ? 'Notifications Allowed'
                      : notifPermission === 'denied'
                      ? 'Browser Notifications Blocked'
                      : notifPermission === 'unsupported'
                      ? 'Browser Notifications Unsupported'
                      : 'Permission Not Requested'}
                  </span>
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Automatically fires desktop browser notifications + audio chime whenever watched items exceed your stock count threshold.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                <button
                  onClick={handleEnableBrowserNotifications}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Enable Browser Notifications</span>
                </button>
              )}
              <button
                onClick={handleSendTestAlert}
                className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs flex items-center gap-1.5 transition-colors"
              >
                <Bell className="w-3.5 h-3.5 text-amber-400" />
                <span>Send Test Alert</span>
              </button>
            </div>
          </div>

          {testNoticeMsg && (
            <div className="px-3 py-2 rounded-lg bg-emerald-950/50 border border-emerald-700/60 text-emerald-200 text-xs">
              {testNoticeMsg}
            </div>
          )}

          {/* High-Value Quick Presets */}
          <div>
            <div className="text-[10px] text-slate-400 uppercase mb-2">
              One-Click High-Value Presets
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { label: '🇿🇦 Xanax (South Africa) > 50', itemName: 'Xanax', itemId: 206, countryCode: 'sou', countryName: 'South Africa', threshold: 50 },
                { label: '🇿🇦 Raw Ivory (South Africa) > 100', itemName: 'Raw Ivory', itemId: 358, countryCode: 'sou', countryName: 'South Africa', threshold: 100 },
                { label: '🇯🇵 Xanax (Japan) > 250', itemName: 'Xanax', itemId: 206, countryCode: 'jap', countryName: 'Japan', threshold: 250 },
                { label: '🇯🇵 Counterfeit Manga (Japan) > 200', itemName: 'Counterfeit Manga', itemId: 1492, countryCode: 'jap', countryName: 'Japan', threshold: 200 },
                { label: '🇬🇧 Xanax (UK) > 500', itemName: 'Xanax', itemId: 206, countryCode: 'uni', countryName: 'United Kingdom', threshold: 500 },
                { label: '🇨🇭 LSD (Switzerland) > 300', itemName: 'LSD', itemId: 199, countryCode: 'swi', countryName: 'Switzerland', threshold: 300 },
              ].map((p) => (
                <button
                  key={`${p.countryCode}_${p.itemName}`}
                  type="button"
                  onClick={() => handleQuickPreset(p)}
                  className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-indigo-950/60 border border-slate-800 hover:border-indigo-500/50 text-[11px] text-slate-200 transition-colors"
                >
                  + {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Create Custom Alert Rule Form */}
          <form onSubmit={handleCreateRule} className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end text-xs">
            <div className="md:col-span-3">
              <label className="block text-[10px] text-slate-400 uppercase mb-1">Country</label>
              <select
                value={newRuleCountryCode}
                onChange={(e) => setNewRuleCountryCode(e.target.value)}
                className="w-full px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
              >
                <option value="all">🌍 All Countries</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-[10px] text-slate-400 uppercase mb-1">Item Name</label>
              <input
                type="text"
                list="abroad-rule-items-datalist"
                value={newRuleItemName}
                onChange={(e) => setNewRuleItemName(e.target.value)}
                placeholder="e.g. Xanax, Counterfeit Manga, Raw Ivory"
                className="w-full px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
              />
              <datalist id="abroad-rule-items-datalist">
                {ruleBuilderItemOptions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[10px] text-slate-400 uppercase mb-1">Condition</label>
              <select
                value={newRuleOperator}
                onChange={(e) => setNewRuleOperator(e.target.value as 'gt' | 'gte')}
                className="w-full px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
              >
                <option value="gt">Above (&gt;)</option>
                <option value="gte">At least (≥)</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[10px] text-slate-400 uppercase mb-1">Threshold</label>
              <input
                type="number"
                min={0}
                value={newRuleThreshold}
                onChange={(e) => setNewRuleThreshold(Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="w-full px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="md:col-span-1 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setNewRuleSound((s) => !s)}
                className={`p-2 rounded-lg border transition-colors ${
                  newRuleSound
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                    : 'bg-slate-900 border-slate-700 text-slate-500'
                }`}
                title={newRuleSound ? 'Sound chime ON' : 'Sound chime OFF'}
              >
                {newRuleSound ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button
                type="submit"
                className="flex-1 py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold flex items-center justify-center gap-1 transition-colors"
                title="Add Alert Rule"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </form>

          {/* Active & Paused Rules List */}
          <div className="space-y-2">
            <div className="text-[10px] text-slate-400 uppercase">
              Configured Rules ({alertRules.length})
            </div>
            {alertRules.length === 0 ? (
              <div className="text-xs text-slate-500 bg-slate-950/50 border border-slate-800 rounded-xl p-4 text-center">
                No stock alert rules configured. Use a quick preset above or add your own custom threshold rule.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                {alertRules.map((rule) => {
                  const matchedItems = items.filter((i) => doesRuleMatchItem(rule, i));
                  const matchingTriggered = matchedItems.filter((i) => meetsThreshold(i.currentStock, rule));
                  const maxCurrent = matchedItems.reduce((m, i) => Math.max(m, i.currentStock), 0);

                  return (
                    <div
                      key={rule.id}
                      className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        rule.enabled
                          ? matchingTriggered.length > 0
                            ? 'bg-emerald-950/30 border-emerald-500/40'
                            : 'bg-slate-950/80 border-slate-800'
                          : 'bg-slate-950/40 border-slate-800/60 opacity-65'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-white text-xs">{rule.itemName}</span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-950 text-indigo-300 border border-indigo-800">
                            {rule.countryName}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-900 text-amber-300 border border-slate-700">
                            {rule.operator === 'gte' ? '≥' : '>'} {rule.threshold.toLocaleString()}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {matchedItems.length === 0 ? (
                            'No matching YATA item name yet'
                          ) : matchingTriggered.length > 0 ? (
                            <span className="text-emerald-400 font-bold">
                              Above threshold right now ({matchingTriggered.map((m) => `${m.country}: ${m.currentStock.toLocaleString()}`).join(', ')})
                            </span>
                          ) : (
                            <span>Watching · Current stock: {maxCurrent.toLocaleString()}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="number"
                          min={0}
                          value={rule.threshold}
                          onChange={(e) =>
                            handleUpdateRuleThreshold(rule.id, parseInt(e.target.value, 10))
                          }
                          className="w-20 px-2 py-1 bg-slate-900 border border-slate-700 rounded text-xs text-center text-white focus:outline-none focus:border-amber-500"
                          title="Edit threshold"
                        />
                        <button
                          type="button"
                          onClick={() => handleToggleRuleSound(rule.id)}
                          className={`p-1.5 rounded border text-xs transition-colors ${
                            rule.soundEnabled
                              ? 'bg-slate-900 border-slate-700 text-amber-300 hover:border-amber-500'
                              : 'bg-slate-900 border-slate-800 text-slate-500'
                          }`}
                          title={rule.soundEnabled ? 'Mute chime' : 'Enable chime'}
                        >
                          {rule.soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleRule(rule.id)}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-colors ${
                            rule.enabled
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                              : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                          }`}
                        >
                          {rule.enabled ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRule(rule.id)}
                          className="p-1.5 rounded bg-rose-950/50 hover:bg-rose-900/70 border border-rose-800/60 text-rose-300 transition-colors"
                          title="Delete rule"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Trigger History */}
          {alertEvents.length > 0 && (
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-400 uppercase">
                  Recent Triggered Alerts ({alertEvents.length})
                </span>
                <button
                  type="button"
                  onClick={onClearAlertEvents}
                  className="text-[10px] text-slate-400 hover:text-rose-300 transition-colors"
                >
                  Clear Log
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {alertEvents.slice(0, 6).map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedItemKey(ev.itemKey)}
                    className="text-left p-2.5 rounded-lg bg-slate-950/80 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/40 transition-colors text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">
                        {ev.countryFlag} {ev.itemName}
                      </span>
                      <span className="text-emerald-400 font-bold">{ev.stock.toLocaleString()}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 flex items-center justify-between mt-0.5">
                      <span>{ev.country} (Rule &gt; {ev.threshold})</span>
                      <span>{formatRelativeTime(ev.timestamp)}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {(errorMsg || meta?.historyError) && (
        <div className="p-3.5 bg-rose-950/60 border border-rose-800 rounded-xl text-rose-200 text-xs font-mono flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg || meta?.historyError}</span>
        </div>
      )}

      {/* Top Overseas Runs Right Now Leaderboard */}
      {topAbroadRuns.length > 0 && (
        <div className="bg-gradient-to-r from-indigo-950/80 via-slate-900 to-slate-950 border border-indigo-500/40 rounded-2xl p-4 shadow-xl font-mono space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/40">
                <Flame className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xs font-bold text-white tracking-wider flex items-center gap-1.5">
                  <span>TOP PROFIT RUNS RIGHT NOW</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold">
                    IN STOCK
                  </span>
                </span>
                <p className="text-[10px] text-slate-400">
                  Highest profit per hour based on round-trip flight times and {travelCapacity} item bag capacity.
                </p>
              </div>
            </div>

            <a
              href="https://www.torn.com/travelagency.php"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 shadow-md shadow-indigo-950/50"
            >
              <Plane className="w-3.5 h-3.5" />
              <span>Open Torn Travel Agency</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {topAbroadRuns.map(({ item, analysis }, idx) => (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelectItem(item)}
                className={`p-3 rounded-xl border text-left transition-all ${
                  selectedItem?.key === item.key
                    ? 'bg-indigo-950 border-indigo-500 ring-1 ring-indigo-400'
                    : 'bg-slate-950/80 hover:bg-slate-900 border-slate-800 hover:border-indigo-500/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-base">{item.countryFlag}</span>
                    <div>
                      <div className="text-xs font-bold text-white flex items-center gap-1">
                        <span>{item.name}</span>
                        {idx === 0 && <Sparkles className="w-3 h-3 text-amber-400" />}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {item.country} · {analysis.roundTripFormatted} RT
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                    +{formatMoney(analysis.profitPerHour)}/hr
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[10px] pt-1.5 border-t border-slate-800/80">
                  <div>
                    <span className="text-slate-500 block">TRIP PROFIT</span>
                    <span className="text-emerald-400 font-bold">+{formatMoney(analysis.tripProfit)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500 block">STOCK</span>
                    <span className="text-slate-200 font-bold">{item.currentStock.toLocaleString()}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Country Quick-Select Strip (All 11 Countries) */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSelectedCountryCode('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-all flex items-center gap-1.5 ${
            selectedCountryCode === 'all'
              ? 'bg-indigo-600 text-white border-indigo-400 font-bold shadow-md shadow-indigo-950/60'
              : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>All Countries</span>
          <span className="text-[10px] opacity-80">({items.length})</span>
        </button>

        {countries.map((c) => {
          const active = selectedCountryCode === c.code;
          return (
            <button
              key={c.code}
              onClick={() => setSelectedCountryCode(c.code)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-all flex items-center gap-1.5 ${
                active
                  ? 'bg-indigo-600 text-white border-indigo-400 font-bold shadow-md shadow-indigo-950/60'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
              }`}
              title={`${c.name} · Standard: ${c.flightTimeStandard} / Airstrip: ${c.flightTimeAirstrip}`}
            >
              <span>{c.flag}</span>
              <span>{c.name}</span>
              <span className={`text-[10px] ${active ? 'text-indigo-100' : 'text-emerald-400'}`}>
                {c.inStockItems}/{c.totalItems}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Item Detail & 7-Day Hourly Stock / Purchase / Restock Chart */}
      <div ref={detailPanelRef}>
        {selectedItem && (
          <div className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-5 shadow-xl font-mono space-y-5">
            {/* Top Row: Identity & Core Numbers */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800 font-bold">
                    {selectedItem.countryFlag} {selectedItem.country}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-950 text-slate-300 border border-slate-700">
                    {selectedItem.category}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-950 text-slate-400 border border-slate-800 flex items-center gap-1">
                    <Plane className="w-3 h-3 text-sky-400" />
                    {selectedItem.flightTimeStandard} / {selectedItem.flightTimeAirstrip} airstrip
                  </span>
                  <span className="text-slate-500">ID #{selectedItem.itemId}</span>

                  <button
                    type="button"
                    onClick={() => handleQuickAlertForItem(selectedItem)}
                    className={`px-2 py-0.5 rounded border flex items-center gap-1 transition-colors ${
                      alertRules.some((r) => r.enabled && doesRuleMatchItem(r, selectedItem))
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'bg-slate-950 hover:bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {alertRules.some((r) => r.enabled && doesRuleMatchItem(r, selectedItem)) ? (
                      <>
                        <BellRing className="w-3 h-3 text-amber-400" />
                        <span>Alert Active</span>
                      </>
                    ) : (
                      <>
                        <Bell className="w-3 h-3" />
                        <span>Set Stock Alert</span>
                      </>
                    )}
                  </button>

                  <a
                    href="https://www.torn.com/travelagency.php"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-0.5 rounded bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-500/50 text-indigo-200 flex items-center gap-1 transition-colors"
                    title="Launch Torn Travel Agency in a new tab"
                  >
                    <Plane className="w-3 h-3 text-sky-400" />
                    <span>Fly to {selectedItem.country}</span>
                    <ExternalLink className="w-2.5 h-2.5 opacity-80" />
                  </a>
                </div>
                <h2 className="text-2xl font-bold text-white mt-1.5 flex items-center gap-2">
                  <span>{selectedItem.name}</span>
                  {selectedItemRun && selectedItemRun.profitPerHour > 0 && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800 font-normal">
                      +{formatMoney(selectedItemRun.profitPerHour)}/hr ({selectedItemRun.roundTripFormatted} RT)
                    </span>
                  )}
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Country report updated {formatRelativeTime(selectedItem.countryUpdatedAt)} ({formatExactTime(selectedItem.countryUpdatedAt)})
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 lg:text-right">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase block">Live Stock</span>
                  <span
                    className={`text-xl font-extrabold ${
                      selectedItem.currentStock > 20
                        ? 'text-emerald-400'
                        : selectedItem.currentStock > 0
                        ? 'text-amber-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {selectedItem.currentStock.toLocaleString()}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 uppercase block">Buy Abroad</span>
                  <span className="text-lg font-bold text-slate-100">{formatMoney(selectedItem.cost)}</span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 uppercase block">Torn Market</span>
                  <span className="text-lg font-bold text-sky-300">
                    {selectedItem.marketPrice !== null ? formatMoney(selectedItem.marketPrice) : 'API Key'}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 uppercase block">Trip Profit ({travelCapacity}x)</span>
                  <span
                    className={`text-lg font-extrabold ${
                      selectedItemRun && selectedItemRun.tripProfit > 0
                        ? 'text-emerald-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {selectedItemRun && selectedItemRun.tripProfit > 0
                      ? `+${formatMoney(selectedItemRun.tripProfit)}`
                      : '—'}
                  </span>
                </div>
              </div>
            </div>

            {/* 7-Day Activity KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                <div className="text-[10px] text-slate-400 uppercase flex items-center gap-1">
                  <ArrowUpCircle className="w-3.5 h-3.5 text-emerald-400" /> Last Restocked
                </div>
                <div className="text-sm font-bold text-white mt-1">
                  {formatRelativeTime(selectedItem.lastRestockedTimestamp)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {formatExactTime(selectedItem.lastRestockedTimestamp)}
                </div>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                <div className="text-[10px] text-slate-400 uppercase flex items-center gap-1">
                  <ShoppingCart className="w-3.5 h-3.5 text-amber-400" /> Bought (7d Observed)
                </div>
                <div className="text-sm font-bold text-amber-400 mt-1">
                  {selectedItem.totalPurchased7d.toLocaleString()} units
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Peak: {selectedItem.peakBuyingHour ? `${selectedItem.peakBuyingHour} (${selectedItem.peakBuyingAmount})` : 'Awaiting drops'}
                </div>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                <div className="text-[10px] text-slate-400 uppercase flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> Restocks (7d Observed)
                </div>
                <div className="text-sm font-bold text-emerald-400 mt-1">
                  {selectedItem.restockCount7d} event{selectedItem.restockCount7d === 1 ? '' : 's'}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  +{selectedItem.totalRestocked7d.toLocaleString()} units added
                </div>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                <div className="text-[10px] text-slate-400 uppercase flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-indigo-400" /> Restock Prediction
                </div>
                <div className="text-sm font-bold text-indigo-300 mt-1">
                  {selectedItemRestock ? selectedItemRestock.predictedNextRestockText : 'Awaiting data'}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Confidence: {selectedItemRestock?.confidence || 'Low'} · Max: {selectedItem.maxStockObserved.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Chart Controls */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="text-slate-200 font-semibold flex items-center gap-1.5">
                  <BarChart2 className="w-4 h-4 text-indigo-400" />
                  <span>Hourly Stock, Buying &amp; Restock Timeline (UTC)</span>
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Series Mode */}
                  <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-[11px]">
                    {([
                      { id: 'combined', label: 'Combined' },
                      { id: 'stock', label: 'Stock' },
                      { id: 'buying', label: 'Buying' },
                      { id: 'restocks', label: 'Restocks' },
                    ] as const).map((m) => (
                      <button
                        key={m.id}
                        onClick={() => setSeriesMode(m.id)}
                        className={`px-2.5 py-1 rounded transition-colors ${
                          seriesMode === m.id ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {/* Time Range */}
                  <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-[11px]">
                    {([
                      { id: '24h', label: '24H' },
                      { id: '72h', label: '72H' },
                      { id: '168h', label: '7D (168h)' },
                    ] as const).map((w) => (
                      <button
                        key={w.id}
                        onClick={() => setTimeWindow(w.id)}
                        className={`px-2.5 py-1 rounded transition-colors ${
                          timeWindow === w.id ? 'bg-slate-700 text-white font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {w.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {selectedItem.recordedHours < 168 && (
                <div className="text-[11px] bg-indigo-950/30 border border-indigo-900/60 text-indigo-200/90 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                  <span>
                    Recording live from YATA every 5 minutes — <strong>{selectedItem.recordedHours}</strong> of 168 hourly slots captured so far. Unrecorded past hours stay blank rather than showing fabricated estimates.
                  </span>
                </div>
              )}

              <div className="h-72 w-full bg-slate-950/85 p-3 rounded-xl border border-slate-800">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="abroadStockGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.42} />
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="hourLabel" stroke="#64748b" tick={{ fontSize: 10 }} interval={xInterval} />
                    <YAxis
                      yAxisId="left"
                      stroke="#818cf8"
                      tick={{ fontSize: 10 }}
                      domain={[0, maxStockForAxis]}
                      allowDecimals={false}
                      hide={seriesMode === 'buying' || seriesMode === 'restocks'}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      stroke="#fbbf24"
                      tick={{ fontSize: 10 }}
                      allowDecimals={false}
                      hide={seriesMode === 'stock'}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />

                    {(seriesMode === 'combined' || seriesMode === 'stock') && (
                      <Area
                        yAxisId="left"
                        type="monotone"
                        dataKey="stock"
                        stroke="#818cf8"
                        strokeWidth={2}
                        fill="url(#abroadStockGradient)"
                        name="Available Stock"
                        connectNulls={false}
                        dot={selectedItem.recordedHours <= 6 ? { r: 4, fill: '#818cf8' } : false}
                        activeDot={{ r: 5 }}
                      />
                    )}

                    {(seriesMode === 'combined' || seriesMode === 'buying') && (
                      <Bar
                        yAxisId="right"
                        dataKey="purchased"
                        fill="#f59e0b"
                        name="Bought (Stock Drop)"
                        radius={[3, 3, 0, 0]}
                        maxBarSize={14}
                      />
                    )}

                    {(seriesMode === 'combined' || seriesMode === 'restocks') && (
                      <Bar
                        yAxisId="right"
                        dataKey="restocked"
                        fill="#10b981"
                        name="Restocked (+Added)"
                        radius={[3, 3, 0, 0]}
                        maxBarSize={14}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Observed Restock Log */}
            <div className="pt-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Observed Restock Log ({selectedItem.restockEvents.length})
              </div>
              {selectedItem.restockEvents.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {selectedItem.restockEvents.slice(0, 8).map((ev, idx) => (
                    <div
                      key={`${ev.timestamp}-${idx}`}
                      className="bg-slate-950/70 border border-emerald-900/50 rounded-lg px-3 py-2 text-[11px] flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-slate-200 font-semibold">{formatExactTime(ev.timestamp)}</div>
                        <div className="text-slate-500 text-[10px]">
                          {ev.fromStock.toLocaleString()} → {ev.toStock.toLocaleString()}
                        </div>
                      </div>
                      <span className="text-emerald-400 font-bold">+{ev.added.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-slate-500 bg-slate-950/50 border border-slate-800/80 rounded-lg px-3 py-2">
                  No restock jump recorded yet while monitoring this item. Each background poll logs exact timestamps whenever stock rises.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Travel Run Planner Configuration Toolbar */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 shadow-md font-mono text-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1">
            <Plane className="w-3.5 h-3.5 text-indigo-400" />
            <span>Bag Capacity:</span>
          </span>

          <div className="flex flex-wrap items-center gap-1">
            {CAPACITY_PRESETS.map((p) => (
              <button
                key={p.value}
                onClick={() => handleUpdateTravelCapacity(p.value)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] transition-colors ${
                  travelCapacity === p.value
                    ? 'bg-indigo-600 text-white border-indigo-400 font-bold'
                    : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
                title={p.description}
              >
                {p.label}
              </button>
            ))}

            <div className="flex items-center gap-1 ml-1">
              <span className="text-[10px] text-slate-500">Custom:</span>
              <input
                type="number"
                min={1}
                max={100}
                value={travelCapacity}
                onChange={(e) => handleUpdateTravelCapacity(parseInt(e.target.value, 10))}
                className="w-14 px-1.5 py-1 bg-slate-950 border border-slate-700 rounded text-center text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] text-slate-400 uppercase tracking-wider">Flight Speed:</span>
          <div className="flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800">
            {([
              { id: 'standard', label: 'Commercial' },
              { id: 'airstrip', label: 'Airstrip (-30%)' },
              { id: 'wlt', label: 'WLT / Book (-40%)' },
            ] as const).map((m) => (
              <button
                key={m.id}
                onClick={() => handleUpdateFlightSpeedMode(m.id)}
                className={`px-2 py-1 rounded text-[11px] transition-colors ${
                  flightSpeedMode === m.id
                    ? 'bg-slate-800 text-white font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filter, Search, Sort & View Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 text-xs font-mono">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search any item, country, category, or ID (e.g. Xanax, Raw Ivory, Plushie)..."
            className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-700/80 rounded-lg text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-800">
            <span className="text-[10px] text-slate-500 uppercase">Category:</span>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="bg-transparent text-white text-xs focus:outline-none cursor-pointer"
            >
              <option value="All" className="bg-slate-900">All</option>
              {categories.map((cat) => (
                <option key={cat} value={cat} className="bg-slate-900">
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-800">
            <span className="text-[10px] text-slate-500 uppercase">Stock:</span>
            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as StockFilter)}
              className="bg-transparent text-white text-xs focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-slate-900">All</option>
              <option value="in_stock" className="bg-slate-900">In Stock Only</option>
              <option value="out_of_stock" className="bg-slate-900">Out of Stock</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-800">
            <span className="text-[10px] text-slate-500 uppercase">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="bg-transparent text-white text-xs focus:outline-none cursor-pointer"
            >
              <option value="default" className="bg-slate-900">Country &amp; Name</option>
              <option value="profit_hr_desc" className="bg-slate-900">Profit / Hour ($/hr)</option>
              <option value="trip_profit_desc" className="bg-slate-900">Trip Profit ($)</option>
              <option value="name" className="bg-slate-900">Name (A–Z)</option>
              <option value="stock_desc" className="bg-slate-900">Stock (High → Low)</option>
              <option value="stock_asc" className="bg-slate-900">Stock (Low → High)</option>
              <option value="profit_desc" className="bg-slate-900">Profit (High → Low)</option>
              <option value="roi_desc" className="bg-slate-900">ROI % (High → Low)</option>
              <option value="cost_asc" className="bg-slate-900">Buy Cost (Low → High)</option>
              <option value="bought_desc" className="bg-slate-900">Most Bought (7d)</option>
              <option value="restocked_desc" className="bg-slate-900">Recently Restocked</option>
            </select>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
            <button
              onClick={() => setViewMode('table')}
              className={`p-1 rounded transition-colors ${viewMode === 'table' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'}`}
              title="Table View"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('cards')}
              className={`p-1 rounded transition-colors ${viewMode === 'cards' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'}`}
              title="Card View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="text-xs font-mono text-slate-400 flex items-center justify-between px-1">
        <span>
          Showing <strong className="text-white">{filteredItems.length}</strong> of {items.length} abroad items
        </span>
        <span className="text-slate-500">Click any item to inspect its 7-day hourly timeline</span>
      </div>

      {/* Loading Skeleton */}
      {loading && items.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-400 font-mono">
          <RefreshCw className="w-8 h-8 text-indigo-400 animate-spin mx-auto mb-3" />
          <div className="text-sm font-bold text-white">Syncing live stock across all 11 countries...</div>
        </div>
      ) : viewMode === 'table' ? (
        /* Table View */
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-950/90 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Country</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Buy Cost</th>
                  <th className="px-4 py-3 text-right">Market</th>
                  <th className="px-4 py-3 text-right">Profit (ROI)</th>
                  <th className="px-4 py-3 text-right">Trip Profit ({travelCapacity}x)</th>
                  <th className="px-4 py-3 text-right">Profit/Hour</th>
                  <th className="px-4 py-3 text-right">Last Restock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredItems.map((item) => {
                  const isSelected = selectedItem?.key === item.key;
                  const isWatched = alertRules.some((r) => r.enabled && doesRuleMatchItem(r, item));
                  return (
                    <tr
                      key={item.key}
                      onClick={() => handleSelectItem(item)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-indigo-950/40' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="px-4 py-2.5 font-bold text-white whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {isWatched && (
                            <span title="Stock alert active" className="inline-flex">
                              <BellRing className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            </span>
                          )}
                          <span>{item.name}</span>
                        </span>
                        <span className="ml-1.5 text-[10px] text-slate-500 font-normal">#{item.itemId}</span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-300 whitespace-nowrap">
                        {item.countryFlag} {item.country}
                      </td>
                      <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-950 border border-slate-800">
                          {item.category}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                            item.currentStock > 20
                              ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                              : item.currentStock > 0
                              ? 'bg-amber-950 text-amber-300 border-amber-800'
                              : 'bg-rose-950 text-rose-300 border-rose-800'
                          }`}
                        >
                          {item.currentStock.toLocaleString()}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-200 whitespace-nowrap">{formatMoney(item.cost)}</td>
                      <td className="px-4 py-2.5 text-right text-sky-300 whitespace-nowrap">
                        {item.marketPrice !== null ? formatMoney(item.marketPrice) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {item.profit !== null ? (
                          <span className={item.profit >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                            {item.profit >= 0 ? '+' : ''}
                            {formatMoney(item.profit)}
                            {item.roi !== null ? ` (${item.roi}%)` : ''}
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-400 whitespace-nowrap">
                        {(() => {
                          const run = calculateTravelRun(item, travelConfig);
                          return run.tripProfit > 0 ? `+${formatMoney(run.tripProfit)}` : '—';
                        })()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-amber-400 whitespace-nowrap">
                        {(() => {
                          const run = calculateTravelRun(item, travelConfig);
                          return run.profitPerHour > 0 ? `+${formatMoney(run.profitPerHour)}/hr` : '—';
                        })()}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-400 whitespace-nowrap text-[11px]">
                        {formatRelativeTime(item.lastRestockedTimestamp)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Card View */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const isSelected = selectedItem?.key === item.key;
            const isWatched = alertRules.some((r) => r.enabled && doesRuleMatchItem(r, item));
            return (
              <div
                key={item.key}
                onClick={() => handleSelectItem(item)}
                className={`bg-slate-900 border rounded-2xl p-4 shadow-lg cursor-pointer transition-all font-mono flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'border-indigo-500 bg-slate-900/90 shadow-indigo-950/50 ring-1 ring-indigo-500'
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="px-1.5 py-0.5 rounded text-[9px] bg-slate-950 text-indigo-300 border border-slate-800">
                        {item.countryFlag} {item.country}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[9px] bg-slate-950 text-slate-400 border border-slate-800">
                        {item.category}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      {isWatched && (
                        <span title="Stock alert active" className="inline-flex">
                          <BellRing className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        </span>
                      )}
                      <span>{item.name}</span>
                    </h3>
                  </div>

                  <span
                    className={`text-xs font-extrabold px-2 py-0.5 rounded border shrink-0 ${
                      item.currentStock > 20
                        ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                        : item.currentStock > 0
                        ? 'bg-amber-950 text-amber-300 border-amber-800'
                        : 'bg-rose-950 text-rose-300 border-rose-800'
                    }`}
                  >
                    {item.currentStock.toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800 text-[11px]">
                  <div>
                    <span className="text-slate-500 block text-[9px]">TRIP PROFIT</span>
                    <span className="text-emerald-400 font-bold">
                      {(() => {
                        const run = calculateTravelRun(item, travelConfig);
                        return run.tripProfit > 0 ? `+${formatMoney(run.tripProfit)}` : '—';
                      })()}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px]">PROFIT/HR</span>
                    <span className="text-amber-400 font-bold">
                      {(() => {
                        const run = calculateTravelRun(item, travelConfig);
                        return run.profitPerHour > 0 ? `+${formatMoney(run.profitPerHour)}/hr` : '—';
                      })()}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500 block text-[9px]">ROUND TRIP</span>
                    <span className="text-slate-300 font-bold">
                      {(() => {
                        const run = calculateTravelRun(item, travelConfig);
                        return run.roundTripFormatted;
                      })()}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && filteredItems.length === 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-400 font-mono">
          <Package className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-white mb-1">No Abroad Items Match Filters</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Try clearing your search or selecting "All Countries" and "All" stock status.
          </p>
        </div>
      )}
      <AdvancedCargoCalculatorModal
        isOpen={isCargoModalOpen}
        onClose={() => setIsCargoModalOpen(false)}
        items={items}
        defaultCapacity={travelConfig.capacity}
        defaultSpeedMode={travelConfig.flightSpeedMode}
      />
    </div>
  );
};
