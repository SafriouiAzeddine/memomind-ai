import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Layers,
  Loader2,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { IconButton } from '../../components/ui/IconButton';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { SourceBadge } from '../../components/ui/SourceBadge';
import { Tabs } from '../../components/ui/Tabs';
import { useCourses, useDocuments } from '../../hooks/useCourses';
import { analyzeLongDocument, summarizeNote } from '../../services/ai/aiService';
import type { RecordedSource } from '../../services/ai/aiTypes';
import { db } from '../../services/database/db';
import { touchDocumentOpened } from '../../services/database/documentRepository';

interface PageSlice {
  pageNumber: number;
  text: string;
}

function parsePagesFromText(extractedText: string, pageCount: number): PageSlice[] {
  const regex = /^--- Page (\d+) ---$/gm;
  const matches = [...extractedText.matchAll(regex)];
  if (matches.length === 0) {
    return [{ pageNumber: 1, text: extractedText }];
  }
  const pages: PageSlice[] = [];
  for (let i = 0; i < matches.length; i++) {
    const start = (matches[i].index ?? 0) + matches[i][0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index ?? extractedText.length : extractedText.length;
    pages.push({
      pageNumber: Number(matches[i][1]),
      text: extractedText.slice(start, end).trim(),
    });
  }
  while (pages.length < pageCount) {
    pages.push({ pageNumber: pages.length + 1, text: '' });
  }
  return pages;
}

function PdfPageCanvas({ blob, pageNumber, scale }: { blob: Blob; pageNumber: number; scale: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendering, setRendering] = useState(true);
  const [renderError, setRenderError] = useState('');

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void } | null = null;

    async function render() {
      setRendering(true);
      setRenderError('');
      try {
        const [pdfjs, workerMod] = await Promise.all([
          import('pdfjs-dist'),
          import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
        ]);
        pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
        const buffer = await blob.arrayBuffer();
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
        if (cancelled) return;
        const page = await pdf.getPage(Math.max(1, Math.min(pageNumber, pdf.numPages)));
        if (cancelled || !canvasRef.current) return;

        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const task = page.render({ canvasContext: ctx, viewport, canvas });
        renderTask = task;
        await task.promise;
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          if (!/cancel/i.test(msg)) setRenderError('Could not render PDF page preview.');
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    void render();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [blob, pageNumber, scale]);

  return (
    <div className="relative flex min-h-[360px] flex-col items-center justify-center overflow-auto rounded-xl border border-[var(--border-default)] bg-slate-100 p-4 dark:bg-slate-950">
      {rendering && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/10 backdrop-blur-[1px]">
          <Loader2 className="animate-spin text-indigo-600 dark:text-indigo-400" size={22} />
        </div>
      )}
      {renderError ? (
        <p className="text-xs text-red-600 dark:text-red-400">{renderError}</p>
      ) : (
        <canvas ref={canvasRef} className="max-w-full rounded shadow-md" />
      )}
    </div>
  );
}

