// The temporary Zustand store of Phase 2 is gone: notes now live in IndexedDB.
//   components -> noteService -> noteRepository -> Dexie (IndexedDB)
// This file only keeps the small helpers shared by the notes screens.
import type { Note } from '../../types/Note';

export const UNCATEGORIZED = 'Uncategorized';

export function getCategories(notes: Pick<Note, 'category'>[]): string[] {
  return [...new Set(notes.map((n) => n.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
