import { useMemo, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Cloud,
  Cpu,
  FilePlus2,
  FileText,
  GitCompare,
  Loader2,
  MessageSquareText,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { SourceBadge } from '../../components/ui/SourceBadge';
import { useAISettings } from '../../hooks/useAISettings';
import { useLocalAIState } from '../../hooks/useLocalAI';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import {
  analyzeLongDocument,
  askNotesQuestion,
  compareNotes,
  describeExecutionScenario,
  detectContradictions,
  generateStructuredReport,
  intelligentSearchNotes,
  summarizeNote,
  extractKeyPoints,
  rewriteNote,
  correctNoteGrammar,
  translateNote,
} from '../../services/ai/aiService';
import type {
  ContradictionsAnalysisResult,
  IntelligentSearchOutcome,
  RecordedSource,
} from '../../services/ai/aiTypes';
import { useAuth } from '../auth/authContext';
import { createNoteForUser } from '../notes/noteService';
import { useNotes } from '../notes/useNotes';

type Tab = 'search' | 'cloud' | 'note';

export default function AIAssistantPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { notes } = useNotes();
  const localAI = useLocalAIState();
  const online = useOnlineStatus();
  const { settings } = useAISettings();
  const scenario = useMemo(() => describeExecutionScenario(localAI, online, settings), [localAI, online, settings]);

  const [tab, setTab] = useState<Tab>('search');

  // Tab 1: Intelligent Search (Module 5)
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<IntelligentSearchOutcome | null>(null);
  const [searchError, setSearchError] = useState('');

  // Tab 2: Cloud AI Intelligence (Module 3)
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [question, setQuestion] = useState('');
  const [reportTopic, setReportTopic] = useState('');
  const [longDocText, setLongDocText] = useState('');
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState('');
  const [cloudResult, setCloudResult] = useState<
    | { kind: 'text'; title: string; text: string; source: RecordedSource; durationMs: number; saveable?: boolean }
    | { kind: 'contradictions'; title: string; data: ContradictionsAnalysisResult }
    | null
  >(null);
  const [savingReport, setSavingReport] = useState(false);

  // Tab 3: Single-note quick studio (Module 2)
  const [singleNoteId, setSingleNoteId] = useState('');
  const [singleBusy, setSingleBusy] = useState(false);
  const [singleError, setSingleError] = useState('');
  const [targetLang, setTargetLang] = useState('en');
  const [singleResult, setSingleResult] = useState<{ title: string; text: string; source: RecordedSource; durationMs: number } | null>(null);

  const selectedNotes = useMemo(() => notes.filter((n) => selectedIds.includes(n.id)), [notes, selectedIds]);
  const singleNote = useMemo(() => notes.find((n) => n.id === singleNoteId) ?? notes[0], [notes, singleNoteId]);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchError('');
    try {
      setSearchResult(await intelligentSearchNotes(notes, searchQuery));
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Intelligent search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setLongDocText(text.slice(0, 200_000));
  };

  const runCloudTask = async (kind: 'compare' | 'contradictions' | 'report' | 'qa' | 'longdoc') => {
    setCloudError('');
    setCloudResult(null);
    setCloudBusy(true);
    try {
      if (kind === 'compare') {
        const res = await compareNotes(selectedNotes);
        setCloudResult({ kind: 'text', title: `Comparison of ${selectedNotes.length} notes`, ...res });
      } else if (kind === 'contradictions') {
        const res = await detectContradictions(selectedNotes);
        setCloudResult({ kind: 'contradictions', title: 'Contradiction Analysis', data: res });
      } else if (kind === 'report') {
        const res = await generateStructuredReport(selectedNotes, reportTopic);
        setCloudResult({ kind: 'text', title: 'Structured Report', ...res, saveable: true });
      } else if (kind === 'qa') {
        const res = await askNotesQuestion(selectedNotes.length > 0 ? selectedNotes : notes, question);
        setCloudResult({ kind: 'text', title: 'Multi-Note Q&A Answer', ...res });
      } else {
        const res = await analyzeLongDocument({ text: longDocText });
        setCloudResult({ kind: 'text', title: 'Long Document Analysis', ...res, saveable: true });
      }
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Cloud AI request failed.');
    } finally {
      setCloudBusy(false);
    }
  };

  const saveReportAsNote = async () => {
    if (!user || !cloudResult || cloudResult.kind !== 'text') return;
    setSavingReport(true);
    try {
      const created = await createNoteForUser(user.uid, {
        title: reportTopic.trim() ? `Report: ${reportTopic.trim()}` : cloudResult.title,
        content: cloudResult.text,
        folder: 'AI Reports',
        category: 'Reports',
        tags: ['ai-report'],
        isFavorite: false,
      });
      navigate(`/notes/${created.id}`);
    } finally {
      setSavingReport(false);
    }
  };

  const runSingleNoteOp = async (op: 'summary' | 'keyPoints' | 'rewrite' | 'grammar' | 'translate') => {
    if (!singleNote) {
      setSingleError('Create a note first.');
      return;
    }
    setSingleError('');
    setSingleResult(null);
    setSingleBusy(true);
    try {
      if (op === 'summary') {
        const r = await summarizeNote({ text: singleNote.content, noteId: singleNote.id });
        setSingleResult({ title: 'Smart Summary', text: r.summary, source: r.source, durationMs: r.durationMs });
      } else if (op === 'keyPoints') {
        const r = await extractKeyPoints({ text: singleNote.content, noteId: singleNote.id });
        setSingleResult({ title: 'Key Points', text: r.points.map((p) => `• ${p}`).join('\n'), source: r.source, durationMs: r.durationMs });
      } else if (op === 'rewrite') {
        const r = await rewriteNote({ text: singleNote.content, noteId: singleNote.id });
        setSingleResult({ title: 'Smart Rewrite', text: r.text, source: r.source, durationMs: r.durationMs });
      } else if (op === 'grammar') {
        const r = await correctNoteGrammar({ text: singleNote.content, noteId: singleNote.id });
        setSingleResult({ title: 'Text Correction', text: r.text, source: r.source, durationMs: r.durationMs });
      } else {
        const r = await translateNote({ text: singleNote.content, targetLanguage: targetLang, noteId: singleNote.id });
        setSingleResult({ title: `Translation (${targetLang})`, text: r.text, source: r.source, durationMs: r.durationMs });
      }
    } catch (err) {
      setSingleError(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setSingleBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">AI Assistant</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Hybrid on-device (Gemini Nano) &amp; cloud intelligence (Firebase AI Logic).
          </p>
        </div>
        <Link to="/settings" className="text-sm font-medium text-blue-700 hover:underline">
          Configure hybrid rules →
        </Link>
      </div>

      {/* Active Execution Scenario Banner */}
      <div
        className={`rounded-xl border p-4 ${
          scenario.tone === 'good'
            ? 'border-emerald-200 bg-emerald-50/70'
            : scenario.tone === 'info'
              ? 'border-blue-200 bg-blue-50/70'
              : 'border-amber-200 bg-amber-50/70'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {scenario.id === 'C' ? <Cloud size={17} className="text-blue-700" /> : <Cpu size={17} className="text-emerald-700" />}
            <span className="text-sm font-semibold text-slate-900">{scenario.title}</span>
          </div>
          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 shadow-xs">
            {scenario.badge}
          </span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">{scenario.description}</p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            ['search', 'Intelligent Search', Search],
            ['cloud', 'Cloud Intelligence (Multi-Note & Long Docs)', Cloud],
            ['note', 'On-Device Note Studio', Cpu],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === id ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Icon size={15} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Intelligent Search (Module 5) */}
      {tab === 'search' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Natural-Language Intelligent Search</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Ask a question or describe what you are looking for in natural language (works with AI or offline smart index).
            </p>
          </div>

          <form onSubmit={(e) => void handleSearch(e)} className="flex flex-col gap-2 sm:flex-row">
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='e.g. "Quelles notes parlent du budget ou des délais ?"'
              className="h-10 flex-1 rounded-lg border border-slate-200 px-3.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <Button type="submit" variant="primary" disabled={searching} icon={searching ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}>
              {searching ? 'Searching…' : 'Search Notes'}
            </Button>
          </form>

          {searchError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {searchError}
            </p>
          )}

          {searchResult && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Answer</h3>
                <SourceBadge source={searchResult.source} />
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{searchResult.answer}</p>
              {searchResult.noteMessage && (
                <p className="text-xs text-amber-700">{searchResult.noteMessage}</p>
              )}

              {searchResult.matches.length > 0 && (
                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Relevant Notes ({searchResult.matches.length})
                  </h4>
                  <ul className="space-y-2">
                    {searchResult.matches.map((m) => (
                      <li key={m.note.id} className="rounded-lg border border-slate-200 bg-white p-3">
                        <Link to={`/notes/${m.note.id}`} className="text-sm font-semibold text-blue-700 hover:underline">
                          {m.note.title || 'Untitled'}
                        </Link>
                        <p className="mt-1 text-xs text-slate-600">{m.relevance}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Cloud AI Intelligence (Module 3) */}
      {tab === 'cloud' && (
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">1. Select Notes to Analyze</h2>
                <p className="text-xs text-slate-500">Used for comparing notes, finding contradictions, generating reports, and Q&amp;A.</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setSelectedIds(notes.map((n) => n.id))}>
                  Select all ({notes.length})
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
                  Clear
                </Button>
              </div>
            </div>

            {notes.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No notes yet.</p>
            ) : (
              <div className="mt-3 grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
                {notes.map((n) => {
                  const checked = selectedIds.includes(n.id);
                  return (
                    <label
                      key={n.id}
                      className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm ${
                        checked ? 'border-blue-400 bg-blue-50/40' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => setSelectedIds((prev) => (prev.includes(n.id) ? prev.filter((x) => x !== n.id) : [...prev, n.id]))}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-slate-900">{n.title || 'Untitled'}</span>
                        <span className="block truncate text-xs text-slate-500">
                          {n.content.length.toLocaleString()} chars · {n.category || 'Uncategorized'}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              <Button disabled={cloudBusy || selectedNotes.length < 2} onClick={() => void runCloudTask('compare')} icon={<GitCompare size={15} />}>
                Compare Notes ({selectedNotes.length})
              </Button>
              <Button disabled={cloudBusy || selectedNotes.length < 2} onClick={() => void runCloudTask('contradictions')} icon={<AlertTriangle size={15} />}>
                Detect Contradictions
              </Button>
            </div>

            <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <div className="flex gap-2">
                <input
                  value={reportTopic}
                  onChange={(e) => setReportTopic(e.target.value)}
                  placeholder="Optional report focus topic…"
                  className="h-9 flex-1 rounded-lg border border-slate-200 px-3 text-sm"
                />
                <Button disabled={cloudBusy || selectedNotes.length === 0} onClick={() => void runCloudTask('report')} icon={<FileText size={15} />}>
                  Structured Report
                </Button>
              </div>
              <div className="flex gap-2">
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask a complex question across notes…"
                  className="h-9 flex-1 rounded-lg border border-slate-200 px-3 text-sm"
                />
                <Button disabled={cloudBusy || notes.length === 0} onClick={() => void runCloudTask('qa')} icon={<MessageSquareText size={15} />}>
                  Ask Notes
                </Button>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-1.5 text-base font-semibold text-slate-900">
                  <BookOpen size={16} className="text-blue-600" />
                  2. Long Document Analyzer (Dozens of Pages)
                </h2>
                <p className="text-xs text-slate-500">Paste long text or import a `.txt`/`.md` file to analyze in the cloud via Firebase AI Logic.</p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                <Upload size={14} />
                Load .txt / .md file
                <input type="file" accept=".txt,.md,.csv,.json" onChange={(e) => void handleFileUpload(e)} className="sr-only" />
              </label>
            </div>
            <textarea
              rows={6}
              value={longDocText}
              onChange={(e) => setLongDocText(e.target.value)}
              placeholder="Paste a long document (up to 200,000 characters)…"
              className="mt-3 w-full rounded-lg border border-slate-200 p-3 text-sm focus:border-blue-500 focus:outline-none"
            />
            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs text-slate-500">{longDocText.length.toLocaleString()} characters</span>
              <Button variant="primary" disabled={cloudBusy || !longDocText.trim()} onClick={() => void runCloudTask('longdoc')}>
                Analyze Long Document
              </Button>
            </div>
          </section>

          {cloudBusy && (
            <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 size={16} className="animate-spin text-blue-600" />
              Running Cloud AI Intelligence…
            </p>
          )}
          {cloudError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {cloudError}
            </p>
          )}

          {cloudResult && (
            <section className="rounded-xl border border-blue-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900">{cloudResult.title}</h3>
                <SourceBadge source={cloudResult.kind === 'text' ? cloudResult.source : cloudResult.data.source} />
              </div>

              {cloudResult.kind === 'text' ? (
                <>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{cloudResult.text}</p>
                  {cloudResult.saveable && (
                    <div className="mt-4">
                      <Button variant="primary" size="sm" disabled={savingReport} icon={<FilePlus2 size={14} />} onClick={() => void saveReportAsNote()}>
                        {savingReport ? 'Saving…' : 'Save as a new note'}
                      </Button>
                    </div>
                  )}
                </>
              ) : (
                <div className="mt-3 space-y-3">
                  <p className="text-sm text-slate-700">{cloudResult.data.summary}</p>
                  {cloudResult.data.contradictions.length === 0 ? (
                    <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">No contradictions detected.</p>
                  ) : (
                    cloudResult.data.contradictions.map((c, idx) => (
                      <div key={idx} className="rounded-lg border border-amber-200 bg-amber-50/40 p-3 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">{c.topic}</span>
                          <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium capitalize text-amber-800">
                            {c.severity} severity
                          </span>
                        </div>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          <div className="rounded bg-white p-2 text-xs">
                            <p className="font-semibold text-slate-700">{c.noteA}</p>
                            <p className="mt-0.5 text-slate-600">{c.claimA}</p>
                          </div>
                          <div className="rounded bg-white p-2 text-xs">
                            <p className="font-semibold text-slate-700">{c.noteB}</p>
                            <p className="mt-0.5 text-slate-600">{c.claimB}</p>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 3: Single-Note On-Device Studio (Module 2) */}
      {tab === 'note' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="studio-note" className="mb-1 block text-xs font-medium text-slate-600">
                Select a note
              </label>
              <select
                id="studio-note"
                value={singleNote?.id ?? ''}
                onChange={(e) => setSingleNoteId(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              >
                {notes.length === 0 && <option value="">No notes available</option>}
                {notes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title || 'Untitled'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="studio-lang" className="mb-1 block text-xs font-medium text-slate-600">
                Translation language
              </label>
              <select
                id="studio-lang"
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="en">English (on-device eligible)</option>
                <option value="fr">Français (cloud)</option>
                <option value="es">Español (on-device eligible)</option>
                <option value="ja">日本語 (on-device eligible)</option>
                <option value="ar">العربية (cloud)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button disabled={singleBusy || !singleNote} onClick={() => void runSingleNoteOp('summary')}>
              Smart Summary
            </Button>
            <Button disabled={singleBusy || !singleNote} onClick={() => void runSingleNoteOp('keyPoints')}>
              Key Points
            </Button>
            <Button disabled={singleBusy || !singleNote} onClick={() => void runSingleNoteOp('rewrite')}>
              Smart Rewrite
            </Button>
            <Button disabled={singleBusy || !singleNote} onClick={() => void runSingleNoteOp('grammar')}>
              Text Correction
            </Button>
            <Button disabled={singleBusy || !singleNote} onClick={() => void runSingleNoteOp('translate')}>
              Translate
            </Button>
          </div>

          {singleBusy && (
            <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 size={15} className="animate-spin text-blue-600" />
              Processing note…
            </p>
          )}
          {singleError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {singleError}
            </p>
          )}
          {singleResult && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{singleResult.title}</h3>
                <SourceBadge source={singleResult.source} />
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{singleResult.text}</p>
              <p className="mt-2 text-xs text-slate-500">Took {(singleResult.durationMs / 1000).toFixed(2)} s.</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
