import { describe, expect, it } from 'vitest';
import { resolveNoteConflict, resolveTaskConflict } from '../src/services/sync/conflictResolver';
import type { NoteData, TaskData } from '../src/types/models';

const note = (o: Partial<NoteData> = {}): NoteData => ({
  id: 'n1', title: 'T', content: 'c', category: null, tags: [], favorite: false, archived: false,
  createdAt: 1, updatedAt: 10, deletedAt: null, ...o,
});

describe('resolveNoteConflict', () => {
  it('edit beats delete (either direction)', () => {
    expect(resolveNoteConflict(note({ deletedAt: 5 }), note({ content: 'remote edit' }), () => 'x').merged.deletedAt).toBeNull();
    expect(resolveNoteConflict(note({ content: 'local edit' }), note({ deletedAt: 5 }), () => 'x').merged.content).toBe('local edit');
  });
  it('different content: newer wins, older preserved as conflict copy', () => {
    const r = resolveNoteConflict(note({ content: 'L', updatedAt: 20 }), note({ content: 'R', updatedAt: 10 }), () => 'copy1', 99);
    expect(r.merged.content).toBe('L');
    expect(r.conflictCopy).toMatchObject({ id: 'copy1', content: 'R', title: 'T (conflict copy)' });
  });
  it('tie goes to remote; tags are unioned', () => {
    const r = resolveNoteConflict(note({ content: 'L', tags: ['a'] }), note({ content: 'R', tags: ['b'] }), () => 'c');
    expect(r.merged.content).toBe('R');
    expect(r.merged.tags.sort()).toEqual(['a', 'b']);
  });
  it('same content: no copy', () => {
    expect(resolveNoteConflict(note({ title: 'A', updatedAt: 20 }), note({ title: 'B' }), () => 'c').conflictCopy).toBeNull();
  });
});

describe('resolveTaskConflict', () => {
  const task = (o: Partial<TaskData> = {}): TaskData => ({
    id: 't', title: 'x', noteId: null, priority: 'low', status: 'todo', dueDate: null, createdAt: 1, updatedAt: 10, deletedAt: null, ...o,
  });
  it('newer wins; edit beats delete', () => {
    expect(resolveTaskConflict(task({ status: 'done', updatedAt: 20 }), task()).status).toBe('done');
    expect(resolveTaskConflict(task({ deletedAt: 5 }), task({ title: 'kept' })).title).toBe('kept');
  });
});
