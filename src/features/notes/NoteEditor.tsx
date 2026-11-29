import { useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ArrowLeft, Check, Cloud, Copy, Cpu, Loader2, Save, Sparkles, Star, Trash2, X } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useLocalAIState } from '../../hooks/useLocalAI';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { summarizeNote } from '../../services/ai/aiService';
import type { SummaryResult } from '../../services/ai/aiTypes';
import type { Note } from '../../types/Note';
import { useAuth } from '../auth/authContext';
import { createNoteForUser, removeNote, saveNote } from './noteService';
import { getCategories } from './noteStore';
import { useNotes } from './useNotes';

/** Route wrapper: remounts the form when the note id changes, so drafts never leak between notes. */
export default function NoteEditor() {
  const { id } = useParams();
  const { notes, loading } = useNotes();
  const existing = id ? notes.find((n) => n.id === id) : undefined;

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
  return <EditorForm key={id ?? 'new'} note={existing} />;
}

function EditorForm({ note }: { note?: Note }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notes } = useNotes();
  const categories = useMemo(() => getCategories(notes), [notes]);
  const ai = useLocalAIState();
  const online = useOnlineStatus();

  const [title, setTitle] = useState(note?.title ?? '');
  const [content, setContent] = useState(note?.content ?? '');
  const [category, setCategory] = useState(note?.category ?? '');
  const [tags, setTags] = useState<string[]>(note?.tags ?? []);
  const [tagInput, setTagInput] = useState('');
  const [isFavorite, setIsFavorite] = useState(note?.isFavorite ?? false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [summary, setSummary] = useState<SummaryResult | null>(null);
  const [aiError, setAiError] = useState('');
  const [copied, setCopied] = useState(false);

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

  const save = async () => {
    if (!title.trim() && !content.trim()) {
      setError('Add a title or some content before saving.');
      return;
    }
    setError('');
    const finalTags = tagInput.trim() ? [...new Set([...tags, tagInput.trim().replace(/^#/, '')])] : tags;
    const fields = { title: title.trim(), content, category: category.trim(), tags: finalTags, isFavorite };
    setTags(finalTags);
    setTagInput('');

    try {
      if (note) {
        await saveNote(note.id, fields);
        setSaved(true);
        window.setTimeout(() => setSaved(false), 2000);
      } else {
        if (!user) throw new Error('Sign in to save notes.');
        const created = await createNoteForUser(user.uid, fields);
        navigate(`/notes/${created.id}`, { replace: true });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The note could not be saved.');
    }
  };

  const runSummary = async () => {
    if (!content.trim()) {
      setAiError('Write some content first, then summarize.');
      return;
    }
    setAiError('');
    setNotice('');
    setSummary(null);
    setSummarizing(true);
    try {
      setSummary(await summarizeNote({ text: content, noteId: note?.id ?? null }));
    } catch (e) {
      // Log the technical error (never the note text). Cloud failures are often App Check or Firebase config.
      console.error('Summarize failed:', e);
      // AIUnavailableError and AIOutputError already carry a user-readable message.
      setAiError(e instanceof Error ? e.message : 'The summary could not be created.');
    } finally {
      setSummarizing(false);
    }
  };

  /** Adds the summary after the original text. Nothing is saved until the user clicks Save. */
  const insertSummary = () => {
    if (!summary) return;
    setContent((c) => `${c.trimEnd()}\n\nSummary\n${summary.summary}\n`);
    setSummary(null);
    setNotice('Summary added at the end of the note. Click Save to keep it.');
  };

  const copySummary = async () => {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summary.summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setAiError('Copying is not allowed here. Select the text and copy it manually.');
    }
  };

  const aiHint =
    ai.status === 'available'
      ? "Runs on your device when possible. If it can't, the note text is sent to Google's cloud model."
      : online
        ? "Runs in the cloud: the note text is sent to Google's Gemini model."
        : 'AI needs an Internet connection or a prepared local model. Your notes still work offline.';

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/notes" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft size={15} aria-hidden="true" />
        All notes
      </Link>

      <h1 className="mt-3 text-xl font-semibold tracking-tight text-slate-900">{note ? 'Edit note' : 'New note'}</h1>

      <div className="mt-5 space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Give your note a title" />

        <Textarea label="Content" value={content} onChange={(e) => setContent(e.target.value)} rows={14} placeholder="Start writing…" />

        <div className="grid gap-5 sm:grid-cols-2">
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
                className="min-w-24 flex-1 bg-transparent text-sm placeholder:text-slate-400 focus:outline-none"
              />
            </div>
          </div>
        </div>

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
          <p role="status" className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            {notice}
          </p>
        )}

        {summarizing && (
          <p role="status" className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 size={15} className="animate-spin" aria-hidden="true" />
            Creating your summary…
          </p>
        )}

        {summary && (
          <section aria-label="Summary" className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Summary</h2>
              {summary.source === 'ON_DEVICE' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                  <Cpu size={13} aria-hidden="true" />
                  Ran on your device
                </span>
              )}
              {summary.source === 'IN_CLOUD' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                  <Cloud size={13} aria-hidden="true" />
                  Ran in the cloud
                </span>
              )}
              {summary.source === 'UNKNOWN' && (
                <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600">Source not reported</span>
              )}
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{summary.summary}</p>
            <p className="mt-2 text-xs text-slate-500">
              {summary.source === 'IN_CLOUD'
                ? "Your note text was sent to Google's cloud model for this request. "
                : summary.source === 'ON_DEVICE'
                  ? 'Your note text stayed on this device. '
                  : ''}
              Took {(summary.durationMs / 1000).toFixed(1)} s.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={insertSummary}>
                Insert into note
              </Button>
              <Button size="sm" onClick={copySummary} icon={copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}>
                {copied ? 'Copied' : 'Copy'}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setSummary(null)}>
                Dismiss
              </Button>
            </div>
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap gap-2">
            <Button
              aria-pressed={isFavorite}
              onClick={() => setIsFavorite((v) => !v)}
              icon={<Star size={15} className={isFavorite ? 'fill-amber-400 text-amber-500' : ''} aria-hidden="true" />}
            >
              {isFavorite ? 'Favorited' : 'Favorite'}
            </Button>
            <Button
              onClick={runSummary}
              disabled={summarizing}
              icon={
                summarizing ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />
              }
            >
              {summarizing ? 'Summarizing…' : 'Summarize Note'}
            </Button>
          </div>

          <p className="basis-full text-xs text-slate-400">{aiHint}</p>
          <div className="flex items-center gap-2">
            {saved && (
              <span role="status" className="text-sm text-emerald-700">
                Saved
              </span>
            )}
            {note && (
              <Button variant="danger" icon={<Trash2 size={15} aria-hidden="true" />} onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            )}
            <Button variant="primary" icon={<Save size={15} aria-hidden="true" />} onClick={save}>
              Save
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
                if (note) await removeNote(note.id);
                navigate('/notes', { replace: true });
              }}
            >
              Delete note
            </Button>
          </>
        }
      >
        “{note?.title || 'Untitled'}” will be removed. This cannot be undone.
      </Modal>
    </div>
  );
}
