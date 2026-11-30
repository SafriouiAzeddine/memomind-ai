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

export const contradictionsSchema = z.object({
  summary: z.string().trim().min(1),
  contradictions: z.array(
    z.object({
      topic: z.string().trim().min(1),
      noteA: z.string().trim().min(1),
      claimA: z.string().trim().min(1),
      noteB: z.string().trim().min(1),
      claimB: z.string().trim().min(1),
      severity: z.enum(['low', 'medium', 'high']).default('medium'),
    }),
  ),
});
export type ContradictionsResult = z.infer<typeof contradictionsSchema>;

export const intelligentSearchSchema = z.object({
  answer: z.string().trim().min(1),
  matches: z.array(
    z.object({
      noteId: z.string().trim().min(1),
      title: z.string().trim().min(1),
      relevance: z.string().trim().min(1),
    }),
  ),
});
export type IntelligentSearchAIResult = z.infer<typeof intelligentSearchSchema>;

/**
 * Languages Chrome's on-device model is documented to handle for output text.
 * Translation into anything else is routed to the cloud model (when allowed).
 */
export const LOCAL_OUTPUT_LANGUAGES = ['en', 'es', 'ja'] as const;

/**
 * Heuristic cap (characters) for on-device input. Chrome's on-device context window is limited;
 * longer notes go to the cloud when allowed.
 */
export const MAX_LOCAL_INPUT_CHARS = 12_000;

export interface TaskDef {
  /** Needs capabilities Gemini Nano lacks (multi-note analysis, long docs). Always cloud. */
  cloudOnly: boolean;
  structured: StructuredKind | null;
  build: (i: AIInput) => string;
  /** Parse + validate. Plain-text tasks return the trimmed text. */
  parse: (raw: string) => unknown;
}

const text = (raw: string) => raw.trim();

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return match ? match[1].trim() : trimmed;
}

const json = <T>(schema: z.ZodType<T>) => (raw: string): T => schema.parse(JSON.parse(stripJsonFences(raw)));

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
    build: (i) => `List the key points of this note as short items in the note's language. Return JSON only.\n\n${i.text}`,
    parse: json(keyPointsSchema),
  },
  rewrite: {
    cloudOnly: false,
    structured: null,
    build: (i) =>
      `Rewrite the text to be clearer, well-structured, and better written${i.style ? ` in a ${i.style} style` : ''}. ` +
      `Keep the original meaning and language. Return only the rewritten text.\n\n${i.text}`,
    parse: text,
  },
  grammar: {
    cloudOnly: false,
    structured: null,
    build: (i) => `Correct spelling, grammar, and punctuation errors while keeping the original meaning, tone, and language. Return only the corrected text.\n\n${i.text}`,
    parse: text,
  },
  translate: {
    cloudOnly: false,
    structured: null,
    build: (i) => `Translate the text into ${i.targetLanguage ?? 'English'}. Preserve formatting and meaning. Return only the translation.\n\n${i.text}`,
    parse: text,
  },
  search: {
    cloudOnly: true,
    structured: null,
    build: (i) =>
      `You answer questions using ONLY the notes below. Cite the note titles you rely on. If the answer is not in the notes, say so clearly.\n\n` +
      `Question: ${i.question ?? ''}\n\nNotes:\n${i.text}`,
    parse: text,
  },
  analyzeDocument: {
    cloudOnly: true,
    structured: null,
    build: (i) =>
      `Analyze the following long document thoroughly in its own language. Provide:\n` +
      `1. Executive overview\n2. Main sections & themes\n3. Key facts, figures, and decisions\n4. Open questions or risks\n5. Recommended next steps\n\n` +
      `Document:\n${i.text}`,
    parse: text,
  },
  compareNotes: {
    cloudOnly: true,
    structured: null,
    build: (i) =>
      `Compare the notes below in their primary language. Highlight:\n` +
      `- Common themes & agreements\n- Key differences in perspective, data, or scope\n- Complementary insights\n- Overall synthesis\n\n` +
      `Notes:\n${i.text}`,
    parse: text,
  },
  contradictions: {
    cloudOnly: true,
    structured: 'contradictions',
    build: (i) =>
      `Analyze the notes below and identify any contradictions, conflicting numbers, dates, claims, or decisions between different notes. ` +
      `If none exist, return an empty contradictions array and explain in summary. Return JSON only.\n\nNotes:\n${i.text}`,
    parse: json(contradictionsSchema),
  },
  structuredReport: {
    cloudOnly: true,
    structured: null,
    build: (i) =>
      `Generate a clear, well-structured professional report from the notes below${i.question ? ` focused on: ${i.question}` : ''}. ` +
      `Include a title, executive summary, organized sections, key takeaways, and recommended actions. Use the notes' language.\n\nNotes:\n${i.text}`,
    parse: text,
  },
  multiTasks: {
    cloudOnly: true,
    structured: 'tasks',
    build: (i) =>
      `Extract and consolidate all actionable tasks across the notes below. Deduplicate overlapping tasks, assign priority (low, medium, high), ` +
      `and include dueDate (YYYY-MM-DD) only when explicitly mentioned. Return JSON only.\n\nNotes:\n${i.text}`,
    parse: json(extractedTasksSchema),
  },
  intelligentSearch: {
    cloudOnly: false,
    structured: 'intelligentSearch',
    build: (i) =>
      `Search the notes below for this natural-language query: "${i.question ?? ''}". ` +
      `Provide a concise direct answer in the query's language based strictly on the notes, and list the matching noteId, title, and a short explanation of relevance. ` +
      `Only use noteId values present in the notes below. Return JSON only.\n\nNotes:\n${i.text}`,
    parse: json(intelligentSearchSchema),
  },
};
