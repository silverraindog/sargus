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
} from 'lucide-react';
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
import { AbroadCountrySummary, AbroadItem, AbroadStockResponse, HourlyStockPoint } from '../types/torn';

interface AbroadStockTabProps {
  apiKey?: string;
  onOpenKeyModal?: () => void;
}

type TimeWindow = '168h' | '72h' | '24h';
type SeriesMode = 'combined' | 'stock' | 'buying' | 'restocks';
type StockFilter = 'all' | 'in_stock' | 'out_of_stock';
type SortOption =
  | 'default'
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

export const AbroadStockTab: React.FC<AbroadStockTabProps> = ({ apiKey, onOpenKeyModal }) => {
  const [items, setItems] = useState<AbroadItem[]>([]);
  const [countries, setCountries] = useState<AbroadCountrySummary[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [meta, setMeta] = useState<AbroadStockResponse['meta'] | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  const [selectedItemKey, setSelectedItemKey] = useState<string | null>(null);
  const [timeWindow, setTimeWindow] = useState<TimeWindow>('168h');
  const [seriesMode, setSeriesMode] = useState<SeriesMode>('combined');

  const detailPanelRef = useRef<HTMLDivElement | null>(null);

  const fetchStock = async (force = false) => {
    if (force) setSyncing(true);
    else setLoading(true);
    setErrorMsg(null);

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
      setItems(payload.items || []);
      setCountries(payload.countries || []);
      setCategories(payload.categories || []);
      setMeta(payload.meta || null);

      setSelectedItemKey((prev) => {
        if (prev && payload.items.some((i) => i.key === prev)) return prev;
        // Default to South Africa Xanax if present, otherwise first item
        const saXanax = payload.items.find((i) => i.countryCode === 'sou' && i.itemId === 206);
        return saXanax?.key || payload.items[0]?.key || null;
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load live abroad stock data.');
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  };

  useEffect(() => {
    fetchStock(false);
    const timer = setInterval(() => fetchStock(false), 60_000);
    return () => clearInterval(timer);
  }, [apiKey]);

  const selectedItem = useMemo(
    () => items.find((i) => i.key === selectedItemKey) || null,
    [items, selectedItemKey]
  );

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
  }, [items, selectedCountryCode, selectedCategory, stockFilter, searchQuery, sortBy]);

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
            onClick={() => fetchStock(true)}
            disabled={syncing || loading}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-mono text-xs font-bold flex items-center gap-2 shadow-lg shadow-indigo-950/50 transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing || loading ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing YATA...' : 'Sync Live Stock'}</span>
          </button>
        </div>
      </div>

      {(errorMsg || meta?.historyError) && (
        <div className="p-3.5 bg-rose-950/60 border border-rose-800 rounded-xl text-rose-200 text-xs font-mono flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg || meta?.historyError}</span>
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
                </div>
                <h2 className="text-2xl font-bold text-white mt-1.5">{selectedItem.name}</h2>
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
                  <span className="text-[10px] text-slate-400 uppercase block">Est. Profit</span>
                  <span
                    className={`text-lg font-extrabold ${
                      selectedItem.profit === null
                        ? 'text-slate-500'
                        : selectedItem.profit >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {selectedItem.profit !== null ? (
                      <>
                        {selectedItem.profit >= 0 ? '+' : ''}
                        {formatMoney(selectedItem.profit)}
                        {selectedItem.roi !== null && (
                          <span className="text-[11px] ml-1 opacity-80">({selectedItem.roi}%)</span>
                        )}
                      </>
                    ) : (
                      '—'
                    )}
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
                  <Clock className="w-3.5 h-3.5 text-indigo-400" /> Last Seen In Stock
                </div>
                <div className="text-sm font-bold text-indigo-300 mt-1">
                  {formatRelativeTime(selectedItem.lastSeenInStockTimestamp)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Max observed: {selectedItem.maxStockObserved.toLocaleString()}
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
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Buy Cost</th>
                  <th className="px-4 py-3 text-right">Market</th>
                  <th className="px-4 py-3 text-right">Profit (ROI)</th>
                  <th className="px-4 py-3 text-right">7d Bought</th>
                  <th className="px-4 py-3 text-right">Last Restock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredItems.map((item) => {
                  const isSelected = selectedItem?.key === item.key;
                  return (
                    <tr
                      key={item.key}
                      onClick={() => handleSelectItem(item)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-indigo-950/40' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="px-4 py-2.5 font-bold text-white whitespace-nowrap">
                        {item.name}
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
                      <td className="px-4 py-2.5 text-right text-amber-400 whitespace-nowrap">
                        {item.totalPurchased7d > 0 ? item.totalPurchased7d.toLocaleString() : '0'}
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
                    <h3 className="text-sm font-bold text-white">{item.name}</h3>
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
                    <span className="text-slate-500 block text-[9px]">BUY COST</span>
                    <span className="text-slate-200 font-bold">{formatMoney(item.cost)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px]">PROFIT</span>
                    <span
                      className={`font-bold ${
                        item.profit === null
                          ? 'text-slate-500'
                          : item.profit >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {item.profit !== null ? `${item.profit >= 0 ? '+' : ''}${formatMoney(item.profit)}` : '—'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500 block text-[9px]">7D BOUGHT</span>
                    <span className="text-amber-400 font-bold">{item.totalPurchased7d.toLocaleString()}</span>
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
    </div>
  );
};
