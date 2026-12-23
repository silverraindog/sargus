import React, { useState, useMemo } from 'react';
import { X, Eye, Upload, Trash2, Check, Plus } from 'lucide-react';
import { SpyReport } from '../types/torn';
import { parseBulkSpyReports } from '../utils/combatScouting';
import { formatStatNumber } from '../utils/ffscouter';

interface SpyImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  spyMap: Record<number, SpyReport>;
  onSaveSpies: (reports: SpyReport[]) => void;
  onRemoveSpy: (playerId: number) => void;
  onClearAllSpies: () => void;
}

export const SpyImportModal: React.FC<SpyImportModalProps> = ({
  isOpen,
  onClose,
  spyMap,
  onSaveSpies,
  onRemoveSpy,
  onClearAllSpies,
}) => {
  const [bulkText, setBulkText] = useState('');
  const [manualId, setManualId] = useState('');
  const [manualStr, setManualStr] = useState('');
  const [manualDef, setManualDef] = useState('');
  const [manualSpd, setManualSpd] = useState('');
  const [manualDex, setManualDex] = useState('');
  const [manualTotal, setManualTotal] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const parsedPreview = useMemo(() => parseBulkSpyReports(bulkText), [bulkText]);
  const existingList = useMemo(
    () => (Object.values(spyMap) as SpyReport[]).sort((a, b) => b.spiedAt - a.spiedAt),
    [spyMap]
  );

  if (!isOpen) return null;

  const handleImportBulk = () => {
    if (parsedPreview.length === 0) return;
    onSaveSpies(parsedPreview);
    setBulkText('');
    setSavedNotice(`Imported ${parsedPreview.length} spy report${parsedPreview.length === 1 ? '' : 's'}.`);
    setTimeout(() => setSavedNotice(null), 4000);
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const playerId = parseInt(manualId, 10);
    if (!playerId || isNaN(playerId)) return;
    const str = parseInt(manualStr.replace(/,/g, ''), 10) || 0;
    const def = parseInt(manualDef.replace(/,/g, ''), 10) || 0;
    const spd = parseInt(manualSpd.replace(/,/g, ''), 10) || 0;
    const dex = parseInt(manualDex.replace(/,/g, ''), 10) || 0;
    const totInput = parseInt(manualTotal.replace(/,/g, ''), 10) || 0;
    const total = totInput || str + def + spd + dex;
    if (total <= 0) return;

    onSaveSpies([
      {
        playerId,
        strength: str || undefined,
        defense: def || undefined,
        speed: spd || undefined,
        dexterity: dex || undefined,
        total,
        spiedAt: Date.now(),
        source: 'manual',
      },
    ]);
    setManualId('');
    setManualStr('');
    setManualDef('');
    setManualSpd('');
    setManualDex('');
    setManualTotal('');
    setSavedNotice(`Saved exact stats for Player #${playerId}.`);
    setTimeout(() => setSavedNotice(null), 4000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto font-mono"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-indigo-500/40 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300">
              <Eye className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Spy Report Importer &amp; Overrides</h2>
              <p className="text-[11px] text-slate-400">
                Override FFScouter estimates with verified TornStats, YATA, or faction spy stats.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {savedNotice && (
            <div className="px-3 py-2 rounded-lg bg-emerald-950/60 border border-emerald-700 text-emerald-200 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          {/* Single Manual Entry */}
          <form onSubmit={handleManualAdd} className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
            <div className="text-[11px] text-slate-300 font-bold uppercase">Quick Add Single Spy</div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              <input
                type="number"
                value={manualId}
                onChange={(e) => setManualId(e.target.value)}
                placeholder="Player ID"
                className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                value={manualStr}
                onChange={(e) => setManualStr(e.target.value)}
                placeholder="Strength"
                className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                value={manualDef}
                onChange={(e) => setManualDef(e.target.value)}
                placeholder="Defense"
                className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                value={manualSpd}
                onChange={(e) => setManualSpd(e.target.value)}
                placeholder="Speed"
                className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                value={manualDex}
                onChange={(e) => setManualDex(e.target.value)}
                placeholder="Dexterity"
                className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                value={manualTotal}
                onChange={(e) => setManualTotal(e.target.value)}
                placeholder="Total BS"
                className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Spy Override</span>
            </button>
          </form>

          {/* Bulk Paste Importer */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-300 font-bold uppercase">Bulk Import (JSON, CSV, or TornStats lines)</span>
              {parsedPreview.length > 0 && (
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold">
                  {parsedPreview.length} detected
                </span>
              )}
            </div>
            <textarea
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              rows={4}
              placeholder={'Paste JSON, CSV (182763,12000,14000,11000,9000), or lines like:\nName [182763] Str: 120k Def: 95k Spd: 110k Dex: 85k Total: 410k\n159203: 1.45M'}
              className="w-full p-2.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 resize-y"
            />
            <button
              type="button"
              onClick={handleImportBulk}
              disabled={parsedPreview.length === 0}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import {parsedPreview.length || ''} Parsed Spies</span>
            </button>
          </div>

          {/* Saved Spies Roster */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400 uppercase font-bold">
                Stored Spy Overrides ({existingList.length})
              </span>
              {existingList.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAllSpies}
                  className="text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                >
                  Clear All
                </button>
              )}
            </div>

            {existingList.length === 0 ? (
              <div className="p-4 text-center text-slate-500 bg-slate-950/40 border border-slate-800 rounded-xl">
                No spy overrides saved yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/70 border border-slate-800 rounded-xl max-h-48 overflow-y-auto">
                {existingList.map((s) => (
                  <div key={s.playerId} className="px-3 py-2 flex items-center justify-between gap-2 bg-slate-950/50">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="font-bold text-indigo-300">#{s.playerId}</span>
                      <span className="font-bold text-emerald-400">{formatStatNumber(s.total)} Total</span>
                      {(s.strength || s.defense || s.speed || s.dexterity) && (
                        <span className="text-[10px] text-slate-400">
                          S:{s.strength ? formatStatNumber(s.strength) : '?'} · D:{s.defense ? formatStatNumber(s.defense) : '?'} · Sp:{s.speed ? formatStatNumber(s.speed) : '?'} · Dx:{s.dexterity ? formatStatNumber(s.dexterity) : '?'}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveSpy(s.playerId)}
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                      title="Remove spy override"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
