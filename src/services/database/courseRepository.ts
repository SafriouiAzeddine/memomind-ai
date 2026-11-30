import { db, type MemoMindDatabase } from './db';
import type { Course, CourseColor } from '../../types/learning';

export type CourseInput = {
  title: string;
  description?: string;
  subject?: string;
  color?: CourseColor;
  progress?: number;
};

export type CourseUpdates = Partial<Pick<Course, 'title' | 'description' | 'subject' | 'color' | 'progress' | 'lastOpenedAt'>>;

export async function createCourse(
  userId: string,
  input: CourseInput,
  database: MemoMindDatabase = db,
): Promise<Course> {
  const title = input.title.trim();
  if (!title) throw new Error('Enter a course name.');
  const now = Date.now();
  const course: Course = {
    id: crypto.randomUUID(),
    userId,
    title: title.slice(0, 120),
    description: (input.description ?? '').trim().slice(0, 500),
    subject: (input.subject ?? '').trim().slice(0, 80) || undefined,
    color: input.color ?? 'indigo',
    progress: Math.max(0, Math.min(100, Math.round(input.progress ?? 0))),
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    version: 1,
    baseVersion: 0,
    syncStatus: 'pending',
  };
  await database.courses.add(course);
  return course;
}

export async function getCourse(id: string, database: MemoMindDatabase = db): Promise<Course | undefined> {
  const course = await database.courses.get(id);
  return course && !course.deletedAt ? course : undefined;
}

export async function getAllCourses(userId: string, database: MemoMindDatabase = db): Promise<Course[]> {
  const rows = await database.courses
    .where('userId')
    .equals(userId)
    .filter((c) => !c.deletedAt)
    .toArray();
  return rows.sort((a, b) => (b.lastOpenedAt || b.updatedAt) - (a.lastOpenedAt || a.updatedAt));
}

export async function updateCourse(
  id: string,
  updates: CourseUpdates,
  database: MemoMindDatabase = db,
): Promise<Course> {
  return database.transaction('rw', database.courses, async () => {
    const current = await database.courses.get(id);
    if (!current || current.deletedAt) throw new Error('This course no longer exists.');
    const next: Course = {
      ...current,
      ...updates,
      title: updates.title !== undefined ? updates.title.trim().slice(0, 120) : current.title,
      description: updates.description !== undefined ? updates.description.trim().slice(0, 500) : current.description,
      progress:
        updates.progress !== undefined
          ? Math.max(0, Math.min(100, Math.round(updates.progress)))
          : current.progress,
      updatedAt: Date.now(),
      version: current.version + 1,
      syncStatus: 'pending',
    };
    if (!next.title) throw new Error('Course name cannot be empty.');
    await database.courses.put(next);
    return next;
  });
}

export async function touchCourseOpened(id: string, database: MemoMindDatabase = db): Promise<void> {
  const current = await database.courses.get(id);
  if (!current || current.deletedAt) return;
  await database.courses.update(id, { lastOpenedAt: Date.now() });
}

export async function deleteCourse(id: string, database: MemoMindDatabase = db): Promise<void> {
  await database.transaction(
    'rw',
    database.courses,
    database.documents,
    database.documentChunks,
    database.documentBlobs,
    async () => {
      const current = await database.courses.get(id);
      if (!current || current.deletedAt) return;
      const now = Date.now();
      await database.courses.put({ ...current, deletedAt: now, updatedAt: now, version: current.version + 1 });

      const docs = await database.documents.where('courseId').equals(id).toArray();
      for (const doc of docs) {
        if (!doc.deletedAt) {
          await database.documents.put({ ...doc, deletedAt: now, updatedAt: now, version: doc.version + 1 });
        }
        await database.documentBlobs.delete(doc.id);
      }
      await database.documentChunks.where('courseId').equals(id).delete();
    },
  );
}
