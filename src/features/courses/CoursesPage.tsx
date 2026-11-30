import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  BookOpen,
  FileText,
  FolderOpen,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Trash2,
  Upload,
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
import { createCourseForUser, importDocumentToCourse, removeCourse, saveCourse } from '../../services/learning/courseService';
import type { Course, CourseColor } from '../../types/learning';
import { useAuth } from '../auth/authContext';
import { ImportDocumentsModal } from './ImportDocumentsModal';

const COLOR_OPTIONS: { id: CourseColor; label: string; badge: string }[] = [
  { id: 'indigo', label: 'Indigo', badge: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300' },
  { id: 'violet', label: 'Violet', badge: 'bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-300' },
  { id: 'teal', label: 'Teal', badge: 'bg-teal-50 text-teal-600 dark:bg-teal-950/70 dark:text-teal-300' },
  { id: 'emerald', label: 'Emerald', badge: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-300' },
  { id: 'amber', label: 'Amber', badge: 'bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-300' },
  { id: 'rose', label: 'Rose', badge: 'bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-300' },
];

const colorBadgeMap = Object.fromEntries(COLOR_OPTIONS.map((c) => [c.id, c.badge])) as Record<CourseColor, string>;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

type SortKey = 'recent' | 'title' | 'progress' | 'docs';

export default function CoursesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { courses, loading } = useCourses();
  const { documents } = useDocuments();

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SortKey>('recent');

  // Create / Edit Course Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<CourseColor>('indigo');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [importProgress, setImportProgress] = useState<{ label: string; pct: number } | null>(null);
  const [formError, setFormError] = useState('');

  // Import into existing course & delete confirmation
  const [importTarget, setImportTarget] = useState<Course | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Course | null>(null);

  const docCountByCourse = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of documents) map.set(d.courseId, (map.get(d.courseId) ?? 0) + 1);
    return map;
  }, [documents]);

  const subjects = useMemo(
    () => [...new Set(courses.map((c) => (c.subject ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [courses],
  );

  const visibleCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses
      .filter((c) => subjectFilter === 'all' || (c.subject ?? '').trim() === subjectFilter)
      .filter(
        (c) =>
          !q ||
          c.title.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          (c.subject ?? '').toLowerCase().includes(q),
      )
      .sort((a, b) => {
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        if (sortBy === 'progress') return b.progress - a.progress;
        if (sortBy === 'docs') return (docCountByCourse.get(b.id) ?? 0) - (docCountByCourse.get(a.id) ?? 0);
        return (b.lastOpenedAt || b.updatedAt) - (a.lastOpenedAt || a.updatedAt);
      });
  }, [courses, search, subjectFilter, sortBy, docCountByCourse]);

  const openCreateModal = () => {
    setEditingCourse(null);
    setTitle('');
    setSubject('');
    setDescription('');
    setColor('indigo');
    setPendingFiles([]);
    setFormError('');
    setImportProgress(null);
    setFormOpen(true);
  };

  const openEditModal = (course: Course) => {
    setEditingCourse(course);
    setTitle(course.title);
    setSubject(course.subject ?? '');
    setDescription(course.description);
    setColor(course.color);
    setPendingFiles([]);
    setFormError('');
    setImportProgress(null);
    setFormOpen(true);
  };

  const handleSaveCourse = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError('');
    setSaving(true);
    try {
      if (editingCourse) {
        await saveCourse(editingCourse.id, { title, subject, description, color });
        toast.success('Course updated', `"${title.trim()}" has been saved.`);
      } else {
        const created = await createCourseForUser(user.uid, { title, subject, description, color });
        let importedCount = 0;
        for (let i = 0; i < pendingFiles.length; i++) {
          const f = pendingFiles[i];
          setImportProgress({ label: `Importing ${f.name} (${i + 1}/${pendingFiles.length})…`, pct: 10 });
          await importDocumentToCourse(user.uid, created.id, f, (pct, stage) => {
            setImportProgress({ label: `${f.name}: ${stage}`, pct });
          });
          importedCount++;
        }
        toast.success(
          'Course created',
          importedCount > 0 ? `Imported ${importedCount} ${importedCount === 1 ? 'document' : 'documents'}.` : 'Ready for your study materials.',
        );
      }
      setFormOpen(false);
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">My Courses</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Organize academic subjects, upload PDFs and notes, and track mastery across your curriculum.
          </p>
        </div>
        <Button variant="primary" icon={<Plus size={15} />} onClick={openCreateModal}>
          New course
        </Button>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search courses by name or subject…"
          className="min-w-56 flex-1 sm:max-w-xs"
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

        <Select aria-label="Sort courses" value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)} className="w-auto">
          <option value="recent">Sort: Recent activity</option>
          <option value="title">Sort: Name (A–Z)</option>
          <option value="progress">Sort: Progress</option>
          <option value="docs">Sort: Documents</option>
        </Select>

        <div className="ml-auto inline-flex rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5">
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

      {/* Empty or List */}
      {visibleCourses.length === 0 ? (
        courses.length === 0 ? (
          <EmptyState
            icon={<BookOpen size={22} />}
            title="Create your first course"
            description="Group your lecture PDFs, Markdown summaries, and study sessions by course. Everything saves offline-first."
            action={
              <Button variant="primary" icon={<Plus size={15} />} onClick={openCreateModal}>
                Create &amp; import course
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<BookOpen size={22} />}
            title="No courses match your search"
            description="Adjust your search query or subject filter."
            action={
              <Button
                onClick={() => {
                  setSearch('');
                  setSubjectFilter('all');
                }}
              >
                Reset filters
              </Button>
            }
          />
        )
      ) : viewMode === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibleCourses.map((course) => {
            const docCount = docCountByCourse.get(course.id) ?? 0;
            return (
              <Card key={course.id} interactive padding="md" className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${colorBadgeMap[course.color]}`}>
                      <BookOpen size={18} aria-hidden="true" />
                    </span>
                    <div className="flex items-center gap-1">
                      <IconButton size="sm" label={`Import documents into ${course.title}`} icon={<Upload size={14} />} onClick={() => setImportTarget(course)} />
                      <IconButton size="sm" label={`Edit ${course.title}`} icon={<Pencil size={14} />} onClick={() => openEditModal(course)} />
                      <IconButton size="sm" variant="danger" label={`Delete ${course.title}`} icon={<Trash2 size={14} />} onClick={() => setDeleteTarget(course)} />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">{course.title}</h2>
                    {course.subject && <Badge tone="neutral">{course.subject}</Badge>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {course.description || 'No description added yet.'}
                  </p>
                </div>

                <div className="space-y-3">
                  <ProgressBar
                    value={course.progress}
                    label={`${docCount} ${docCount === 1 ? 'document' : 'documents'} · Updated ${dateFormat.format(course.lastOpenedAt || course.updatedAt)}`}
                    showValue
                    size="sm"
                  />
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                    <Button size="xs" variant="secondary" icon={<Upload size={13} />} onClick={() => setImportTarget(course)}>
                      Import files
                    </Button>
                    <Button
                      size="xs"
                      variant="primary"
                      icon={<FolderOpen size={13} />}
                      onClick={() => navigate(`/documents?course=${encodeURIComponent(course.id)}`)}
                    >
                      Open documents
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleCourses.map((course) => {
            const docCount = docCountByCourse.get(course.id) ?? 0;
            return (
              <Card key={course.id} interactive padding="sm" className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${colorBadgeMap[course.color]}`}>
                    <BookOpen size={18} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{course.title}</h2>
                      {course.subject && <Badge tone="neutral">{course.subject}</Badge>}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <FileText size={11} /> {docCount} {docCount === 1 ? 'document' : 'documents'}
                      </span>
                      {' · '}Progress {course.progress}%{' · '}Active {dateFormat.format(course.lastOpenedAt || course.updatedAt)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button size="xs" variant="secondary" icon={<Upload size={13} />} onClick={() => setImportTarget(course)}>
                    Import
                  </Button>
                  <Button
                    size="xs"
                    variant="primary"
                    icon={<FolderOpen size={13} />}
                    onClick={() => navigate(`/documents?course=${encodeURIComponent(course.id)}`)}
                  >
                    Documents
                  </Button>
                  <IconButton size="sm" label={`Edit ${course.title}`} icon={<Pencil size={14} />} onClick={() => openEditModal(course)} />
                  <IconButton size="sm" variant="danger" label={`Delete ${course.title}`} icon={<Trash2 size={14} />} onClick={() => setDeleteTarget(course)} />
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Course Modal */}
      <Modal
        open={formOpen}
        title={editingCourse ? 'Edit course' : 'Create a new course'}
        description={editingCourse ? 'Update your course details.' : 'Create a course workspace and optionally import lecture files right away.'}
        size="lg"
        onClose={() => !saving && setFormOpen(false)}
        footer={
          <>
            <Button variant="secondary" disabled={saving} onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="course-form" variant="primary" loading={saving}>
              {editingCourse ? 'Save changes' : 'Create course'}
            </Button>
          </>
        }
      >
        <form id="course-form" onSubmit={(e) => void handleSaveCourse(e)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Course title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Machine Learning CS-401"
            />
            <Input
              label="Subject / Code (optional)"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Computer Science"
            />
          </div>

          <Textarea
            label="Description (optional)"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Syllabus overview, professor, or exam goals…"
          />

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Color identity</span>
            <div className="flex flex-wrap gap-2">
              {COLOR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setColor(opt.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                    color === opt.id
                      ? 'border-indigo-500 ring-2 ring-indigo-500/20 ' + opt.badge
                      : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-slate-600 dark:text-slate-300'
                  }`}
                >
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
                title="Attach PDF, TXT, or Markdown lectures"
                subtitle="Files are extracted locally and organized inside this course"
                onFilesSelected={(files) => setPendingFiles((prev) => [...prev, ...files])}
              />
              {pendingFiles.length > 0 && (
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {pendingFiles.map((f, idx) => (
                    <li key={`${f.name}-${idx}`} className="flex items-center justify-between rounded-lg bg-[var(--bg-subtle)] px-3 py-1.5">
                      <span className="truncate">{f.name}</span>
                      <button
                        type="button"
                        onClick={() => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="ml-2 text-slate-400 hover:text-red-600"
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
            <ProgressBar value={importProgress.pct} label={importProgress.label} showValue size="sm" />
          )}

          {formError && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}
        </form>
      </Modal>

      {importTarget && (
        <ImportDocumentsModal
          open={true}
          courseId={importTarget.id}
          courseTitle={importTarget.title}
          onClose={() => setImportTarget(null)}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this course?"
        description={`"${deleteTarget?.title ?? ''}" and all its imported documents will be removed.`}
        confirmLabel="Delete course"
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await removeCourse(deleteTarget.id);
            toast.info('Course removed', `"${deleteTarget.title}" has been deleted.`);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
