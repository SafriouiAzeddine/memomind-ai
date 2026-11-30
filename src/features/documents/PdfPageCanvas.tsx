import { useEffect, useRef, useState } from 'react';
import { Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import { IconButton } from '../../components/ui/IconButton';
import { getDocumentBinary } from '../../services/database/documentRepository';
import { loadPdfJs } from '../../services/documents/documentParser';

interface PdfPageCanvasProps {
  documentId: string;
  pageNumber: number;
  pageCount: number;
}

export function PdfPageCanvas({ documentId, pageNumber, pageCount }: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(1.1);
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    let loadingTaskRef: { destroy: () => Promise<void> } | null = null;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    async function render() {
      setStatus('loading');
      setErrorMsg('');
      try {
        const binary = await getDocumentBinary(documentId);
        if (cancelled) return;
        if (!binary) {
          setStatus('missing');
          return;
        }

        const pdfjs = await loadPdfJs();
        if (cancelled) return;

        const loadingTask = pdfjs.getDocument({ data: new Uint8Array(binary.data.slice(0)) });
        loadingTaskRef = loadingTask;
        const pdf = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        const safePage = Math.max(1, Math.min(pdf.numPages, pageNumber));
        const page = await pdf.getPage(safePage);
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const viewport = page.getViewport({ scale: zoom });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({ canvasContext: ctx, canvas, viewport });
        renderTask = task;
        await task.promise;
        if (!cancelled) setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        const name = (err as { name?: string })?.name;
        if (name === 'RenderingCancelledException') return;
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : 'Unable to render PDF page.');
      }
    }

    void render();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        /* ignore */
      }
      if (loadingTaskRef) {
        void loadingTaskRef.destroy();
      }
    };
  }, [documentId, pageNumber, zoom]);

  return (
    <div className="flex flex-col rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)]">
      <div className="flex items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 rounded-t-xl">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
          PDF Preview · Page {pageNumber} of {pageCount}
        </span>
        <div className="flex items-center gap-1">
          <IconButton
            size="sm"
            label="Zoom out"
            icon={<ZoomOut size={14} />}
            disabled={zoom <= 0.6}
            onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.15) * 100) / 100))}
          />
          <span className="w-12 text-center text-xs tabular-nums text-slate-600 dark:text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <IconButton
            size="sm"
            label="Zoom in"
            icon={<ZoomIn size={14} />}
            disabled={zoom >= 2.2}
            onClick={() => setZoom((z) => Math.min(2.2, Math.round((z + 0.15) * 100) / 100))}
          />
        </div>
      </div>

      <div className="relative flex min-h-[360px] max-h-[620px] items-start justify-center overflow-auto p-4">
        {status === 'loading' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--bg-subtle)]/80">
            <span className="inline-flex items-center gap-2 rounded-lg bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-slate-600 shadow-sm dark:text-slate-300">
              <Loader2 size={14} className="animate-spin text-indigo-600" />
              Rendering page {pageNumber}…
            </span>
          </div>
        )}

        {status === 'missing' ? (
          <div className="my-auto max-w-sm text-center text-xs text-slate-500 dark:text-slate-400">
            Original PDF binary is stored only on the device where it was imported. Extracted text remains available in the reader.
          </div>
        ) : status === 'error' ? (
          <div className="my-auto max-w-sm text-center text-xs text-red-600 dark:text-red-400">{errorMsg}</div>
        ) : null}

        <canvas
          ref={canvasRef}
          className={`rounded-lg bg-white shadow-md ${status === 'missing' || status === 'error' ? 'hidden' : ''}`}
        />
      </div>
    </div>
  );
}
