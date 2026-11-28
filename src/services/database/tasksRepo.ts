import { enqueue } from '../sync/syncQueue';
import { getDb, type MemoMindDB } from './db';
import type { Task, TaskPriority, TaskStatus } from '../../types/models';

export interface TaskInput {
  title: string;
  noteId?: string | null;
  priority?: TaskPriority;
  dueDate?: string | null;
}

function build(input: TaskInput, now: number): Task {
  return {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    noteId: input.noteId ?? null,
    priority: input.priority ?? 'medium',
    status: 'todo',
    dueDate: input.dueDate ?? null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    localVersion: 1,
    baseRev: 0,
    syncState: 'pending',
  };
}

export async function createTask(input: TaskInput, db: MemoMindDB = getDb()): Promise<Task> {
  const now = Date.now();
  const task = build(input, now);
  await db.transaction('rw', db.tasks, db.syncQueue, async () => {
    await db.tasks.add(task);
    await enqueue(db, 'task', task.id, now);
  });
  return task;
}

/** Turn validated AI extraction output into real tasks linked to their source note. */
export async function createTasksFromExtraction(
  noteId: string,
  items: { title: string; priority?: TaskPriority; dueDate?: string }[],
  db: MemoMindDB = getDb(),
): Promise<Task[]> {
  const now = Date.now();
  const tasks = items.map((i) => build({ title: i.title, priority: i.priority, dueDate: i.dueDate ?? null, noteId }, now));
  await db.transaction('rw', db.tasks, db.syncQueue, async () => {
    await db.tasks.bulkAdd(tasks);
    for (const t of tasks) await enqueue(db, 'task', t.id, now);
  });
  return tasks;
}

export async function updateTask(
  id: string,
  patch: Partial<Pick<Task, 'title' | 'priority' | 'status' | 'dueDate'>>,
  db: MemoMindDB = getDb(),
): Promise<Task> {
  return db.transaction('rw', db.tasks, db.syncQueue, async () => {
    const cur = await db.tasks.get(id);
    if (!cur || cur.deletedAt !== null) throw new Error(`Task ${id} not found`);
    const now = Date.now();
    const next: Task = { ...cur, ...patch, updatedAt: now, localVersion: cur.localVersion + 1, syncState: 'pending' };
    await db.tasks.put(next);
    await enqueue(db, 'task', id, now);
    return next;
  });
}

export async function deleteTask(id: string, db: MemoMindDB = getDb()): Promise<void> {
  await db.transaction('rw', db.tasks, db.syncQueue, async () => {
    const cur = await db.tasks.get(id);
    if (!cur || cur.deletedAt !== null) return;
    const now = Date.now();
    await db.tasks.put({ ...cur, deletedAt: now, updatedAt: now, localVersion: cur.localVersion + 1, syncState: 'pending' });
    await enqueue(db, 'task', id, now);
  });
}

export interface TaskFilter {
  status?: TaskStatus;
  priority?: TaskPriority;
  noteId?: string;
}

export async function listTasks(filter: TaskFilter = {}, db: MemoMindDB = getDb()): Promise<Task[]> {
  const rows = await db.tasks.orderBy('updatedAt').reverse().toArray();
  return rows.filter(
    (t) =>
      t.deletedAt === null &&
      (filter.status === undefined || t.status === filter.status) &&
      (filter.priority === undefined || t.priority === filter.priority) &&
      (filter.noteId === undefined || t.noteId === filter.noteId),
  );
}
