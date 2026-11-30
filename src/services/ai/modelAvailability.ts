import type { LocalModelState, LocalModelStatus } from '../../types/ai';
import { assessDevice, type DeviceCapabilityReport } from './deviceCapabilityService';

type Listener = (state: LocalModelState) => void;

export interface ModelAvailabilityDeps {
  assess: () => Promise<DeviceCapabilityReport>;
  /** Calls the SDK's initializeDeviceModel(). Must be invoked from a user gesture. */
  initialize: (onProgress: (fraction: number) => void) => Promise<void>;
  now: () => number;
}

export function createModelAvailability(deps: ModelAvailabilityDeps) {
  let state: LocalModelState = { status: 'unknown', downloadProgress: null, lastError: null, checkedAt: null };
  let report: DeviceCapabilityReport | null = null;
  const listeners = new Set<Listener>();
  let enabling: Promise<LocalModelState> | null = null;

  const set = (patch: Partial<LocalModelState>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l(state));
  };

  async function refresh(): Promise<LocalModelState> {
    report = await deps.assess();
    // Do not clobber an in-progress download with a stale probe result.
    if (enabling && state.status === 'downloading') {
      set({ checkedAt: deps.now() });
      return state;
    }
    set({ status: report.localModelStatus, checkedAt: deps.now() });
    return state;
  }

  /**
   * "Enable AI" button handler. Single-flight so double clicks do not start two downloads.
   * On failure the status is re-probed (authoritative) and the error is kept for the UI.
   */
  function enable(): Promise<LocalModelState> {
    if (enabling) return enabling;
    enabling = (async () => {
      set({ status: 'downloading', downloadProgress: 0, lastError: null });
      try {
        await deps.initialize((f) => set({ status: 'downloading', downloadProgress: f }));
        set({ downloadProgress: null });
      } catch (e) {
        set({ downloadProgress: null, lastError: e instanceof Error ? e.message : String(e) });
      }
      return refresh();
    })().finally(() => {
      enabling = null;
    });
    return enabling;
  }

  return {
    get: (): LocalModelState => state,
    getReport: () => report,
    refresh,
    enable,
    isUsable: (): boolean => state.status === 'available',
    /** True when we should not even try the local model (no repeated init attempts). */
    isKnownUnusable: (s: LocalModelStatus = state.status): boolean =>
      s === 'unsupported-browser' || s === 'unavailable',
    subscribe(l: Listener): () => void {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

/** App-wide instance. The Firebase SDK is imported lazily so this file stays testable without Firebase config. */
export const modelAvailability = createModelAvailability({
  assess: () => assessDevice(),
  initialize: async (onProgress) => {
    const { initializeLocalModel } = await import('./hybridAI');
    await initializeLocalModel(onProgress);
  },
  now: () => Date.now(),
});
