import { describe, expect, it } from 'vitest';
import { resolveConflict } from '../src/services/sync/conflictResolver';

describe('resolveConflict (Last Write Wins)', () => {
  it('the newer updatedAt wins', () => {
    expect(resolveConflict(20, 10)).toBe('local');
    expect(resolveConflict(10, 20)).toBe('remote');
  });
  it('ties go to the remote copy so every device converges', () => {
    expect(resolveConflict(10, 10)).toBe('remote');
  });
});
