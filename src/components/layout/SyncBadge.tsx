import { useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CloudOff, RefreshCw } from 'lucide-react';
import { useAuth } from '../../features/auth/authContext';
import { db } from '../../services/database/db';
import { syncStatusStore } from '../../services/sync/syncService';

export function SyncBadge({ online }: { online: boolean }) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const sync = useSyncExternalStore(syncStatusStore.subscribe, syncStatusStore.get);
  const pending = useLiveQuery(() => (uid ? db.syncQueue.where('userId').equals(uid).count() : 0), [uid], 0);

  let style = 'border-emerald-200/70 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300';
  let label = 'Saved';
  let title = 'All changes are saved on this device and synced.';

  if (sync.syncing) {
    style = 'border-indigo-200/70 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-950/60 dark:text-indigo-300';
    label = 'Syncing…';
    title = 'Sending your changes to the cloud.';
  } else if (sync.lastError && online) {
    style = 'border-red-200/70 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-950/60 dark:text-red-300';
    label = 'Sync error';
    title = sync.lastError;
  } else if (pending > 0) {
    style = 'border-amber-200/70 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300';
    label = online ? `${pending} to sync` : `Offline, ${pending} waiting`;
    title = online ? 'Changes will sync automatically.' : 'Saved on this device. They will sync when online.';
  } else if (!online) {
    style = 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
    label = 'Offline';
    title = 'Everything is saved on this device.';
  } else if (!sync.lastSyncAt) {
    style = 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
    label = 'Not synced yet';
    title = 'The first sync runs right after sign-in.';
  }

  const Icon = !online ? CloudOff : RefreshCw;
  return (
    <span title={title} className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium sm:inline-flex ${style}`}>
      <Icon size={12} className={sync.syncing ? 'animate-spin' : ''} aria-hidden="true" />
      {label}
    </span>
  );
}
