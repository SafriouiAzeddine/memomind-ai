/**
 * Public AI API for React code:
 *   aiRouter.plan(type, input)  -> preview (will content leave the device?)
 *   aiRouter.run(type, input)   -> run; result.source is what the SDK reported
 *   modelAvailability           -> status + enable() for the "Enable AI" button
 * Components must not import firebase/ai.
 */
import { db, getAISettings } from '../database/db';
import { getCurrentUserId } from '../firebase/auth';
import { generate } from './hybridAI';
import { modelAvailability } from './modelAvailability';
import { createAIRouter } from './routerCore';

export const aiRouter = createAIRouter({
  generate,
  availability: modelAvailability,
  isOnline: () => (typeof navigator === 'undefined' ? true : navigator.onLine),
  getSettings: () => getAISettings(getCurrentUserId() ?? 'anonymous'),
  recordHistory: async (r) => {
    await db.aiHistory.add({ ...r, userId: getCurrentUserId() ?? 'anonymous', syncStatus: 'pending' });
  },
  now: () => Date.now(),
  newId: () => crypto.randomUUID(),
});

/** "Enable AI" click handler: downloads Gemini Nano via the SDK, then clears any fallback suspension. */
export async function enableLocalAI() {
  const state = await modelAvailability.enable();
  aiRouter.resetLocalSuspension();
  return state;
}

export { modelAvailability };
export * from '../../types/ai';
