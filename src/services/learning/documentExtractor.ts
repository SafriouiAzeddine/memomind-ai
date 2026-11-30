import type { DocumentChunk, DocumentFormat } from '../../types/learning';

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface DetectedChapter {
  title: string;
  pageStart: number;
  pageEnd?: number;
}

export interface ExtractionProgress {
  page: number;
  totalPages: number;
  percent: number;
  stage: 'reading' | 'extracting' | 'chunking';
}

export interface ExtractionResult {
  format: DocumentFormat;
  pageCount: number;
  pages: ExtractedPage[];
  extractedText: string;
  chapters: DetectedChapter[];
  warning?: string;
}

export const MAX_DOCUMENT_SIZE_BYTES = 40 * 1024 * 1024; // 40 MB

export function detectDocumentFormat(fileName: string): DocumentFormat | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md';
  if (lower.endsWith('.txt')) return 'txt';
  return null;
}

export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Split plain text or Markdown into readable logical pages (~2,400 chars) on paragraph breaks. */
export function splitTextIntoPages(rawText: string, targetChars = 2400): ExtractedPage[] {
  const cleaned = cleanExtractedText(rawText);
  if (!cleaned) return [{ pageNumber: 1, text: '' }];

  const paragraphs = cleaned.split(/\n\n+/);
  const pages: ExtractedPage[] = [];
  let buffer = '';

  for (const para of paragraphs) {
    if (buffer && buffer.length + para.length + 2 > targetChars) {
      pages.push({ pageNumber: pages.length + 1, text: buffer.trim() });
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }
  if (buffer.trim()) {
    pages.push({ pageNumber: pages.length + 1, text: buffer.trim() });
  }

  return pages.length > 0 ? pages : [{ pageNumber: 1, text: cleaned }];
}

/** Detect chapters/sections from Markdown headings or common academic chapter markers. */
export function detectChaptersFromPages(pages: ExtractedPage[]): DetectedChapter[] {
  const chapters: DetectedChapter[] = [];
  const seen = new Set<string>();

  for (const page of pages) {
    const lines = page.text.split('\n');
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.length > 100) continue;

      const mdHeading = /^#{1,3}\s+(.+)$/.exec(line);
      const chapterHeading = /^(?:chapter|chapitre|section|module|unit|lecture|part|partie)\s+(?:\d+|[IVXLCDM]+)\b[:.\-\s]*(.*)$/i.exec(line);

      let title = '';
      if (mdHeading) {
        title = mdHeading[1].trim();
      } else if (chapterHeading) {
        title = line;
      }

      if (title && !seen.has(`${page.pageNumber}:${title.toLowerCase()}`)) {
        seen.add(`${page.pageNumber}:${title.toLowerCase()}`);
        chapters.push({ title, pageStart: page.pageNumber });
      }
    }
  }

  for (let i = 0; i < chapters.length; i++) {
    chapters[i].pageEnd =
      i + 1 < chapters.length ? Math.max(chapters[i].pageStart, chapters[i + 1].pageStart - 1) : pages.length;
  }

  return chapters.slice(0, 40);
}

/** Create overlapping chunks per page preserving page numbers and section titles for search & RAG. */
export function buildDocumentChunks(
  userId: string,
  courseId: string,
  documentId: string,
  pages: ExtractedPage[],
  chapters: DetectedChapter[],
  chunkSize = 1000,
  overlap = 150,
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  const now = Date.now();

  const findSection = (pageNum: number): string | undefined => {
    let active: string | undefined;
    for (const ch of chapters) {
      if (ch.pageStart <= pageNum) active = ch.title;
      else break;
    }
    return active;
  };

  for (const page of pages) {
    const text = page.text.trim();
    if (!text) continue;

    const sectionTitle = findSection(page.pageNumber);
    if (text.length <= chunkSize) {
      chunks.push({
        id: crypto.randomUUID(),
        userId,
        courseId,
        documentId,
        chunkIndex: chunks.length,
        pageNumber: page.pageNumber,
        sectionTitle,
        text,
        createdAt: now,
      });
      continue;
    }

    let start = 0;
    while (start < text.length) {
      let end = Math.min(text.length, start + chunkSize);
      if (end < text.length) {
        const breakAt = text.lastIndexOf(' ', end);
        if (breakAt > start + chunkSize * 0.6) end = breakAt;
      }
      const slice = text.slice(start, end).trim();
      if (slice) {
        chunks.push({
          id: crypto.randomUUID(),
          userId,
          courseId,
          documentId,
          chunkIndex: chunks.length,
          pageNumber: page.pageNumber,
          sectionTitle,
          text: slice,
          createdAt: now,
        });
      }
      if (end >= text.length) break;
      start = Math.max(start + 1, end - overlap);
    }
  }

  return chunks;
}

