/**
 * The ONLY module that imports `firebase/ai`. Components never talk to the SDK.
 *
 * API usage verified against @firebase/ai 13.4.0 type definitions & implementation:
 *  - getAI(app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens })
 *  - getGenerativeModel(ai, { mode, inCloudParams, onDeviceParams })
 *  - model.initializeDeviceModel(onProgress)  (needs a user gesture; before first request)
 *  - result.response.inferenceSource  -> 'on_device' | 'in_cloud' (InferenceSource enum)
 *  - Structured output: Schema helpers; inCloudParams.generationConfig.{responseMimeType,responseSchema}
 *    and onDeviceParams.promptOptions.responseConstraint
 *  - Default cloud model is gemini-3.5-flash-lite; always included when inCloudParams is set.
 */
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, Schema, type HybridParams } from 'firebase/ai';
import { appCheck, firebaseApp } from '../firebase/app';
import type { HybridMode, RecordedSource } from '../../types/ai';

export type StructuredKind = 'tasks' | 'keyPoints' | 'contradictions' | 'intelligentSearch';

export const DEFAULT_CLOUD_MODEL = 'gemini-3.5-flash-lite';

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
  contradictions: Schema.object({
    properties: {
      summary: Schema.string(),
      contradictions: Schema.array({
        items: Schema.object({
          properties: {
            topic: Schema.string(),
            noteA: Schema.string(),
            claimA: Schema.string(),
            noteB: Schema.string(),
            claimB: Schema.string(),
            severity: Schema.enumString({ enum: ['low', 'medium', 'high'] }),
          },
        }),
      }),
    },
  }),
  intelligentSearch: Schema.object({
    properties: {
      answer: Schema.string(),
      matches: Schema.array({
        items: Schema.object({
          properties: {
            noteId: Schema.string(),
            title: Schema.string(),
            relevance: Schema.string(),
          },
        }),
      }),
    },
  }),
} as const;

let ai: ReturnType<typeof getAI> | null = null;
const getService = () =>
  (ai ??= getAI(firebaseApp, {
    backend: new GoogleAIBackend(),
    ...(appCheck ? { useLimitedUseAppCheckTokens: true } : {}),
  }));

/** Optional override (e.g. from Remote Config). undefined => DEFAULT_CLOUD_MODEL. */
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

  const modelName = cloudModelName ?? DEFAULT_CLOUD_MODEL;
  const params: HybridParams = {
    mode: InferenceMode[mode],
    inCloudParams: {
      model: modelName,
      ...(structured
        ? {
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema: schemas[structured],
            },
          }
        : {}),
    },
    ...(structured
      ? {
          onDeviceParams: {
            promptOptions: { responseConstraint: schemas[structured] },
          },
        }
      : {}),
  };

  const model = getGenerativeModel(getService(), params);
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

/**
 * Normalizes `result.response.inferenceSource`.
 * Note: @firebase/ai returns lowercase `'on_device'` / `'in_cloud'`, while mocks may use uppercase.
 */
export function normalizeSource(raw: unknown): RecordedSource {
  const s = String(raw ?? '').trim().toUpperCase();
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
