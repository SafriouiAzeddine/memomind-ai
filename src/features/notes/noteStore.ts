import { create } from 'zustand';
import type { Note } from '../../types/Note';

interface NoteStore {
  notes: Note[];
  addNote: (note: Note) => void;
  updateNote: (id: string, updates: Partial<Note>) => void;
  deleteNote: (id: string) => void;
}

/**
 * TEMPORARY UI state (in memory, lost on refresh). Phase 3 replaces the actions with the
 * Dexie repositories (notesRepo) so notes persist offline and sync to Firestore.
 * Set to false to start with an empty list.
 */
const SEED_SAMPLE_NOTES = true;

const now = Date.now();
const day = 86_400_000;
const sample: Note[] = [
  {
    id: 'sample-1',
    title: 'Machine Learning: week 3',
    content: 'Gradient descent, learning rate schedules and why feature scaling matters. Review the exercises before Friday.',
    category: 'Studies',
    tags: ['ml', 'course'],
    isFavorite: true,
    createdAt: now - 3 * day,
    updatedAt: now - 3600_000,
  },
  {
    id: 'sample-2',
    title: 'Hackathon checklist',
    content: 'Record the demo video, finish the README, deploy to Firebase Hosting, test on a low-spec laptop.',
    category: 'Projects',
    tags: ['hackathon'],
    isFavorite: false,
    createdAt: now - 2 * day,
    updatedAt: now - day,
  },
  {
    id: 'sample-3',
    title: 'Reading list',
    content: 'Papers on on-device inference and offline-first sync strategies.',
    category: 'Personal',
    tags: ['reading'],
    isFavorite: false,
    createdAt: now - 6 * day,
    updatedAt: now - 5 * day,
  },
];

export const useNoteStore = create<NoteStore>((set) => ({
  notes: SEED_SAMPLE_NOTES ? sample : [],

  addNote: (note) => set((s) => ({ notes: [note, ...s.notes] })),

  updateNote: (id, updates) =>
    set((s) => {
      // Toggling the star alone should not count as an edit of the note's content.
      const onlyFavorite = Object.keys(updates).every((k) => k === 'isFavorite');
      return {
        notes: s.notes.map((n) =>
          n.id === id ? { ...n, ...updates, updatedAt: updates.updatedAt ?? (onlyFavorite ? n.updatedAt : Date.now()) } : n,
        ),
      };
    }),

  deleteNote: (id) => set((s) => ({ notes: s.notes.filter((n) => n.id !== id) })),
}));

export const UNCATEGORIZED = 'Uncategorized';

export function getCategories(notes: Note[]): string[] {
  return [...new Set(notes.map((n) => n.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
