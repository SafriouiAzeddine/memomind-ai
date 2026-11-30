import { useMemo, useState } from 'react';
import { FileText, FolderOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { FileUploadArea } from '../../components/ui/FileUploadArea';
import { IconButton } from '../../components/ui/IconButton';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { SearchInput } from '../../components/ui/SearchInput';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toastContext';
import { useCourses, useDocuments } from '../../hooks/useCourses';
import { createCourse } from '../../services/database/courseRepository';
import { deleteDocument, updateDocument } from '../../services/database/documentRepository';
import type { ExtractionProgress } from '../../services/learning/documentExtractor';
import { importDocumentToCourse } from '../../services/learning/documentService';
import type { CourseDocument, DocumentFormat } from '../../types/learning';
import { useAuth } from '../auth/authContext';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export default function DocumentsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { courses } = useCourses();
  const { documents, loading } = useDocuments();

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const [query, setQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [formatFilter, setFormatFilter] = useState<'all' | DocumentFormat>('all');

  const [targetCourseId, setTargetCourseId] = useState('');
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [showUpload, setShowUpload] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ fileName: string; detail: ExtractionProgress } | null>(null);
  const [uploadError, setUploadError] = useState('');

  const [renameDoc, setRenameDoc] = useState<CourseDocument | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CourseDocument | null>(null);

  const activeCourseId = targetCourseId || courses[0]?.id || '';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents
      .filter((d) => courseFilter === 'all' || d.courseId === courseFilter)
      .filter((d) => formatFilter === 'all' || d.format === formatFilter)
      .filter((d) => {
        if (!q) return true;
        return (
          d.title.toLowerCase().includes(q) ||
          d.fileName.toLowerCase().includes(q) ||
          (courseMap.get(d.courseId)?.title ?? '').toLowerCase().includes(q)
        );
      });
  }, [documents, courseFilter, formatFilter, query, courseMap]);

  const handleImportFiles = async (files: File[]) => {
    if (!user) return;
    setUploadError('');
    setImporting(true);
    try {
      let resolvedCourseId = activeCourseId;
      if (!resolvedCourseId) {
        const title = newCourseTitle.trim() || 'General Studies';
        const created = await createCourse(user.uid, { title });
        resolvedCourseId = created.id;
        setTargetCourseId(created.id);
        setNewCourseTitle('');
      }

      for (const file of files) {
        const res = await importDocumentToCourse(user.uid, resolvedCourseId, file, (detail) =>
          setProgress({ fileName: file.name, detail }),
        );
        if (res.warning) toast.warning(file.name, res.warning);
        else toast.success('Document imported', `${res.document.title} (${res.document.pageCount} pages)`);
      }
      setShowUpload(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import document.';
      setUploadError(msg);
    } finally {
      setImporting(false);
      setProgress(null);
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">Documents</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {documents.length} imported {documents.length === 1 ? 'document' : 'documents'} across {courses.length}{' '}
            {courses.length === 1 ? 'course' : 'courses'}.
          </p>
        </div>
        <Button variant="primary" icon={<Plus size={15} />} onClick={() => setShowUpload((v) => !v)}>
          {showUpload ? 'Close importer' : 'Import document'}
        </Button>
      </div>

      {showUpload && (
        <Card className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {courses.length > 0 ? (
              <Select
                label="Destination course"
                value={activeCourseId}
                onChange={(e) => setTargetCourseId(e.target.value)}
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                label="New course name"
                placeholder="e.g. Microeconomics 101"
                value={newCourseTitle}
                onChange={(e) => setNewCourseTitle(e.target.value)}
              />
            )}
          </div>

          <FileUploadArea
            multiple
            disabled={importing}
            title="Drop PDF, TXT, or Markdown files to import"
            onFilesSelected={(files) => void handleImportFiles(files)}
          />

          {progress && (
            <ProgressBar
              value={progress.detail.percent}
              label={`Extracting ${progress.fileName} (page ${progress.detail.page}/${progress.detail.totalPages})`}
              showValue
            />
          )}

          {uploadError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
              {uploadError}
            </p>
          )}
        </Card>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search documents…"
          aria-label="Search documents"
          className="w-full sm:w-64"
        />
        <Select aria-label="Filter by course" value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)} className="w-auto">
          <option value="all">All courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filter by format"
          value={formatFilter}
          onChange={(e) => setFormatFilter(e.target.value as 'all' | DocumentFormat)}
          className="w-auto"
        >
          <option value="all">All formats</option>
          <option value="pdf">PDF</option>
          <option value="md">Markdown</option>
          <option value="txt">Plain text</option>
        </Select>
      </div>

      {/* Document Grid */}
      {filtered.length === 0 ? (
        documents.length === 0 ? (
          <EmptyState
            icon={<FolderOpen size={24} />}
            title="No course documents imported yet"
            description="Import PDF lectures, Markdown notes, or TXT handouts to preview pages, extract sections, and study with AI."
            action={
              <Button variant="primary" icon={<Plus size={15} />} onClick={() => setShowUpload(true)}>
                Import your first document
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<FileText size={22} />}
            title="No documents match these filters"
            description="Adjust your search query or course/format filter."
            action={
              <Button
                onClick={() => {
                  setQuery('');
                  setCourseFilter('all');
                  setFormatFilter('all');
                }}
              >
                Reset filters
              </Button>
            }
          />
        )
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((doc) => {
            const course = courseMap.get(doc.courseId);
            return (
              <Card key={doc.id} interactive padding="sm" className="flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={doc.format === 'pdf' ? 'error' : doc.format === 'md' ? 'violet' : 'neutral'}>
                        {doc.format.toUpperCase()}
                      </Badge>
                      {course && <Badge tone="primary">{course.title}</Badge>}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <IconButton
                        size="sm"
                        label={`Rename ${doc.title}`}
                        icon={<Pencil size={14} />}
                        onClick={() => {
                          setRenameDoc(doc);
                          setRenameTitle(doc.title);
                        }}
                      />
                      <IconButton
                        size="sm"
                        variant="danger"
                        label={`Delete ${doc.title}`}
                        icon={<Trash2 size={14} />}
                        onClick={() => setDeleteTarget(doc)}
                      />
                    </div>
                  </div>

                  <h2 className="mt-2.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <button
                      type="button"
                      onClick={() => navigate(`/documents/${doc.id}`)}
                      className="text-left hover:text-indigo-600 dark:hover:text-indigo-400"
                    >
                      {doc.title}
                    </button>
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'} · {doc.charCount.toLocaleString()} chars
                    {doc.chapters.length > 0 ? ` · ${doc.chapters.length} sections` : ''}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-xs text-slate-500 dark:text-slate-400">
                  <span>{dateFormat.format(doc.updatedAt)}</span>
                  <Button size="xs" variant="outline" onClick={() => navigate(`/documents/${doc.id}`)}>
                    Open workspace
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={renameDoc !== null}
        title="Rename document"
        onClose={() => setRenameDoc(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRenameDoc(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (!renameDoc || !renameTitle.trim()) return;
                await updateDocument(renameDoc.id, { title: renameTitle });
                toast.success('Document renamed');
                setRenameDoc(null);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <Input label="Document title" value={renameTitle} onChange={(e) => setRenameTitle(e.target.value)} autoFocus />
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this document?"
        description={`“${deleteTarget?.title ?? ''}” will be removed from this device.`}
        confirmLabel="Delete document"
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteDocument(deleteTarget.id);
          toast.info('Document deleted', deleteTarget.title);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
