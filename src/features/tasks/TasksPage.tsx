import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Calendar, CheckCircle2, Circle, Clock, FileText, ListChecks, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { SourceBadge } from '../../components/ui/SourceBadge';
import { generateTasksFromNotes } from '../../services/ai/aiService';
import type { RecordedSource } from '../../services/ai/aiTypes';
import type { LocalTask, TaskPriority, TaskStatus } from '../../services/database/db';
import { useAuth } from '../auth/authContext';
import { useNotes } from '../notes/useNotes';
import { createTaskForUser, createTasksBatch, removeTask, saveTask, toggleTaskDone } from './taskService';
import { useTasks } from './useTasks';

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  high: 'bg-red-50 text-red-700 border-red-200',
  medium: 'bg-amber-50 text-amber-800 border-amber-200',
  low: 'bg-slate-100 text-slate-600 border-slate-200',
};

const PRIORITY_WEIGHT: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

export default function TasksPage() {
  const { user } = useAuth();
  const { tasks, loading } = useTasks();
  const { notes } = useNotes();

  const noteMap = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const [todayISO] = useState(() => new Date().toISOString().slice(0, 10));

  // Manual task creation
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [noteId, setNoteId] = useState('');
  const [formError, setFormError] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState<'pending' | 'done' | 'all'>('pending');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [noteFilter, setNoteFilter] = useState<string>('all');

  // Multi-note AI task generation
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

  if (loading) return <p className="text-sm text-slate-500">Loading tasks…</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Smart Tasks</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Manage priorities, deadlines, and tasks generated automatically from your notes.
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

      {/* Overview Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Pending', value: stats.pending, color: 'text-slate-900' },
          { label: 'High Priority', value: stats.high, color: 'text-red-600' },
          { label: 'Overdue', value: stats.overdue, color: 'text-amber-600' },
          { label: 'Completed', value: stats.done, color: 'text-emerald-700' },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <p className="text-xs text-slate-500">{item.label}</p>
            <p className={`mt-1 text-2xl font-semibold tabular-nums ${item.color}`}>{item.value}</p>
          </div>
        ))}
      </div>

      {/* Multi-Note AI Task Generator */}
      {showGenerator && (
        <section aria-label="Generate tasks from multiple notes" className="rounded-xl border border-blue-200 bg-blue-50/40 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <Sparkles size={15} className="text-blue-600" aria-hidden="true" />
                Generate Tasks from Multiple Notes (Cloud AI)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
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
            <p className="mt-4 text-sm text-slate-500">Create some notes first to generate tasks from them.</p>
          ) : (
            <div className="mt-4 grid max-h-52 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {notes.map((n) => {
                const checked = selectedNoteIds.includes(n.id);
                return (
                  <label
                    key={n.id}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm transition-colors ${
                      checked ? 'border-blue-400 bg-white' : 'border-slate-200 bg-white/70 hover:bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleNoteSelection(n.id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-slate-900">{n.title || 'Untitled'}</span>
                      <span className="block truncate text-xs text-slate-500">{n.folder || n.category || 'General'}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {genError && (
            <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {genError}
            </p>
          )}

          <div className="mt-4 flex items-center gap-3">
            <Button
              variant="primary"
              disabled={generating || selectedNoteIds.length === 0}
              icon={generating ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              onClick={() => void runMultiNoteGeneration()}
            >
              {generating ? 'Generating tasks…' : `Generate from ${selectedNoteIds.length} ${selectedNoteIds.length === 1 ? 'note' : 'notes'}`}
            </Button>
          </div>

          {genDrafts && (
            <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Generated Tasks ({genDrafts.length})</h3>
                {genSource && <SourceBadge source={genSource} />}
              </div>
              {genDrafts.length === 0 ? (
                <p className="text-sm text-slate-500">No actionable tasks found across the selected notes.</p>
              ) : (
                <>
                  <div className="space-y-2">
                    {genDrafts.map((d, idx) => (
                      <div key={idx} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2">
                        <input
                          type="checkbox"
                          checked={d.selected}
                          onChange={(e) =>
                            setGenDrafts((prev) =>
                              prev ? prev.map((item, i) => (i === idx ? { ...item, selected: e.target.checked } : item)) : prev,
                            )
                          }
                          className="h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                        <input
                          value={d.title}
                          onChange={(e) =>
                            setGenDrafts((prev) =>
                              prev ? prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item)) : prev,
                            )
                          }
                          className="min-w-48 flex-1 rounded border border-slate-200 px-2 py-1 text-sm"
                        />
                        <select
                          value={d.priority}
                          onChange={(e) =>
                            setGenDrafts((prev) =>
                              prev ? prev.map((item, i) => (i === idx ? { ...item, priority: e.target.value as TaskPriority } : item)) : prev,
                            )
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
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
                          className="rounded border border-slate-200 px-2 py-1 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="pt-2">
                    <Button variant="primary" size="sm" disabled={savingGenerated} onClick={() => void saveGeneratedTasks()}>
                      {savingGenerated ? 'Saving…' : 'Save selected tasks'}
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      )}

      {/* Create Task Form */}
      <form onSubmit={(e) => void handleAddTask(e)} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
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
              className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="new-task-priority" className="sr-only">
              Priority
            </label>
            <select
              id="new-task-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="low">Low priority</option>
              <option value="medium">Medium priority</option>
              <option value="high">High priority</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="new-task-due" className="sr-only">
              Due date
            </label>
            <input
              id="new-task-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="new-task-note" className="sr-only">
              Linked note
            </label>
            <select
              id="new-task-note"
              value={noteId}
              onChange={(e) => setNoteId(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="">No linked note</option>
              {notes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.title || 'Untitled'}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-1">
            <Button type="submit" variant="primary" className="w-full" icon={<Plus size={15} />}>
              Add
            </Button>
          </div>
        </div>
        {formError && (
          <p role="alert" className="mt-2 text-xs text-red-600">
            {formError}
          </p>
        )}
      </form>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          {(
            [
              ['pending', `Pending (${stats.pending})`],
              ['done', `Completed (${stats.done})`],
              ['all', `All (${tasks.length})`],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === val ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
        >
          <option value="all">All priorities</option>
          <option value="high">High priority</option>
          <option value="medium">Medium priority</option>
          <option value="low">Low priority</option>
        </select>

        <select
          aria-label="Filter by source note"
          value={noteFilter}
          onChange={(e) => setNoteFilter(e.target.value)}
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
        >
          <option value="all">All notes</option>
          <option value="unlinked">Standalone tasks</option>
          {notes.map((n) => (
            <option key={n.id} value={n.id}>
              Note: {n.title || 'Untitled'}
            </option>
          ))}
        </select>
      </div>

      {/* Task List */}
      {visibleTasks.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <ListChecks size={20} aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            {tasks.length === 0 ? 'No tasks yet' : 'No tasks match these filters'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Add a task above, extract tasks inside a note editor, or generate tasks from multiple notes.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {visibleTasks.map((task) => (
            <TaskRow key={task.id} task={task} linkedNoteTitle={task.noteId ? noteMap.get(task.noteId)?.title : undefined} todayISO={todayISO} />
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
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <button
          type="button"
          onClick={() => void toggleTaskDone(task.id, task.status)}
          aria-label={isDone ? `Mark "${task.title}" pending` : `Mark "${task.title}" completed`}
          className="mt-0.5 shrink-0 text-slate-400 hover:text-blue-600"
        >
          {isDone ? <CheckCircle2 size={20} className="text-emerald-600" /> : <Circle size={20} />}
        </button>

        <div className="min-w-0 flex-1">
          <p className={`text-sm font-medium ${isDone ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{task.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            <span className={`rounded-md border px-2 py-0.5 font-medium capitalize ${PRIORITY_STYLES[task.priority]}`}>
              {task.priority}
            </span>

            {task.dueDate && (
              <span className={`inline-flex items-center gap-1 ${isOverdue ? 'font-medium text-red-600' : 'text-slate-500'}`}>
                <Calendar size={12} aria-hidden="true" />
                {isOverdue ? `Overdue (${task.dueDate})` : `Due ${task.dueDate}`}
              </span>
            )}

            {task.status === 'in_progress' && (
              <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                <Clock size={12} aria-hidden="true" />
                In progress
              </span>
            )}

            {task.noteId && (
              <Link
                to={`/notes/${task.noteId}`}
                className="inline-flex items-center gap-1 text-blue-700 hover:underline"
              >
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
          className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
        >
          <option value="todo">To do</option>
          <option value="in_progress">In progress</option>
          <option value="done">Done</option>
        </select>

        <select
          aria-label={`Priority for ${task.title}`}
          value={task.priority}
          onChange={(e) => void saveTask(task.id, { priority: e.target.value as TaskPriority })}
          className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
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
          className="h-8 rounded-lg border border-slate-200 px-2 text-xs text-slate-700"
        />

        <button
          type="button"
          onClick={() => void removeTask(task.id)}
          aria-label={`Delete task ${task.title}`}
          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </li>
  );
}
