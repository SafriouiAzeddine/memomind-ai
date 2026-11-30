import { enqueue } from '../sync/syncQueue';
import type { Course } from '../../types/learning';
import { db, type MemoMindDatabase } from './db';

export type CourseUpdates = Partial<Pick<Course, 'title' | 'description' | 'subject' | 'color' | 'progress' | 'lastOpenedAt'>>;

export async function createCourse(course: Course, database: MemoMindDatabase = db): Promise<void> {
  await database.transaction('rw', database.courses, database.syncQueue, async () => {
    await database.courses.add(course);
    await enqueue(database, course.userId, 'course', course.id, course.updatedAt);
  });
}

export async function getCourse(id: string, database: MemoMindDatabase = db): Promise<Course | undefined> {
  const row = await database.courses.get(id);
  return row && !row.deletedAt ? row : undefined;
}

export async function getAllCourses(userId: string, database: MemoMindDatabase = db): Promise<Course[]> {
  const rows = await database.courses
    .where('userId')
    .equals(userId)
    .filter((c) => !c.deletedAt)
    .toArray();
  return rows.sort((a, b) => (b.lastOpenedAt || b.updatedAt) - (a.lastOpenedAt || a.updatedAt));
}

export async function updateCourse(id: string, updates: CourseUpdates, database: MemoMindDatabase = db): Promise<Course> {
  return database.transaction('rw', database.courses, database.syncQueue, async () => {
    const current = await database.courses.get(id);
    if (!current || current.deletedAt) throw new Error('This course no longer exists.');
    const now = Date.now();
    const next: Course = {
      ...current,
      ...updates,
      updatedAt: now,
      version: current.version + 1,
      syncStatus: 'pending',
    };
    await database.courses.put(next);
    await enqueue(database, current.userId, 'course', id, now);
    return next;
  });
}

export async function deleteCourse(id: string, database: MemoMindDatabase = db): Promise<void> {
  await database.transaction(
    'rw',
    [database.courses, database.documents, database.documentChunks, database.documentFiles, database.syncQueue],
    async () => {
      const current = await database.courses.get(id);
      if (!current || current.deletedAt) return;
      const now = Date.now();
      await database.courses.put({
        ...current,
        deletedAt: now,
        updatedAt: now,
        version: current.version + 1,
        syncStatus: 'pending',
      });
      await enqueue(database, current.userId, 'course', id, now);

      const docs = await database.documents.where('courseId').equals(id).filter((d) => !d.deletedAt).toArray();
      for (const doc of docs) {
        await database.documents.put({
          ...doc,
          deletedAt: now,
          updatedAt: now,
          version: doc.version + 1,
          syncStatus: 'pending',
        });
        await enqueue(database, doc.userId, 'document', doc.id, now);
        await database.documentChunks.where('documentId').equals(doc.id).delete();
        await database.documentFiles.where('documentId').equals(doc.id).delete();
      }
    },
  );
}
