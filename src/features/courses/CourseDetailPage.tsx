import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Layers,
  Pencil,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { FileUploadArea } from '../../components/ui/FileUploadArea';
import { IconButton } from '../../components/ui/IconButton';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toastContext';
import { useCourses, useDocuments } from '../../hooks/useCourses';
import { touchCourseOpened, updateCourse } from '../../services/database/courseRepository';
import { deleteDocument, updateDocument } from '../../services/database/documentRepository';
import type { ExtractionProgress } from '../../services/learning/documentExtractor';
import { importDocumentToCourse } from '../../services/learning/documentService';
import type { CourseDocument } from '../../types/learning';
import { useAuth } from '../auth/authContext';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function CourseDetailPage() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const { courses, loading: coursesLoading } = useCourses();
  const { documents, loading: docsLoading } = useDocuments(courseId);

  const course = courses.find((c) => c.id === courseId);

  const [importing, setImporting] = useState(false);
  const [progressInfo, setProgressInfo] = useState<{ fileName: string; detail: ExtractionProgress } | null>(null);
  const [importError, setImportError] = useState('');

  const [renameDoc, setRenameDoc] = useState<CourseDocument | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CourseDocument | null>(null);

  useEffect(() => {
    if (courseId && course) {
      void touchCourseOpened(courseId);
    }
  }, [courseId, course]);

  const handleFiles = async (files: File[]) => {
    if (!user || !courseId) return;
    setImportError('');
    setImporting(true);
    try {
      for (const file of files) {
        const res = await importDocumentToCourse(user.uid, courseId, file, (detail) =>
          setProgressInfo({ fileName: file.name, detail }),
        );
        if (res.warning) {
          toast.warning(file.name, res.warning);
        } else {
          toast.success('Document imported', `${res.document.title} (${res.document.pageCount} pages)`);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import document.';
      setImportError(msg);
      toast.error('Import failed', msg);
    } finally {
      setImporting(false);
      setProgressInfo(null);
    }
  };

  if (coursesLoading || docsLoading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (!course) {
    return (
      <EmptyState
        icon={<BookOpen size={22} />}
        title="Course not found"
        description="This course may have been deleted or moved."
        action={
          <Button variant="primary" onClick={() => navigate('/courses')}>
            Back to My Courses
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/courses" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100">
          <ArrowLeft size={15} />
          My Courses
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={<FileSpreadsheet size={14} />} onClick={() => navigate('/summaries')}>
            Summaries
          </Button>
          <Button size="sm" icon={<HelpCircle size={14} />} onClick={() => navigate('/quizzes')}>
            Quizzes
          </Button>
          <Button size="sm" icon={<Layers size={14} />} onClick={() => navigate('/flashcards')}>
            Flashcards
          </Button>
          <Button size="sm" variant="primary" icon={<Sparkles size={14} />} onClick={() => navigate('/ai')}>
            Ask AI
          </Button>
        </div>
      </div>

      {/* Course Overview Header */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{course.title}</h1>
              {course.subject && <Badge tone="primary">{course.subject}</Badge>}
            </div>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {course.description || 'Import lecture slides, PDFs, or Markdown notes below.'}
            </p>
          </div>
          <div className="w-full sm:w-56">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
              <span>Course Progress</span>
              <span className="tabular-nums">{course.progress}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              aria-label="Course completion progress"
              value={course.progress}
              onChange={(e) => void updateCourse(course.id, { progress: Number(e.target.value) })}
              className="mt-1.5 w-full accent-indigo-600"
            />
          </div>
        </div>
      </Card>

      {/* Drag & Drop Upload */}
      <Card className="space-y-3">
        <FileUploadArea
          multiple
          disabled={importing}
          title="Import PDF, TXT, or Markdown course materials"
          subtitle="Drag and drop files here or click to browse — extracted locally with page numbers preserved"
          onFilesSelected={(files) => void handleFiles(files)}
        />
        {progressInfo && (
          <ProgressBar
            value={progressInfo.detail.percent}
            label={`Extracting ${progressInfo.fileName} — page ${progressInfo.detail.page} of ${progressInfo.detail.totalPages}`}
            showValue
          />
        )}
        {importError && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
            {importError}
          </p>
        )}
      </Card>

      {/* Course Documents */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Course Documents ({documents.length})
          </h2>
        </div>

        {documents.length === 0 ? (
          <EmptyState
            icon={<FileText size={22} />}
            title="No documents imported yet"
            description="Drop a PDF, TXT, or Markdown file above to extract text, detect chapters, and preview pages."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {documents.map((doc) => (
              <Card key={doc.id} interactive padding="sm" className="flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone={doc.format === 'pdf' ? 'error' : doc.format === 'md' ? 'violet' : 'neutral'}>
                        {doc.format.toUpperCase()}
                      </Badge>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'} · {Math.max(1, Math.round(doc.fileSize / 1024))} KB
                      </span>
                    </div>
                    <h3 className="mt-2 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <button
                        type="button"
                        onClick={() => navigate(`/documents/${doc.id}`)}
                        className="text-left hover:text-indigo-600 dark:hover:text-indigo-400"
                      >
                        {doc.title}
                      </button>
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {doc.charCount.toLocaleString()} chars
                      {doc.chapters.length > 0 ? ` · ${doc.chapters.length} detected sections` : ''}
                    </p>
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

                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-xs text-slate-500 dark:text-slate-400">
                  <span>{dateFormat.format(doc.updatedAt)}</span>
                  <Button size="xs" variant="outline" onClick={() => navigate(`/documents/${doc.id}`)}>
                    Open workspace
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Rename Document Modal */}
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
        description={`“${deleteTarget?.title ?? ''}” and its extracted index will be permanently removed from this device.`}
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
