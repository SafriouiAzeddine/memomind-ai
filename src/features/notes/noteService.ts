import { z } from 'zod';
import type { LocalNote } from '../../services/database/db';
import { createNote, deleteNote, updateNote } from '../../services/database/noteRepository';
import { requestSync } from '../../services/sync/syncManager';

export interface NoteInput {
  title: string;
  content: string;
  folder?: string;
  category: string;
  tags: string[];
  isFavorite: boolean;
}

const noteInputSchema = z
  .object({
    title: z.string().trim().max(200, 'The title is limited to 200 characters.'),
    content: z.string().max(100_000, 'The note is too long (100,000 characters maximum).'),
    folder: z.string().trim().max(60, 'The folder name is limited to 60 characters.').default(''),
    category: z.string().trim().max(60, 'The category is limited to 60 characters.'),
    tags: z.array(z.string().trim().min(1).max(40)).max(20, 'Use at most 20 tags.'),
    isFavorite: z.boolean(),
  })
  .refine((v) => v.title !== '' || v.content.trim() !== '', { message: 'Add a title or some content before saving.' });

function validate(input: NoteInput): NoteInput & { folder: string } {
  const parsed = noteInputSchema.safeParse({ ...input, folder: input.folder ?? '' });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'This note is not valid.');
  return parsed.data;
}

/** Validate -> save in IndexedDB (+ queue entry, same transaction) -> ask for a sync. The UI never waits for the cloud. */
export async function createNoteForUser(userId: string, input: NoteInput): Promise<LocalNote> {
  const data = validate(input);
  const now = Date.now();
  const note: LocalNote = {
    id: crypto.randomUUID(),
    userId,
    ...data,
    createdAt: now,
    updatedAt: now,
    version: 1,
    baseVersion: 0,
    syncStatus: 'pending',
  };
  await createNote(note);
  requestSync();
  return note;
}

export async function saveNote(id: string, input: NoteInput): Promise<void> {
  await updateNote(id, validate(input));
  requestSync();
}

export async function setFavorite(id: string, isFavorite: boolean): Promise<void> {
  await updateNote(id, { isFavorite });
  requestSync();
}

export async function removeNote(id: string): Promise<void> {
  await deleteNote(id);
  requestSync();
}
