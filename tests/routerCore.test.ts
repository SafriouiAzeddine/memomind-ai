import { describe, expect, it, vi } from 'vitest';
import { createAIRouter, type RouterDeps } from '../src/services/ai/routerCore';
import { AIUnavailableError, type LocalModelStatus, type RecordedSource } from '../src/types/ai';
import type { AIHistoryRecord } from '../src/types/models';

function setup(o: {
  status: LocalModelStatus;
  online?: boolean;
  privacyFirst?: boolean;
  cloudFallback?: boolean;
  /** What the (mocked) SDK reports for the request. */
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
const input = { text: 'Buy milk tomorrow' };

describe('hybrid routing matrix (mocked environments; NOT proof of real hardware support)', () => {
  it('T1 compatible + local available + online -> PREFER_ON_DEVICE, records ON_DEVICE', async () => {
    const { router, generate, history } = setup({ status: 'available', source: 'ON_DEVICE' });
    const r = await router.run('summary', input);
    expect(generate.mock.calls[0][0].mode).toBe('PREFER_ON_DEVICE');
    expect(r.source).toBe('ON_DEVICE');
    expect(history[0].source).toBe('ON_DEVICE');
  });

  it('T2 unusable local (unavailable) + online -> ONLY_IN_CLOUD, no local attempt', async () => {
    const { router, generate, history } = setup({ status: 'unavailable', source: 'IN_CLOUD' });
    const r = await router.run('summary', input);
    expect(generate.mock.calls[0][0].mode).toBe('ONLY_IN_CLOUD');
    expect(r.source).toBe('IN_CLOUD');
    expect(history[0].source).toBe('IN_CLOUD');
  });

  it('T4 unsupported browser + online -> cloud', async () => {
    const { router, generate } = setup({ status: 'unsupported-browser', source: 'IN_CLOUD' });
    await router.run('summary', input);
    expect(generate.mock.calls[0][0].mode).toBe('ONLY_IN_CLOUD');
  });

  it('T5 local looked available but SDK fell back to cloud -> records IN_CLOUD (the real source)', async () => {
    const { router, history } = setup({ status: 'available', source: 'IN_CLOUD' });
    const r = await router.run('summary', input);
    expect(r.source).toBe('IN_CLOUD');
    expect(history[0].source).toBe('IN_CLOUD');
  });

  it('T5b stops trying local after repeated fallbacks', async () => {
    const { router, generate } = setup({ status: 'available', source: 'IN_CLOUD' });
    await router.run('summary', input);
    await router.run('summary', input);
    await router.run('summary', input);
    expect(generate.mock.calls.map((c) => c[0].mode)).toEqual(['PREFER_ON_DEVICE', 'PREFER_ON_DEVICE', 'ONLY_IN_CLOUD']);
  });

  it('T6 local available + offline -> ONLY_ON_DEVICE (no cloud attempt)', async () => {
    const { router, generate } = setup({ status: 'available', online: false });
    await router.run('summary', input);
    expect(generate.mock.calls[0][0].mode).toBe('ONLY_ON_DEVICE');
  });

  it('T7 no local + offline -> AI unavailable, nothing sent', async () => {
    const { router, generate } = setup({ status: 'unavailable', online: false });
    await expect(router.run('summary', input)).rejects.toMatchObject({ reason: 'offline-no-local' });
    expect(generate).not.toHaveBeenCalled();
  });

  it('cloud-only task (multi-note search) goes to cloud even when local is available', async () => {
    const { router, generate } = setup({ status: 'available', source: 'IN_CLOUD' });
    await router.run('search', { text: 'notes', question: 'q' });
    expect(generate.mock.calls[0][0].mode).toBe('ONLY_IN_CLOUD');
  });

  it('Privacy First never reaches the cloud', async () => {
    const a = setup({ status: 'unavailable', privacyFirst: true });
    await expect(a.router.run('summary', input)).rejects.toBeInstanceOf(AIUnavailableError);
    expect(a.generate).not.toHaveBeenCalled();
    const b = setup({ status: 'available', privacyFirst: true });
    await b.router.run('summary', input);
    expect(b.generate.mock.calls[0][0].mode).toBe('ONLY_ON_DEVICE');
    const c = setup({ status: 'available', privacyFirst: true });
    await expect(c.router.run('search', { text: 'n', question: 'q' })).rejects.toMatchObject({ reason: 'cloud-required-blocked' });
  });

  it('long input goes to cloud when allowed', async () => {
    const { router, generate } = setup({ status: 'available', source: 'IN_CLOUD' });
    await router.run('summary', { text: 'x'.repeat(20000) });
    expect(generate.mock.calls[0][0].mode).toBe('ONLY_IN_CLOUD');
  });

  it('validates structured output with Zod; bad JSON throws but the inference is still recorded', async () => {
    const good = setup({ status: 'available', text: JSON.stringify({ tasks: [{ title: 'Buy milk', priority: 'high' }] }) });
    const r = await good.router.run<{ tasks: { title: string }[] }>('tasks', input);
    expect(r.data.tasks[0].title).toBe('Buy milk');
    const bad = setup({ status: 'available', text: 'not json' });
    await expect(bad.router.run('tasks', input)).rejects.toMatchObject({ name: 'AIOutputError' });
    expect(bad.history).toHaveLength(1);
  });

  it('SDK failure -> AIUnavailableError(sdk-error), nothing recorded', async () => {
    const { router, generate, history } = setup({ status: 'available' });
    generate.mockRejectedValueOnce(new Error('network'));
    await expect(router.run('summary', input)).rejects.toMatchObject({ reason: 'sdk-error' });
    expect(history).toHaveLength(0);
  });
});
