import { db, type MemoMindDatabase } from '../database/db';
import { createDocumentWithChunks } from '../database/documentRepository';
import type { CourseDocument } from '../../types/learning';
import { buildDocumentChunks, extractDocumentFile, type ExtractionProgress } from './documentExtractor';

export interface ImportDocumentResult {
  document: CourseDocument;
  chunkCount: number;
  warning?: string;
}

export async function importDocumentToCourse(
  userId: string,
  courseId: string,
  file: File,
  onProgress?: (progress: ExtractionProgress) => void,
  database: MemoMindDatabase = db,
): Promise<ImportDocumentResult> {
  const extracted = await extractDocumentFile(file, onProgress);
  const now = Date.now();
  const docId = crypto.randomUUID();
  const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || file.name;

  const doc: CourseDocument = {
    id: docId,
    userId,
    courseId,
    title: baseTitle.slice(0, 160),
    fileName: file.name,
    format: extracted.format,
    fileSize: file.size,
    pageCount: extracted.pageCount,
    charCount: extracted.extractedText.length,
    extractedText: extracted.extractedText,
    chapters: extracted.chapters,
    status: 'ready',
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    version: 1,
    baseVersion: 0,
    syncStatus: 'pending',
  };

  const chunks = buildDocumentChunks(userId, courseId, docId, extracted.pages, extracted.chapters);

  await createDocumentWithChunks(doc, chunks, database);

  // Persist raw PDF binary locally for faithful page rendering (never pushed to Firestore).
  if (extracted.format === 'pdf') {
    await database.documentBlobs.put({
      documentId: docId,
      userId,
      blob: file,
    });
  }

  return {
    document: doc,
    chunkCount: chunks.length,
    warning: extracted.warning,
  };
}
