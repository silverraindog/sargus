import React, { useState, useEffect } from 'react';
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
  HardDrive,
  LogIn,
  LogOut,
  UserCheck,
} from 'lucide-react';
import {
  AbroadAlertRule,
  AttackHistoryItem,
  FavoriteFlightRoute,
  FilterPreset,
  FlightLogEntry,
  SpyReport,
  UserBackupData,
  WatchedFaction,
} from '../types/torn';
import { safeFetchJson } from '../utils/apiClient';
import { auth, signInWithGoogle, logOutUser, saveCloudBackup, loadCloudBackup } from '../services/firebaseService';
import { onAuthStateChanged, User } from 'firebase/auth';

interface BackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  bookmarks: number[];
  tags: Record<number, 'High Value' | 'Easy Respect' | 'Farm' | 'Caution'>;
  notes: Record<number, string>;
  attackHistory: AttackHistoryItem[];
  abroadAlertRules: AbroadAlertRule[];
  watchedFactions?: WatchedFaction[];
  flightLogs?: FlightLogEntry[];
  favoriteRoutes?: FavoriteFlightRoute[];
  hospWatchIds?: number[];
  warMode?: boolean;
  spyReports?: Record<number, SpyReport>;
  filterPresets?: FilterPreset[];
  joinedWarRoomCode?: string;
  cloudSyncState?: 'off' | 'syncing' | 'synced' | 'error';
  lastCloudSyncAt?: number | null;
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
  watchedFactions = [],
  flightLogs = [],
  favoriteRoutes = [],
  hospWatchIds = [],
  warMode = false,
  spyReports = {},
  filterPresets = [],
  joinedWarRoomCode = '',
  cloudSyncState = 'off',
  lastCloudSyncAt = null,
  onRestoreBackup,
}) => {
  const [loading, setLoading] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [serverBackupPreview, setServerBackupPreview] = useState<UserBackupData | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(auth.currentUser);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
    return () => unsub();
  }, []);

  if (!isOpen) return null;

  const currentPayload: UserBackupData = {
    version: 2,
    timestamp: Date.now(),
    apiKey,
    bookmarks,
    tags,
    notes,
    attackHistory,
    abroadAlertRules,
    watchedFactions,
    flightLogs,
    favoriteRoutes,
    hospWatchIds,
    warMode,
    spyReports,
    filterPresets,
    joinedWarRoomCode,
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const user = await signInWithGoogle();
      setCurrentUser(user);
      setStatusMsg({
        type: 'success',
        text: `Successfully signed in as ${user?.displayName || user?.email || 'Google User'}!`,
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Google Sign-In failed',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await logOutUser();
    setCurrentUser(null);
    setStatusMsg({ type: 'success', text: 'Signed out from Google account successfully.' });
  };

  const handleSyncToFirestore = async () => {
    if (!currentUser) {
      setStatusMsg({ type: 'error', text: 'Please sign in with Google first to use Firestore cloud sync.' });
      return;
    }
    setLoading(true);
    setStatusMsg(null);
    try {
      const success = await saveCloudBackup(currentUser.uid, currentPayload);
      if (!success) throw new Error('Failed to save to Firestore');
      setStatusMsg({
        type: 'success',
        text: `Firestore cloud sync successful! Saved ${bookmarks.length} bookmarks, ${Object.keys(notes).length} notes, and ${attackHistory.length} attacks.`,
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Error saving to Firestore cloud',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleFetchFirestoreBackup = async () => {
    if (!currentUser) {
      setStatusMsg({ type: 'error', text: 'Please sign in with Google first to load from Firestore cloud.' });
      return;
    }
    setLoading(true);
    setStatusMsg(null);
    try {
      const data = await loadCloudBackup(currentUser.uid);
      if (!data) {
        setStatusMsg({
          type: 'error',
          text: 'No cloud backup exists in Firestore for your account yet.',
        });
        setServerBackupPreview(null);
      } else {
        setServerBackupPreview(data as UserBackupData);
        setStatusMsg({
          type: 'success',
          text: 'Retrieved cloud backup from Firestore successfully!',
        });
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Error fetching backup from Firestore',
      });
    } finally {
      setLoading(false);
    }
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
        text: `Server backup successful! Saved ${bookmarks.length} bookmarks and ${attackHistory.length} attacks.`,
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
          text: 'No cloud backup exists on the server yet.',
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
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden font-mono text-slate-100 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Storage &amp; Cloud Backup</h3>
              <p className="text-xs text-slate-400">Sync targets, attack history &amp; alert rules</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 text-xs overflow-y-auto">
          {/* Google Auth Status Bar */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${currentUser ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' : 'bg-slate-900 border-slate-700 text-slate-400'}`}>
                {currentUser ? <UserCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] text-slate-400 uppercase tracking-wider">Firebase Account</div>
                <div className="text-xs font-bold text-white truncate">
                  {currentUser ? currentUser.displayName || currentUser.email : 'Not signed in'}
                </div>
              </div>
            </div>

            {currentUser ? (
              <button
                onClick={handleSignOut}
                className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-rose-300 flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                onClick={handleGoogleLogin}
                disabled={loading}
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold flex items-center gap-1.5 shrink-0 shadow-md shadow-indigo-950/50 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In with Google</span>
              </button>
            )}
          </div>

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

          {/* Cloud Server / Firestore Backup Sync */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-3">
            <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center justify-between gap-1.5">
              <span className="flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-indigo-400" />
                <span>Firestore Cloud Sync (Auto-Sync Enabled)</span>
              </span>
              {currentUser && (
                <span
                  className={`text-[10px] font-bold ${
                    cloudSyncState === 'synced'
                      ? 'text-emerald-400'
                      : cloudSyncState === 'syncing'
                      ? 'text-amber-300'
                      : cloudSyncState === 'error'
                      ? 'text-rose-400'
                      : 'text-slate-400'
                  }`}
                >
                  {cloudSyncState === 'synced'
                    ? `● Synced${lastCloudSyncAt ? ` ${new Date(lastCloudSyncAt).toLocaleTimeString()}` : ''}`
                    : cloudSyncState === 'syncing'
                    ? '● Syncing…'
                    : cloudSyncState === 'error'
                    ? '● Sync Error'
                    : '● Ready'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              When signed in, changes to saved hits, notes, history, watched factions, flight ledger, and route presets auto-sync silently across your devices.
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleSyncToFirestore}
                disabled={loading || !currentUser}
                className="flex-1 py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-indigo-950/50 transition-colors"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                <span>Sync to Firestore Cloud</span>
              </button>

              <button
                onClick={handleFetchFirestoreBackup}
                disabled={loading || !currentUser}
                className="flex-1 py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 disabled:opacity-50 text-slate-200 text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <CloudDownload className="w-3.5 h-3.5 text-indigo-400" />
                <span>Load from Firestore Cloud</span>
              </button>
            </div>

            {/* Server Backup Found Preview */}
            {serverBackupPreview && (
              <div className="p-3 bg-indigo-950/40 border border-indigo-500/40 rounded-lg space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-white">Found Cloud Backup</span>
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
                  <span>Restore Cloud Backup Now</span>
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
