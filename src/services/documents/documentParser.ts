import type { DocumentChapter, DocumentFormat, DocumentPageText } from '../../types/learning';

export const MAX_IMPORT_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

export interface ParsedDocumentOutput {
  format: DocumentFormat;
  title: string;
  pageCount: number;
  charCount: number;
  pages: DocumentPageText[];
  extractedText: string;
  chapters: DocumentChapter[];
  binaryData?: ArrayBuffer;
  mimeType: string;
}

export function detectDocumentFormat(fileName: string, mimeType = ''): DocumentFormat | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') return 'pdf';
  if (lower.endsWith('.md') || lower.endsWith('.markdown') || mimeType === 'text/markdown') return 'md';
  if (lower.endsWith('.txt') || mimeType === 'text/plain') return 'txt';
  return null;
}

export function validateImportFile(file: File): DocumentFormat {
  const format = detectDocumentFormat(file.name, file.type);
  if (!format) {
    throw new Error(`Unsupported file "${file.name}". Please upload a PDF, TXT, or Markdown (.md) file.`);
  }
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty.`);
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error(`"${file.name}" exceeds the 50 MB file limit.`);
  }
  return format;
}

function titleFromFileName(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || fileName;
}

export function extractChaptersFromMarkdown(text: string, charsPerPage = 3200): DocumentChapter[] {
  const chapters: DocumentChapter[] = [];
  const lines = text.split(/\r?\n/);
  let offset = 0;
  for (const line of lines) {
    const match = /^(#{1,3})\s+(.+?)\s*$/.exec(line);
    if (match) {
      const pageStart = Math.max(1, Math.floor(offset / charsPerPage) + 1);
      chapters.push({ title: match[2].slice(0, 120), pageStart });
    }
    offset += line.length + 1;
  }
  return chapters;
}

export function splitPlainTextIntoPages(text: string, charsPerPage = 3200): DocumentPageText[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [{ pageNumber: 1, text: '' }];
  if (normalized.length <= charsPerPage) return [{ pageNumber: 1, text: normalized }];

  const paragraphs = normalized.split(/\n{2,}/);
  const pages: DocumentPageText[] = [];
  let buffer = '';

  for (const para of paragraphs) {
    if (buffer.length > 0 && buffer.length + para.length + 2 > charsPerPage) {
      pages.push({ pageNumber: pages.length + 1, text: buffer.trim() });
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }
  if (buffer.trim()) {
    pages.push({ pageNumber: pages.length + 1, text: buffer.trim() });
  }
  return pages.length > 0 ? pages : [{ pageNumber: 1, text: normalized }];
}

let workerConfigured = false;

export async function loadPdfJs() {
  const pdfjs = await import('pdfjs-dist');
  if (!workerConfigured) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
    workerConfigured = true;
  }
  return pdfjs;
}

function formatPdfTextItems(items: unknown[]): string {
  const lines: string[] = [];
  let currentLine = '';
  let lastY: number | null = null;

  for (const raw of items) {
    const item = raw as { str?: string; transform?: number[]; hasEOL?: boolean };
    if (typeof item.str !== 'string') continue;
    const y = Array.isArray(item.transform) ? item.transform[5] : null;
    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
      if (currentLine.trim()) lines.push(currentLine.trimEnd());
      currentLine = item.str;
    } else {
      currentLine += currentLine && item.str && !currentLine.endsWith(' ') && !item.str.startsWith(' ') ? ` ${item.str}` : item.str;
    }
    if (item.hasEOL) {
      if (currentLine.trim()) lines.push(currentLine.trimEnd());
      currentLine = '';
      lastY = null;
    } else if (y !== null) {
      lastY = y;
    }
  }
  if (currentLine.trim()) lines.push(currentLine.trimEnd());
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export async function extractTextFromFile(
  file: File,
  onProgress?: (percent: number, stage: string) => void,
): Promise<ParsedDocumentOutput> {
  const format = validateImportFile(file);
  const title = titleFromFileName(file.name);

  if (format === 'txt' || format === 'md') {
    onProgress?.(25, 'Reading text file…');
    const rawText = await file.text();
    const cleaned = rawText.replace(/\r\n/g, '\n').trim();
    if (!cleaned) {
      throw new Error(`"${file.name}" does not contain readable text.`);
    }
    const pages = splitPlainTextIntoPages(cleaned);
    const chapters =
      format === 'md'
        ? extractChaptersFromMarkdown(cleaned)
        : pages.map((p) => {
            const firstLine = p.text.split('\n')[0]?.trim();
            return firstLine && firstLine.length <= 80 ? { title: firstLine, pageStart: p.pageNumber } : null;
          }).filter((c): c is DocumentChapter => c !== null);

    onProgress?.(100, 'Ready');
    return {
      format,
      title,
      pageCount: pages.length,
      charCount: cleaned.length,
      pages,
      extractedText: cleaned,
      chapters: chapters.slice(0, 60),
      mimeType: file.type || (format === 'md' ? 'text/markdown' : 'text/plain'),
    };
  }

  // PDF extraction via lazily loaded PDF.js
  onProgress?.(10, 'Loading PDF engine…');
  const pdfjs = await loadPdfJs();
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer.slice(0)) });
  const pdf = await loadingTask.promise;

  const totalPages = pdf.numPages;
  const pages: DocumentPageText[] = [];
  const detectedChapters: DocumentChapter[] = [];

  try {
    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const pageText = formatPdfTextItems(content.items as unknown[]);
      pages.push({ pageNumber: pageNum, text: pageText });

      const firstNonEmpty = pageText.split('\n').find((l) => l.trim().length >= 3 && l.trim().length <= 90)?.trim();
      if (firstNonEmpty && (pageNum === 1 || /^(chapter|section|unit|part|module|\d+\.)\b/i.test(firstNonEmpty))) {
        detectedChapters.push({ title: firstNonEmpty, pageStart: pageNum });
      }

      const pct = Math.min(92, 15 + Math.round((pageNum / totalPages) * 75));
      onProgress?.(pct, `Extracting page ${pageNum} of ${totalPages}…`);

      // Yield to main thread periodically so large PDFs never freeze the UI
      if (pageNum % 5 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    // Try PDF bookmarks/outline if present
    let outlineChapters: DocumentChapter[] = [];
    try {
      const outline = await pdf.getOutline();
      if (Array.isArray(outline)) {
        for (const entry of outline.slice(0, 60)) {
          if (!entry.title) continue;
          let pageStart = 1;
          if (Array.isArray(entry.dest) && entry.dest[0]) {
            try {
              const idx = await pdf.getPageIndex(entry.dest[0]);
              pageStart = idx + 1;
            } catch {
              /* fallback to page 1 */
            }
          }
          outlineChapters.push({ title: entry.title.trim().slice(0, 120), pageStart });
        }
      }
    } catch {
      /* outline optional */
    }

    const extractedText = pages
      .map((p) => (p.text ? `[Page ${p.pageNumber}]\n${p.text}` : ''))
      .filter(Boolean)
      .join('\n\n')
      .trim();

    onProgress?.(100, 'Ready');
    return {
      format: 'pdf',
      title,
      pageCount: totalPages,
      charCount: extractedText.length,
      pages,
      extractedText: extractedText || 'No selectable text detected in this PDF (it may contain scanned images).',
      chapters: (outlineChapters.length > 0 ? outlineChapters : detectedChapters).slice(0, 60),
      binaryData: buffer,
      mimeType: 'application/pdf',
    };
  } finally {
    await loadingTask.destroy();
  }
}