export function formatPagesToText(pages: ExtractedPage[]): string {
  return pages
    .map((p) => `--- Page ${p.pageNumber} ---\n${p.text}`)
    .join('\n\n')
    .trim();
}

const yieldFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export async function extractDocumentFile(
  file: File,
  onProgress?: (progress: ExtractionProgress) => void,
): Promise<ExtractionResult> {
  const format = detectDocumentFormat(file.name);
  if (!format) {
    throw new Error('Unsupported file format. Please import a PDF, TXT, or Markdown (.md) file.');
  }
  if (file.size === 0) {
    throw new Error('This file is empty.');
  }
  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    throw new Error('File exceeds the 40 MB limit.');
  }

  if (format === 'txt' || format === 'md') {
    onProgress?.({ page: 1, totalPages: 1, percent: 25, stage: 'reading' });
    const text = await file.text();
    const pages = splitTextIntoPages(text);
    const chapters = detectChaptersFromPages(pages);
    const extractedText = formatPagesToText(pages);
    onProgress?.({ page: pages.length, totalPages: pages.length, percent: 100, stage: 'chunking' });
    return {
      format,
      pageCount: pages.length,
      pages,
      extractedText,
      chapters,
      warning: extractedText ? undefined : 'No readable text found in this file.',
    };
  }

  // Lazy-load PDF.js only when importing a PDF.
  onProgress?.({ page: 0, totalPages: 1, percent: 5, stage: 'reading' });
  const [pdfjs, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;

  const buffer = await file.arrayBuffer();
  let pdf: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
  try {
    pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/password/i.test(msg)) {
      throw new Error('This PDF is password-protected. Please unlock it before importing.');
    }
    throw new Error('Could not read this PDF file. Check that it is not corrupted.');
  }

  const totalPages = pdf.numPages;
  const pages: ExtractedPage[] = [];

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    let pageText = '';
    let lastY: number | null = null;

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        pageText += '\n';
      } else if (pageText && !pageText.endsWith(' ') && !pageText.endsWith('\n')) {
        pageText += ' ';
      }
      pageText += item.str;
      if (item.hasEOL) pageText += '\n';
      if (y !== null) lastY = y;
    }

    pages.push({ pageNumber: pageNum, text: cleanExtractedText(pageText) });
    onProgress?.({
      page: pageNum,
      totalPages,
      percent: Math.round((pageNum / totalPages) * 90) + 5,
      stage: 'extracting',
    });

    // Yield to browser event loop every page so large PDFs never freeze the UI.
    await yieldFrame();
  }

  const chapters = detectChaptersFromPages(pages);
  const extractedText = formatPagesToText(pages);
  const nonEmptyPages = pages.filter((p) => p.text.length > 0).length;
  onProgress?.({ page: totalPages, totalPages, percent: 100, stage: 'chunking' });

  return {
    format: 'pdf',
    pageCount: totalPages,
    pages,
    extractedText,
    chapters,
    warning:
      nonEmptyPages === 0
        ? 'No selectable text was found in this PDF (it may contain scanned images only). Page preview is still available.'
        : undefined,
  };
}
