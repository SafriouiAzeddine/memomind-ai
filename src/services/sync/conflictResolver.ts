import type { NoteData, TaskData } from '../../types/models';

/**
 * CONFLICT STRATEGY (documented in docs/offline-sync.md)
 *
 * A conflict exists when a record was edited locally AND the server copy moved on
 * (server `rev` != the `baseRev` our edit was based on). Rules, in order:
 *
 *  1. Edit beats delete. If one side deleted and the other edited, the edited version survives.
 *  2. Both deleted: stays deleted.
 *  3. Both edited, scalar fields (title, category, favorite, archived): newer `updatedAt` wins.
 *     Ties go to the remote copy, so every device converges on the same result.
 *  4. Tags: union of both sides.
 *  5. Content: if the two contents differ, the newer one is kept in the note and the older one is
 *     saved as a separate "(conflict copy)" note. Text is never silently discarded.
 *
 * Known limit: `updatedAt` comes from device clocks, so a badly skewed clock can pick the wrong
 * "newer" side. Rule 5 means that only changes which copy is the main note, never loses text.
 */
export interface NoteResolution {
  merged: NoteData;
  conflictCopy: NoteData | null;
}

export function resolveNoteConflict(local: NoteData, remote: NoteData, newId: () => string, now = Date.now()): NoteResolution {
  if (local.deletedAt !== null && remote.deletedAt !== null) {
    return { merged: local.updatedAt > remote.updatedAt ? local : remote, conflictCopy: null };
  }
  if (local.deletedAt !== null) return { merged: { ...remote }, conflictCopy: null };
  if (remote.deletedAt !== null) return { merged: { ...local }, conflictCopy: null };

  const localIsNewer = local.updatedAt > remote.updatedAt;
  const newer = localIsNewer ? local : remote;
  const older = localIsNewer ? remote : local;

  const merged: NoteData = {
    ...newer,
    id: remote.id,
    createdAt: Math.min(local.createdAt, remote.createdAt),
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    tags: [...new Set([...local.tags, ...remote.tags])],
    deletedAt: null,
  };

  let conflictCopy: NoteData | null = null;
  if (local.content !== remote.content) {
    conflictCopy = {
      ...older,
      id: newId(),
      title: `${older.title || 'Untitled'} (conflict copy)`,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
  }
  return { merged, conflictCopy };
}

/** Tasks are small: edit beats delete, otherwise newer `updatedAt` wins (ties to remote). */
export function resolveTaskConflict(local: TaskData, remote: TaskData): TaskData {
  if (local.deletedAt !== null && remote.deletedAt !== null) return local.updatedAt > remote.updatedAt ? local : remote;
  if (local.deletedAt !== null) return { ...remote };
  if (remote.deletedAt !== null) return { ...local };
  return local.updatedAt > remote.updatedAt ? { ...local } : { ...remote };
}
