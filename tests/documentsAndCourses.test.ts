import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createCourse, deleteCourse, getAllCourses } from '../src/services/database/courseRepository';
import { MemoMindDatabase } from '../src/services/database/db';
import {
  createDocumentWithArtifacts,
  getAllDocuments,
  getDocumentBinary,
  getDocumentChunks,
} from '../src/services/database/documentRepository';
import { chunkDocumentPages } from '../src/services/documents/chunker';
import {
  detectDocumentFormat,
  extractChaptersFromMarkdown,
  extractTextFromFile,
  splitPlainTextIntoPages,
  validateImportFile,
} from '../src/services/documents/documentParser';

describe('Document parser & chunker', () => {
  it('detects supported formats and rejects unsupported extensions', () => {
    expect(detectDocumentFormat('lecture1.pdf')).toBe('pdf');
    expect(detectDocumentFormat('notes.MD')).toBe('md');
    expect(detectDocumentFormat('syllabus.txt')).toBe('txt');
    expect(detectDocumentFormat('image.png')).toBeNull();

    const badFile = new File(['abc'], 'slides.pptx', { type: 'application/vnd.ms-powerpoint' });
    expect(() => validateImportFile(badFile)).toThrow(/Unsupported file/i);
  });

  it('extracts chapters and pages from Markdown files', async () => {
    const mdContent = [
      '# Chapter 1: Thermodynamics',
      'Energy is conserved across closed systems.',
      '',
      '## First Law',
      'Delta U equals Q minus W.',
    ].join('\n');
    const file = new File([mdContent], 'thermo_notes.md', { type: 'text/markdown' });

    const parsed = await extractTextFromFile(file);
    expect(parsed.format).toBe('md');
    expect(parsed.title).toBe('thermo notes');
    expect(parsed.pageCount).toBe(1);
    expect(parsed.chapters.map((c) => c.title)).toEqual(['Chapter 1: Thermodynamics', 'First Law']);
  });

  it('splits large plain text into multiple pages and chunks preserving page metadata', () => {
    const longPara = 'Word '.repeat(700).trim();
    const pages = splitPlainTextIntoPages(`${longPara}\n\n${longPara}`, 1500);
    expect(pages.length).toBeGreaterThanOrEqual(2);

    const chapters = extractChaptersFromMarkdown('# Intro\nText');
    const chunks = chunkDocumentPages({
      userId: 'u1',
      courseId: 'c1',
      documentId: 'd1',
      pages,
      chapters,
      maxChars: 800,
      overlap: 100,
    });
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0].pageNumber).toBe(1);
    expect(chunks.some((c) => c.pageNumber === 2)).toBe(true);
    expect(chunks[0].sectionTitle).toBe('Intro');
  });
});

describe('Course & document repositories (Dexie local-first)', () => {
  it('persists courses, documents, chunks, binaries, and cascades course deletion cleanly', async () => {
    const testDb = new MemoMindDatabase('courses-docs-test');
    await createCourse(
      {
        id: 'c1',
        userId: 'u1',
        title: 'Quantum Mechanics',
        description: 'Wave functions and operators',
        color: 'indigo',
        progress: 25,
        createdAt: 100,
        updatedAt: 100,
        lastOpenedAt: 100,
        version: 1,
        syncStatus: 'pending',
      },
      testDb,
    );

    const buffer = new Uint8Array([1, 2, 3, 4]).buffer;
    await createDocumentWithArtifacts(
      {
        id: 'd1',
        userId: 'u1',
        courseId: 'c1',
        title: 'Lecture 1',
        fileName: 'lecture1.pdf',
        format: 'pdf',
        fileSize: 4,
        pageCount: 1,
        charCount: 12,
        extractedText: 'Wave packet',
        pages: [{ pageNumber: 1, text: 'Wave packet' }],
        hasBinaryFile: true,
        chapters: [],
        status: 'ready',
        createdAt: 110,
        updatedAt: 110,
        lastOpenedAt: 110,
        version: 1,
        syncStatus: 'pending',
      },
      [
        {
          id: 'ch1',
          userId: 'u1',
          courseId: 'c1',
          documentId: 'd1',
          chunkIndex: 0,
          pageNumber: 1,
          text: 'Wave packet',
          createdAt: 110,
        },
      ],
      {
        id: 'bf1',
        userId: 'u1',
        documentId: 'd1',
        mimeType: 'application/pdf',
        data: buffer,
        createdAt: 110,
      },
      testDb,
    );

    expect(await getAllCourses('u1', testDb)).toHaveLength(1);
    expect(await getAllDocuments('u1', testDb)).toHaveLength(1);
    expect(await getDocumentChunks('d1', testDb)).toHaveLength(1);
    expect(await getDocumentBinary('d1', testDb)).toBeDefined();

    await deleteCourse('c1', testDb);
    expect(await getAllCourses('u1', testDb)).toHaveLength(0);
    expect(await getAllDocuments('u1', testDb)).toHaveLength(0);
    expect(await getDocumentChunks('d1', testDb)).toHaveLength(0);
    expect(await getDocumentBinary('d1', testDb)).toBeUndefined();
  });
});
