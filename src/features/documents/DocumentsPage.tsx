import { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  FilePlus2,
  FileText,
  FolderOpen,
  ListTree,
  Loader2,
  Pencil,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { IconButton } from '../../components/ui/IconButton';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { SearchInput } from '../../components/ui/SearchInput';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { SourceBadge } from '../../components/ui/SourceBadge';
import { Tabs } from '../../components/ui/Tabs';
import { useToast } from '../../components/ui/toastContext';
import { useCourses, useDocuments } from '../../hooks/useCourses';
import { extractKeyPoints, rewriteNote, summarizeNote } from '../../services/ai/aiService';
import type { RecordedSource } from '../../services/ai/aiTypes';
import {
  removeCourseDocument,
  renameCourseDocument,
  touchDocumentOpened,
} from '../../services/learning/courseService';
import type { CourseDocument } from '../../types/learning';
import { useAuth } from '../auth/authContext';
import { ImportDocumentsModal } from '../courses/ImportDocumentsModal';
import { createNoteForUser } from '../notes/noteService';
import { PdfPageCanvas } from './PdfPageCanvas';

type ReaderView = 'split' | 'preview' | 'text';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const initialCourse = params.get('course') ?? 'all';

  const { courses, loading: coursesLoading } = useCourses();
  const { documents, loading: docsLoading } = useDocuments();

  const [courseFilter, setCourseFilter] = useState(initialCourse);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(params.get('doc'));
  const [pageNumber, setPageNumber] = useState(1);
  const [readerView, setReaderView] = useState<ReaderView>('split');
  const [inDocQuery, setInDocQuery] = useState('');

  // Modals
  const [importOpen, setImportOpen] = useState(false);
  const [importCourseId, setImportCourseId] = useState('');
  const [renameTarget, setRenameTarget] = useState<CourseDocument | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CourseDocument | null>(null);

  // Selection & inline AI actions
  const [selectedPassage, setSelectedPassage] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState<{ title: string; text: string; source: RecordedSource } | null>(null);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents
      .filter((d) => courseFilter === 'all' || d.courseId === courseFilter)
      .filter(
        (d) =>
          !q ||
          d.title.toLowerCase().includes(q) ||
          d.fileName.toLowerCase().includes(q) ||
          d.extractedText.toLowerCase().includes(q),
      );
  }, [documents, courseFilter, search]);

  const activeDoc = useMemo(
    () => filteredDocs.find((d) => d.id === selectedId) ?? filteredDocs[0] ?? null,
    [filteredDocs, selectedId],
  );

  // Keep page within bounds of activeDoc
  const safePage = activeDoc ? Math.max(1, Math.min(activeDoc.pageCount || 1, pageNumber)) : 1;

  const activePages = useMemo(() => {
    if (!activeDoc) return [];
    if (activeDoc.pages && activeDoc.pages.length > 0) return activeDoc.pages;
    return [{ pageNumber: 1, text: activeDoc.extractedText }];
  }, [activeDoc]);

  const currentPageText = useMemo(() => {
    const found = activePages.find((p) => p.pageNumber === safePage);
    return found?.text ?? activeDoc?.extractedText ?? '';
  }, [activePages, safePage, activeDoc]);

  const pageSearchHits = useMemo(() => {
    const q = inDocQuery.trim().toLowerCase();
    if (!q || !activeDoc) return [];
    return activePages.filter((p) => p.text.toLowerCase().includes(q)).map((p) => p.pageNumber);
  }, [inDocQuery, activeDoc, activePages]);

  const selectDocument = (doc: CourseDocument) => {
    setSelectedId(doc.id);
    setPageNumber(1);
    setSelectedPassage('');
    setAiResult(null);
    setAiError('');
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('doc', doc.id);
      return next;
    }, { replace: true });
    void touchDocumentOpened(doc.id);
  };

  const openImportModal = () => {
    const target = courseFilter !== 'all' ? courseFilter : courses[0]?.id ?? '';
    if (!target) {
      toast.info('Create a course first', 'Head to My Courses to create a course workspace before importing documents.');
      navigate('/courses');
      return;
    }
    setImportCourseId(target);
    setImportOpen(true);
  };

  const captureTextSelection = () => {
    const text = window.getSelection()?.toString().trim() ?? '';
    if (text.length >= 12) {
      setSelectedPassage(text.slice(0, 6000));
    }
  };

  const runPassageAI = async (mode: 'summary' | 'explain' | 'keyPoints') => {
    if (!activeDoc) return;
    const text = selectedPassage || currentPageText;
    if (!text.trim()) {
      setAiError('No readable text on this page to analyze.');
      return;
    }
    setAiBusy(true);
    setAiError('');
    setAiResult(null);
    try {
      if (mode === 'summary') {
        const res = await summarizeNote({ text });
        setAiResult({
          title: selectedPassage ? 'Selection Summary' : `Page ${safePage} Summary`,
          text: res.summary,
          source: res.source,
        });
      } else if (mode === 'explain') {
        const res = await rewriteNote({
          text,
          style: 'clear, simple academic explanation with examples for a student',
        });
        setAiResult({
          title: selectedPassage ? 'Concept Explanation' : `Page ${safePage} Explanation`,
          text: res.text,
          source: res.source,
        });
      } else {
        const res = await extractKeyPoints({ text });
        setAiResult({
          title: selectedPassage ? 'Selection Key Points' : `Page ${safePage} Key Points`,
          text: res.points.map((p) => `• ${p}`).join('\n'),
          source: res.source,
        });
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setAiBusy(false);
    }
  };

  const savePassageAsNote = async () => {
    if (!user || !activeDoc) return;
    const contentToSave = aiResult ? aiResult.text : selectedPassage || currentPageText;
    if (!contentToSave.trim()) return;
    const courseTitle = courseMap.get(activeDoc.courseId)?.title ?? 'Course';
    const created = await createNoteForUser(user.uid, {
      title: `${activeDoc.title} (p.${safePage})`,
      content: contentToSave,
      folder: courseTitle,
      category: 'Course Excerpt',
      tags: ['document', activeDoc.format],
      isFavorite: false,
    });
    toast.success('Saved to Notes', `Created "${created.title}".`);
  };

  if (coursesLoading || docsLoading) {
    return (
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <CardSkeleton />
        </div>
        <div className="lg:col-span-8">
          <CardSkeleton />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">Documents Workspace</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Preview PDFs, navigate pages and chapters, and interact with extracted course content.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {courses.length === 0 && (
            <Button variant="secondary" icon={<BookOpen size={15} />} onClick={() => navigate('/courses')}>
              Create course
            </Button>
          )}
          <Button variant="primary" icon={<Upload size={15} />} onClick={openImportModal}>
            Import document
          </Button>
        </div>
      </div>

      {documents.length === 0 ? (
        <EmptyState
          icon={<FolderOpen size={22} />}
          title="No documents imported yet"
          description="Import PDF lectures, TXT files, or Markdown notes into a course to preview pages and unlock AI study tools."
          action={
            <Button variant="primary" icon={<Upload size={15} />} onClick={openImportModal}>
              {courses.length === 0 ? 'Create a course & import' : 'Import PDF / TXT / Markdown'}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Library Column */}
          <aside className="space-y-3 lg:col-span-4 xl:col-span-3">
            <Card padding="sm" className="space-y-2.5">
              <Select
                aria-label="Filter by course"
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
              >
                <option value="all">All courses ({documents.length})</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </Select>
              <SearchInput value={search} onChange={setSearch} placeholder="Filter documents…" />
            </Card>

            <div className="max-h-[540px] space-y-2 overflow-y-auto pr-0.5">
              {filteredDocs.length === 0 ? (
                <Card padding="sm" className="text-center text-xs text-slate-500 dark:text-slate-400">
                  No matching documents.
                </Card>
              ) : (
                filteredDocs.map((doc) => {
                  const selected = activeDoc?.id === doc.id;
                  const courseName = courseMap.get(doc.courseId)?.title ?? 'Course';
                  return (
                    <div
                      key={doc.id}
                      onClick={() => selectDocument(doc)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && selectDocument(doc)}
                      className={`cursor-pointer rounded-xl border p-3 transition-all ${
                        selected
                          ? 'border-indigo-500 bg-indigo-50/60 shadow-xs dark:border-indigo-400 dark:bg-indigo-950/40'
                          : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{doc.title}</p>
                          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{courseName}</p>
                        </div>
                        <Badge tone={doc.format === 'pdf' ? 'violet' : doc.format === 'md' ? 'teal' : 'neutral'}>
                          {doc.format.toUpperCase()}
                        </Badge>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>
                          {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'} · {formatBytes(doc.fileSize)}
                        </span>
                        <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                          <IconButton
                            size="sm"
                            label={`Rename ${doc.title}`}
                            icon={<Pencil size={12} />}
                            onClick={() => {
                              setRenameTarget(doc);
                              setRenameTitle(doc.title);
                            }}
                          />
                          <IconButton
                            size="sm"
                            variant="danger"
                            label={`Delete ${doc.title}`}
                            icon={<Trash2 size={12} />}
                            onClick={() => setDeleteTarget(doc)}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Main Document Workspace */}
          <section className="space-y-4 lg:col-span-8 xl:col-span-9">
            {activeDoc && (
              <>
                <Card padding="sm" className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-lg font-bold text-slate-900 dark:text-slate-100">{activeDoc.title}</h2>
                        <Badge tone="primary">{courseMap.get(activeDoc.courseId)?.title ?? 'Course'}</Badge>
                        <Badge tone="neutral">{activeDoc.format.toUpperCase()}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {activeDoc.fileName} · {activeDoc.pageCount} {activeDoc.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                        {activeDoc.charCount.toLocaleString()} characters · {formatBytes(activeDoc.fileSize)}
                      </p>
                    </div>

                    {activeDoc.format === 'pdf' && (
                      <Tabs
                        value={readerView}
                        onChange={setReaderView}
                        options={[
                          { id: 'split', label: 'Split View' },
                          { id: 'preview', label: 'PDF' },
                          { id: 'text', label: 'Text' },
                        ]}
                      />
                    )}
                  </div>

                  {/* Page Navigation & Chapter Jump */}
                  <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                    <div className="flex items-center gap-1">
                      <Button
                        size="xs"
                        variant="secondary"
                        disabled={safePage <= 1}
                        onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                        icon={<ChevronLeft size={14} />}
                      >
                        Prev
                      </Button>
                      <span className="px-2 text-xs font-medium tabular-nums text-slate-700 dark:text-slate-200">
                        Page {safePage} / {activeDoc.pageCount || 1}
                      </span>
                      <Button
                        size="xs"
                        variant="secondary"
                        disabled={safePage >= (activeDoc.pageCount || 1)}
                        onClick={() => setPageNumber((p) => Math.min(activeDoc.pageCount || 1, p + 1))}
                        iconRight={<ChevronRight size={14} />}
                      >
                        Next
                      </Button>
                    </div>

                    {activeDoc.chapters.length > 0 && (
                      <Select
                        aria-label="Jump to section"
                        value=""
                        onChange={(e) => {
                          const p = Number(e.target.value);
                          if (!Number.isNaN(p) && p >= 1) setPageNumber(p);
                        }}
                        className="h-8 w-auto max-w-60 text-xs"
                      >
                        <option value="">Jump to section ({activeDoc.chapters.length})…</option>
                        {activeDoc.chapters.map((ch, idx) => (
                          <option key={`${ch.title}-${idx}`} value={ch.pageStart}>
                            p.{ch.pageStart} — {ch.title}
                          </option>
                        ))}
                      </Select>
                    )}

                    <SearchInput
                      value={inDocQuery}
                      onChange={setInDocQuery}
                      placeholder="Find in document…"
                      className="ml-auto w-48 sm:w-56"
                    />
                  </div>

                  {inDocQuery.trim() && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>Matches on pages:</span>
                      {pageSearchHits.length === 0 ? (
                        <span>none</span>
                      ) : (
                        pageSearchHits.slice(0, 10).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setPageNumber(p)}
                            className={`rounded px-2 py-0.5 font-medium ${
                              p === safePage
                                ? 'bg-indigo-600 text-white'
                                : 'bg-[var(--bg-subtle)] text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            p.{p}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </Card>

                {/* Preview & Text Grid */}
                <div className={`grid gap-4 ${activeDoc.format === 'pdf' && readerView === 'split' ? 'xl:grid-cols-2' : 'grid-cols-1'}`}>
                  {activeDoc.format === 'pdf' && readerView !== 'text' && (
                    <PdfPageCanvas
                      documentId={activeDoc.id}
                      pageNumber={safePage}
                      pageCount={activeDoc.pageCount || 1}
                    />
                  )}

                  {(activeDoc.format !== 'pdf' || readerView !== 'preview') && (
                    <Card padding="md" className="flex flex-col">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                          <FileText size={14} className="text-indigo-600 dark:text-indigo-400" />
                          Extracted Text · Page {safePage}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button size="xs" variant="secondary" disabled={aiBusy} icon={<Sparkles size={12} />} onClick={() => void runPassageAI('summary')}>
                            {selectedPassage ? 'Summarize selection' : 'Summarize page'}
                          </Button>
                          <Button size="xs" variant="secondary" disabled={aiBusy} icon={<ListTree size={12} />} onClick={() => void runPassageAI('keyPoints')}>
                            Key points
                          </Button>
                          <Button size="xs" variant="outline" disabled={aiBusy} onClick={() => void runPassageAI('explain')}>
                            Explain
                          </Button>
                        </div>
                      </div>

                      {selectedPassage && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/60 px-3 py-2 text-xs dark:border-indigo-500/30 dark:bg-indigo-950/30">
                          <span className="truncate font-medium text-indigo-800 dark:text-indigo-300">
                            Selected passage ({selectedPassage.length} chars)
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Button size="xs" variant="ghost" icon={<FilePlus2 size={12} />} onClick={() => void savePassageAsNote()}>
                              Save as note
                            </Button>
                            <button
                              type="button"
                              onClick={() => setSelectedPassage('')}
                              className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                      )}

                      <div
                        onMouseUp={captureTextSelection}
                        onKeyUp={captureTextSelection}
                        className="mt-4 max-h-[540px] overflow-y-auto whitespace-pre-wrap text-[14.5px] leading-7 text-slate-800 selection:bg-indigo-200 selection:text-slate-900 dark:text-slate-200 dark:selection:bg-indigo-500/40 dark:selection:text-white"
                      >
                        {currentPageText || 'No text extracted for this page.'}
                      </div>
                    </Card>
                  )}
                </div>

                {/* Inline AI Output */}
                {aiBusy && (
                  <Card padding="sm" className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                    <Loader2 size={15} className="animate-spin text-indigo-600" />
                    Running AI analysis on page {safePage}…
                  </Card>
                )}
                {aiError && (
                  <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-300">
                    {aiError}
                  </p>
                )}
                {aiResult && (
                  <Card className="border-indigo-200 bg-indigo-50/40 dark:border-indigo-500/30 dark:bg-indigo-950/20">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {aiResult.title} <span className="font-normal text-slate-500">(Source: {activeDoc.title}, p.{safePage})</span>
                      </h3>
                      <SourceBadge source={aiResult.source} />
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                      {aiResult.text}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="xs" variant="primary" icon={<FilePlus2 size={13} />} onClick={() => void savePassageAsNote()}>
                        Save to Notes
                      </Button>
                      <Button
                        size="xs"
                        variant="secondary"
                        icon={<Copy size={13} />}
                        onClick={() => {
                          void navigator.clipboard?.writeText(aiResult.text);
                          toast.info('Copied to clipboard');
                        }}
                      >
                        Copy
                      </Button>
                      <Button size="xs" variant="ghost" onClick={() => setAiResult(null)}>
                        Dismiss
                      </Button>
                    </div>
                  </Card>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {importOpen && importCourseId && (
        <ImportDocumentsModal
          open={importOpen}
          courseId={importCourseId}
          courseTitle={courseMap.get(importCourseId)?.title ?? 'Course'}
          onClose={() => setImportOpen(false)}
        />
      )}

      <Modal
        open={renameTarget !== null}
        title="Rename document"
        size="sm"
        onClose={() => setRenameTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (!renameTarget) return;
                try {
                  await renameCourseDocument(renameTarget.id, renameTitle);
                  toast.success('Document renamed');
                  setRenameTarget(null);
                } catch (err) {
                  toast.error('Rename failed', err instanceof Error ? err.message : undefined);
                }
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <Input label="Document title" value={renameTitle} onChange={(e) => setRenameTitle(e.target.value)} />
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this document?"
        description={`"${deleteTarget?.title ?? ''}" and its extracted pages will be removed.`}
        confirmLabel="Delete document"
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await removeCourseDocument(deleteTarget.id);
            toast.info('Document deleted');
            if (selectedId === deleteTarget.id) setSelectedId(null);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
