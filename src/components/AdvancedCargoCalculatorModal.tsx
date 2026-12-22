import React, { useState, useMemo } from 'react';
import {
  Calculator,
  X,
  Package,
  Plane,
  DollarSign,
  TrendingUp,
  Sparkles,
  Check,
  Plus,
  Trash2,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { AbroadItem, FlightSpeedMode } from '../types/torn';
import { CAPACITY_PRESETS, getFlightMinutes, formatFlightMinutes } from '../utils/travelPlanner';

interface AdvancedCargoCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: AbroadItem[];
  defaultCapacity?: number;
  defaultSpeedMode?: FlightSpeedMode;
}

interface CargoManifestItem {
  itemKey: string;
  item: AbroadItem;
  quantity: number;
}

export const AdvancedCargoCalculatorModal: React.FC<AdvancedCargoCalculatorModalProps> = ({
  isOpen,
  onClose,
  items,
  defaultCapacity = 19,
  defaultSpeedMode = 'standard',
}) => {
  const [capacity, setCapacity] = useState<number>(defaultCapacity);
  const [speedMode, setSpeedMode] = useState<FlightSpeedMode>(defaultSpeedMode);
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('all');
  const [manifest, setManifest] = useState<CargoManifestItem[]>([]);
  const [customSellOverrides, setCustomSellOverrides] = useState<Record<string, number>>({});

  if (!isOpen) return null;

  // Countries available
  const countries = useMemo(() => {
    const map = new Map<string, { code: string; name: string; flag: string }>();
    for (const item of items) {
      if (!map.has(item.countryCode)) {
        map.set(item.countryCode, { code: item.countryCode, name: item.country, flag: item.countryFlag });
      }
    }
    return Array.from(map.values());
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((i) => {
      if (selectedCountryCode !== 'all' && i.countryCode !== selectedCountryCode) return false;
      return true;
    });
  }, [items, selectedCountryCode]);

  const totalAssignedWeight = useMemo(() => {
    return manifest.reduce((sum, m) => sum + m.quantity, 0);
  }, [manifest]);

  const remainingCapacity = Math.max(0, capacity - totalAssignedWeight);

  const handleAddItem = (item: AbroadItem) => {
    if (remainingCapacity <= 0) return;
    setManifest((prev) => {
      const existing = prev.find((m) => m.itemKey === item.key);
      if (existing) {
        return prev.map((m) =>
          m.itemKey === item.key ? { ...m, quantity: Math.min(capacity, m.quantity + 1) } : m
        );
      }
      return [...prev, { itemKey: item.key, item, quantity: 1 }];
    });
  };

  const handleUpdateQuantity = (itemKey: string, qty: number) => {
    const q = Math.max(0, Math.min(capacity, qty));
    setManifest((prev) => {
      if (q === 0) return prev.filter((m) => m.itemKey !== itemKey);
      return prev.map((m) => (m.itemKey === itemKey ? { ...m, quantity: q } : m));
    });
  };

  const handleRemoveManifestItem = (itemKey: string) => {
    setManifest((prev) => prev.filter((m) => m.itemKey !== itemKey));
  };

  const handleOptimizeManifest = () => {
    // Greedy knapsack: sort filtered items by profit per unit descending, fill capacity
    const scored = filteredItems
      .filter((i) => i.currentStock > 0 && (i.profit ?? 0) > 0)
      .map((item) => {
        const sellPrice = customSellOverrides[item.key] ?? item.marketPrice ?? item.cost * 1.5;
        const profitPerUnit = sellPrice - item.cost;
        return { item, profitPerUnit };
      })
      .sort((a, b) => b.profitPerUnit - a.profitPerUnit);

    let spaceLeft = capacity;
    const newManifest: CargoManifestItem[] = [];

    for (const { item } of scored) {
      if (spaceLeft <= 0) break;
      const take = Math.min(spaceLeft, item.currentStock);
      if (take > 0) {
        newManifest.push({ itemKey: item.key, item, quantity: take });
        spaceLeft -= take;
      }
    }
    setManifest(newManifest);
  };

  const analysis = useMemo(() => {
    let totalCost = 0;
    let totalRevenue = 0;

    for (const m of manifest) {
      const sellPrice = customSellOverrides[m.item.key] ?? m.item.marketPrice ?? m.item.cost * 1.5;
      totalCost += m.item.cost * m.quantity;
      totalRevenue += sellPrice * m.quantity;
    }

    const netProfit = totalRevenue - totalCost;
    const roi = totalCost > 0 ? (netProfit / totalCost) * 100 : 0;

    // Flight time based on selected country or average of manifest items
    let oneWayMins = 120;
    if (selectedCountryCode !== 'all') {
      oneWayMins = getFlightMinutes(selectedCountryCode, speedMode);
    } else if (manifest.length > 0) {
      oneWayMins = getFlightMinutes(manifest[0].item.countryCode, speedMode);
    }

    const roundTripHours = (oneWayMins * 2) / 60;
    const profitPerHour = roundTripHours > 0 ? Math.round(netProfit / roundTripHours) : 0;

    return {
      totalCost,
      totalRevenue,
      netProfit,
      roi,
      oneWayMins,
      roundTripHours,
      profitPerHour,
    };
  }, [manifest, customSellOverrides, selectedCountryCode, speedMode]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-indigo-500/40 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden font-mono text-slate-100 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                Advanced Cargo Profit Calculator
                <span className="px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800 text-[10px]">
                  Bazaar &amp; Luggage Optimizer
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Factor luggage slots, item weights, and Torn Bazaar sell prices for maximum profit.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* Controls Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-950/70 p-4 rounded-xl border border-slate-800">
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wider block mb-1">
                Luggage Capacity (Slots)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={capacity}
                  onChange={(e) => setCapacity(parseInt(e.target.value, 10) || 19)}
                  className="w-24 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white font-bold"
                />
                <div className="flex gap-1">
                  {[5, 19, 24, 29].map((val) => (
                    <button
                      key={val}
                      onClick={() => setCapacity(val)}
                      className={`px-2 py-1 rounded text-[10px] font-bold border transition-colors ${
                        capacity === val
                          ? 'bg-indigo-600 text-white border-indigo-500'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wider block mb-1">
                Flight Speed Mode
              </label>
              <select
                value={speedMode}
                onChange={(e) => setSpeedMode(e.target.value as FlightSpeedMode)}
                className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white font-bold"
              >
                <option value="standard">Standard Flight</option>
                <option value="airstrip">Airstrip (Anirstrip)</option>
                <option value="wlt">WLT / Reduced Time</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wider block mb-1">
                Destination Filter
              </label>
              <select
                value={selectedCountryCode}
                onChange={(e) => setSelectedCountryCode(e.target.value)}
                className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white font-bold"
              >
                <option value="all">All Countries</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Summary Banner */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gradient-to-r from-indigo-950/80 via-slate-950 to-emerald-950/70 p-4 rounded-xl border border-indigo-500/30">
            <div>
              <span className="text-[10px] text-slate-400 block">TOTAL INVESTMENT</span>
              <span className="text-base font-bold text-white">
                ${analysis.totalCost.toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">BAZAAR REVENUE</span>
              <span className="text-base font-bold text-emerald-400">
                ${analysis.totalRevenue.toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">NET PROFIT &amp; ROI</span>
              <div className="flex items-baseline gap-2">
                <span className="text-base font-extrabold text-amber-400">
                  +${analysis.netProfit.toLocaleString()}
                </span>
                <span className="text-[11px] font-bold text-emerald-300">
                  ({analysis.roi.toFixed(1)}%)
                </span>
              </div>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">PROFIT / HOUR</span>
              <span className="text-base font-extrabold text-indigo-300">
                ${analysis.profitPerHour.toLocaleString()} / hr
              </span>
            </div>
          </div>

          {/* Manifest & Item Selector Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Current Cargo Manifest */}
            <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-3 flex flex-col">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-indigo-400" />
                  <span className="font-bold text-white uppercase">Your Cargo Manifest</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      remainingCapacity === 0
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                        : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                    }`}
                  >
                    {totalAssignedWeight} / {capacity} Slots Used
                  </span>
                </div>

                <button
                  onClick={handleOptimizeManifest}
                  className="px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] flex items-center gap-1 shadow-md transition-colors"
                  title="Automatically fill remaining slots with highest profit items"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Auto-Optimize</span>
                </button>
              </div>

              {manifest.length === 0 ? (
                <div className="p-8 text-center text-slate-500 my-auto">
                  No items added to cargo manifest yet. Select items from the right panel to calculate profit.
                </div>
              ) : (
                <div className="space-y-2 overflow-y-auto max-h-72 pr-1">
                  {manifest.map((m) => {
                    const sellPrice = customSellOverrides[m.item.key] ?? m.item.marketPrice ?? m.item.cost * 1.5;
                    const itemProfit = (sellPrice - m.item.cost) * m.quantity;

                    return (
                      <div
                        key={m.itemKey}
                        className="p-3 bg-slate-900 border border-slate-800 rounded-lg flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate flex items-center gap-1.5">
                            <span>{m.item.countryFlag}</span>
                            <span className="truncate">{m.item.name}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 flex items-center gap-2">
                            <span>Cost: ${m.item.cost.toLocaleString()}</span>
                            <span>·</span>
                            <span className="text-emerald-400">Profit: +${itemProfit.toLocaleString()}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleUpdateQuantity(m.item.key, m.quantity - 1)}
                              className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center justify-center"
                            >
                              -
                            </button>
                            <span className="w-8 text-center font-bold text-white">{m.quantity}</span>
                            <button
                              onClick={() => handleUpdateQuantity(m.item.key, m.quantity + 1)}
                              className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center justify-center"
                            >
                              +
                            </button>
                          </div>

                          <button
                            onClick={() => handleRemoveManifestItem(m.item.key)}
                            className="text-slate-500 hover:text-rose-400 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Available Abroad Items Catalog */}
            <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-3 flex flex-col">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 text-amber-400" />
                  <span className="font-bold text-white uppercase">Available Abroad Items</span>
                </div>
                <span className="text-[10px] text-slate-400">{filteredItems.length} items</span>
              </div>

              <div className="space-y-2 overflow-y-auto max-h-72 pr-1">
                {filteredItems.map((item) => {
                  const sellPrice = customSellOverrides[item.key] ?? item.marketPrice ?? item.cost * 1.5;
                  const unitProfit = sellPrice - item.cost;
                  const inManifest = manifest.some((m) => m.itemKey === item.key);

                  return (
                    <div
                      key={item.key}
                      className="p-2.5 bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-lg flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate flex items-center gap-1.5">
                          <span>{item.countryFlag}</span>
                          <span className="truncate">{item.name}</span>
                          <span className="text-[10px] text-slate-500">({item.country})</span>
                        </div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-2">
                          <span>Stock: <strong className="text-amber-400">{item.currentStock.toLocaleString()}</strong></span>
                          <span>·</span>
                          <span className="text-emerald-400 font-bold">+${unitProfit.toLocaleString()} / unit</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <span className="text-[10px] text-slate-500 block">Bazaar Sell</span>
                          <input
                            type="number"
                            value={customSellOverrides[item.key] ?? item.marketPrice ?? Math.round(item.cost * 1.5)}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10);
                              if (!isNaN(val)) {
                                setCustomSellOverrides((prev) => ({ ...prev, [item.key]: val }));
                              }
                            }}
                            className="w-20 px-2 py-0.5 bg-slate-950 border border-slate-800 rounded text-right font-bold text-emerald-400 text-xs"
                          />
                        </div>

                        <button
                          onClick={() => handleAddItem(item)}
                          disabled={item.currentStock <= 0 || remainingCapacity <= 0}
                          className="p-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:opacity-40 text-white transition-colors"
                          title="Add to cargo manifest"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
