import { useMemo, useState, useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Cloud, Cpu, RefreshCw, Shield, Wifi, WifiOff } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { SourceBadge } from '../../components/ui/SourceBadge';
import { useAIHistory } from '../../hooks/useAIHistory';
import { useAISettings } from '../../hooks/useAISettings';
import { useLocalAIState } from '../../hooks/useLocalAI';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { describeExecutionScenario, resetLocalSuspension } from '../../services/ai/aiService';
import { db } from '../../services/database/db';
import { syncNowManually } from '../../services/sync/syncManager';
import { syncStatusStore } from '../../services/sync/syncService';
import { useAuth } from '../auth/authContext';
import { LocalAIPanel } from '../ai/LocalAIPanel';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' });

export default function SettingsPage() {
  const { user } = useAuth();
  const online = useOnlineStatus();
  const localAI = useLocalAIState();
  const { settings, updateSettings } = useAISettings();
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Settings &amp; Hybrid AI Status</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Inspect your active execution scenario (A / B / C), manage privacy preferences, and monitor offline sync.
        </p>
      </div>

      {/* Active Scenario + 3 Scenarios Matrix */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">Active Execution Scenario</h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
            {online ? <Wifi size={13} className="text-emerald-600" /> : <WifiOff size={13} className="text-amber-600" />}
            {scenario.badge}
          </span>
        </div>
        <p className="mt-2 text-sm text-slate-600">{scenario.description}</p>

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
              desc: 'Compatible device with Internet. Simple note tasks stay local; complex multi-note tasks use Cloud AI.',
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
                className={`rounded-xl border p-3.5 ${
                  active ? 'border-blue-500 bg-blue-50/50 ring-1 ring-blue-500/20' : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <p className="text-xs font-semibold text-slate-900">
                  {s.title} {active && <span className="ml-1 text-blue-700">(Active)</span>}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* AI Routing & Privacy Preferences */}
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Shield size={17} className="text-blue-600" aria-hidden="true" />
            AI Routing &amp; Privacy
          </h2>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-slate-200 p-3.5">
            <span>
              <span className="block text-sm font-medium text-slate-900">Privacy First (Local Only)</span>
              <span className="mt-0.5 block text-xs text-slate-500">
                Never send note text to Google Cloud. Requires local Gemini Nano to be ready.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.privacyFirst}
              onChange={(e) => void updateSettings({ privacyFirst: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
            />
          </label>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-slate-200 p-3.5">
            <span>
              <span className="block text-sm font-medium text-slate-900">Allow Cloud Fallback (Firebase AI Logic)</span>
              <span className="mt-0.5 block text-xs text-slate-500">
                Automatically route unsupported, long, or multi-note requests to Firebase AI Logic when online.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.cloudFallback}
              disabled={settings.privacyFirst}
              onChange={(e) => void updateSettings({ cloudFallback: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 disabled:opacity-50"
            />
          </label>

          <div className="flex items-center justify-between pt-1">
            <Button
              size="sm"
              onClick={() => {
                resetLocalSuspension();
                setNotice('Local fallback counter reset. The next eligible request will try local AI first.');
              }}
            >
              Reset local AI retry limit
            </Button>
            {notice && <span className="text-xs text-emerald-700">{notice}</span>}
          </div>
        </section>

        {/* Local AI Preparation */}
        <LocalAIPanel />
      </div>

      {/* Sync & Offline Storage */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Cloud size={17} className="text-blue-600" aria-hidden="true" />
              Offline Storage &amp; Firestore Sync
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Account: {user?.email ?? 'Signed out'} · Pending queue: {pendingCount} items ·{' '}
              {sync.lastSyncAt ? `Last synced ${dateFormat.format(sync.lastSyncAt)}` : 'Not synced yet'}
            </p>
            {sync.lastError && <p className="mt-1 text-xs text-red-600">{sync.lastError}</p>}
          </div>
          <Button
            icon={<RefreshCw size={14} className={sync.syncing ? 'animate-spin' : ''} />}
            disabled={!online || sync.syncing}
            onClick={() => void syncNowManually()}
          >
            {sync.syncing ? 'Syncing…' : 'Sync now'}
          </Button>
        </div>
      </section>

      {/* AI Usage Analytics */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Cpu size={17} className="text-emerald-600" aria-hidden="true" />
          AI Execution History &amp; Analytics
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Total Requests</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{analytics.total}</p>
          </div>
          <div className="rounded-lg bg-emerald-50 p-3">
            <p className="text-xs text-emerald-700">On-Device</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-emerald-800">{analytics.onDevice}</p>
          </div>
          <div className="rounded-lg bg-blue-50 p-3">
            <p className="text-xs text-blue-700">Cloud (Firebase AI)</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-blue-800">{analytics.inCloud}</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Avg Latency</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{(analytics.avgMs / 1000).toFixed(2)} s</p>
          </div>
        </div>

        {history.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Task</th>
                  <th className="py-2 pr-3 font-medium">Execution Source</th>
                  <th className="py-2 pr-3 font-medium">Input Size</th>
                  <th className="py-2 pr-3 font-medium">Duration</th>
                  <th className="py-2 font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.slice(0, 12).map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 pr-3 font-medium text-slate-800">{h.taskType}</td>
                    <td className="py-2 pr-3">
                      <SourceBadge source={h.source} />
                    </td>
                    <td className="py-2 pr-3 tabular-nums text-slate-600">{h.inputChars} chars</td>
                    <td className="py-2 pr-3 tabular-nums text-slate-600">{(h.durationMs / 1000).toFixed(2)} s</td>
                    <td className="py-2 text-slate-500">{dateFormat.format(h.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
