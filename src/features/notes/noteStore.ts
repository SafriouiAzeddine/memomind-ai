import type { Note } from '../../types/Note';

export const UNCATEGORIZED = 'Uncategorized';
export const UNFILED = 'General';

export function getCategories(notes: Pick<Note, 'category'>[]): string[] {
  return [...new Set(notes.map((n) => n.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function getFolders(notes: Pick<Note, 'folder'>[]): string[] {
  return [...new Set(notes.map((n) => (n.folder ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function getAllTags(notes: Pick<Note, 'tags'>[]): string[] {
  return [...new Set(notes.flatMap((n) => n.tags.map((t) => t.trim()).filter(Boolean)))].sort((a, b) => a.localeCompare(b));
}
