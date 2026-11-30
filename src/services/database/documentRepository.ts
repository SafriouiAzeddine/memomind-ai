import type { CourseDocument, DocumentChunk, DocumentFile } from '../../types/learning';
import { enqueue } from '../sync/syncQueue';
import { db, type MemoMindDatabase } from './db';

export type DocumentUpdates = Partial<
  Pick<
    CourseDocument,
    'title' | 'courseId' | 'extractedText' | 'pages' | 'chapters' | 'pageCount' | 'charCount' | 'status' | 'errorMessage' | 'hasBinaryFile' | 'lastOpenedAt'
  >
>;

export async function createDocumentWithArtifacts(
  doc: CourseDocument,
  chunks: DocumentChunk[],
  binaryFile?: DocumentFile,
  database: MemoMindDatabase = db,
): Promise<void> {
  await database.transaction(
    'rw',
    [database.documents, database.documentChunks, database.documentFiles, database.syncQueue],
    async () => {
      await database.documents.put(doc);
      if (chunks.length > 0) {
        await database.documentChunks.bulkPut(chunks);
      }
      if (binaryFile) {
        await database.documentFiles.put(binaryFile);
      }
      await enqueue(database, doc.userId, 'document', doc.id, doc.updatedAt);
    },
  );
}

export async function getAllDocuments(userId: string, database: MemoMindDatabase = db): Promise<CourseDocument[]> {
  const rows = await database.documents
    .where('userId')
    .equals(userId)
    .filter((d) => !d.deletedAt)
    .toArray();
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getDocumentsForCourse(courseId: string, database: MemoMindDatabase = db): Promise<CourseDocument[]> {
  const rows = await database.documents
    .where('courseId')
    .equals(courseId)
    .filter((d) => !d.deletedAt)
    .toArray();
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getDocumentChunks(documentId: string, database: MemoMindDatabase = db): Promise<DocumentChunk[]> {
  const rows = await database.documentChunks.where('documentId').equals(documentId).toArray();
  return rows.sort((a, b) => a.chunkIndex - b.chunkIndex);
}

export async function getDocumentBinary(documentId: string, database: MemoMindDatabase = db): Promise<DocumentFile | undefined> {
  return database.documentFiles.where('documentId').equals(documentId).first();
}

export async function updateDocument(id: string, updates: DocumentUpdates, database: MemoMindDatabase = db): Promise<CourseDocument> {
  return database.transaction('rw', database.documents, database.syncQueue, async () => {
    const current = await database.documents.get(id);
    if (!current || current.deletedAt) throw new Error('This document no longer exists.');
    const now = Date.now();
    const next: CourseDocument = {
      ...current,
      ...updates,
      updatedAt: now,
      version: current.version + 1,
      syncStatus: 'pending',
    };
    await database.documents.put(next);
    await enqueue(database, current.userId, 'document', id, now);
    return next;
  });
}

export async function deleteDocument(id: string, database: MemoMindDatabase = db): Promise<void> {
  await database.transaction(
    'rw',
    [database.documents, database.documentChunks, database.documentFiles, database.syncQueue],
    async () => {
      const current = await database.documents.get(id);
      if (!current || current.deletedAt) return;
      const now = Date.now();
      await database.documents.put({
        ...current,
        deletedAt: now,
        updatedAt: now,
        version: current.version + 1,
        syncStatus: 'pending',
      });
      await enqueue(database, current.userId, 'document', id, now);
      await database.documentChunks.where('documentId').equals(id).delete();
      await database.documentFiles.where('documentId').equals(id).delete();
    },
  );
}
