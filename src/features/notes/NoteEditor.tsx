import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Check,
  CheckSquare,
  Copy,
  History,
  Languages,
  ListChecks,
  ListTree,
  Loader2,
  PenLine,
  Save,
  Sparkles,
  SpellCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { SourceBadge } from '../../components/ui/SourceBadge';
import { useLocalAIState } from '../../hooks/useLocalAI';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import {
  correctNoteGrammar,
  extractKeyPoints,
  extractTasksFromNote,
  rewriteNote,
  summarizeNote,
  translateNote,
} from '../../services/ai/aiService';
import type { RecordedSource } from '../../services/ai/aiTypes';
import { db, type TaskPriority } from '../../services/database/db';
import type { Note } from '../../types/Note';
import { useAuth } from '../auth/authContext';
import { createTasksBatch, parseNoteLinesToTaskDrafts } from '../tasks/taskService';
import { createNoteForUser, removeNote, saveNote } from './noteService';
import { getCategories, getFolders } from './noteStore';
import { useNotes } from './useNotes';

type AIAction = 'summary' | 'tasks' | 'keyPoints' | 'rewrite' | 'grammar' | 'translate';

interface TaskDraft {
  selected: boolean;
  title: string;
  priority: TaskPriority;
  dueDate: string;
}

type AIOutput =
  | { kind: 'text'; action: 'summary' | 'rewrite' | 'grammar' | 'translate'; title: string; text: string; source: RecordedSource; durationMs: number }
  | { kind: 'points'; title: string; points: string[]; source: RecordedSource; durationMs: number }
  | { kind: 'tasks'; title: string; drafts: TaskDraft[]; source: RecordedSource | 'LOCAL_INDEX'; durationMs: number };

const LANGUAGES = [
  { code: 'en', label: 'English (on-device eligible)' },
  { code: 'fr', label: 'Français (cloud)' },
  { code: 'es', label: 'Español (on-device eligible)' },
  { code: 'ja', label: '日本語 (on-device eligible)' },
  { code: 'de', label: 'Deutsch (cloud)' },
  { code: 'ar', label: 'العربية (cloud)' },
];

const REWRITE_STYLES = ['clear and well-structured', 'concise', 'professional', 'friendly'];

/** Route wrapper: keeps a stable key when a new note transitions into its created ID during auto-save. */
export default function NoteEditor() {
  const { id } = useParams();
  const { notes, loading } = useNotes();
  const existing = id ? notes.find((n) => n.id === id) : undefined;
  const [createdId, setCreatedId] = useState<string | null>(null);

  if (id && loading) return null;

  if (id && !existing) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
        <h1 className="text-base font-semibold text-slate-900">This note no longer exists</h1>
        <Link to="/notes" className="mt-3 inline-block text-sm font-medium text-blue-700 hover:underline">
          Back to all notes
        </Link>
      </div>
    );
  }

  const stableKey = id && id === createdId ? 'new' : id ?? 'new';
  return (
    <EditorForm
      key={stableKey}
      note={existing}
      onCreated={setCreatedId}
    />
  );
}

function serializeFields(fields: { title: string; content: string; folder: string; category: string; tags: string[]; isFavorite: boolean }) {
  return JSON.stringify(fields);
}