export default function DocumentWorkspacePage() {
  const { documentId } = useParams();
  const navigate = useNavigate();
  const { documents, loading } = useDocuments();
  const { courses } = useCourses();
  const doc = documents.find((d) => d.id === documentId);
  const course = courses.find((c) => c.id === doc?.courseId);

  const blobRow = useLiveQuery(
    () => (documentId ? db.documentBlobs.get(documentId) : Promise.resolve(undefined)),
    [documentId],
  );

  const [currentPage, setCurrentPage] = useState(1);
  const [viewTab, setViewTab] = useState<'text' | 'preview'>('text');
  const [zoom, setZoom] = useState(1.2);
  const [selectedText, setSelectedText] = useState('');

  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiOutput, setAiOutput] = useState<{ title: string; text: string; source: RecordedSource } | null>(null);

  useEffect(() => {
    if (doc) void touchDocumentOpened(doc.id);
  }, [doc]);

  const pages = useMemo(
    () => (doc ? parsePagesFromText(doc.extractedText, doc.pageCount) : []),
    [doc],
  );

  const activePage = pages.find((p) => p.pageNumber === currentPage) ?? pages[0];

  const handleTextSelection = () => {
    const sel = window.getSelection()?.toString().trim() ?? '';
    if (sel.length >= 10) setSelectedText(sel.slice(0, 2000));
  };

  const runQuickAI = async (mode: 'page-summary' | 'doc-analysis' | 'explain-selection') => {
    if (!doc) return;
    setAiError('');
    setAiOutput(null);
    setAiBusy(true);
    try {
      if (mode === 'page-summary') {
        const res = await summarizeNote({ text: activePage?.text || doc.extractedText.slice(0, 8000) });
        setAiOutput({ title: `Page ${currentPage} Summary`, text: res.summary, source: res.source });
      } else if (mode === 'explain-selection') {
        const res = await summarizeNote({
          text: `Explain this excerpt clearly in simple academic terms with an example:\n\n${selectedText}`,
        });
        setAiOutput({ title: 'Concept Explanation', text: res.summary, source: res.source });
      } else {
        const res = await analyzeLongDocument({ text: doc.extractedText.slice(0, 80_000) });
        setAiOutput({ title: `Full Document Analysis — ${doc.title}`, text: res.text, source: res.source });
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setAiBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (!doc) {
    return (
      <EmptyState
        icon={<FileText size={22} />}
        title="Document not found"
        description="This document may have been removed."
        action={
          <Button variant="primary" onClick={() => navigate('/documents')}>
            Back to Documents
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <Link to={course ? `/courses/${course.id}` : '/documents'} className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100">
            <ArrowLeft size={15} />
            {course ? course.title : 'Documents'}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-slate-900 dark:text-slate-100">{doc.title}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" loading={aiBusy} icon={<Sparkles size={14} />} onClick={() => void runQuickAI('page-summary')}>
            Summarize page {currentPage}
          </Button>
          <Button size="sm" variant="primary" loading={aiBusy} icon={<BookOpen size={14} />} onClick={() => void runQuickAI('doc-analysis')}>
            Analyze document
          </Button>
        </div>
      </div>

      {/* Document Workspace Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Document Viewer (8 cols) */}
        <div className="space-y-4 lg:col-span-8">
          <Card padding="sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={doc.format === 'pdf' ? 'error' : doc.format === 'md' ? 'violet' : 'neutral'}>
                  {doc.format.toUpperCase()}
                </Badge>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Page {currentPage} of {doc.pageCount}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {doc.format === 'pdf' && blobRow?.blob && (
                  <Tabs
                    value={viewTab}
                    onChange={setViewTab}
                    options={[
                      { id: 'text', label: 'Extracted Text', icon: <FileText size={13} /> },
                      { id: 'preview', label: 'PDF Preview', icon: <Eye size={13} /> },
                    ]}
                  />
                )}

                {viewTab === 'preview' && doc.format === 'pdf' && (
                  <div className="flex items-center gap-1">
                    <IconButton size="sm" label="Zoom out" icon={<ZoomOut size={14} />} onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))} />
                    <IconButton size="sm" label="Zoom in" icon={<ZoomIn size={14} />} onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.15).toFixed(2)))} />
                  </div>
                )}

                <div className="flex items-center gap-1">
                  <IconButton
                    size="sm"
                    label="Previous page"
                    disabled={currentPage <= 1}
                    icon={<ChevronLeft size={15} />}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  />
                  <input
                    type="number"
                    aria-label="Current page number"
                    min={1}
                    max={doc.pageCount}
                    value={currentPage}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (val >= 1 && val <= doc.pageCount) setCurrentPage(val);
                    }}
                    className="h-7 w-12 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] text-center text-xs tabular-nums text-slate-900 dark:text-slate-100"
                  />
                  <IconButton
                    size="sm"
                    label="Next page"
                    disabled={currentPage >= doc.pageCount}
                    icon={<ChevronRight size={15} />}
                    onClick={() => setCurrentPage((p) => Math.min(doc.pageCount, p + 1))}
                  />
                </div>
              </div>
            </div>
          </Card>

          {viewTab === 'preview' && doc.format === 'pdf' && blobRow?.blob ? (
            <PdfPageCanvas blob={blobRow.blob} pageNumber={currentPage} scale={zoom} />
          ) : (
            <Card onMouseUp={handleTextSelection} className="min-h-[420px]">
              {activePage?.text ? (
                <div className="prose prose-slate max-w-none whitespace-pre-wrap text-sm leading-7 text-slate-800 dark:text-slate-200">
                  {activePage.text}
                </div>
              ) : (
                <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  No extracted text on page {currentPage}. {blobRow?.blob ? 'Switch to PDF Preview to view the rendered page.' : ''}
                </p>
              )}
            </Card>
          )}

          {selectedText && (
            <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3 border-indigo-200 bg-indigo-50/50 dark:border-indigo-500/30 dark:bg-indigo-950/30">
              <p className="min-w-0 flex-1 truncate text-xs text-slate-700 dark:text-slate-200">
                Selected: “{selectedText}”
              </p>
              <div className="flex gap-2">
                <Button size="xs" variant="primary" loading={aiBusy} onClick={() => void runQuickAI('explain-selection')}>
                  Explain selection
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setSelectedText('')}>
                  Clear
                </Button>
              </div>
            </Card>
          )}

          {aiError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
              {aiError}
            </p>
          )}

          {aiOutput && (
            <Card className="border-indigo-200 dark:border-indigo-500/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{aiOutput.title}</h2>
                <SourceBadge source={aiOutput.source} />
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200">{aiOutput.text}</p>
            </Card>
          )}
        </div>

        {/* Right Sidebar: Chapters, Metadata & Learning Links (4 cols) */}
        <div className="space-y-4 lg:col-span-4">
          <Card>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Document Details</h2>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Original file</dt>
                <dd className="truncate font-medium text-slate-800 dark:text-slate-200">{doc.fileName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Pages</dt>
                <dd className="font-medium tabular-nums text-slate-800 dark:text-slate-200">{doc.pageCount}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Extracted length</dt>
                <dd className="font-medium tabular-nums text-slate-800 dark:text-slate-200">{doc.charCount.toLocaleString()} chars</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">File size</dt>
                <dd className="font-medium tabular-nums text-slate-800 dark:text-slate-200">{Math.max(1, Math.round(doc.fileSize / 1024))} KB</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Sections &amp; Chapters ({doc.chapters.length})
            </h2>
            {doc.chapters.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                No explicit chapter headings detected. Use the page controls to navigate.
              </p>
            ) : (
              <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto">
                {doc.chapters.map((ch, idx) => (
                  <li key={`${ch.title}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => setCurrentPage(ch.pageStart)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                        currentPage >= ch.pageStart && (!ch.pageEnd || currentPage <= ch.pageEnd)
                          ? 'bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'text-slate-700 hover:bg-[var(--bg-subtle)] dark:text-slate-300'
                      }`}
                    >
                      <span className="truncate">{ch.title}</span>
                      <span className="shrink-0 text-[11px] tabular-nums text-slate-400">p.{ch.pageStart}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Related Learning Tools</h2>
            <div className="grid gap-2">
              <Button size="sm" variant="secondary" className="justify-start" icon={<FileSpreadsheet size={14} />} onClick={() => navigate('/summaries')}>
                Generate study summary
              </Button>
              <Button size="sm" variant="secondary" className="justify-start" icon={<HelpCircle size={14} />} onClick={() => navigate('/quizzes')}>
                Create practice quiz
              </Button>
              <Button size="sm" variant="secondary" className="justify-start" icon={<Layers size={14} />} onClick={() => navigate('/flashcards')}>
                Generate flashcards
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
