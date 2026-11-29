import { useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CloudOff, RefreshCw } from 'lucide-react';
import { useAuth } from '../../features/auth/authContext';
import { db } from '../../services/database/db';
import { syncStatusStore } from '../../services/sync/syncService';

/** Orange = changes waiting, blue = syncing, red = error, green = up to date (as of the last sync). */
export function SyncBadge({ online }: { online: boolean }) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const sync = useSyncExternalStore(syncStatusStore.subscribe, syncStatusStore.get);
  const pending = useLiveQuery(() => (uid ? db.syncQueue.where('userId').equals(uid).count() : 0), [uid], 0);

  let style = 'bg-emerald-50 text-emerald-700';
  let label = 'Saved';
  let title = 'All changes are saved on this device and synced.';

  if (sync.syncing) {
    style = 'bg-blue-50 text-blue-700';
    label = 'Syncing…';
    title = 'Sending your changes to the cloud.';
  } else if (sync.lastError && online) {
    style = 'bg-red-50 text-red-700';
    label = 'Sync error';
    title = sync.lastError;
  } else if (pending > 0) {
    style = 'bg-orange-50 text-orange-700';
    label = online ? `${pending} to sync` : `Offline, ${pending} waiting`;
    title = online ? 'Changes will sync automatically.' : 'Saved on this device. They will sync when the connection returns.';
  } else if (!online) {
    style = 'bg-slate-100 text-slate-600';
    label = 'Offline';
    title = 'Everything is saved on this device.';
  } else if (!sync.lastSyncAt) {
    style = 'bg-slate-100 text-slate-600';
    label = 'Not synced yet';
    title = 'The first sync runs right after sign-in.';
  }

  const Icon = !online ? CloudOff : RefreshCw;
  return (
    <span title={title} className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex ${style}`}>
      <Icon size={13} className={sync.syncing ? 'animate-spin' : ''} aria-hidden="true" />
      {label}
    </span>
  );
}
