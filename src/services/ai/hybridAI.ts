/**
 * The ONLY module that imports `firebase/ai`. Components never talk to the SDK.
 *
 * API usage verified against the official docs on 2026-11-28:
 *  - getAI(app, { backend: new GoogleAIBackend() })
 *  - getGenerativeModel(ai, { mode, inCloudParams, onDeviceParams })
 *  - model.initializeDeviceModel(onProgress)  (needs a user gesture; before first request)
 *  - result.response.inferenceSource  -> 'ON_DEVICE' | 'IN_CLOUD'  (SDK >= 12.5.0)
 *  - Structured output: Schema helpers; inCloudParams.generationConfig.{responseMimeType,responseSchema}
 *    and onDeviceParams.promptOptions.responseConstraint
 *  - Default cloud model is gemini-3.5-flash-lite (SDK >= 13); override via inCloudParams.model
 */
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, Schema } from 'firebase/ai';
import { firebaseApp } from '../firebase/app';
import type { HybridMode, RecordedSource } from '../../types/ai';

export type StructuredKind = 'tasks' | 'keyPoints';

const schemas = {
  tasks: Schema.object({
    properties: {
      tasks: Schema.array({
        items: Schema.object({
          properties: {
            title: Schema.string(),
            priority: Schema.enumString({ enum: ['low', 'medium', 'high'] }),
            dueDate: Schema.string(), // ISO date (YYYY-MM-DD); empty string when none
          },
          optionalProperties: ['dueDate'],
        }),
      }),
    },
  }),
  keyPoints: Schema.object({
    properties: { points: Schema.array({ items: Schema.string() }) },
  }),
} as const;

let ai: ReturnType<typeof getAI> | null = null;
const getService = () => (ai ??= getAI(firebaseApp, { backend: new GoogleAIBackend() }));

/** Optional override (e.g. from Remote Config). undefined => SDK default cloud model. */
let cloudModelName: string | undefined;
type Model = ReturnType<typeof getGenerativeModel>;
const cache = new Map<string, Model>();

export function setCloudModelName(name: string | undefined): void {
  if (name !== cloudModelName) {
    cloudModelName = name;
    cache.clear();
  }
}

/** Model instances carry their config for life, so we cache one per (mode, structured kind). */
function getModel(mode: HybridMode, structured: StructuredKind | null): Model {
  const key = `${mode}:${structured ?? 'text'}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const inCloudParams: Record<string, unknown> = {};
  if (cloudModelName) inCloudParams.model = cloudModelName;
  const params: Record<string, unknown> = { mode: InferenceMode[mode] };

  if (structured) {
    const schema = schemas[structured];
    inCloudParams.generationConfig = { responseMimeType: 'application/json', responseSchema: schema };
    params.onDeviceParams = { promptOptions: { responseConstraint: schema } };
  }
  if (Object.keys(inCloudParams).length) params.inCloudParams = inCloudParams;

  const model = getGenerativeModel(getService(), params as never);
  cache.set(key, model);
  return model;
}

/** Must be called from a click/keypress handler. Triggers/awaits Chrome's Gemini Nano download. */
export async function initializeLocalModel(onProgress: (fraction: number) => void): Promise<void> {
  const model = getModel('PREFER_ON_DEVICE', null);
  await model.initializeDeviceModel(onProgress);
}

export interface GenerateRequest {
  mode: HybridMode;
  prompt: string;
  structured: StructuredKind | null;
}

export function normalizeSource(raw: unknown): RecordedSource {
  const s = String(raw);
  return s === 'ON_DEVICE' || s === 'IN_CLOUD' ? s : 'UNKNOWN';
}

export async function generate(req: GenerateRequest): Promise<{ text: string; source: RecordedSource }> {
  const model = getModel(req.mode, req.structured);
  const result = await model.generateContent(req.prompt);
  return {
    text: result.response.text(),
    // Authoritative: what the SDK says actually ran, not what we asked for.
    source: normalizeSource(result.response.inferenceSource),
  };
}
