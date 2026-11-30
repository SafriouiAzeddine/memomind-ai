import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileText,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { FileUploadArea } from '../../components/ui/FileUploadArea';
import { IconButton } from '../../components/ui/IconButton';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { SearchInput } from '../../components/ui/SearchInput';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toastContext';
import { useCourses, useDocuments } from '../../hooks/useCourses';
import { createCourse, deleteCourse, updateCourse } from '../../services/database/courseRepository';
import type { ExtractionProgress } from '../../services/learning/documentExtractor';
import { importDocumentToCourse } from '../../services/learning/documentService';
import type { Course, CourseColor } from '../../types/learning';
import { useAuth } from '../auth/authContext';

const COLOR_OPTIONS: { id: CourseColor; label: string; dot: string; badge: string }[] = [
  { id: 'indigo', label: 'Indigo', dot: 'bg-indigo-500', badge: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300' },
  { id: 'violet', label: 'Violet', dot: 'bg-violet-500', badge: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300' },
  { id: 'teal', label: 'Teal', dot: 'bg-teal-500', badge: 'bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-300' },
  { id: 'emerald', label: 'Emerald', dot: 'bg-emerald-500', badge: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300' },
  { id: 'amber', label: 'Amber', dot: 'bg-amber-500', badge: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300' },
  { id: 'rose', label: 'Rose', dot: 'bg-rose-500', badge: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300' },
];

const colorClass = (c: CourseColor) => COLOR_OPTIONS.find((o) => o.id === c)?.badge ?? COLOR_OPTIONS[0].badge;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

type SortBy = 'recent' | 'name' | 'progress' | 'docs';
type ProgressFilter = 'all' | 'active' | 'completed' | 'not-started';

export default function CoursesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { courses, loading } = useCourses();
  const { documents } = useDocuments();

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [progressFilter, setProgressFilter] = useState<ProgressFilter>('all');
  const [sortBy, setSortBy] = useState<SortBy>('recent');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<CourseColor>('indigo');
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [importProgress, setImportProgress] = useState<{ fileName: string; detail: ExtractionProgress } | null>(null);
  const [formError, setFormError] = useState('');

  const [toDelete, setToDelete] = useState<Course | null>(null);

  const docCountByCourse = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of documents) {
      map.set(d.courseId, (map.get(d.courseId) ?? 0) + 1);
    }
    return map;
  }, [documents]);

  const subjects = useMemo(
    () => [...new Set(courses.map((c) => c.subject?.trim()).filter((s): s is string => Boolean(s)))].sort(),
    [courses],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return courses
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          (c.subject ?? '').toLowerCase().includes(q)
        );
      })
      .filter((c) => subjectFilter === 'all' || c.subject === subjectFilter)
      .filter((c) => {
        if (progressFilter === 'completed') return c.progress >= 100;
        if (progressFilter === 'active') return c.progress > 0 && c.progress < 100;
        if (progressFilter === 'not-started') return c.progress === 0;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.title.localeCompare(b.title);
        if (sortBy === 'progress') return b.progress - a.progress;
        if (sortBy === 'docs') return (docCountByCourse.get(b.id) ?? 0) - (docCountByCourse.get(a.id) ?? 0);
        return (b.lastOpenedAt || b.updatedAt) - (a.lastOpenedAt || a.updatedAt);
      });
  }, [courses, query, subjectFilter, progressFilter, sortBy, docCountByCourse]);

  const openCreateModal = () => {
    setEditingCourse(null);
    setTitle('');
    setSubject('');
    setDescription('');
    setColor('indigo');
    setQueuedFiles([]);
    setFormError('');
    setImportProgress(null);
    setModalOpen(true);
  };

  const openEditModal = (course: Course) => {
    setEditingCourse(course);
    setTitle(course.title);
    setSubject(course.subject ?? '');
    setDescription(course.description);
    setColor(course.color);
    setQueuedFiles([]);
    setFormError('');
    setImportProgress(null);
    setModalOpen(true);
  };

  const handleSaveCourse = async () => {
    if (!user) return;
    if (!title.trim()) {
      setFormError('Enter a course name.');
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      let targetId: string;
      if (editingCourse) {
        await updateCourse(editingCourse.id, { title, subject, description, color });
        targetId = editingCourse.id;
        toast.success('Course updated', title.trim());
      } else {
        const created = await createCourse(user.uid, { title, subject, description, color });
        targetId = created.id;
        toast.success('Course created', created.title);
      }

      for (const file of queuedFiles) {
        const res = await importDocumentToCourse(user.uid, targetId, file, (detail) =>
          setImportProgress({ fileName: file.name, detail }),
        );
        if (res.warning) toast.warning(file.name, res.warning);
      }

      setModalOpen(false);
      if (!editingCourse) navigate(`/courses/${targetId}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save course.');
    } finally {
      setSaving(false);
      setImportProgress(null);
    }
  };

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">My Courses</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {courses.length} {courses.length === 1 ? 'course' : 'courses'} · {documents.length}{' '}
            {documents.length === 1 ? 'document' : 'documents'} imported locally
          </p>
        </div>
        <Button variant="primary" icon={<Plus size={15} />} onClick={openCreateModal}>
          New course
        </Button>
      </div>

      {/* Filters & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search courses…"
            aria-label="Search courses"
            className="w-full sm:w-64"
          />

          {subjects.length > 0 && (
            <Select aria-label="Filter by subject" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)} className="w-auto">
              <option value="all">All subjects</option>
              {subjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          )}

          <Select
            aria-label="Filter by progress"
            value={progressFilter}
            onChange={(e) => setProgressFilter(e.target.value as ProgressFilter)}
            className="w-auto"
          >
            <option value="all">All progress</option>
            <option value="not-started">Not started</option>
            <option value="active">In progress</option>
            <option value="completed">Completed</option>
          </Select>

          <Select aria-label="Sort courses" value={sortBy} onChange={(e) => setSortBy(e.target.value as SortBy)} className="w-auto">
            <option value="recent">Sort: Recent</option>
            <option value="name">Sort: Name</option>
            <option value="progress">Sort: Progress</option>
            <option value="docs">Sort: Documents</option>
          </Select>
        </div>

        <div className="inline-flex rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5">
          <IconButton
            size="sm"
            label="Grid view"
            variant={viewMode === 'grid' ? 'primary' : 'ghost'}
            icon={<LayoutGrid size={15} />}
            onClick={() => setViewMode('grid')}
          />
          <IconButton
            size="sm"
            label="List view"
            variant={viewMode === 'list' ? 'primary' : 'ghost'}
            icon={<List size={15} />}
            onClick={() => setViewMode('list')}
          />
        </div>
      </div>

      {/* Course Grid / List / Empty */}
      {filtered.length === 0 ? (
        courses.length === 0 ? (
          <EmptyState
            icon={<BookOpen size={24} />}
            title="Create your first course"
            description="Organize lecture PDFs, Markdown notes, and text handouts by course to generate grounded summaries, quizzes, flashcards, and RAG Q&A."
            action={
              <Button variant="primary" icon={<Plus size={15} />} onClick={openCreateModal}>
                Create &amp; import course
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<BookOpen size={22} />}
            title="No courses match these filters"
            description="Try clearing your search or progress filter."
            action={
              <Button
                onClick={() => {
                  setQuery('');
                  setSubjectFilter('all');
                  setProgressFilter('all');
                }}
              >
                Reset filters
              </Button>
            }
          />
        )
      ) : viewMode === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((course) => {
            const docCount = docCountByCourse.get(course.id) ?? 0;
            return (
              <Card key={course.id} interactive padding="md" className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${colorClass(course.color)}`}>
                      <BookOpen size={18} aria-hidden="true" />
                    </span>
                    <div className="flex items-center gap-1">
                      <IconButton size="sm" label={`Edit ${course.title}`} icon={<Pencil size={14} />} onClick={() => openEditModal(course)} />
                      <IconButton size="sm" variant="danger" label={`Delete ${course.title}`} icon={<Trash2 size={14} />} onClick={() => setToDelete(course)} />
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                        <button
                          type="button"
                          onClick={() => navigate(`/courses/${course.id}`)}
                          className="text-left hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                          {course.title}
                        </button>
                      </h2>
                      {course.subject && <Badge tone="neutral">{course.subject}</Badge>}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {course.description || 'No description added yet.'}
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <ProgressBar
                    value={course.progress}
                    label={`${docCount} ${docCount === 1 ? 'document' : 'documents'}`}
                    showValue
                    size="sm"
                  />
                  <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>Updated {dateFormat.format(course.updatedAt)}</span>
                    <Button size="xs" variant="outline" iconRight={<ArrowRight size={13} />} onClick={() => navigate(`/courses/${course.id}`)}>
                      Open
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <ul className="divide-y divide-[var(--border-subtle)]">
            {filtered.map((course) => {
              const docCount = docCountByCourse.get(course.id) ?? 0;
              return (
                <li key={course.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-[var(--bg-subtle)]">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${colorClass(course.color)}`}>
                      <BookOpen size={16} />
                    </span>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => navigate(`/courses/${course.id}`)}
                        className="truncate text-left text-sm font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400"
                      >
                        {course.title}
                      </button>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        {course.subject && <span>{course.subject} ·</span>}
                        <span className="inline-flex items-center gap-1">
                          <FileText size={12} />
                          {docCount} {docCount === 1 ? 'doc' : 'docs'}
                        </span>
                        <span>· {course.progress}% progress</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="xs" variant="secondary" onClick={() => navigate(`/courses/${course.id}`)}>
                      Open
                    </Button>
                    <IconButton size="sm" label={`Edit ${course.title}`} icon={<Pencil size={14} />} onClick={() => openEditModal(course)} />
                    <IconButton size="sm" variant="danger" label={`Delete ${course.title}`} icon={<Trash2 size={14} />} onClick={() => setToDelete(course)} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* Create / Edit Course Modal */}
      <Modal
        open={modalOpen}
        size="lg"
        title={editingCourse ? 'Edit course' : 'Create & import course'}
        description={editingCourse ? 'Update your course details.' : 'Create a course workspace and optionally import PDF, TXT, or Markdown files right away.'}
        onClose={() => !saving && setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" disabled={saving} onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} onClick={() => void handleSaveCourse()}>
              {editingCourse ? 'Save changes' : queuedFiles.length > 0 ? 'Create & import files' : 'Create course'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Course name"
              placeholder="e.g. Organic Chemistry II"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
            <Input
              label="Subject / Code (optional)"
              placeholder="e.g. CHEM 202"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          <Textarea
            label="Description (optional)"
            rows={2}
            placeholder="Syllabus, exam scope, or key topics…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Course color</span>
            <div className="flex flex-wrap gap-2">
              {COLOR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setColor(opt.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    color === opt.id
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'border-[var(--border-default)] text-slate-600 hover:bg-[var(--bg-subtle)] dark:text-slate-300'
                  }`}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${opt.dot}`} />
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {!editingCourse && (
            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Import course files now (optional)
              </span>
              <FileUploadArea
                multiple
                disabled={saving}
                title="Drop PDF, TXT, or Markdown files"
                onFilesSelected={(files) => setQueuedFiles((prev) => [...prev, ...files])}
              />
              {queuedFiles.length > 0 && (
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {queuedFiles.map((f, idx) => (
                    <li key={`${f.name}-${idx}`} className="flex items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-3 py-1.5">
                      <span className="truncate">{f.name} ({Math.round(f.size / 1024)} KB)</span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setQueuedFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-red-500 hover:underline"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {importProgress && (
            <ProgressBar
              value={importProgress.detail.percent}
              label={`Processing ${importProgress.fileName} (page ${importProgress.detail.page}/${importProgress.detail.totalPages})`}
              showValue
              size="sm"
            />
          )}

          {formError && <p className="text-xs font-medium text-red-600 dark:text-red-400">{formError}</p>}
        </div>
      </Modal>

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this course?"
        description={`“${toDelete?.title ?? ''}” and its imported documents will be removed from this device.`}
        confirmLabel="Delete course"
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          await deleteCourse(toDelete.id);
          toast.info('Course deleted', toDelete.title);
          setToDelete(null);
        }}
      />
    </div>
  );
}
