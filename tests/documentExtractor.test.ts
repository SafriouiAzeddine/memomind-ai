import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createCourse, deleteCourse, getAllCourses } from '../src/services/database/courseRepository';
import { MemoMindDatabase } from '../src/services/database/db';
import { getCourseDocuments, getDocumentChunks } from '../src/services/database/documentRepository';
import {
  buildDocumentChunks,
  detectChaptersFromPages,
  detectDocumentFormat,
  splitTextIntoPages,
} from '../src/services/learning/documentExtractor';
import { importDocumentToCourse } from '../src/services/learning/documentService';

describe('documentExtractor', () => {
  it('detects supported formats and rejects unsupported extensions', () => {
    expect(detectDocumentFormat('lecture.pdf')).toBe('pdf');
    expect(detectDocumentFormat('notes.MD')).toBe('md');
    expect(detectDocumentFormat('outline.markdown')).toBe('md');
    expect(detectDocumentFormat('handout.txt')).toBe('txt');
    expect(detectDocumentFormat('image.png')).toBeNull();
  });

  it('splits text into logical pages, detects chapters, and builds chunks with page metadata', () => {
    const sample = [
      '# Chapter 1: Thermodynamics',
      'First law of thermodynamics states energy conservation across closed systems.',
      '',
      '## 1.2 Entropy',
      'Entropy measures microstate multiplicity and increases in irreversible processes.',
    ].join('\n');

    const pages = splitTextIntoPages(sample, 120);
    expect(pages.length).toBeGreaterThanOrEqual(2);

    const chapters = detectChaptersFromPages(pages);
    expect(chapters.some((c) => c.title.includes('Chapter 1'))).toBe(true);
    expect(chapters.some((c) => c.title.includes('1.2 Entropy'))).toBe(true);

    const chunks = buildDocumentChunks('u1', 'c1', 'd1', pages, chapters, 100, 20);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0].pageNumber).toBe(1);
    expect(chunks[0].sectionTitle).toContain('Chapter 1');
  });
});

describe('course & document repositories', () => {
  it('imports a Markdown file into a course with chunks and cascades course deletion', async () => {
    const testDb = new MemoMindDatabase('course-doc-test');
    const course = await createCourse('u1', { title: 'Physics 101', subject: 'PHYS', color: 'teal' }, testDb);

    const content = '# Chapter 1: Kinematics\nVelocity is the derivative of position with respect to time.';
    const file = new File([content], 'kinematics.md', { type: 'text/markdown' });

    const res = await importDocumentToCourse('u1', course.id, file, undefined, testDb);
    expect(res.document.format).toBe('md');
    expect(res.document.pageCount).toBe(1);
    expect(res.chunkCount).toBeGreaterThan(0);

    const docs = await getCourseDocuments(course.id, testDb);
    expect(docs).toHaveLength(1);
    const chunks = await getDocumentChunks(res.document.id, testDb);
    expect(chunks.length).toBe(res.chunkCount);

    await deleteCourse(course.id, testDb);
    expect(await getAllCourses('u1', testDb)).toHaveLength(0);
    expect(await getCourseDocuments(course.id, testDb)).toHaveLength(0);
    expect(await getDocumentChunks(res.document.id, testDb)).toHaveLength(0);
  });
});
