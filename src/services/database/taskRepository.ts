import { enqueue } from '../sync/syncQueue';
import { db, type LocalTask, type MemoMindDatabase } from './db';

export type TaskUpdates = Partial<Pick<LocalTask, 'title' | 'priority' | 'status' | 'dueDate' | 'noteId'>>;

export async function createTask(task: LocalTask, database: MemoMindDatabase = db): Promise<void> {
  await database.transaction('rw', database.tasks, database.syncQueue, async () => {
    await database.tasks.add(task);
    await enqueue(database, task.userId, 'task', task.id, task.updatedAt);
  });
}

export async function getAllTasks(userId: string, database: MemoMindDatabase = db): Promise<LocalTask[]> {
  const rows = await database.tasks
    .where('userId')
    .equals(userId)
    .filter((task) => !task.deletedAt)
    .toArray();
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function updateTask(id: string, updates: TaskUpdates, database: MemoMindDatabase = db): Promise<LocalTask> {
  return database.transaction('rw', database.tasks, database.syncQueue, async () => {
    const current = await database.tasks.get(id);
    if (!current || current.deletedAt) throw new Error('This task no longer exists.');
    const now = Date.now();
    const next: LocalTask = { ...current, ...updates, updatedAt: now, version: current.version + 1, syncStatus: 'pending' };
    await database.tasks.put(next);
    await enqueue(database, current.userId, 'task', id, now);
    return next;
  });
}

export async function deleteTask(id: string, database: MemoMindDatabase = db): Promise<void> {
  await database.transaction('rw', database.tasks, database.syncQueue, async () => {
    const current = await database.tasks.get(id);
    if (!current || current.deletedAt) return;
    const now = Date.now();
    await database.tasks.put({ ...current, deletedAt: now, updatedAt: now, version: current.version + 1, syncStatus: 'pending' });
    await enqueue(database, current.userId, 'task', id, now);
  });
}