function EditorForm({ note, onCreated }: { note?: Note; onCreated: (newId: string) => void }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notes } = useNotes();
  const categories = useMemo(() => getCategories(notes), [notes]);
  const folders = useMemo(() => getFolders(notes), [notes]);
  const ai = useLocalAIState();
  const online = useOnlineStatus();

  const [noteId, setNoteId] = useState<string | null>(note?.id ?? null);
  const [title, setTitle] = useState(note?.title ?? '');
  const [content, setContent] = useState(note?.content ?? '');
  const [folder, setFolder] = useState(note?.folder ?? '');
  const [category, setCategory] = useState(note?.category ?? '');
  const [tags, setTags] = useState<string[]>(note?.tags ?? []);
  const [tagInput, setTagInput] = useState('');
  const [isFavorite, setIsFavorite] = useState(note?.isFavorite ?? false);

  const [error, setError] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(note?.updatedAt ?? null);
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [activeAIAction, setActiveAIAction] = useState<AIAction | null>(null);
  const [targetLanguage, setTargetLanguage] = useState('en');
  const [rewriteStyle, setRewriteStyle] = useState(REWRITE_STYLES[0]);
  const [aiOutput, setAiOutput] = useState<AIOutput | null>(null);
  const [aiError, setAiError] = useState('');
  const [copied, setCopied] = useState(false);
  const [savingTasks, setSavingTasks] = useState(false);
  const [showVersions, setShowVersions] = useState(false);

  const conflictVersions = useLiveQuery(
    async () => {
      if (!noteId) return [];
      const list = await db.noteVersions.where('noteId').equals(noteId).toArray();
      return list.sort((a, b) => b.savedAt - a.savedAt);
    },
    [noteId],
    [],
  );

  const lastSavedRef = useRef(
    serializeFields({
      title: (note?.title ?? '').trim(),
      content: note?.content ?? '',
      folder: (note?.folder ?? '').trim(),
      category: (note?.category ?? '').trim(),
      tags: note?.tags ?? [],
      isFavorite: note?.isFavorite ?? false,
    }),
  );
  const creatingRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const currentFields = useMemo(
    () => ({
      title: title.trim(),
      content,
      folder: folder.trim(),
      category: category.trim(),
      tags,
      isFavorite,
    }),
    [title, content, folder, category, tags, isFavorite],
  );

  const persistNow = useCallback(
    async (explicit = false) => {
      const finalTags = tagInput.trim() ? [...new Set([...tags, tagInput.trim().replace(/^#/, '')])] : tags;
      const fields = {
        title: title.trim(),
        content,
        folder: folder.trim(),
        category: category.trim(),
        tags: finalTags,
        isFavorite,
      };
      if (!fields.title && !fields.content.trim()) {
        if (explicit) setError('Add a title or some content before saving.');
        return;
      }
      const serialized = serializeFields(fields);
      if (!explicit && serialized === lastSavedRef.current) return;

      if (explicit && tagInput.trim()) {
        setTags(finalTags);
        setTagInput('');
      }
      setError('');
      setSaveState('saving');
      try {
        if (noteId) {
          await saveNote(noteId, fields);
        } else {
          if (!user || creatingRef.current) return;
          creatingRef.current = true;
          try {
            const created = await createNoteForUser(user.uid, fields);
            onCreated(created.id);
            setNoteId(created.id);
            navigate(`/notes/${created.id}`, { replace: true });
          } finally {
            creatingRef.current = false;
          }
        }
        lastSavedRef.current = serialized;
        setLastSavedAt(Date.now());
        setSaveState('saved');
        const t = window.setTimeout(() => setSaveState('idle'), 2000);
        timersRef.current.push(t);
      } catch (e) {
        setSaveState('idle');
        setError(e instanceof Error ? e.message : 'The note could not be saved.');
      }
    },
    [tagInput, tags, title, content, folder, category, isFavorite, noteId, user, onCreated, navigate],
  );

  // Debounced Auto-Save (900ms after edits settle)
  useEffect(() => {
    const serialized = serializeFields(currentFields);
    if (serialized === lastSavedRef.current) return;
    if (!currentFields.title && !currentFields.content.trim()) return;

    const timer = window.setTimeout(() => {
      void persistNow(false);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [currentFields, persistNow]);

  const addTag = (raw: string) => {
    const t = raw.trim().replace(/^#/, '');
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagInput('');
  };

  const onTagKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagInput);
    } else if (e.key === 'Backspace' && !tagInput && tags.length) {
      setTags(tags.slice(0, -1));
    }
  };

  const runAI = async (action: AIAction) => {
    if (!content.trim()) {
      setAiError('Write some content first before running an AI action.');
      return;
    }
    setAiError('');
    setNotice('');
    setAiOutput(null);
    setActiveAIAction(action);
    try {
      switch (action) {
        case 'summary': {
          const r = await summarizeNote({ text: content, noteId });
          setAiOutput({ kind: 'text', action: 'summary', title: 'Smart Summary', text: r.summary, source: r.source, durationMs: r.durationMs });
          break;
        }
        case 'tasks': {
          const r = await extractTasksFromNote({ text: content, noteId });
          setAiOutput({
            kind: 'tasks',
            title: 'Extracted Tasks',
            drafts: r.tasks.map((t) => ({ selected: true, title: t.title, priority: t.priority, dueDate: t.dueDate ?? '' })),
            source: r.source,
            durationMs: r.durationMs,
          });
          break;
        }
        case 'keyPoints': {
          const r = await extractKeyPoints({ text: content, noteId });
          setAiOutput({ kind: 'points', title: 'Key Points', points: r.points, source: r.source, durationMs: r.durationMs });
          break;
        }
        case 'rewrite': {
          const r = await rewriteNote({ text: content, style: rewriteStyle, noteId });
          setAiOutput({ kind: 'text', action: 'rewrite', title: `Smart Rewrite (${rewriteStyle})`, text: r.text, source: r.source, durationMs: r.durationMs });
          break;
        }
        case 'grammar': {
          const r = await correctNoteGrammar({ text: content, noteId });
          setAiOutput({ kind: 'text', action: 'grammar', title: 'Text Correction', text: r.text, source: r.source, durationMs: r.durationMs });
          break;
        }
        case 'translate': {
          const r = await translateNote({ text: content, targetLanguage, noteId });
          const langLabel = LANGUAGES.find((l) => l.code === targetLanguage)?.label.split(' ')[0] ?? targetLanguage;
          setAiOutput({ kind: 'text', action: 'translate', title: `Translation (${langLabel})`, text: r.text, source: r.source, durationMs: r.durationMs });
          break;
        }
      }
    } catch (e) {
      console.error('AI action failed:', e);
      setAiError(e instanceof Error ? e.message : 'The AI request failed.');
    } finally {
      setActiveAIAction(null);
    }
  };

  const convertLinesOffline = () => {
    if (!content.trim()) {
      setAiError('Write some lines or checklist items first.');
      return;
    }
    const started = performance.now();
    const parsed = parseNoteLinesToTaskDrafts(content);
    if (parsed.length === 0) {
      setAiError('No actionable lines found in this note.');
      return;
    }
    setAiError('');
    setAiOutput({
      kind: 'tasks',
      title: 'Checklist / Lines Converted to Tasks',
      drafts: parsed.map((d) => ({ selected: !d.done, title: d.title, priority: d.priority, dueDate: '' })),
      source: 'LOCAL_INDEX',
      durationMs: Math.round(performance.now() - started),
    });
  };

  const outputAsPlainText = (out: AIOutput): string => {
    if (out.kind === 'text') return out.text;
    if (out.kind === 'points') return out.points.map((p) => `- ${p}`).join('\n');
    return out.drafts.map((d) => `- [ ] ${d.title} (${d.priority}${d.dueDate ? `, due ${d.dueDate}` : ''})`).join('\n');
  };

  const insertIntoNote = () => {
    if (!aiOutput) return;
    const block = outputAsPlainText(aiOutput);
    setContent((c) => `${c.trimEnd()}\n\n## ${aiOutput.title}\n${block}\n`);
    setAiOutput(null);
    setNotice('Added to note. Auto-save will keep your changes.');
  };

  const replaceNoteContent = () => {
    if (!aiOutput || aiOutput.kind !== 'text') return;
    setContent(aiOutput.text);
    setAiOutput(null);
    setNotice('Note content updated. Auto-save will keep your changes.');
  };

  const copyOutput = async () => {
    if (!aiOutput) return;
    try {
      await navigator.clipboard.writeText(outputAsPlainText(aiOutput));
      setCopied(true);
      const t = window.setTimeout(() => setCopied(false), 1500);
      timersRef.current.push(t);
    } catch {
      setAiError('Copying is not allowed here. Select the text manually.');
    }
  };

  const saveSelectedTasks = async () => {
    if (!aiOutput || aiOutput.kind !== 'tasks' || !user) return;
    const selected = aiOutput.drafts.filter((d) => d.selected && d.title.trim());
    if (selected.length === 0) {
      setAiError('Select at least one task to save.');
      return;
    }
    setSavingTasks(true);
    setAiError('');
    try {
      await createTasksBatch(
        user.uid,
        selected.map((d) => ({
          title: d.title.trim(),
          priority: d.priority,
          dueDate: d.dueDate || null,
          noteId,
        })),
      );
      setAiOutput(null);
      setNotice(`Saved ${selected.length} ${selected.length === 1 ? 'task' : 'tasks'} to Tasks.`);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : 'Could not save tasks.');
    } finally {
      setSavingTasks(false);
    }
  };

  const aiHint =
    ai.status === 'available'
      ? online
        ? 'Hybrid mode (Scenario B): runs on-device via Gemini Nano first; falls back to cloud when needed.'
        : 'Offline local mode (Scenario A): runs completely on-device via Gemini Nano.'
      : online
        ? 'Cloud fallback mode (Scenario C): runs via Firebase AI Logic in the cloud.'
        : 'Offline without local AI: notes auto-save locally; AI resumes when online or local AI is prepared.';

  const timeFormatter = useMemo(() => new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }), []);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/notes" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
          <ArrowLeft size={15} aria-hidden="true" />
          All notes
        </Link>
        <div className="flex items-center gap-3 text-xs text-slate-500" role="status">
          {saveState === 'saving' && (
            <span className="inline-flex items-center gap-1 text-blue-600">
              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
              Auto-saving…
            </span>
          )}
          {saveState === 'saved' && (
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <Check size={12} aria-hidden="true" />
              {online ? 'Auto-saved' : 'Saved offline'}
            </span>
          )}
          {saveState === 'idle' && lastSavedAt && (
            <span>Last saved at {timeFormatter.format(lastSavedAt)}</span>
          )}
          {conflictVersions.length > 0 && (
            <button
              type="button"
              onClick={() => setShowVersions((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 font-medium text-amber-800 hover:bg-amber-100"
            >
              <History size={12} aria-hidden="true" />
              {conflictVersions.length} conflict {conflictVersions.length === 1 ? 'copy' : 'copies'}
            </button>
          )}
        </div>
      </div>

      <h1 className="mt-3 text-xl font-semibold tracking-tight text-slate-900">{noteId ? 'Edit note' : 'New note'}</h1>

      {showVersions && conflictVersions.length > 0 && (
        <section className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-amber-900">Conflict History (Archived Copies)</h2>
            <Button variant="ghost" size="sm" onClick={() => setShowVersions(false)}>
              Close
            </Button>
          </div>
          <div className="mt-3 space-y-2">
            {conflictVersions.map((v) => (
              <div key={v.id} className="rounded-lg border border-amber-200 bg-white p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-900">
                    {v.title || 'Untitled'} ({v.reason === 'conflict-lost-local' ? 'Local copy' : 'Remote copy'})
                  </span>
                  <Button
                    size="sm"
                    onClick={() => {
                      setTitle(v.title);
                      setContent(v.content);
                      setFolder(v.folder ?? '');
                      setCategory(v.category);
                      setTags(v.tags);
                      setShowVersions(false);
                      setNotice('Restored archived copy into editor.');
                    }}
                  >
                    Restore into editor
                  </Button>
                </div>
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-slate-600">{v.content}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mt-4 space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Give your note a title" />

        <Textarea label="Content" value={content} onChange={(e) => setContent(e.target.value)} rows={13} placeholder="Start writing… Changes auto-save locally and sync when online." />

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Input
              label="Folder"
              list="folder-options"
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              placeholder="e.g. Work / Project A"
            />
            <datalist id="folder-options">
              {folders.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>

          <div>
            <Input
              label="Category"
              list="category-options"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Studies"
            />
            <datalist id="category-options">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="tag-input" className="mb-1.5 block text-sm font-medium text-slate-700">
              Tags
            </label>
            <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
              {tags.map((t) => (
                <span key={t} className="inline-flex items-center gap-1 rounded-md bg-slate-100 py-0.5 pl-2 pr-1 text-xs text-slate-700">
                  #{t}
                  <button
                    type="button"
                    onClick={() => setTags(tags.filter((x) => x !== t))}
                    aria-label={`Remove tag ${t}`}
                    className="rounded p-0.5 text-slate-500 hover:bg-slate-200"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
              <input
                id="tag-input"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={onTagKey}
                onBlur={() => tagInput.trim() && addTag(tagInput)}
                placeholder={tags.length ? '' : 'Type a tag, press Enter'}
                className="min-w-20 flex-1 bg-transparent text-sm placeholder:text-slate-400 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Module 2 — On-device AI Assistant Toolbar */}
        <section aria-label="On-device AI Assistant" className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Sparkles size={15} className="text-blue-600" aria-hidden="true" />
              AI Note Assistant
            </h2>
            <span className="text-xs text-slate-500">{aiHint}</span>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" disabled={activeAIAction !== null} onClick={() => void runAI('summary')} icon={<Sparkles size={14} />}>
              Smart Summary
            </Button>
            <Button size="sm" disabled={activeAIAction !== null} onClick={() => void runAI('tasks')} icon={<ListChecks size={14} />}>
              Extract Tasks
            </Button>
            <Button size="sm" disabled={activeAIAction !== null} onClick={() => void runAI('keyPoints')} icon={<ListTree size={14} />}>
              Key Points
            </Button>
            <Button size="sm" disabled={activeAIAction !== null} onClick={() => void runAI('grammar')} icon={<SpellCheck size={14} />}>
              Correct Text
            </Button>
            <Button size="sm" disabled={activeAIAction !== null} onClick={convertLinesOffline} icon={<CheckSquare size={14} />}>
              Lines to Tasks (Instant)
            </Button>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="flex items-center gap-2">
              <select
                aria-label="Rewrite style"
                value={rewriteStyle}
                onChange={(e) => setRewriteStyle(e.target.value)}
                className="h-8 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                {REWRITE_STYLES.map((s) => (
                  <option key={s} value={s}>
                    Style: {s}
                  </option>
                ))}
              </select>
              <Button size="sm" disabled={activeAIAction !== null} onClick={() => void runAI('rewrite')} icon={<PenLine size={14} />}>
                Smart Rewrite
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Target translation language"
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="h-8 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
              <Button size="sm" disabled={activeAIAction !== null} onClick={() => void runAI('translate')} icon={<Languages size={14} />}>
                Translate
              </Button>
            </div>
          </div>

          {activeAIAction && (
            <p role="status" className="mt-3 flex items-center gap-2 text-sm text-slate-600">
              <Loader2 size={15} className="animate-spin text-blue-600" aria-hidden="true" />
              Running {activeAIAction}…
            </p>
          )}
        </section>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        {aiError && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {aiError}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {notice}
          </p>
        )}

        {aiOutput && (
          <section aria-label={aiOutput.title} className="rounded-xl border border-blue-200 bg-blue-50/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">{aiOutput.title}</h2>
              <SourceBadge source={aiOutput.source} />
            </div>

            {aiOutput.kind === 'text' && (
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{aiOutput.text}</p>
            )}

            {aiOutput.kind === 'points' && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-800">
                {aiOutput.points.map((pt, idx) => (
                  <li key={idx}>{pt}</li>
                ))}
              </ul>
            )}

            {aiOutput.kind === 'tasks' && (
              <div className="mt-3 space-y-2">
                {aiOutput.drafts.length === 0 ? (
                  <p className="text-sm text-slate-500">No actionable tasks detected in this note.</p>
                ) : (
                  aiOutput.drafts.map((draft, idx) => (
                    <div key={idx} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2.5">
                      <input
                        type="checkbox"
                        checked={draft.selected}
                        aria-label={`Select task ${draft.title}`}
                        onChange={(e) =>
                          setAiOutput((prev) =>
                            prev && prev.kind === 'tasks'
                              ? {
                                  ...prev,
                                  drafts: prev.drafts.map((d, i) => (i === idx ? { ...d, selected: e.target.checked } : d)),
                                }
                              : prev,
                          )
                        }
                        className="h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <input
                        value={draft.title}
                        onChange={(e) =>
                          setAiOutput((prev) =>
                            prev && prev.kind === 'tasks'
                              ? {
                                  ...prev,
                                  drafts: prev.drafts.map((d, i) => (i === idx ? { ...d, title: e.target.value } : d)),
                                }
                              : prev,
                          )
                        }
                        className="min-w-44 flex-1 rounded border border-slate-200 px-2 py-1 text-sm text-slate-800"
                      />
                      <select
                        value={draft.priority}
                        onChange={(e) =>
                          setAiOutput((prev) =>
                            prev && prev.kind === 'tasks'
                              ? {
                                  ...prev,
                                  drafts: prev.drafts.map((d, i) => (i === idx ? { ...d, priority: e.target.value as TaskPriority } : d)),
                                }
                              : prev,
                          )
                        }
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                      <input
                        type="date"
                        value={draft.dueDate}
                        onChange={(e) =>
                          setAiOutput((prev) =>
                            prev && prev.kind === 'tasks'
                              ? {
                                  ...prev,
                                  drafts: prev.drafts.map((d, i) => (i === idx ? { ...d, dueDate: e.target.value } : d)),
                                }
                              : prev,
                          )
                        }
                        className="rounded border border-slate-200 px-2 py-1 text-xs text-slate-700"
                      />
                    </div>
                  ))
                )}
              </div>
            )}

            <p className="mt-2 text-xs text-slate-500">Took {(aiOutput.durationMs / 1000).toFixed(2)} s.</p>

            <div className="mt-3 flex flex-wrap gap-2">
              {aiOutput.kind === 'tasks' && aiOutput.drafts.length > 0 && (
                <Button variant="primary" size="sm" disabled={savingTasks} onClick={() => void saveSelectedTasks()}>
                  {savingTasks ? 'Saving…' : 'Save selected to Tasks'}
                </Button>
              )}
              {aiOutput.kind === 'text' && (aiOutput.action === 'rewrite' || aiOutput.action === 'grammar' || aiOutput.action === 'translate') && (
                <Button variant="primary" size="sm" onClick={replaceNoteContent}>
                  Replace note content
                </Button>
              )}
              <Button variant={aiOutput.kind === 'points' || (aiOutput.kind === 'text' && aiOutput.action === 'summary') ? 'primary' : 'secondary'} size="sm" onClick={insertIntoNote}>
                Insert below note
              </Button>
              <Button size="sm" onClick={() => void copyOutput()} icon={copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}>
                {copied ? 'Copied' : 'Copy'}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setAiOutput(null)}>
                Dismiss
              </Button>
            </div>
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <Button
            aria-pressed={isFavorite}
            onClick={() => setIsFavorite((v) => !v)}
            icon={<Star size={15} className={isFavorite ? 'fill-amber-400 text-amber-500' : ''} aria-hidden="true" />}
          >
            {isFavorite ? 'Favorited' : 'Favorite'}
          </Button>

          <div className="flex items-center gap-2">
            {noteId && (
              <Button variant="danger" icon={<Trash2 size={15} aria-hidden="true" />} onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            )}
            <Button variant="primary" icon={<Save size={15} aria-hidden="true" />} onClick={() => void persistNow(true)}>
              Save now
            </Button>
          </div>
        </div>
      </div>

      <Modal
        open={confirmDelete}
        title="Delete this note?"
        onClose={() => setConfirmDelete(false)}
        footer={
          <>
            <Button onClick={() => setConfirmDelete(false)}>Keep note</Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (noteId) await removeNote(noteId);
                navigate('/notes', { replace: true });
              }}
            >
              Delete note
            </Button>
          </>
        }
      >
        “{title || 'Untitled'}” will be removed. This cannot be undone.
      </Modal>
    </div>
  );
}
