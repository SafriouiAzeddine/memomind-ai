import { describe, expect, it, vi } from 'vitest';
import { TASK_DEFS } from '../src/services/ai/aiTasks';
import { normalizeSource } from '../src/services/ai/hybridAI';
import { searchNotesLocally } from '../src/services/ai/localSearch';
import { createAIRouter, type RouterDeps } from '../src/services/ai/routerCore';
import type { LocalModelStatus, RecordedSource } from '../src/types/ai';
import type { AIHistoryRecord } from '../src/types/models';
import type { Note } from '../src/types/Note';

function setupRouter(o: {
  status: LocalModelStatus;
  online?: boolean;
  privacyFirst?: boolean;
  cloudFallback?: boolean;
  source?: RecordedSource;
  text?: string;
}) {
  const history: AIHistoryRecord[] = [];
  const generate = vi.fn(async () => ({ text: o.text ?? 'ok', source: o.source ?? ('ON_DEVICE' as RecordedSource) }));
  const state = { status: o.status, downloadProgress: null, lastError: null, checkedAt: 1 };
  const deps: RouterDeps = {
    generate,
    availability: { get: () => state, refresh: async () => state },
    isOnline: () => o.online ?? true,
    getSettings: async () => ({ privacyFirst: o.privacyFirst ?? false, cloudFallback: o.cloudFallback ?? true }),
    recordHistory: async (r) => void history.push(r),
    now: () => 1000,
    newId: () => 'id',
  };
  return { router: createAIRouter(deps), generate, history };
}

describe('normalizeSource', () => {
  it('handles @firebase/ai lowercase enum values and uppercase values', () => {
    expect(normalizeSource('on_device')).toBe('ON_DEVICE');
    expect(normalizeSource('in_cloud')).toBe('IN_CLOUD');
    expect(normalizeSource('ON_DEVICE')).toBe('ON_DEVICE');
    expect(normalizeSource('IN_CLOUD')).toBe('IN_CLOUD');
    expect(normalizeSource(undefined)).toBe('UNKNOWN');
    expect(normalizeSource('something_else')).toBe('UNKNOWN');
  });
});

describe('Module 2, 3, 4 & 5 AI tasks', () => {
  it('strips markdown JSON code fences cleanly for structured tasks', () => {
    const parsed = TASK_DEFS.tasks.parse('```json\n{"tasks":[{"title":"Prepare slides","priority":"high"}]}\n```') as {
      tasks: { title: string; priority: string }[];
    };
    expect(parsed.tasks).toEqual([{ title: 'Prepare slides', priority: 'high' }]);
  });

  it('routes Module 3 Cloud Intelligence tasks strictly to ONLY_IN_CLOUD', async () => {
    const { router, generate } = setupRouter({
      status: 'available',
      online: true,
      source: 'IN_CLOUD',
      text: JSON.stringify({
        summary: 'One budget discrepancy found.',
        contradictions: [
          { topic: 'Budget', noteA: 'Plan A', claimA: '$10k', noteB: 'Plan B', claimB: '$15k', severity: 'high' },
        ],
      }),
    });
    const res = await router.run<{ summary: string; contradictions: unknown[] }>('contradictions', { text: 'notes...' });
    expect(generate.mock.calls[0][0].mode).toBe('ONLY_IN_CLOUD');
    expect(res.data.contradictions).toHaveLength(1);
  });

  it('blocks Module 3 Cloud tasks when offline even if local AI is available', async () => {
    const { router, generate } = setupRouter({ status: 'available', online: false });
    await expect(router.run('compareNotes', { text: 'notes' })).rejects.toMatchObject({ reason: 'cloud-required-offline' });
    await expect(router.run('structuredReport', { text: 'notes' })).rejects.toMatchObject({ reason: 'cloud-required-offline' });
    await expect(router.run('analyzeDocument', { text: 'doc' })).rejects.toMatchObject({ reason: 'cloud-required-offline' });
    await expect(router.run('multiTasks', { text: 'notes' })).rejects.toMatchObject({ reason: 'cloud-required-offline' });
    expect(generate).not.toHaveBeenCalled();
  });

  it('Scenario A: runs intelligentSearch on-device when offline and local model is available', async () => {
    const { router, generate } = setupRouter({
      status: 'available',
      online: false,
      source: 'ON_DEVICE',
      text: JSON.stringify({
        answer: 'The deadline is Friday.',
        matches: [{ noteId: 'n1', title: 'Sprint', relevance: 'Mentions Friday deadline' }],
      }),
    });
    const res = await router.run<{ answer: string; matches: unknown[] }>('intelligentSearch', {
      text: 'Sprint: deadline Friday',
      question: 'When is the deadline?',
    });
    expect(generate.mock.calls[0][0].mode).toBe('ONLY_ON_DEVICE');
    expect(res.source).toBe('ON_DEVICE');
    expect(res.data.matches).toHaveLength(1);
  });
});

describe('Module 5 offline natural-language smart search', () => {
  const sampleNotes: Note[] = [
    {
      id: '1',
      title: 'Réunion Budget Q4',
      content: 'Validation du budget marketing de 15000 euros et date limite le 12 décembre.',
      folder: 'Finance',
      category: 'Réunions',
      tags: ['budget', 'q4'],
      isFavorite: false,
      createdAt: 10,
      updatedAt: 20,
    },
    {
      id: '2',
      title: 'Courses week-end',
      content: 'Acheter du café, des fruits et du pain.',
      folder: 'Perso',
      category: 'Vie quotidienne',
      tags: ['courses'],
      isFavorite: false,
      createdAt: 10,
      updatedAt: 15,
    },
  ];

  it('finds relevant notes from French/English natural language phrases without exact substring match', () => {
    const hits = searchNotesLocally(sampleNotes, 'Quelles notes parlent du budget et de la date limite ?');
    expect(hits).toHaveLength(1);
    expect(hits[0].note.id).toBe('1');
    expect(hits[0].matchedTerms).toContain('budget');
    expect(hits[0].matchedTerms).toContain('limite');
  });
});
