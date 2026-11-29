/**
 * CONFLICT STRATEGY: Last Write Wins, with version check and history.
 *
 * A conflict exists when a record was edited on this device AND the server copy moved on
 * (server `version` != the `baseVersion` our edit was based on). Then:
 *   1. The copy with the newer `updatedAt` wins. Ties go to the server copy, so all devices converge.
 *   2. The losing note copy is saved in the local `noteVersions` table (last 10 per note),
 *      so text is never silently lost.
 * This also covers deletions: a delete is just an edit that sets `deletedAt`.
 *
 * Known limit: `updatedAt` is the device clock. A badly wrong clock can make an older edit win.
 */
export type Winner = 'local' | 'remote';

export function resolveConflict(localUpdatedAt: number, remoteUpdatedAt: number): Winner {
  return localUpdatedAt > remoteUpdatedAt ? 'local' : 'remote';
}

export const MAX_VERSIONS_PER_NOTE = 10;
