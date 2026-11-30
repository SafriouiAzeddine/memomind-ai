import { useMemo, useState, useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Cloud, Cpu, Monitor, Moon, RefreshCw, Shield, Sun, Wifi, WifiOff } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { SourceBadge } from '../../components/ui/SourceBadge';
import { StatCard } from '../../components/ui/StatCard';
import { useAIHistory } from '../../hooks/useAIHistory';
import { useAISettings } from '../../hooks/useAISettings';
import { useLocalAIState } from '../../hooks/useLocalAI';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useTheme, type ThemeMode } from '../../hooks/useTheme';
import { describeExecutionScenario, resetLocalSuspension } from '../../services/ai/aiService';
import { db, type LocalAIHistory } from '../../services/database/db';
import { syncNowManually } from '../../services/sync/syncManager';
import { syncStatusStore } from '../../services/sync/syncService';
import { useAuth } from '../auth/authContext';
import { LocalAIPanel } from '../ai/LocalAIPanel';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' });

const themeOptions: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

export default function SettingsPage() {
  const { user } = useAuth();
  const online = useOnlineStatus();
  const localAI = useLocalAIState();
  const { settings, updateSettings } = useAISettings();
  const { mode: themeMode, setTheme } = useTheme();
  const history = useAIHistory(50);
  const sync = useSyncExternalStore(syncStatusStore.subscribe, syncStatusStore.get);
  const pendingCount = useLiveQuery(
    () => (user?.uid ? db.syncQueue.where('userId').equals(user.uid).count() : 0),
    [user?.uid],
    0,
  );
  const [notice, setNotice] = useState('');

  const scenario = useMemo(() => describeExecutionScenario(localAI, online, settings), [localAI, online, settings]);

  const analytics = useMemo(() => {
    const onDevice = history.filter((h) => h.source === 'ON_DEVICE').length;
    const inCloud = history.filter((h) => h.source === 'IN_CLOUD').length;
    const avgMs = history.length ? Math.round(history.reduce((sum, h) => sum + h.durationMs, 0) / history.length) : 0;
    return { total: history.length, onDevice, inCloud, avgMs };
  }, [history]);

  const columns: DataColumn<LocalAIHistory>[] = [
    {
      key: 'task',
      header: 'Task',
      render: (h) => <span className="font-medium text-slate-900 dark:text-slate-100">{h.taskType}</span>,
    },
    {
      key: 'source',
      header: 'Execution Source',
      render: (h) => <SourceBadge source={h.source} />,
    },
    {
      key: 'size',
      header: 'Input Size',
      render: (h) => <span className="tabular-nums text-slate-600 dark:text-slate-300">{h.inputChars} chars</span>,
    },
    {
      key: 'duration',
      header: 'Duration',
      render: (h) => <span className="tabular-nums text-slate-600 dark:text-slate-300">{(h.durationMs / 1000).toFixed(2)} s</span>,
    },
    {
      key: 'time',
      header: 'Time',
      render: (h) => <span className="text-slate-500 dark:text-slate-400">{dateFormat.format(h.createdAt)}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">Settings &amp; Preferences</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage your appearance, hybrid AI routing, privacy rules, and offline Firestore sync.
        </p>
      </div>

      {/* Appearance & Theme */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Appearance</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Choose a light, dark, or system-matched workspace theme.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] p-1">
            {themeOptions.map(({ id, label, icon: Icon }) => {
              const active = themeMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => void setTheme(id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                    active
                      ? 'bg-[var(--bg-surface)] text-slate-900 shadow-xs dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon size={14} aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Active Execution Scenario */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Active Execution Scenario</h2>
          <Badge
            tone={online ? 'success' : 'warning'}
            icon={online ? <Wifi size={12} /> : <WifiOff size={12} />}
          >
            {scenario.badge}
          </Badge>
        </div>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{scenario.description}</p>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {[
            {
              id: 'A',
              title: 'Scenario A · Offline Local',
              desc: 'Compatible device without Internet. Gemini Nano runs locally and saves results offline.',
            },
            {
              id: 'B',
              title: 'Scenario B · Hybrid Mode',
              desc: 'Compatible device with Internet. Simple tasks stay local; complex multi-note tasks use Cloud AI.',
            },
            {
              id: 'C',
              title: 'Scenario C · Cloud Fallback',
              desc: 'Incompatible device or local model unavailable. Firebase AI Logic runs requests in the cloud.',
            },
          ].map((s) => {
            const active = scenario.id === s.id;
            return (
              <div
                key={s.id}
                className={`rounded-xl border p-3.5 transition-colors ${
                  active
                    ? 'border-indigo-500/60 bg-indigo-50/60 dark:border-indigo-400/50 dark:bg-indigo-950/40'
                    : 'border-[var(--border-default)] bg-[var(--bg-subtle)]'
                }`}
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {s.title} {active && <span className="ml-1 text-indigo-600 dark:text-indigo-400">(Active)</span>}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* AI Routing & Privacy */}
        <Card className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <Shield size={17} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            AI Routing &amp; Privacy
          </h2>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-[var(--border-default)] p-3.5 transition-colors hover:bg-[var(--bg-subtle)]">
            <span>
              <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">Privacy First (Local Only)</span>
              <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                Never send content to Google Cloud. Requires local Gemini Nano to be ready.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.privacyFirst}
              onChange={(e) => void updateSettings({ privacyFirst: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
          </label>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-[var(--border-default)] p-3.5 transition-colors hover:bg-[var(--bg-subtle)]">
            <span>
              <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                Allow Cloud Fallback (Firebase AI Logic)
              </span>
              <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                Automatically route unsupported, long, or multi-document requests to Firebase AI Logic when online.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.cloudFallback}
              disabled={settings.privacyFirst}
              onChange={(e) => void updateSettings({ cloudFallback: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              size="sm"
              onClick={() => {
                resetLocalSuspension();
                setNotice('Local fallback counter reset. The next eligible request will try local AI first.');
              }}
            >
              Reset local AI retry limit
            </Button>
            {notice && <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{notice}</span>}
          </div>
        </Card>

        <LocalAIPanel />
      </div>

      {/* Sync & Offline Storage */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <Cloud size={17} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Offline Storage &amp; Firestore Sync
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Account: {user?.email ?? 'Signed out'} · Pending queue: {pendingCount} items ·{' '}
              {sync.lastSyncAt ? `Last synced ${dateFormat.format(sync.lastSyncAt)}` : 'Not synced yet'}
            </p>
            {sync.lastError && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{sync.lastError}</p>}
          </div>
          <Button
            icon={<RefreshCw size={14} className={sync.syncing ? 'animate-spin' : ''} />}
            disabled={!online || sync.syncing}
            onClick={() => void syncNowManually()}
          >
            {sync.syncing ? 'Syncing…' : 'Sync now'}
          </Button>
        </div>
      </Card>

      {/* AI Usage Analytics */}
      <Card className="space-y-4">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
          <Cpu size={17} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          AI Execution History &amp; Analytics
        </h2>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Total Requests" value={analytics.total} tone="slate" icon={<Cpu size={16} />} />
          <StatCard label="On-Device" value={analytics.onDevice} tone="emerald" icon={<Cpu size={16} />} />
          <StatCard label="Cloud (Firebase AI)" value={analytics.inCloud} tone="indigo" icon={<Cloud size={16} />} />
          <StatCard label="Avg Latency" value={`${(analytics.avgMs / 1000).toFixed(2)} s`} tone="violet" icon={<RefreshCw size={16} />} />
        </div>

        <DataTable columns={columns} rows={history.slice(0, 12)} rowKey={(h) => h.id} emptyText="No AI requests recorded yet." />
      </Card>
    </div>
  );
}
