import type { DocumentChapter, DocumentChunk, DocumentPageText } from '../../types/learning';

export interface ChunkInput {
  userId: string;
  courseId: string;
  documentId: string;
  pages: DocumentPageText[];
  chapters?: DocumentChapter[];
  maxChars?: number;
  overlap?: number;
  now?: number;
  newId?: () => string;
}

function findSectionForPage(pageNumber: number, chapters: DocumentChapter[]): string | undefined {
  let active: string | undefined;
  for (const ch of chapters) {
    if (ch.pageStart <= pageNumber) active = ch.title;
  }
  return active;
}

export function chunkDocumentPages({
  userId,
  courseId,
  documentId,
  pages,
  chapters = [],
  maxChars = 1400,
  overlap = 180,
  now = Date.now(),
  newId = () => crypto.randomUUID(),
}: ChunkInput): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const clean = page.text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    if (!clean) continue;

    const sectionTitle = findSectionForPage(page.pageNumber, chapters);
    if (clean.length <= maxChars) {
      chunks.push({
        id: newId(),
        userId,
        courseId,
        documentId,
        chunkIndex: chunkIndex++,
        pageNumber: page.pageNumber,
        sectionTitle,
        text: clean,
        createdAt: now,
      });
      continue;
    }

    let start = 0;
    while (start < clean.length) {
      let end = Math.min(clean.length, start + maxChars);
      if (end < clean.length) {
        const paraBreak = clean.lastIndexOf('\n\n', end);
        const sentenceBreak = clean.lastIndexOf('. ', end);
        if (paraBreak > start + maxChars * 0.5) end = paraBreak + 2;
        else if (sentenceBreak > start + maxChars * 0.5) end = sentenceBreak + 2;
      }
      const slice = clean.slice(start, end).trim();
      if (slice) {
        chunks.push({
          id: newId(),
          userId,
          courseId,
          documentId,
          chunkIndex: chunkIndex++,
          pageNumber: page.pageNumber,
          sectionTitle,
          text: slice,
          createdAt: now,
        });
      }
      if (end >= clean.length) break;
      start = Math.max(start + 1, end - overlap);
    }
  }

  return chunks;
}
