import { db, type MemoMindDatabase } from './db';
import type { CourseDocument, DocumentChunk } from '../../types/learning';

export type DocumentUpdates = Partial<
  Pick<CourseDocument, 'title' | 'courseId' | 'extractedText' | 'chapters' | 'pageCount' | 'charCount' | 'status' | 'errorMessage' | 'lastOpenedAt'>
>;

export async function createDocumentWithChunks(
  doc: CourseDocument,
  chunks: DocumentChunk[],
  database: MemoMindDatabase = db,
): Promise<void> {
  await database.transaction('rw', database.documents, database.documentChunks, database.courses, async () => {
    await database.documents.put(doc);
    if (chunks.length > 0) {
      await database.documentChunks.bulkPut(chunks);
    }
    const course = await database.courses.get(doc.courseId);
    if (course && !course.deletedAt) {
      await database.courses.update(course.id, { updatedAt: doc.updatedAt, lastOpenedAt: doc.updatedAt });
    }
  });
}

export async function getDocument(id: string, database: MemoMindDatabase = db): Promise<CourseDocument | undefined> {
  const doc = await database.documents.get(id);
  return doc && !doc.deletedAt ? doc : undefined;
}

export async function getAllDocuments(userId: string, database: MemoMindDatabase = db): Promise<CourseDocument[]> {
  const rows = await database.documents
    .where('userId')
    .equals(userId)
    .filter((d) => !d.deletedAt)
    .toArray();
  return rows.sort((a, b) => (b.lastOpenedAt || b.updatedAt) - (a.lastOpenedAt || a.updatedAt));
}

export async function getCourseDocuments(courseId: string, database: MemoMindDatabase = db): Promise<CourseDocument[]> {
  const rows = await database.documents
    .where('courseId')
    .equals(courseId)
    .filter((d) => !d.deletedAt)
    .toArray();
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getDocumentChunks(documentId: string, database: MemoMindDatabase = db): Promise<DocumentChunk[]> {
  const chunks = await database.documentChunks.where('documentId').equals(documentId).toArray();
  return chunks.sort((a, b) => a.chunkIndex - b.chunkIndex);
}

export async function updateDocument(
  id: string,
  updates: DocumentUpdates,
  database: MemoMindDatabase = db,
): Promise<CourseDocument> {
  return database.transaction('rw', database.documents, async () => {
    const current = await database.documents.get(id);
    if (!current || current.deletedAt) throw new Error('This document no longer exists.');
    const next: CourseDocument = {
      ...current,
      ...updates,
      title: updates.title !== undefined ? updates.title.trim().slice(0, 160) : current.title,
      updatedAt: Date.now(),
      version: current.version + 1,
      syncStatus: 'pending',
    };
    if (!next.title) throw new Error('Document title cannot be empty.');
    await database.documents.put(next);
    return next;
  });
}

export async function touchDocumentOpened(id: string, database: MemoMindDatabase = db): Promise<void> {
  const current = await database.documents.get(id);
  if (!current || current.deletedAt) return;
  await database.documents.update(id, { lastOpenedAt: Date.now() });
}

export async function deleteDocument(id: string, database: MemoMindDatabase = db): Promise<void> {
  await database.transaction('rw', database.documents, database.documentChunks, database.documentBlobs, async () => {
    const current = await database.documents.get(id);
    if (!current || current.deletedAt) return;
    const now = Date.now();
    await database.documents.put({ ...current, deletedAt: now, updatedAt: now, version: current.version + 1 });
    await database.documentChunks.where('documentId').equals(id).delete();
    await database.documentBlobs.delete(id);
  });
}
