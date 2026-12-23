import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plane,
  TrendingUp,
  RefreshCw,
  Check,
  Store,
  Sparkles,
  Clock,
  Key,
  AlertCircle,
  ArrowRight,
  Plus,
} from 'lucide-react';
import {
  AbroadItem,
  FlightLogEntry,
  MarketSpreadDeal,
  PlayerProfile,
  TravelPlannerConfig,
} from '../types/torn';
import { calculateTravelRun } from '../utils/travelPlanner';
import { safeFetchJson } from '../utils/apiClient';

interface MarketDealRadarProps {
  apiKey?: string;
  items: AbroadItem[];
  travelConfig: TravelPlannerConfig;
  playerProfile: PlayerProfile | null;
  flightLogs: FlightLogEntry[];
  onUpdateFlightLogs?: (next: FlightLogEntry[]) => void;
  onSelectItem?: (itemKey: string) => void;
  onOpenKeyModal?: () => void;
}

function formatMoney(v: number): string {
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  return `${sign}$${Math.round(abs).toLocaleString()}`;
}

function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(rem).padStart(2, '0')}s`;
  return `${m}m ${String(rem).padStart(2, '0')}s`;
}

export const MarketDealRadar: React.FC<MarketDealRadarProps> = ({
  apiKey,
  items,
  travelConfig,
  playerProfile,
  flightLogs,
  onUpdateFlightLogs,
  onSelectItem,
  onOpenKeyModal,
}) => {
  const [deals, setDeals] = useState<MarketSpreadDeal[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [onlyPositive, setOnlyPositive] = useState(true);
  const [loggedKey, setLoggedKey] = useState<string | null>(null);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const id = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Detect live active flight from playerProfile.travel or playerProfile.status
  const activeFlight = useMemo(() => {
    const travel = playerProfile?.travel;
    if (!travel || !travel.destination) return null;
    const destLower = travel.destination.toLowerCase();
    if (destLower === 'torn' && travel.time_left <= 0) return null;

    const secsRemaining = travel.timestamp
      ? Math.max(0, travel.timestamp - nowSec)
      : Math.max(0, travel.time_left || 0);

    if (secsRemaining <= 0 && destLower === 'torn') return null;

    const matchingItems = items
      .filter(
        (item) =>
          item.country.toLowerCase() === destLower ||
          destLower.includes(item.country.toLowerCase()) ||
          item.country.toLowerCase().includes(destLower)
      )
      .map((item) => ({
        item,
        run: calculateTravelRun(item, travelConfig),
      }))
      .sort((a, b) => b.run.tripProfit - a.run.tripProfit);

    return {
      destination: travel.destination,
      isReturningHome: destLower === 'torn',
      secsRemaining,
      method: travel.method || 'Flight',
      bestItems: matchingItems.filter((m) => m.item.currentStock > 0).slice(0, 3),
      fallbackItems: matchingItems.slice(0, 3),
    };
  }, [playerProfile, nowSec, items, travelConfig]);

  const fetchMarketSpreads = useCallback(
    async (force = false) => {
      if (!apiKey) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await safeFetchJson<{ ok: boolean; updatedAt: number; deals: MarketSpreadDeal[]; error?: string }>(
          `/api/torn/market-spread?key=${encodeURIComponent(apiKey)}${force ? '&force=1' : ''}`
        );
        if (!res.ok || !res.data) {
          throw new Error(res.error || res.data?.error || 'Unable to query bazaar & item market listings.');
        }
        setDeals(res.data.deals || []);
        setUpdatedAt(res.data.updatedAt || Date.now());
      } catch (err: any) {
        setErrorMsg(err?.message || 'Failed to load live market spreads.');
      } finally {
        setLoading(false);
      }
    },
    [apiKey]
  );

  useEffect(() => {
    if (apiKey && deals.length === 0 && !loading) {
      fetchMarketSpreads(false);
    }
  }, [apiKey]);

  const handleLogFlightFromAssistant = (item: AbroadItem) => {
    if (!onUpdateFlightLogs) return;
    const run = calculateTravelRun(item, travelConfig);
    const sellPrice = item.marketPrice || item.cost;
    const unitProfit = sellPrice - item.cost;
    const qty = Math.max(1, travelConfig.capacity);
    const totalProfit = unitProfit * qty;
    const profitPerHour = run.roundTripMinutes > 0 ? Math.round((totalProfit / run.roundTripMinutes) * 60) : 0;

    const entry: FlightLogEntry = {
      id: `flight_${Date.now()}`,
      timestamp: Date.now(),
      countryCode: item.countryCode,
      countryName: item.country,
      countryFlag: item.countryFlag,
      itemName: item.name,
      quantity: qty,
      buyPrice: item.cost,
      sellPrice,
      roundTripMinutes: run.roundTripMinutes,
      totalProfit,
      profitPerHour,
      notes: 'Logged via Live Flight Assistant',
    };
    onUpdateFlightLogs([entry, ...flightLogs]);
    setLoggedKey(item.key);
    setTimeout(() => setLoggedKey(null), 2500);
  };

  const visibleDeals = useMemo(() => {
    if (!onlyPositive) return deals;
    return deals.filter((d) => d.netProfitPerUnit > 0);
  }, [deals, onlyPositive]);

  return (
    <div className="space-y-4">
      {/* Live Flight Assistant Banner */}
      {activeFlight && (
        <div className="bg-gradient-to-r from-sky-950/90 via-slate-900 to-indigo-950/90 border border-sky-500/40 rounded-2xl p-4 shadow-xl font-mono space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
                <Plane className="w-4 h-4 animate-pulse" />
              </div>
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  <span>LIVE FLIGHT ASSISTANT</span>
                  <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40 text-[10px]">
                    {activeFlight.isReturningHome ? 'Returning to Torn' : `Bound for ${activeFlight.destination}`}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 flex items-center gap-2 mt-0.5">
                  <Clock className="w-3 h-3 text-amber-400" />
                  <span>
                    {activeFlight.secsRemaining > 0
                      ? `Landing in ${formatCountdown(activeFlight.secsRemaining)}`
                      : 'Landed! Ready to buy / unload.'}
                  </span>
                  <span className="text-slate-500">· Bag Capacity: {travelConfig.capacity}</span>
                </div>
              </div>
            </div>
          </div>

          {!activeFlight.isReturningHome && (activeFlight.bestItems.length > 0 || activeFlight.fallbackItems.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(activeFlight.bestItems.length > 0 ? activeFlight.bestItems : activeFlight.fallbackItems).map(({ item, run }) => (
                <div
                  key={item.key}
                  className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-white truncate">
                        {item.countryFlag} {item.name}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                        item.currentStock > 0
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : 'bg-rose-950 text-rose-300 border border-rose-800'
                      }`}>
                        {item.currentStock} left
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 flex items-center justify-between">
                      <span>Est. {travelConfig.capacity}x Profit:</span>
                      <span className="text-emerald-400 font-bold">
                        {run.tripProfit > 0 ? `+${formatMoney(run.tripProfit)}` : '—'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {onSelectItem && (
                      <button
                        type="button"
                        onClick={() => onSelectItem(item.key)}
                        className="flex-1 py-1 px-2 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-300 cursor-pointer"
                      >
                        Inspect Stock
                      </button>
                    )}
                    {onUpdateFlightLogs && (
                      <button
                        type="button"
                        onClick={() => handleLogFlightFromAssistant(item)}
                        className="py-1 px-2.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                      >
                        {loggedKey === item.key ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                        <span>{loggedKey === item.key ? 'Logged' : 'Log Run'}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Live Bazaar & Item Market Spread Checker */}
      <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 shadow-xl font-mono space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
              <Store className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span>Live Bazaar &amp; Item Market Spread Radar</span>
                {updatedAt && (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-400">
                    Synced {new Date(updatedAt).toLocaleTimeString()}
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-400">
                Compares abroad buy cost against lowest live Torn Bazaar (0% fee) &amp; Item Market (5% fee) asks.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyPositive}
                onChange={(e) => setOnlyPositive(e.target.checked)}
                className="accent-emerald-500"
              />
              <span>Positive Net Only</span>
            </label>

            {apiKey ? (
              <button
                type="button"
                onClick={() => fetchMarketSpreads(true)}
                disabled={loading}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>{loading ? 'Scanning Listings...' : 'Scan Live Spreads'}</span>
              </button>
            ) : (
              onOpenKeyModal && (
                <button
                  type="button"
                  onClick={onOpenKeyModal}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Add API Key</span>
                </button>
              )
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-rose-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!apiKey ? (
          <div className="p-6 text-center text-xs text-slate-400 bg-slate-950/60 border border-slate-800 rounded-xl">
            Configure your Torn API key to scan live Bazaar and Item Market listings for real arbitrage spreads.
          </div>
        ) : visibleDeals.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400 bg-slate-950/60 border border-slate-800 rounded-xl">
            {loading ? 'Fetching lowest Bazaar & Item Market listings from Torn…' : 'No spread deals loaded yet. Click Scan Live Spreads above.'}
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-800 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2.5">Item &amp; Country</th>
                  <th className="px-3 py-2.5 text-right">Stock</th>
                  <th className="px-3 py-2.5 text-right">Abroad Buy</th>
                  <th className="px-3 py-2.5 text-right">Bazaar Low</th>
                  <th className="px-3 py-2.5 text-right">Market Low</th>
                  <th className="px-3 py-2.5">Best Venue</th>
                  <th className="px-3 py-2.5 text-right">Net Profit / Unit</th>
                  <th className="px-3 py-2.5 text-right">{travelConfig.capacity}x Trip Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {visibleDeals.map((d) => {
                  const key = `${d.countryCode}:${d.itemId}`;
                  const tripNet = d.netProfitPerUnit * travelConfig.capacity;
                  return (
                    <tr
                      key={key}
                      onClick={() => onSelectItem?.(key)}
                      className="hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-white flex items-center gap-1.5">
                          <span>{d.countryFlag}</span>
                          <span>{d.itemName}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">{d.countryName}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-200 font-bold">
                          {d.abroadStock.toLocaleString()}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-300">{formatMoney(d.abroadCost)}</td>
                      <td className="px-3 py-2.5 text-right text-emerald-300">
                        {d.lowestBazaarPrice !== null ? formatMoney(d.lowestBazaarPrice) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right text-sky-300">
                        {d.lowestItemMarketPrice !== null ? formatMoney(d.lowestItemMarketPrice) : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="px-2 py-0.5 rounded text-[10px] bg-indigo-950/70 text-indigo-300 border border-indigo-700/40 inline-flex items-center gap-1">
                          <Sparkles className="w-2.5 h-2.5" />
                          {d.bestVenue}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold">
                        <span className={d.netProfitPerUnit >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          {d.netProfitPerUnit >= 0 ? '+' : ''}
                          {formatMoney(d.netProfitPerUnit)} ({d.roiPct}%)
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-amber-300">
                        <span className="inline-flex items-center gap-1">
                          <TrendingUp className="w-3 h-3" />
                          {tripNet >= 0 ? `+${formatMoney(tripNet)}` : formatMoney(tripNet)}
                          <ArrowRight className="w-3 h-3 text-slate-500" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
