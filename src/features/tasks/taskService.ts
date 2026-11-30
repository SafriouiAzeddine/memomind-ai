import { z } from 'zod';
import type { LocalTask, TaskPriority, TaskStatus } from '../../services/database/db';
import { createTask, deleteTask, updateTask } from '../../services/database/taskRepository';
import { requestSync } from '../../services/sync/syncManager';

export interface TaskInput {
  title: string;
  noteId?: string | null;
  priority?: TaskPriority;
  status?: TaskStatus;
  dueDate?: string | null;
}

const taskInputSchema = z.object({
  title: z.string().trim().min(1, 'Enter a task title.').max(200, 'Task title is limited to 200 characters.'),
  noteId: z.string().nullable().default(null),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  status: z.enum(['todo', 'in_progress', 'done']).default('todo'),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format for due dates.')
    .nullable()
    .default(null),
});

function validateTaskInput(input: TaskInput) {
  const normalizedDueDate = input.dueDate && input.dueDate.trim() !== '' ? input.dueDate.trim() : null;
  const parsed = taskInputSchema.safeParse({
    title: input.title,
    noteId: input.noteId ?? null,
    priority: input.priority ?? 'medium',
    status: input.status ?? 'todo',
    dueDate: normalizedDueDate,
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'This task is not valid.');
  return parsed.data;
}

export async function createTaskForUser(userId: string, input: TaskInput): Promise<LocalTask> {
  const data = validateTaskInput(input);
  const now = Date.now();
  const task: LocalTask = {
    id: crypto.randomUUID(),
    userId,
    ...data,
    createdAt: now,
    updatedAt: now,
    version: 1,
    baseVersion: 0,
    syncStatus: 'pending',
  };
  await createTask(task);
  requestSync();
  return task;
}

export async function createTasksBatch(userId: string, inputs: TaskInput[]): Promise<LocalTask[]> {
  const created: LocalTask[] = [];
  for (const item of inputs) {
    created.push(await createTaskForUser(userId, item));
  }
  return created;
}

export async function saveTask(
  id: string,
  updates: Partial<Pick<LocalTask, 'title' | 'priority' | 'status' | 'dueDate' | 'noteId'>>,
): Promise<LocalTask> {
  const clean: Partial<Pick<LocalTask, 'title' | 'priority' | 'status' | 'dueDate' | 'noteId'>> = { ...updates };
  if (clean.title !== undefined) {
    clean.title = clean.title.trim();
    if (!clean.title) throw new Error('Enter a task title.');
    if (clean.title.length > 200) throw new Error('Task title is limited to 200 characters.');
  }
  if (clean.dueDate !== undefined) {
    clean.dueDate = clean.dueDate && clean.dueDate.trim() !== '' ? clean.dueDate.trim() : null;
  }
  const updated = await updateTask(id, clean);
  requestSync();
  return updated;
}

export async function toggleTaskDone(id: string, currentStatus: TaskStatus): Promise<LocalTask> {
  const nextStatus: TaskStatus = currentStatus === 'done' ? 'todo' : 'done';
  return saveTask(id, { status: nextStatus });
}

export async function removeTask(id: string): Promise<void> {
  await deleteTask(id);
  requestSync();
}

/**
 * Deterministic fallback: converts markdown checkboxes (`- [ ] ...`) or bullet/numbered lines
 * from a note into task drafts without requiring AI.
 */
export function parseNoteLinesToTaskDrafts(content: string): { title: string; priority: TaskPriority; done: boolean }[] {
  const lines = content.split(/\r?\n/);
  const out: { title: string; priority: TaskPriority; done: boolean }[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const checkbox = /^(?:[-*•]|\d+[.)])?\s*\[([ xX])\]\s+(.+)$/.exec(line);
    if (checkbox) {
      const title = checkbox[2].trim().slice(0, 200);
      if (title) out.push({ title, priority: inferPriority(title), done: checkbox[1].toLowerCase() === 'x' });
      continue;
    }
    const bullet = /^(?:[-*•]|\d+[.)])\s+(.+)$/.exec(line);
    if (bullet) {
      const title = bullet[1].trim().slice(0, 200);
      if (title.length >= 3) out.push({ title, priority: inferPriority(title), done: false });
    }
  }
  if (out.length === 0) {
    for (const raw of lines) {
      const line = raw.trim().slice(0, 200);
      if (line.length >= 3) out.push({ title: line, priority: inferPriority(line), done: false });
    }
  }
  return out;
}

function inferPriority(title: string): TaskPriority {
  const lower = title.toLowerCase();
  if (/\b(urgent|asap|critical|high|important|priorit|deadline)\b/.test(lower)) return 'high';
  if (/\b(later|optional|low|maybe|someday)\b/.test(lower)) return 'low';
  return 'medium';
}
