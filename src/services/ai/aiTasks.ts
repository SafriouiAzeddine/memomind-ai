import { z } from 'zod';
import type { AIInput, AITaskType } from '../../types/ai';
import type { StructuredKind } from './hybridAI';

export const extractedTasksSchema = z.object({
  tasks: z.array(
    z.object({
      title: z.string().trim().min(1).max(200),
      priority: z.enum(['low', 'medium', 'high']).default('medium'),
      dueDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .or(z.literal('').transform(() => undefined)),
    }),
  ),
});
export type ExtractedTasks = z.infer<typeof extractedTasksSchema>;

export const keyPointsSchema = z.object({ points: z.array(z.string().trim().min(1)).max(30) });
export type KeyPoints = z.infer<typeof keyPointsSchema>;

/**
 * Languages Chrome's on-device model is documented to handle for output text.
 * Translation into anything else is routed to the cloud model (when allowed).
 * Re-check this list against Chrome's docs when the browser version changes.
 */
export const LOCAL_OUTPUT_LANGUAGES = ['en', 'es', 'ja'] as const;

/**
 * Heuristic cap (characters) for on-device input. Chrome's on-device context window is limited;
 * longer notes go to the cloud when allowed. Tune on real hardware.
 */
export const MAX_LOCAL_INPUT_CHARS = 12_000;

export interface TaskDef {
  /** Needs capabilities Gemini Nano lacks (multi-note analysis, chat). Always cloud. */
  cloudOnly: boolean;
  structured: StructuredKind | null;
  build: (i: AIInput) => string;
  /** Parse + validate. Plain-text tasks return the trimmed text. */
  parse: (raw: string) => unknown;
}

const text = (raw: string) => raw.trim();
const json = <T>(schema: z.ZodType<T>) => (raw: string): T => schema.parse(JSON.parse(raw));

export const TASK_DEFS: Record<AITaskType, TaskDef> = {
  summary: {
    cloudOnly: false,
    structured: null,
    build: (i) => `Summarize the following note concisely. Keep the note's language.\n\n${i.text}`,
    parse: text,
  },
  tasks: {
    cloudOnly: false,
    structured: 'tasks',
    build: (i) =>
      `Extract the actionable tasks from this note. Priority is low, medium or high. ` +
      `Use dueDate (YYYY-MM-DD) only if a date is explicit. Return JSON only.\n\n${i.text}`,
    parse: json(extractedTasksSchema),
  },
  keyPoints: {
    cloudOnly: false,
    structured: 'keyPoints',
    build: (i) => `List the key points of this note as short items. Return JSON only.\n\n${i.text}`,
    parse: json(keyPointsSchema),
  },
  rewrite: {
    cloudOnly: false,
    structured: null,
    build: (i) => `Rewrite the text to be clearer and better written. Keep meaning and language. Return only the rewritten text.\n\n${i.text}`,
    parse: text,
  },
  grammar: {
    cloudOnly: false,
    structured: null,
    build: (i) => `Correct spelling and grammar. Change nothing else. Return only the corrected text.\n\n${i.text}`,
    parse: text,
  },
  translate: {
    cloudOnly: false,
    structured: null,
    build: (i) => `Translate the text into ${i.targetLanguage ?? 'English'}. Return only the translation.\n\n${i.text}`,
    parse: text,
  },
  search: {
    cloudOnly: true,
    structured: null,
    build: (i) =>
      `You answer questions using ONLY the notes below. If the answer is not in the notes, say so.\n\n` +
      `Question: ${i.question ?? ''}\n\nNotes:\n${i.text}`,
    parse: text,
  },
};
