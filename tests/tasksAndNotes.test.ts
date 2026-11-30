import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { parseNoteLinesToTaskDrafts } from '../src/features/tasks/taskService';
import { createModelAvailability } from '../src/services/ai/modelAvailability';
import { MemoMindDatabase } from '../src/services/database/db';
import { createNote, getAllNotes } from '../src/services/database/noteRepository';

describe('parseNoteLinesToTaskDrafts', () => {
  it('extracts markdown checkboxes and bullet lines with inferred priority', () => {
    const drafts = parseNoteLinesToTaskDrafts(`
- [ ] Urgent: deploy Firebase rules
- [x] Already finished item
* Review presentation slides
1. Optional cleanup later
`);
    expect(drafts).toEqual([
      { title: 'Urgent: deploy Firebase rules', priority: 'high', done: false },
      { title: 'Already finished item', priority: 'medium', done: true },
      { title: 'Review presentation slides', priority: 'medium', done: false },
      { title: 'Optional cleanup later', priority: 'low', done: false },
    ]);
  });
});

describe('Note folder persistence', () => {
  it('stores and retrieves folder field in IndexedDB', async () => {
    const db = new MemoMindDatabase('folder-test-db');
    await createNote(
      {
        id: 'n-folder',
        userId: 'u1',
        title: 'Architecture',
        content: 'Notes content',
        folder: 'Work / Hackathon',
        category: 'Engineering',
        tags: ['hybrid'],
        isFavorite: true,
        createdAt: 100,
        updatedAt: 100,
        version: 1,
        baseVersion: 0,
        syncStatus: 'pending',
      },
      db,
    );
    const notes = await getAllNotes('u1', db);
    expect(notes).toHaveLength(1);
    expect(notes[0].folder).toBe('Work / Hackathon');
  });
});

describe('modelAvailability download guard', () => {
  it('does not overwrite downloading status when refresh() runs mid-download', async () => {
    let resolveInit!: () => void;
    const avail = createModelAvailability({
      assess: async () => ({
        isChromeDesktop: true,
        chromeMajor: 141,
        meetsMinVersion: true,
        deviceMemoryGB: 8,
        hardwareConcurrency: 8,
        storageHeadroomGB: 50,
        hardwareEstimate: 'unknown',
        notes: [],
        localModelStatus: 'downloadable',
        checkedAt: 1,
      }),
      initialize: () =>
        new Promise<void>((res) => {
          resolveInit = res;
        }),
      now: () => 2,
    });

    const enablePromise = avail.enable();
    expect(avail.get().status).toBe('downloading');
    const refreshed = await avail.refresh();
    expect(refreshed.status).toBe('downloading');
    resolveInit();
    await enablePromise;
  });
});
