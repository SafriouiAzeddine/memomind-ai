import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../features/auth/authContext';
import { getAllCourses } from '../services/database/courseRepository';
import { getAllDocuments } from '../services/database/documentRepository';
import type { Course, CourseDocument } from '../types/learning';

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
    const all = await getAllDocuments(uid);
    return courseId ? all.filter((d) => d.courseId === courseId) : all;
  }, [uid, courseId]);
  return { documents: rows ?? [], loading: rows === undefined };
}
