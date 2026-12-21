import React, { useState } from 'react';
import {
  Cloud,
  CloudUpload,
  CloudDownload,
  Download,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
  Database,
  Lock,
  RefreshCw,
  HardDrive,
} from 'lucide-react';
import { AbroadAlertRule, AttackHistoryItem, UserBackupData } from '../types/torn';
import { safeFetchJson } from '../utils/apiClient';

interface BackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  bookmarks: number[];
  tags: Record<number, 'High Value' | 'Easy Respect' | 'Farm' | 'Caution'>;
  notes: Record<number, string>;
  attackHistory: AttackHistoryItem[];
  abroadAlertRules: AbroadAlertRule[];
  onRestoreBackup: (backup: UserBackupData) => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  onClose,
  apiKey,
  bookmarks,
  tags,
  notes,
  attackHistory,
  abroadAlertRules,
  onRestoreBackup,
}) => {
  const [loading, setLoading] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [serverBackupPreview, setServerBackupPreview] = useState<UserBackupData | null>(null);

  if (!isOpen) return null;

  const currentPayload: UserBackupData = {
    version: 1,
    timestamp: Date.now(),
    apiKey,
    bookmarks,
    tags,
    notes,
    attackHistory,
    abroadAlertRules,
  };

  const handleSyncToServer = async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/torn/user-backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentPayload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to save cloud backup to server');
      }
      setStatusMsg({
        type: 'success',
        text: `Cloud sync successful! Saved ${bookmarks.length} bookmarks, ${
          Object.keys(notes).length
        } notes, ${attackHistory.length} attacks, and ${abroadAlertRules.length} alert rules to server storage.`,
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Error syncing data to server storage',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleFetchServerBackup = async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await safeFetchJson<{ ok: boolean; data: UserBackupData | null }>(
        '/api/torn/user-backup'
      );
      if (!res.ok || !res.data) {
        throw new Error(res.error || 'Failed to retrieve server backup');
      }
      if (!res.data.data) {
        setStatusMsg({
          type: 'error',
          text: 'No cloud backup exists on the server yet. Click "Sync to Server Storage" to create one.',
        });
        setServerBackupPreview(null);
      } else {
        setServerBackupPreview(res.data.data);
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Error fetching backup from server',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleApplyServerBackup = () => {
    if (!serverBackupPreview) return;
    onRestoreBackup(serverBackupPreview);
    setStatusMsg({
      type: 'success',
      text: 'Backup successfully restored to your active session!',
    });
    setServerBackupPreview(null);
  };

  const handleExportJsonFile = () => {
    const dataStr =
      'data:text/json;charset=utf-8,' +
      encodeURIComponent(JSON.stringify(currentPayload, null, 2));
    const dl = document.createElement('a');
    dl.setAttribute('href', dataStr);
    dl.setAttribute('download', `sargus_backup_${Date.now()}.json`);
    document.body.appendChild(dl);
    dl.click();
    document.body.removeChild(dl);
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Invalid JSON file format');
        }
        onRestoreBackup(parsed);
        setStatusMsg({
          type: 'success',
          text: `Successfully imported backup file! Restored ${parsed.bookmarks?.length || 0} bookmarks and ${parsed.attackHistory?.length || 0} attack logs.`,
        });
      } catch (err: any) {
        setStatusMsg({
          type: 'error',
          text: `Import failed: ${err.message || 'Invalid backup file'}`,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden font-mono text-slate-100 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Storage &amp; Cloud Backup</h3>
              <p className="text-xs text-slate-400">Sync your targets, notes, history &amp; alert rules</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 text-xs">
          {/* Current Local Snapshot */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-2">
            <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center justify-between">
              <span>Active Session Data (Local Storage)</span>
              <span className="text-emerald-400">● Live &amp; Persistent</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-500 block">Bookmarks</span>
                <span className="text-sm font-bold text-white">{bookmarks.length}</span>
              </div>
              <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-500 block">Notes/Tags</span>
                <span className="text-sm font-bold text-amber-400">
                  {Object.keys(notes).length + Object.keys(tags).length}
                </span>
              </div>
              <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-500 block">Attack Logs</span>
                <span className="text-sm font-bold text-emerald-400">{attackHistory.length}</span>
              </div>
              <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                <span className="text-[10px] text-slate-500 block">Alert Rules</span>
                <span className="text-sm font-bold text-indigo-400">{abroadAlertRules.length}</span>
              </div>
            </div>
          </div>

          {/* Cloud Server Backup Sync */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-3">
            <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5 text-indigo-400" />
              <span>Server Cloud Sync (Multi-Device / Cross-Browser)</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Save your settings directly to the server&apos;s persistent database so you can access your targets, notes, and alerts across different browsers or devices.
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleSyncToServer}
                disabled={loading}
                className="flex-1 py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-indigo-950/50 transition-colors"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                <span>Sync to Server Storage</span>
              </button>

              <button
                onClick={handleFetchServerBackup}
                disabled={loading}
                className="flex-1 py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <CloudDownload className="w-3.5 h-3.5 text-indigo-400" />
                <span>Check Server Backup</span>
              </button>
            </div>

            {/* Server Backup Found Preview */}
            {serverBackupPreview && (
              <div className="p-3 bg-indigo-950/40 border border-indigo-500/40 rounded-lg space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-white">Found Server Backup</span>
                  <span className="text-slate-400 text-[10px]">
                    Saved: {new Date(serverBackupPreview.timestamp).toLocaleString()}
                  </span>
                </div>
                <div className="text-[10px] text-slate-300">
                  Contains: {serverBackupPreview.bookmarks?.length || 0} bookmarks ·{' '}
                  {serverBackupPreview.attackHistory?.length || 0} attacks ·{' '}
                  {serverBackupPreview.abroadAlertRules?.length || 0} stock alerts.
                </div>
                <button
                  onClick={handleApplyServerBackup}
                  className="w-full py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Restore Server Backup Now</span>
                </button>
              </div>
            )}
          </div>

          {/* Local File Export / Import */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-2">
            <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-amber-400" />
              <span>Offline File Backup (JSON)</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleExportJsonFile}
                className="flex-1 py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                <span>Export JSON File</span>
              </button>

              <label className="flex-1 py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-emerald-400" />
                <span>Import JSON File</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportJsonFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {statusMsg && (
            <div
              className={`p-3 rounded-lg text-xs flex items-start gap-2 border ${
                statusMsg.type === 'success'
                  ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                  : 'bg-rose-950/60 border-rose-700 text-rose-300'
              }`}
            >
              {statusMsg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
