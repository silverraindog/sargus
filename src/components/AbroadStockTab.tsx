import React, { useState, useEffect, useMemo } from 'react';
import { Globe, Search, RefreshCw, TrendingUp, Package, Clock, DollarSign, AlertCircle, BarChart2 } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { AbroadItem, HourlyStockPoint } from '../types/torn';
import { safeFetchJson } from '../utils/apiClient';
import { formatStatNumber } from '../utils/ffscouter';

const COUNTRIES = [
  'All Countries',
  'South Africa',
  'Switzerland',
  'Japan',
  'UAE',
  'United Kingdom',
  'China',
  'Argentina',
  'Canada',
  'Cayman Islands',
  'Hawaii',
  'Mexico',
];

const CATEGORIES = ['All', 'Drug', 'Plushie', 'Flower', 'Special'];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data: HourlyStockPoint = payload[0].payload;
    return (
      <div className="bg-slate-950 border border-slate-800 p-3 rounded-xl shadow-2xl font-mono text-xs space-y-1 min-w-[160px]">
        <div className="font-bold text-white border-b border-slate-800 pb-1 flex items-center justify-between">
          <span>{data.hourLabel}</span>
        </div>
        <div className="text-emerald-400 flex items-center justify-between">
          <span>Available Stock:</span>
          <span className="font-bold">{data.stock}</span>
        </div>
        <div className="text-amber-400 flex items-center justify-between">
          <span>Purchased / Sold:</span>
          <span className="font-bold">{data.purchased}</span>
        </div>
      </div>
    );
  }
  return null;
};

export const AbroadStockTab: React.FC = () => {
  const [items, setItems] = useState<AbroadItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<string>('All Countries');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedItem, setSelectedItem] = useState<AbroadItem | null>(null);

  const fetchStock = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const result = await safeFetchJson<{ items: AbroadItem[] }>('/api/torn/abroad-stock');
      if (result.ok && result.data?.items) {
        setItems(result.data.items);
        if (!selectedItem && result.data.items.length > 0) {
          setSelectedItem(result.data.items[0]);
        } else if (selectedItem) {
          const updated = result.data.items.find(i => i.itemId === selectedItem.itemId);
          if (updated) setSelectedItem(updated);
        }
      } else {
        setErrorMsg(result.error || 'Failed to fetch abroad stock data');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to connect to server');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStock();
    const timer = setInterval(fetchStock, 60000); // Poll every minute
    return () => clearInterval(timer);
  }, []);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (selectedCountry !== 'All Countries' && item.country !== selectedCountry) return false;
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!item.name.toLowerCase().includes(q) && !item.country.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedCountry, selectedCategory, searchQuery]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 font-sans text-slate-100">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950 border border-slate-800 rounded-2xl p-6 mb-6 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
              <Globe className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Abroad Item Stock &amp; Historical Timeline</h1>
              <p className="text-xs text-slate-400 font-mono mt-0.5">
                Monitor live overseas stock levels, profit margins, and 7-day hourly purchasing &amp; restock history across all countries.
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={fetchStock}
          disabled={loading}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-mono text-xs font-bold flex items-center gap-2 shadow-lg shadow-indigo-950/50 transition-all disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Refreshing...' : 'Refresh Stock'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="mb-6 p-4 bg-rose-950/60 border border-rose-800 rounded-xl text-rose-200 text-xs font-mono flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filter Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 mb-6 shadow-lg flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 text-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search item name (e.g. Xanax, Ivory, Plushie)..."
            className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-700/80 rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800">
            <span className="text-[10px] text-slate-400 font-mono uppercase">Country:</span>
            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="bg-transparent text-white font-mono text-xs focus:outline-none cursor-pointer"
            >
              {COUNTRIES.map((c) => (
                <option key={c} value={c} className="bg-slate-900 text-white">
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800">
            <span className="text-[10px] text-slate-400 font-mono uppercase">Category:</span>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="bg-transparent text-white font-mono text-xs focus:outline-none cursor-pointer"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat} className="bg-slate-900 text-white">
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Selected Item Detail & 7-Day Hourly Chart */}
      {selectedItem && (
        <div className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-5 mb-6 shadow-xl font-mono">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] bg-indigo-950 text-indigo-300 border border-indigo-800">
                  {selectedItem.country}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-slate-700">
                  {selectedItem.category}
                </span>
              </div>
              <h2 className="text-xl font-bold text-white mt-1">{selectedItem.name}</h2>
            </div>

            <div className="flex items-center gap-6">
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Current Stock</span>
                <span className={`text-xl font-extrabold ${selectedItem.currentStock > 10 ? 'text-emerald-400' : selectedItem.currentStock > 0 ? 'text-amber-400' : 'text-rose-400'}`}>
                  {selectedItem.currentStock} / {selectedItem.maxStock}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Profit Margin</span>
                <span className="text-xl font-extrabold text-indigo-400">
                  +${formatStatNumber(selectedItem.marketPrice - selectedItem.cost)}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4">
            <div className="flex items-center justify-between mb-3 text-xs">
              <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                <BarChart2 className="w-4 h-4 text-indigo-400" />
                <span>7-Day Hourly Stock &amp; Purchase Timeline</span>
              </span>
              <span className="text-slate-500 text-[11px]">Updated hourly · 168 data points</span>
            </div>

            <div className="h-64 w-full bg-slate-950/80 p-3 rounded-xl border border-slate-800">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={selectedItem.history} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorStock" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="hourLabel" stroke="#64748b" tick={{ fontSize: 10 }} interval={24} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 10 }} domain={[0, selectedItem.maxStock]} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="stock" stroke="#818cf8" strokeWidth={2} fillOpacity={1} fill="url(#colorStock)" name="Stock Level" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Items Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredItems.map((item) => {
          const isSelected = selectedItem?.itemId === item.itemId;
          const profit = item.marketPrice - item.cost;
          const roi = ((profit / item.cost) * 100).toFixed(0);

          return (
            <div
              key={item.itemId}
              onClick={() => setSelectedItem(item)}
              className={`bg-slate-900 border rounded-2xl p-4 shadow-lg cursor-pointer transition-all font-mono flex flex-col justify-between gap-3 ${
                isSelected ? 'border-indigo-500 bg-slate-900/90 shadow-indigo-950/50 ring-1 ring-indigo-500' : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="px-1.5 py-0.5 rounded text-[9px] bg-slate-950 text-indigo-300 border border-slate-800">
                      {item.country}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] bg-slate-950 text-slate-400 border border-slate-800">
                      {item.category}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-white">{item.name}</h3>
                </div>

                <div className="text-right">
                  <span className={`text-xs font-extrabold px-2 py-0.5 rounded border ${
                    item.currentStock > 15
                      ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                      : item.currentStock > 0
                      ? 'bg-amber-950 text-amber-300 border-amber-800'
                      : 'bg-rose-950 text-rose-300 border-rose-800'
                  }`}>
                    {item.currentStock} in stock
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800 text-[11px]">
                <div>
                  <span className="text-slate-500 block text-[9px]">BUY COST</span>
                  <span className="text-slate-200 font-bold">${formatStatNumber(item.cost)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[9px]">EST. PROFIT</span>
                  <span className="text-emerald-400 font-bold">+${formatStatNumber(profit)} ({roi}%)</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filteredItems.length === 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center text-slate-400 font-mono">
          <Package className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-white mb-1">No Abroad Items Found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Try broadening your search or selecting a different country filter.
          </p>
        </div>
      )}
    </div>
  );
};
