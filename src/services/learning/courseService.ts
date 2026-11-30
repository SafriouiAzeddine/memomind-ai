import { z } from 'zod';
import type { Course, CourseColor, CourseDocument } from '../../types/learning';
import { createCourse, deleteCourse, updateCourse } from '../database/courseRepository';
import { createDocumentWithArtifacts, deleteDocument, updateDocument } from '../database/documentRepository';
import { chunkDocumentPages } from '../documents/chunker';
import { extractTextFromFile } from '../documents/documentParser';
import { requestSync } from '../sync/syncManager';

export interface CourseInput {
  title: string;
  description?: string;
  subject?: string;
  color?: CourseColor;
  progress?: number;
}

const courseSchema = z.object({
  title: z.string().trim().min(1, 'Enter a course title.').max(200, 'Title is limited to 200 characters.'),
  description: z.string().trim().max(2000, 'Description is limited to 2000 characters.').default(''),
  subject: z.string().trim().max(80).optional(),
  color: z.enum(['indigo', 'violet', 'teal', 'emerald', 'amber', 'rose']).default('indigo'),
  progress: z.number().min(0).max(100).default(0),
});

export async function createCourseForUser(userId: string, input: CourseInput): Promise<Course> {
  const parsed = courseSchema.safeParse(input);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Invalid course details.');
  const now = Date.now();
  const course: Course = {
    id: crypto.randomUUID(),
    userId,
    title: parsed.data.title,
    description: parsed.data.description,
    subject: parsed.data.subject,
    color: parsed.data.color,
    progress: parsed.data.progress,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    version: 1,
    baseVersion: 0,
    syncStatus: 'pending',
  };
  await createCourse(course);
  requestSync();
  return course;
}

export async function saveCourse(id: string, updates: Partial<CourseInput> & { lastOpenedAt?: number }): Promise<Course> {
  const updated = await updateCourse(id, updates);
  requestSync();
  return updated;
}

export async function removeCourse(id: string): Promise<void> {
  await deleteCourse(id);
  requestSync();
}

export async function importDocumentToCourse(
  userId: string,
  courseId: string,
  file: File,
  onProgress?: (percent: number, stage: string) => void,
): Promise<CourseDocument> {
  const docId = crypto.randomUUID();
  const now = Date.now();

  const parsed = await extractTextFromFile(file, onProgress);

  onProgress?.(95, 'Indexing pages & chunks…');
  const chunks = chunkDocumentPages({
    userId,
    courseId,
    documentId: docId,
    pages: parsed.pages,
    chapters: parsed.chapters,
    now,
  });

  const doc: CourseDocument = {
    id: docId,
    userId,
    courseId,
    title: parsed.title.slice(0, 200),
    fileName: file.name.slice(0, 255),
    format: parsed.format,
    fileSize: file.size,
    pageCount: parsed.pageCount,
    charCount: parsed.charCount,
    extractedText: parsed.extractedText,
    pages: parsed.pages,
    hasBinaryFile: Boolean(parsed.binaryData),
    chapters: parsed.chapters,
    status: 'ready',
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    version: 1,
    baseVersion: 0,
    syncStatus: 'pending',
  };

  const binaryFile = parsed.binaryData
    ? {
        id: crypto.randomUUID(),
        userId,
        documentId: docId,
        mimeType: parsed.mimeType,
        data: parsed.binaryData,
        createdAt: now,
      }
    : undefined;

  await createDocumentWithArtifacts(doc, chunks, binaryFile);
  await updateCourse(courseId, { lastOpenedAt: now });
  requestSync();
  onProgress?.(100, 'Complete');
  return doc;
}

export async function renameCourseDocument(id: string, title: string): Promise<CourseDocument> {
  const trimmed = title.trim();
  if (!trimmed) throw new Error('Document title cannot be empty.');
  if (trimmed.length > 200) throw new Error('Title is limited to 200 characters.');
  const updated = await updateDocument(id, { title: trimmed });
  requestSync();
  return updated;
}

export async function touchDocumentOpened(id: string): Promise<void> {
  await updateDocument(id, { lastOpenedAt: Date.now() });
}

export async function removeCourseDocument(id: string): Promise<void> {
  await deleteDocument(id);
  requestSync();
}
