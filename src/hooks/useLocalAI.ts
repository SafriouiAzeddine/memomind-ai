import { useEffect, useSyncExternalStore } from 'react';
import { modelAvailability } from '../services/ai/modelAvailability';
import type { LocalModelState } from '../services/ai/aiTypes';

/** Live local-model state. Probes Chrome once on first use. */
export function useLocalAIState(): LocalModelState {
  const state = useSyncExternalStore(modelAvailability.subscribe, modelAvailability.get);
  useEffect(() => {
    if (modelAvailability.get().status === 'unknown') void modelAvailability.refresh();
  }, []);
  return state;
}
