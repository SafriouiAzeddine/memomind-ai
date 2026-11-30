import { useMemo } from 'react';
import { CheckCircle2, Circle, Folder, FileText, ListChecks, Plus, Sparkles, Star } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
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
  const pendingCount = tasks.filter((t) => t.status !== 'done').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">Dashboard</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Badge tone={scenario.tone === 'good' ? 'success' : scenario.tone === 'warn' ? 'warning' : 'primary'}>
              {scenario.badge}
            </Badge>
            <span>{scenario.title}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icon={<Sparkles size={15} aria-hidden="true" />} onClick={() => navigate('/ai')}>
            AI Assistant
          </Button>
          <Button variant="primary" icon={<Plus size={15} aria-hidden="true" />} onClick={() => navigate('/notes/new')}>
            New note
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Notes" value={notes.length} tone="indigo" icon={<FileText size={16} />} onClick={() => navigate('/notes')} />
        <StatCard label="Favorites" value={favorites} tone="amber" icon={<Star size={16} />} onClick={() => navigate('/favorites')} />
        <StatCard label="Folders & Topics" value={folders + categories} tone="violet" icon={<Folder size={16} />} onClick={() => navigate('/folders')} />
        <StatCard label="Pending Tasks" value={pendingCount} tone="teal" icon={<ListChecks size={16} />} onClick={() => navigate('/tasks')} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card padding="none" className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recently edited notes</h2>
              <Link to="/notes" className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                View all
              </Link>
            </div>
            {recent.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                Your latest notes will show up here.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {recent.map((n) => (
                  <li key={n.id}>
                    <Link
                      to={`/notes/${n.id}`}
                      className="flex items-center justify-between gap-4 px-5 py-3 transition-colors hover:bg-[var(--bg-subtle)]"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {n.title || 'Untitled'}
                        </span>
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                          {n.folder ? `${n.folder} · ` : ''}{n.category || 'Uncategorized'}
                        </span>
                      </span>
                      <time className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{dateFormat.format(n.updatedAt)}</time>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card padding="none" className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Pending tasks</h2>
              <Link to="/tasks" className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                Manage tasks
              </Link>
            </div>
            {pendingTasks.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No pending tasks. Extract tasks from any note or add one in Tasks.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {pendingTasks.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <button
                      type="button"
                      onClick={() => void toggleTaskDone(t.id, t.status)}
                      className="flex min-w-0 items-center gap-2.5 text-left"
                    >
                      {t.status === 'done' ? (
                        <CheckCircle2 size={17} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Circle size={17} className="shrink-0 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400" />
                      )}
                      <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">{t.title}</span>
                    </button>
                    <div className="flex shrink-0 items-center gap-2 text-xs">
                      <Badge tone={t.priority === 'high' ? 'error' : t.priority === 'medium' ? 'warning' : 'neutral'}>
                        {t.priority}
                      </Badge>
                      {t.dueDate && <span className="text-slate-500 dark:text-slate-400">{t.dueDate}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <LocalAIPanel />
        </div>
      </div>
    </div>
  );
}
