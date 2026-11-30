import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertTriangle, Calendar, CheckCircle2, Circle, Clock, FileText, ListChecks, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { IconButton } from '../../components/ui/IconButton';
import { Select } from '../../components/ui/Input';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { SourceBadge } from '../../components/ui/SourceBadge';
import { StatCard } from '../../components/ui/StatCard';
import { Tabs } from '../../components/ui/Tabs';
import { generateTasksFromNotes } from '../../services/ai/aiService';
import type { RecordedSource } from '../../services/ai/aiTypes';
import type { LocalTask, TaskPriority, TaskStatus } from '../../services/database/db';
import { useAuth } from '../auth/authContext';
import { useNotes } from '../notes/useNotes';
import { createTaskForUser, createTasksBatch, removeTask, saveTask, toggleTaskDone } from './taskService';
import { useTasks } from './useTasks';

const PRIORITY_TONE: Record<TaskPriority, 'error' | 'warning' | 'neutral'> = {
  high: 'error',
  medium: 'warning',
  low: 'neutral',
};

const PRIORITY_WEIGHT: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

export default function TasksPage() {
  const { user } = useAuth();
  const { tasks, loading } = useTasks();
  const { notes } = useNotes();

  const noteMap = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const [todayISO] = useState(() => new Date().toISOString().slice(0, 10));

  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [noteId, setNoteId] = useState('');
  const [formError, setFormError] = useState('');

  const [statusFilter, setStatusFilter] = useState<'pending' | 'done' | 'all'>('pending');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [noteFilter, setNoteFilter] = useState<string>('all');

  const [showGenerator, setShowGenerator] = useState(false);
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [genDrafts, setGenDrafts] = useState<{ selected: boolean; title: string; priority: TaskPriority; dueDate: string }[] | null>(null);
  const [genSource, setGenSource] = useState<RecordedSource | null>(null);
  const [savingGenerated, setSavingGenerated] = useState(false);

  const stats = useMemo(() => {
    const pending = tasks.filter((t) => t.status !== 'done').length;
    const done = tasks.filter((t) => t.status === 'done').length;
    const high = tasks.filter((t) => t.status !== 'done' && t.priority === 'high').length;
    const overdue = tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < todayISO).length;
    return { pending, done, high, overdue };
  }, [tasks, todayISO]);

  const visibleTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (statusFilter === 'pending') return t.status !== 'done';
        if (statusFilter === 'done') return t.status === 'done';
        return true;
      })
      .filter((t) => priorityFilter === 'all' || t.priority === priorityFilter)
      .filter((t) => noteFilter === 'all' || (noteFilter === 'unlinked' ? !t.noteId : t.noteId === noteFilter))
      .sort((a, b) => {
        if (a.status === 'done' && b.status !== 'done') return 1;
        if (a.status !== 'done' && b.status === 'done') return -1;
        const pDiff = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
        if (pDiff !== 0) return pDiff;
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [tasks, statusFilter, priorityFilter, noteFilter]);

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError('');
    try {
      await createTaskForUser(user.uid, {
        title,
        priority,
        dueDate: dueDate || null,
        noteId: noteId || null,
      });
      setTitle('');
      setDueDate('');
      setNoteId('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add task.');
    }
  };

  const toggleNoteSelection = (id: string) => {
    setSelectedNoteIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const runMultiNoteGeneration = async () => {
    const chosen = notes.filter((n) => selectedNoteIds.includes(n.id));
    if (chosen.length === 0) {
      setGenError('Select at least one note first.');
      return;
    }
    setGenError('');
    setGenDrafts(null);
    setGenerating(true);
    try {
      const res = await generateTasksFromNotes(chosen);
      setGenSource(res.source);
      setGenDrafts(
        res.tasks.map((t) => ({
          selected: true,
          title: t.title,
          priority: t.priority,
          dueDate: t.dueDate ?? '',
        })),
      );
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Task generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const saveGeneratedTasks = async () => {
    if (!user || !genDrafts) return;
    const chosen = genDrafts.filter((d) => d.selected && d.title.trim());
    if (chosen.length === 0) {
      setGenError('Select at least one task to save.');
      return;
    }
    setSavingGenerated(true);
    try {
      const singleLinkedNote = selectedNoteIds.length === 1 ? selectedNoteIds[0] : null;
      await createTasksBatch(
        user.uid,
        chosen.map((d) => ({
          title: d.title.trim(),
          priority: d.priority,
          dueDate: d.dueDate || null,
          noteId: singleLinkedNote,
        })),
      );
      setGenDrafts(null);
      setShowGenerator(false);
      setSelectedNoteIds([]);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Could not save generated tasks.');
    } finally {
      setSavingGenerated(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">Smart Tasks</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Manage priorities, deadlines, and tasks extracted from your study notes.
          </p>
        </div>
        <Button
          variant={showGenerator ? 'secondary' : 'primary'}
          icon={<Sparkles size={15} aria-hidden="true" />}
          onClick={() => setShowGenerator((v) => !v)}
        >
          {showGenerator ? 'Hide AI Generator' : 'Generate from multiple notes'}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Pending" value={stats.pending} tone="indigo" icon={<ListChecks size={16} />} />
        <StatCard label="High Priority" value={stats.high} tone="amber" icon={<AlertTriangle size={16} />} />
        <StatCard label="Overdue" value={stats.overdue} tone="amber" icon={<Clock size={16} />} />
        <StatCard label="Completed" value={stats.done} tone="emerald" icon={<CheckCircle2 size={16} />} />
      </div>

      {showGenerator && (
        <Card aria-label="Generate tasks from multiple notes" className="border-indigo-200 bg-indigo-50/40 dark:border-indigo-500/30 dark:bg-indigo-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Sparkles size={15} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                Generate Tasks from Multiple Notes (Cloud AI)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Select notes to consolidate into a deduplicated, prioritized action list via Firebase AI Logic.
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => setSelectedNoteIds(notes.map((n) => n.id))}>
                Select all ({notes.length})
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelectedNoteIds([])}>
                Clear
              </Button>
            </div>
          </div>

          {notes.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Create some notes first to generate tasks from them.</p>
          ) : (
            <div className="mt-4 grid max-h-52 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {notes.map((n) => {
                const checked = selectedNoteIds.includes(n.id);
                return (
                  <label
                    key={n.id}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm transition-colors ${
                      checked
                        ? 'border-indigo-400 bg-[var(--bg-surface)] dark:border-indigo-500/60'
                        : 'border-[var(--border-default)] bg-[var(--bg-surface)]/70 hover:bg-[var(--bg-surface)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleNoteSelection(n.id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-slate-900 dark:text-slate-100">{n.title || 'Untitled'}</span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{n.folder || n.category || 'General'}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {genError && (
            <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300">
              {genError}
            </p>
          )}

          <div className="mt-4 flex items-center gap-3">
            <Button
              variant="primary"
              loading={generating}
              disabled={selectedNoteIds.length === 0}
              icon={<Sparkles size={15} />}
              onClick={() => void runMultiNoteGeneration()}
            >
              {generating ? 'Generating tasks…' : `Generate from ${selectedNoteIds.length} ${selectedNoteIds.length === 1 ? 'note' : 'notes'}`}
            </Button>
          </div>

          {genDrafts && (
            <div className="mt-4 space-y-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Generated Tasks ({genDrafts.length})</h3>
                {genSource && <SourceBadge source={genSource} />}
              </div>
              {genDrafts.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">No actionable tasks found across the selected notes.</p>
              ) : (
                <>
                  <div className="space-y-2">
                    {genDrafts.map((d, idx) => (
                      <div key={idx} className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-default)] p-2">
                        <input
                          type="checkbox"
                          checked={d.selected}
                          onChange={(e) =>
                            setGenDrafts((prev) =>
                              prev ? prev.map((item, i) => (i === idx ? { ...item, selected: e.target.checked } : item)) : prev,
                            )
                          }
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                        />
                        <input
                          value={d.title}
                          onChange={(e) =>
                            setGenDrafts((prev) =>
                              prev ? prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item)) : prev,
                            )
                          }
                          className="min-w-48 flex-1 rounded border border-[var(--border-default)] bg-transparent px-2 py-1 text-sm text-slate-900 dark:text-slate-100"
                        />
                        <select
                          value={d.priority}
                          onChange={(e) =>
                            setGenDrafts((prev) =>
                              prev ? prev.map((item, i) => (i === idx ? { ...item, priority: e.target.value as TaskPriority } : item)) : prev,
                            )
                          }
                          className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                        </select>
                        <input
                          type="date"
                          value={d.dueDate}
                          onChange={(e) =>
                            setGenDrafts((prev) =>
                              prev ? prev.map((item, i) => (i === idx ? { ...item, dueDate: e.target.value } : item)) : prev,
                            )
                          }
                          className="rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="pt-2">
                    <Button variant="primary" size="sm" loading={savingGenerated} onClick={() => void saveGeneratedTasks()}>
                      {savingGenerated ? 'Saving…' : 'Save selected tasks'}
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
        </Card>
      )}

      {/* Create Task Form */}
      <Card padding="sm">
        <form onSubmit={(e) => void handleAddTask(e)}>
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label htmlFor="new-task-title" className="sr-only">
                Task title
              </label>
              <input
                id="new-task-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Add a new task…"
                className="h-9 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:text-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <Select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
                <option value="low">Low priority</option>
                <option value="medium">Medium priority</option>
                <option value="high">High priority</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <input
                id="new-task-due"
                type="date"
                aria-label="Due date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-9 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none dark:text-slate-200"
              />
            </div>
            <div className="sm:col-span-2">
              <Select aria-label="Linked note" value={noteId} onChange={(e) => setNoteId(e.target.value)}>
                <option value="">No linked note</option>
                {notes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title || 'Untitled'}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-1">
              <Button type="submit" variant="primary" className="w-full" icon={<Plus size={15} />}>
                Add
              </Button>
            </div>
          </div>
          {formError && (
            <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}
        </form>
      </Card>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Tabs
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { id: 'pending', label: `Pending (${stats.pending})` },
            { id: 'done', label: `Completed (${stats.done})` },
            { id: 'all', label: `All (${tasks.length})` },
          ]}
        />

        <Select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
          className="w-auto"
        >
          <option value="all">All priorities</option>
          <option value="high">High priority</option>
          <option value="medium">Medium priority</option>
          <option value="low">Low priority</option>
        </Select>

        <Select aria-label="Filter by source note" value={noteFilter} onChange={(e) => setNoteFilter(e.target.value)} className="w-auto">
          <option value="all">All notes</option>
          <option value="unlinked">Standalone tasks</option>
          {notes.map((n) => (
            <option key={n.id} value={n.id}>
              Note: {n.title || 'Untitled'}
            </option>
          ))}
        </Select>
      </div>

      {/* Task List */}
      {visibleTasks.length === 0 ? (
        <EmptyState
          icon={<ListChecks size={22} />}
          title={tasks.length === 0 ? 'No tasks yet' : 'No tasks match these filters'}
          description="Add a task above, extract tasks inside a note editor, or generate tasks from multiple notes."
        />
      ) : (
        <ul className="space-y-2.5">
          {visibleTasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              linkedNoteTitle={task.noteId ? noteMap.get(task.noteId)?.title : undefined}
              todayISO={todayISO}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function TaskRow({
  task,
  linkedNoteTitle,
  todayISO,
}: {
  task: LocalTask;
  linkedNoteTitle?: string;
  todayISO: string;
}) {
  const isDone = task.status === 'done';
  const isOverdue = !isDone && Boolean(task.dueDate && task.dueDate < todayISO);

  return (
    <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <button
          type="button"
          onClick={() => void toggleTaskDone(task.id, task.status)}
          aria-label={isDone ? `Mark "${task.title}" pending` : `Mark "${task.title}" completed`}
          className="mt-0.5 shrink-0 text-slate-400 transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
        >
          {isDone ? <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400" /> : <Circle size={20} />}
        </button>

        <div className="min-w-0 flex-1">
          <p className={`text-sm font-medium ${isDone ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-900 dark:text-slate-100'}`}>
            {task.title}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
            <Badge tone={PRIORITY_TONE[task.priority]} className="capitalize">
              {task.priority}
            </Badge>

            {task.dueDate && (
              <span className={`inline-flex items-center gap-1 ${isOverdue ? 'font-medium text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
                <Calendar size={12} aria-hidden="true" />
                {isOverdue ? `Overdue (${task.dueDate})` : `Due ${task.dueDate}`}
              </span>
            )}

            {task.status === 'in_progress' && (
              <Badge tone="primary" icon={<Clock size={11} />}>
                In progress
              </Badge>
            )}

            {task.noteId && (
              <Link to={`/notes/${task.noteId}`} className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400">
                <FileText size={12} aria-hidden="true" />
                {linkedNoteTitle || 'Source note'}
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={`Status for ${task.title}`}
          value={task.status}
          onChange={(e) => void saveTask(task.id, { status: e.target.value as TaskStatus })}
          className="h-8 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="todo">To do</option>
          <option value="in_progress">In progress</option>
          <option value="done">Done</option>
        </select>

        <select
          aria-label={`Priority for ${task.title}`}
          value={task.priority}
          onChange={(e) => void saveTask(task.id, { priority: e.target.value as TaskPriority })}
          className="h-8 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>

        <input
          type="date"
          aria-label={`Due date for ${task.title}`}
          value={task.dueDate ?? ''}
          onChange={(e) => void saveTask(task.id, { dueDate: e.target.value || null })}
          className="h-8 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 text-xs text-slate-700 dark:text-slate-200"
        />

        <IconButton size="sm" variant="danger" label={`Delete task ${task.title}`} icon={<Trash2 size={14} />} onClick={() => void removeTask(task.id)} />
      </div>
    </Card>
  );
}
