import { useMemo } from 'react';
import { CheckCircle2, Circle, Plus, Sparkles } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { useAISettings } from '../../hooks/useAISettings';
import { useLocalAIState } from '../../hooks/useLocalAI';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { describeExecutionScenario } from '../../services/ai/aiService';
import { LocalAIPanel } from '../ai/LocalAIPanel';
import { getCategories, getFolders } from '../notes/noteStore';
import { useNotes } from '../notes/useNotes';
import { toggleTaskDone } from '../tasks/taskService';
import { useTasks } from '../tasks/useTasks';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function DashboardPage() {
  const navigate = useNavigate();
  const { notes } = useNotes();
  const { tasks } = useTasks();
  const online = useOnlineStatus();
  const localAI = useLocalAIState();
  const { settings } = useAISettings();
  const scenario = useMemo(() => describeExecutionScenario(localAI, online, settings), [localAI, online, settings]);

  const recent = useMemo(() => [...notes].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5), [notes]);
  const pendingTasks = useMemo(() => tasks.filter((t) => t.status !== 'done').slice(0, 5), [tasks]);
  const favorites = notes.filter((n) => n.isFavorite).length;
  const folders = getFolders(notes).length;
  const categories = getCategories(notes).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
          <p className="mt-0.5 text-xs text-slate-500">{scenario.badge} — {scenario.title}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icon={<Sparkles size={15} aria-hidden="true" />} onClick={() => navigate('/ai')}>
            AI Assistant
          </Button>
          <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => navigate('/notes/new')}>
            New note
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section aria-labelledby="recent" className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <h2 id="recent" className="text-sm font-semibold text-slate-900">
                Recently edited notes
              </h2>
              <Link to="/notes" className="text-xs font-medium text-blue-700 hover:underline">
                View all
              </Link>
            </div>
            {recent.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-slate-500">Your latest notes will show up here.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recent.map((n) => (
                  <li key={n.id}>
                    <Link to={`/notes/${n.id}`} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-slate-50">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-900">{n.title || 'Untitled'}</span>
                        <span className="block truncate text-xs text-slate-500">
                          {n.folder ? `${n.folder} · ` : ''}{n.category || 'Uncategorized'}
                        </span>
                      </span>
                      <time className="shrink-0 text-xs text-slate-500">{dateFormat.format(n.updatedAt)}</time>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="pending-tasks" className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <h2 id="pending-tasks" className="text-sm font-semibold text-slate-900">
                Pending tasks
              </h2>
              <Link to="/tasks" className="text-xs font-medium text-blue-700 hover:underline">
                Manage tasks
              </Link>
            </div>
            {pendingTasks.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                No pending tasks. Extract tasks from any note or add one in Tasks.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {pendingTasks.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <button
                      type="button"
                      onClick={() => void toggleTaskDone(t.id, t.status)}
                      className="flex min-w-0 items-center gap-2.5 text-left"
                    >
                      {t.status === 'done' ? (
                        <CheckCircle2 size={17} className="shrink-0 text-emerald-600" />
                      ) : (
                        <Circle size={17} className="shrink-0 text-slate-400 hover:text-blue-600" />
                      )}
                      <span className="truncate text-sm font-medium text-slate-800">{t.title}</span>
                    </button>
                    <div className="flex shrink-0 items-center gap-2 text-xs">
                      <span className="rounded bg-slate-100 px-2 py-0.5 capitalize text-slate-600">{t.priority}</span>
                      {t.dueDate && <span className="text-slate-500">{t.dueDate}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section aria-labelledby="overview" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 id="overview" className="text-sm font-semibold text-slate-900">
              Overview
            </h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              {[
                ['Notes', notes.length],
                ['Favorites', favorites],
                ['Folders', folders],
                ['Categories', categories],
                ['Pending Tasks', tasks.filter((t) => t.status !== 'done').length],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="text-lg font-semibold tabular-nums text-slate-900">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <LocalAIPanel />
        </div>
      </div>
    </div>
  );
}
