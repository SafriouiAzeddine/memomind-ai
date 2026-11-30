import { useState } from 'react';
import { CheckCircle2, AlertCircle, FileText, Loader2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { FileUploadArea } from '../../components/ui/FileUploadArea';
import { Modal } from '../../components/ui/Modal';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { useToast } from '../../components/ui/toastContext';
import { useAuth } from '../auth/authContext';
import { importDocumentToCourse } from '../../services/learning/courseService';

interface UploadItem {
  id: string;
  fileName: string;
  progress: number;
  stage: string;
  status: 'processing' | 'done' | 'error';
  error?: string;
}

interface ImportDocumentsModalProps {
  open: boolean;
  courseId: string;
  courseTitle: string;
  onClose: () => void;
}

export function ImportDocumentsModal({ open, courseId, courseTitle, onClose }: ImportDocumentsModalProps) {
  const { user } = useAuth();
  const toast = useToast();
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [busy, setBusy] = useState(false);

  const handleFiles = async (files: File[]) => {
    if (!user || files.length === 0) return;
    setBusy(true);

    const newItems: UploadItem[] = files.map((f) => ({
      id: crypto.randomUUID(),
      fileName: f.name,
      progress: 0,
      stage: 'Queued…',
      status: 'processing',
    }));
    setUploads((prev) => [...newItems, ...prev]);

    let successCount = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const itemId = newItems[i].id;
      try {
        await importDocumentToCourse(user.uid, courseId, file, (pct, stage) => {
          setUploads((prev) =>
            prev.map((u) => (u.id === itemId ? { ...u, progress: pct, stage } : u)),
          );
        });
        setUploads((prev) =>
          prev.map((u) => (u.id === itemId ? { ...u, progress: 100, stage: 'Imported', status: 'done' } : u)),
        );
        successCount++;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to import file.';
        setUploads((prev) =>
          prev.map((u) => (u.id === itemId ? { ...u, status: 'error', stage: 'Error', error: message } : u)),
        );
      }
    }

    setBusy(false);
    if (successCount > 0) {
      toast.success(
        `Imported ${successCount} ${successCount === 1 ? 'document' : 'documents'}`,
        `Added to ${courseTitle}.`,
      );
    }
  };

  const handleClose = () => {
    if (busy) return;
    setUploads([]);
    onClose();
  };

  return (
    <Modal
      open={open}
      title={`Import materials into "${courseTitle}"`}
      description="Upload PDF lectures, TXT notes, or Markdown files. Pages and sections are extracted locally."
      size="lg"
      onClose={handleClose}
      footer={
        <Button variant="primary" disabled={busy} onClick={handleClose}>
          {busy ? 'Processing…' : 'Done'}
        </Button>
      }
    >
      <div className="space-y-4">
        <FileUploadArea
          multiple
          disabled={busy}
          title="Drop PDF, TXT, or Markdown files here"
          subtitle="or click to select multiple course files (up to 50 MB each)"
          onFilesSelected={(files) => void handleFiles(files)}
        />

        {uploads.length > 0 && (
          <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
            {uploads.map((u) => (
              <div
                key={u.id}
                className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] p-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                    {u.status === 'processing' && <Loader2 size={14} className="shrink-0 animate-spin text-indigo-600" />}
                    {u.status === 'done' && <CheckCircle2 size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" />}
                    {u.status === 'error' && <AlertCircle size={14} className="shrink-0 text-red-600 dark:text-red-400" />}
                    <FileText size={13} className="shrink-0 text-slate-400" />
                    <span className="truncate">{u.fileName}</span>
                  </span>
                  <span className="shrink-0 text-slate-500 dark:text-slate-400">{u.stage}</span>
                </div>
                {u.status === 'processing' && (
                  <div className="mt-2">
                    <ProgressBar value={u.progress} size="sm" />
                  </div>
                )}
                {u.error && <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{u.error}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
