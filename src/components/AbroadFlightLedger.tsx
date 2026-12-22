import React, { useMemo, useState } from 'react';
import {
  Plane,
  Star,
  TrendingDown,
  Plus,
  Trash2,
  DollarSign,
  Clock,
  BarChart3,
  Bookmark,
  ArrowRight,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  AbroadItem,
  FavoriteFlightRoute,
  FlightLogEntry,
  TravelPlannerConfig,
} from '../types/torn';
import { calculateTravelRun } from '../utils/travelPlanner';

interface AbroadFlightLedgerProps {
  items: AbroadItem[];
  travelConfig: TravelPlannerConfig;
  flightLogs: FlightLogEntry[];
  onUpdateFlightLogs: (next: FlightLogEntry[]) => void;
  favoriteRoutes: FavoriteFlightRoute[];
  onUpdateFavoriteRoutes: (next: FavoriteFlightRoute[]) => void;
  onSelectItemInBrowser?: (itemKey: string) => void;
}

function fmtMoney(v: number): string {
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}k`;
  return `${sign}$${Math.round(abs).toLocaleString()}`;
}

export const AbroadFlightLedger: React.FC<AbroadFlightLedgerProps> = ({
  items,
  travelConfig,
  flightLogs,
  onUpdateFlightLogs,
  favoriteRoutes,
  onUpdateFavoriteRoutes,
  onSelectItemInBrowser,
}) => {
  const [subTab, setSubTab] = useState<'ledger' | 'routes' | 'predictions'>('ledger');
  const [selectedItemKey, setSelectedItemKey] = useState<string>(items[0]?.key || '');
  const [quantity, setQuantity] = useState<number>(travelConfig.capacity || 19);
  const [buyPrice, setBuyPrice] = useState<number>(0);
  const [sellPrice, setSellPrice] = useState<number>(0);
  const [roundTripMin, setRoundTripMin] = useState<number>(120);
  const [notes, setNotes] = useState<string>('');
  const [routeLabel, setRouteLabel] = useState<string>('');

  const topItems = useMemo(() => {
    return [...items]
      .sort((a, b) => {
        const ra = calculateTravelRun(a, travelConfig).profitPerHour;
        const rb = calculateTravelRun(b, travelConfig).profitPerHour;
        return rb - ra;
      })
      .slice(0, 60);
  }, [items, travelConfig]);

  const applyItemTemplate = (key: string) => {
    setSelectedItemKey(key);
    const found = items.find((i) => i.key === key);
    if (!found) return;
    const run = calculateTravelRun(found, travelConfig);
    setBuyPrice(found.cost || 0);
    setSellPrice(found.marketPrice || found.cost || 0);
    setQuantity(Math.max(1, travelConfig.capacity || 19));
    setRoundTripMin(Math.max(1, run.roundTripMinutes || 120));
    setRouteLabel(`${found.country} ${found.name}`);
  };

  const selectedItem = items.find((i) => i.key === selectedItemKey) || null;

  const handleLogFlight = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    const bp = Math.max(0, Number(buyPrice) || 0);
    const sp = Math.max(0, Number(sellPrice) || 0);
    const rtm = Math.max(1, Number(roundTripMin) || 60);
    const totalProfit = Math.round((sp - bp) * qty);
    const profitPerHour = Math.round(totalProfit / (rtm / 60));

    const entry: FlightLogEntry = {
      id: `fl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      countryCode: selectedItem?.countryCode || 'unk',
      countryName: selectedItem?.country || 'Abroad',
      countryFlag: selectedItem?.countryFlag || '✈️',
      itemName: selectedItem?.name || (routeLabel.trim() || 'Custom Cargo'),
      quantity: qty,
      buyPrice: bp,
      sellPrice: sp,
      roundTripMinutes: rtm,
      totalProfit,
      profitPerHour,
      notes: notes.trim() || undefined,
    };

    onUpdateFlightLogs([entry, ...flightLogs].slice(0, 200));
    setNotes('');
  };

  const handleSaveRoutePreset = () => {
    if (!selectedItem && !routeLabel.trim()) return;
    const preset: FavoriteFlightRoute = {
      id: `rt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: routeLabel.trim() || `${selectedItem?.country || 'Abroad'} ${selectedItem?.name || 'Run'}`,
      countryCode: selectedItem?.countryCode || 'unk',
      countryName: selectedItem?.country || 'Abroad',
      countryFlag: selectedItem?.countryFlag || '✈️',
      itemName: selectedItem?.name || routeLabel.trim(),
      capacity: Math.max(1, Number(quantity) || travelConfig.capacity || 19),
      defaultBuyPrice: Math.max(0, Number(buyPrice) || selectedItem?.cost || 0),
      defaultSellPrice: Math.max(0, Number(sellPrice) || selectedItem?.marketPrice || 0),
      roundTripMinutes: Math.max(1, Number(roundTripMin) || 120),
      createdAt: Date.now(),
    };
    onUpdateFavoriteRoutes([preset, ...favoriteRoutes].slice(0, 50));
    setSubTab('routes');
  };

  const loadRouteIntoForm = (route: FavoriteFlightRoute) => {
    const match = items.find(
      (i) => i.countryCode === route.countryCode && i.name.toLowerCase() === route.itemName.toLowerCase()
    );
    setSelectedItemKey(match?.key || '');
    setRouteLabel(route.label);
    setQuantity(route.capacity);
    setBuyPrice(match?.cost || route.defaultBuyPrice);
    setSellPrice(match?.marketPrice || route.defaultSellPrice);
    setRoundTripMin(route.roundTripMinutes);
    setSubTab('ledger');
  };

  // Ledger summary metrics
  const ledgerStats = useMemo(() => {
    const totalProfit = flightLogs.reduce((s, r) => s + r.totalProfit, 0);
    const totalMinutes = flightLogs.reduce((s, r) => s + r.roundTripMinutes, 0);
    const avgPerRun = flightLogs.length > 0 ? totalProfit / flightLogs.length : 0;
    const avgPerHour = totalMinutes > 0 ? totalProfit / (totalMinutes / 60) : 0;
    const chartData = [...flightLogs]
      .slice(0, 12)
      .reverse()
      .map((r, i) => ({
        name: `#${flightLogs.length - Math.min(12, flightLogs.length) + i + 1}`,
        profit: r.totalProfit,
        item: r.itemName,
      }));
    return { totalProfit, avgPerRun, avgPerHour, totalHours: totalMinutes / 60, chartData };
  }, [flightLogs]);

  // Burn-rate, Restock ETA & Price Opportunity predictions from 7-day hourly history
  const predictions = useMemo(() => {
    return items
      .map((item) => {
        const hist = (item.history || []).filter(
          (h) => h.recorded && typeof h.stock === 'number'
        );
        let burnRatePerHr = 0;
        let restockEvents = item.restockCount7d || 0;
        let avgRestockSize = 0;
        if (hist.length >= 2) {
          let totalDrop = 0;
          let dropHours = 0;
          let restockSum = 0;
          let restockSteps = 0;
          for (let i = 1; i < hist.length; i++) {
            const prevStock = hist[i - 1].stock ?? 0;
            const currStock = hist[i].stock ?? 0;
            const delta = currStock - prevStock;
            if (delta < 0) {
              totalDrop += Math.abs(delta);
              dropHours += 1;
            } else if (delta > 5) {
              restockSteps += 1;
              restockSum += delta;
            }
          }
          if (dropHours > 0) burnRatePerHr = totalDrop / dropHours;
          else if (item.totalPurchased7d > 0 && item.recordedHours > 0) {
            burnRatePerHr = item.totalPurchased7d / item.recordedHours;
          }
          if (restockSteps > 0) {
            restockEvents = Math.max(restockEvents, restockSteps);
            avgRestockSize = Math.round(restockSum / restockSteps);
          }
        }

        const avgHistStock =
          hist.length > 0
            ? hist.reduce((s, h) => s + (h.stock ?? 0), 0) / hist.length
            : item.currentStock;
        const stockVsAvgPct =
          avgHistStock > 0 ? ((item.currentStock - avgHistStock) / avgHistStock) * 100 : 0;
        const etaDepletionHours =
          burnRatePerHr > 0 && item.currentStock > 0
            ? item.currentStock / burnRatePerHr
            : null;
        const run = calculateTravelRun(item, travelConfig);

        const signal: 'hot_buy' | 'depleting' | 'restock_watch' | 'steady' =
          item.currentStock === 0 && restockEvents > 0
            ? 'restock_watch'
            : etaDepletionHours !== null && etaDepletionHours <= 2.5
            ? 'depleting'
            : stockVsAvgPct >= 25 && run.profitPerHour > 200_000
            ? 'hot_buy'
            : 'steady';

        return {
          item,
          burnRatePerHr,
          etaDepletionHours,
          avgRestockSize,
          restockEvents,
          stockVsAvgPct,
          profitPerHour: run.profitPerHour,
          tripProfit: run.tripProfit,
          signal,
        };
      })
      .filter((p) => p.profitPerHour > 0 || p.signal !== 'steady')
      .sort((a, b) => {
        const priority = { depleting: 0, hot_buy: 1, restock_watch: 2, steady: 3 };
        if (priority[a.signal] !== priority[b.signal]) {
          return priority[a.signal] - priority[b.signal];
        }
        return b.profitPerHour - a.profitPerHour;
      })
      .slice(0, 12);
  }, [items, travelConfig]);

  return (
    <div className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-4 sm:p-5 shadow-xl font-mono space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/40 flex items-center justify-center text-indigo-300">
            <Plane className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Flight Tracker &amp; Route Intelligence</h3>
            <p className="text-[11px] text-slate-400">
              Real profit ledger, saved route presets, and stock burn / restock ETA signals
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setSubTab('ledger')}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
              subTab === 'ledger'
                ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-500/40'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            <DollarSign className="w-3 h-3" />
            Ledger ({flightLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('routes')}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
              subTab === 'routes'
                ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            <Star className="w-3 h-3" />
            Routes ({favoriteRoutes.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('predictions')}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
              subTab === 'predictions'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            <TrendingDown className="w-3 h-3" />
            ETA Signals
          </button>
        </div>
      </div>

      {/* Tab 1: Flight Profit Ledger */}
      {subTab === 'ledger' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <span className="text-[10px] text-slate-400 block">Total Profit</span>
              <span className={`text-lg font-extrabold ${ledgerStats.totalProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {fmtMoney(ledgerStats.totalProfit)}
              </span>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <span className="text-[10px] text-slate-400 block">Avg / Run</span>
              <span className="text-lg font-extrabold text-amber-300">
                {fmtMoney(ledgerStats.avgPerRun)}
              </span>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <span className="text-[10px] text-slate-400 block">Avg Profit / Hr</span>
              <span className="text-lg font-extrabold text-indigo-300">
                {fmtMoney(ledgerStats.avgPerHour)}/hr
              </span>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <span className="text-[10px] text-slate-400 block">Air Time Logged</span>
              <span className="text-lg font-extrabold text-white">
                {ledgerStats.totalHours.toFixed(1)}h
              </span>
            </div>
          </div>

          <form onSubmit={handleLogFlight} className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2.5">
            <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
              <span>Log Completed Flight Run</span>
              <button
                type="button"
                onClick={handleSaveRoutePreset}
                className="text-[10px] text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <Bookmark className="w-3 h-3" />
                Save as Favorite Route
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
              <select
                value={selectedItemKey}
                onChange={(e) => applyItemTemplate(e.target.value)}
                className="col-span-2 px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                aria-label="Pick item from abroad stock"
              >
                <option value="">Select item template…</option>
                {topItems.map((i) => (
                  <option key={i.key} value={i.key}>
                    {i.countryFlag} {i.name} ({i.country})
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                placeholder="Qty"
                min={1}
                className="px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white"
                title="Quantity bought"
              />
              <input
                type="number"
                value={buyPrice}
                onChange={(e) => setBuyPrice(Number(e.target.value))}
                placeholder="Buy $"
                min={0}
                className="px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white"
                title="Buy price per unit"
              />
              <input
                type="number"
                value={sellPrice}
                onChange={(e) => setSellPrice(Number(e.target.value))}
                placeholder="Sell $"
                min={0}
                className="px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white"
                title="Sell price per unit"
              />
              <input
                type="number"
                value={roundTripMin}
                onChange={(e) => setRoundTripMin(Number(e.target.value))}
                placeholder="Min"
                min={1}
                className="px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white"
                title="Round-trip minutes"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional run notes (e.g. Sold via bazaar, quick restock)"
                className="flex-1 px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder:text-slate-600"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Run ({fmtMoney((sellPrice - buyPrice) * quantity)})</span>
              </button>
            </div>
          </form>

          {ledgerStats.chartData.length >= 2 && (
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-emerald-400" />
                Profit per Recent Flight
              </div>
              <div className="h-36">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={ledgerStats.chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={{ stroke: '#334155' }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={{ stroke: '#334155' }} tickFormatter={(v) => fmtMoney(Number(v))} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#020617', borderColor: '#334155', fontSize: '11px' }}
                      formatter={(val: unknown) => [fmtMoney(Number(val)), 'Profit']}
                    />
                    <Bar dataKey="profit" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {flightLogs.length > 0 && (
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/70 border border-slate-800 rounded-xl">
              {flightLogs.map((log) => (
                <div key={log.id} className="px-3 py-2 flex items-center justify-between gap-2 bg-slate-950/40 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span>{log.countryFlag}</span>
                      <span className="font-sans font-bold text-white truncate">
                        {log.quantity}x {log.itemName}
                      </span>
                      <span className="text-[10px] text-slate-500">({log.countryName})</span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {new Date(log.timestamp).toLocaleDateString()} · {log.roundTripMinutes}m RT
                      {log.notes ? ` · ${log.notes}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className={`font-bold ${log.totalProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {log.totalProfit >= 0 ? '+' : ''}
                        {fmtMoney(log.totalProfit)}
                      </div>
                      <div className="text-[10px] text-amber-300">{fmtMoney(log.profitPerHour)}/hr</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpdateFlightLogs(flightLogs.filter((l) => l.id !== log.id))}
                      className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                      aria-label="Delete flight log"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Favorite Flight Routes */}
      {subTab === 'routes' && (
        <div className="space-y-3">
          {favoriteRoutes.length === 0 ? (
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
              No saved route presets yet. Select an item in the Ledger tab and click &ldquo;Save as Favorite Route&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {favoriteRoutes.map((route) => {
                const live = items.find(
                  (i) => i.countryCode === route.countryCode && i.name.toLowerCase() === route.itemName.toLowerCase()
                );
                const estProfit = ((live?.marketPrice || route.defaultSellPrice) - (live?.cost || route.defaultBuyPrice)) * route.capacity;
                return (
                  <div key={route.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white flex items-center gap-1.5 truncate">
                          <span>{route.countryFlag}</span>
                          <span className="truncate">{route.label}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {route.capacity}x · {route.roundTripMinutes}m RT
                          {live ? ` · ${live.currentStock} in stock` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onUpdateFavoriteRoutes(favoriteRoutes.filter((r) => r.id !== route.id))}
                        className="text-slate-500 hover:text-rose-400 cursor-pointer"
                        aria-label="Delete favorite route"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px]">
                      <span className="text-emerald-400 font-bold">Est: {fmtMoney(estProfit)}</span>
                      <div className="flex items-center gap-1.5">
                        {live && onSelectItemInBrowser && (
                          <button
                            type="button"
                            onClick={() => onSelectItemInBrowser(live.key)}
                            className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-indigo-300 text-[10px] cursor-pointer"
                          >
                            Inspect
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => loadRouteIntoForm(route)}
                          className="px-2 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          Log <ArrowRight className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: ETA & Price Drop Signals */}
      {subTab === 'predictions' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {predictions.map((p) => {
            const badge =
              p.signal === 'depleting'
                ? { label: 'Selling Out Fast', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40', icon: AlertTriangle }
                : p.signal === 'hot_buy'
                ? { label: 'High Stock Peak', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', icon: Sparkles }
                : p.signal === 'restock_watch'
                ? { label: 'Restock Watch', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40', icon: Clock }
                : { label: 'Steady Margin', cls: 'bg-slate-800 text-slate-300 border-slate-700', icon: TrendingDown };
            const BadgeIcon = badge.icon;
            return (
              <div
                key={p.item.key}
                onClick={() => onSelectItemInBrowser?.(p.item.key)}
                className="bg-slate-950 border border-slate-800 hover:border-indigo-500/40 rounded-xl p-3 space-y-2 transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white flex items-center gap-1.5 truncate">
                      <span>{p.item.countryFlag}</span>
                      <span className="truncate">{p.item.name}</span>
                    </div>
                    <div className="text-[10px] text-slate-400">{p.item.country} · Stock: {p.item.currentStock}</div>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border inline-flex items-center gap-1 shrink-0 ${badge.cls}`}>
                    <BadgeIcon className="w-2.5 h-2.5" />
                    {badge.label}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-800/80 text-[10px]">
                  <div>
                    <span className="text-slate-500 block">Burn/Hr</span>
                    <span className="text-slate-200 font-bold">
                      {p.burnRatePerHr > 0 ? `-${p.burnRatePerHr.toFixed(1)}` : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ETA Out</span>
                    <span className={p.etaDepletionHours !== null && p.etaDepletionHours < 3 ? 'text-rose-300 font-bold' : 'text-amber-300 font-bold'}>
                      {p.etaDepletionHours !== null
                        ? p.etaDepletionHours < 1
                          ? `${Math.round(p.etaDepletionHours * 60)}m`
                          : `${p.etaDepletionHours.toFixed(1)}h`
                        : '—'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500 block">Profit/Hr</span>
                    <span className="text-emerald-400 font-bold">
                      {p.profitPerHour > 0 ? fmtMoney(p.profitPerHour) : '—'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
          {predictions.length === 0 && (
            <div className="col-span-full bg-slate-950/60 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
              Sync live stock to generate burn-rate and restock ETA predictions.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
