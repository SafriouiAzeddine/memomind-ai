import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../features/auth/authContext';
import { getAllCourses } from '../services/database/courseRepository';
import { getAllDocuments, getCourseDocuments, getDocumentChunks } from '../services/database/documentRepository';
import type { Course, CourseDocument, DocumentChunk } from '../types/learning';

export function useCourses(): { courses: Course[]; loading: boolean } {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const rows = useLiveQuery(() => (uid ? getAllCourses(uid) : Promise.resolve([] as Course[])), [uid]);
  return { courses: rows ?? [], loading: rows === undefined };
}

export function useDocuments(courseId?: string): { documents: CourseDocument[]; loading: boolean } {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const rows = useLiveQuery(async () => {
    if (!uid) return [] as CourseDocument[];
    if (courseId) return getCourseDocuments(courseId);
    return getAllDocuments(uid);
  }, [uid, courseId]);
  return { documents: rows ?? [], loading: rows === undefined };
}

export function useDocumentChunks(documentId: string | undefined): { chunks: DocumentChunk[]; loading: boolean } {
  const rows = useLiveQuery(
    () => (documentId ? getDocumentChunks(documentId) : Promise.resolve([] as DocumentChunk[])),
    [documentId],
  );
  return { chunks: rows ?? [], loading: rows === undefined };
}
