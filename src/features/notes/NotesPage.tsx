import { useMemo, useState } from 'react';
import { FileText, Folder, Loader2, Plus, Sparkles, Star } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { SourceBadge } from '../../components/ui/SourceBadge';
import { intelligentSearchNotes } from '../../services/ai/aiService';
import type { IntelligentSearchOutcome } from '../../services/ai/aiTypes';
import type { Note } from '../../types/Note';
import { NoteCard } from './NoteCard';
import { removeNote, setFavorite } from './noteService';
import { getAllTags, getCategories, getFolders, UNCATEGORIZED, UNFILED } from './noteStore';
import { useNotes } from './useNotes';

type Variant = 'all' | 'favorites' | 'categories' | 'folders';

const titles: Record<Variant, string> = {
  all: 'All Notes',
  favorites: 'Favorites',
  categories: 'Categories',
  folders: 'Folders',
};

export default function NotesPage({ variant = 'all' }: { variant?: Variant }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const rawQuery = (params.get('q') ?? '').trim();
  const query = rawQuery.toLowerCase();

  const { notes, loading } = useNotes();

  const [folder, setFolder] = useState('all');
  const [category, setCategory] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [toDelete, setToDelete] = useState<Note | null>(null);

  const [smartSearching, setSmartSearching] = useState(false);
  const [smartResult, setSmartResult] = useState<IntelligentSearchOutcome | null>(null);
  const [smartError, setSmartError] = useState('');

  const folders = useMemo(() => getFolders(notes), [notes]);
  const categories = useMemo(() => getCategories(notes), [notes]);
  const allTags = useMemo(() => getAllTags(notes), [notes]);
  const onlyFavorites = variant === 'favorites' || favoritesOnly;

  const visible = useMemo(
    () =>
      notes
        .filter((n) => !onlyFavorites || n.isFavorite)
        .filter((n) => {
          const f = (n.folder ?? '').trim();
          return folder === 'all' || (folder === UNFILED ? !f : f === folder);
        })
        .filter((n) => category === 'all' || (category === UNCATEGORIZED ? !n.category.trim() : n.category === category))
        .filter((n) => tagFilter === 'all' || n.tags.includes(tagFilter))
        .filter(
          (n) =>
            !query ||
            n.title.toLowerCase().includes(query) ||
            n.content.toLowerCase().includes(query) ||
            (n.folder ?? '').toLowerCase().includes(query) ||
            n.category.toLowerCase().includes(query) ||
            n.tags.some((t) => t.toLowerCase().includes(query)),
        )
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [notes, onlyFavorites, folder, category, tagFilter, query],
  );

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, Note[]>();
    for (const n of visible) {
      const key = n.category.trim() || UNCATEGORIZED;
      map.set(key, [...(map.get(key) ?? []), n]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [visible]);

  const groupedByFolder = useMemo(() => {
    const map = new Map<string, Note[]>();
    for (const n of visible) {
      const key = (n.folder ?? '').trim() || UNFILED;
      map.set(key, [...(map.get(key) ?? []), n]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [visible]);

  const filtersActive = query !== '' || folder !== 'all' || category !== 'all' || tagFilter !== 'all' || favoritesOnly;
  const clearFilters = () => {
    setFolder('all');
    setCategory('all');
    setTagFilter('all');
    setFavoritesOnly(false);
    setSmartResult(null);
    setSmartError('');
    setParams({}, { replace: true });
  };

  const runSmartSearch = async () => {
    if (!rawQuery) return;
    setSmartSearching(true);
    setSmartError('');
    try {
      setSmartResult(await intelligentSearchNotes(notes, rawQuery));
    } catch (e) {
      setSmartError(e instanceof Error ? e.message : 'Smart search failed.');
    } finally {
      setSmartSearching(false);
    }
  };

  const card = (n: Note) => (
    <NoteCard
      key={n.id}
      note={n}
      onEdit={(id) => navigate(`/notes/${id}`)}
      onDelete={() => setToDelete(n)}
      onToggleFavorite={(id) => void setFavorite(id, !n.isFavorite)}
      onTagClick={(t) => setTagFilter((cur) => (cur === t ? 'all' : t))}
    />
  );
  const grid = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3';

  if (loading) return <p className="text-sm text-slate-500">Loading notes…</p>;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">{titles[variant]}</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {visible.length} {visible.length === 1 ? 'note' : 'notes'}
            {rawQuery && ` matching “${rawQuery}”`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {rawQuery && (
            <Button
              variant="secondary"
              disabled={smartSearching}
              icon={smartSearching ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              onClick={() => void runSmartSearch()}
            >
              {smartSearching ? 'Searching with AI…' : 'Ask AI about this query'}
            </Button>
          )}
          <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => navigate('/notes/new')}>
            New note
          </Button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="folder-filter">
          Filter by folder
        </label>
        <select
          id="folder-filter"
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
        >
          <option value="all">All folders</option>
          {folders.map((f) => (
            <option key={f} value={f}>
              Folder: {f}
            </option>
          ))}
          {notes.some((n) => !(n.folder ?? '').trim()) && <option value={UNFILED}>{UNFILED}</option>}
        </select>

        <label className="sr-only" htmlFor="category-filter">
          Filter by category
        </label>
        <select
          id="category-filter"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          {notes.some((n) => !n.category.trim()) && <option value={UNCATEGORIZED}>{UNCATEGORIZED}</option>}
        </select>

        <label className="sr-only" htmlFor="tag-filter">
          Filter by tag
        </label>
        <select
          id="tag-filter"
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
        >
          <option value="all">All tags</option>
          {allTags.map((t) => (
            <option key={t} value={t}>
              #{t}
            </option>
          ))}
        </select>

        {variant !== 'favorites' && (
          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            aria-pressed={favoritesOnly}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors ${
              favoritesOnly ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Star size={14} className={favoritesOnly ? 'fill-amber-400 text-amber-500' : ''} aria-hidden="true" />
            Favorites only
          </button>
        )}

        {filtersActive && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </div>

      {smartError && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {smartError}
        </p>
      )}

      {smartResult && (
        <section aria-label="Intelligent Search Result" className="mt-5 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Sparkles size={15} className="text-blue-600" aria-hidden="true" />
              Intelligent Search Answer
            </h2>
            <SourceBadge source={smartResult.source} />
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">{smartResult.answer}</p>
          {smartResult.matches.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {smartResult.matches.map((m) => (
                <li key={m.note.id} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                  <Link to={`/notes/${m.note.id}`} className="font-medium text-blue-700 hover:underline">
                    {m.note.title || 'Untitled'}
                  </Link>
                  <p className="mt-0.5 text-xs text-slate-600">{m.relevance}</p>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>{smartResult.noteMessage ?? `Completed in ${(smartResult.durationMs / 1000).toFixed(2)} s.`}</span>
            <Button variant="ghost" size="sm" onClick={() => setSmartResult(null)}>
              Close
            </Button>
          </div>
        </section>
      )}

      <div className="mt-6">
        {visible.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <FileText size={20} aria-hidden="true" />
            </span>
            {notes.length === 0 ? (
              <>
                <h2 className="mt-4 text-base font-semibold text-slate-900">No notes yet</h2>
                <p className="mt-1 text-sm text-slate-500">Write your first note. It stays on this device, even offline.</p>
                <Button variant="primary" className="mt-5" icon={<Plus size={16} aria-hidden="true" />} onClick={() => navigate('/notes/new')}>
                  Create a note
                </Button>
              </>
            ) : variant === 'favorites' && !filtersActive ? (
              <>
                <h2 className="mt-4 text-base font-semibold text-slate-900">No favorites yet</h2>
                <p className="mt-1 text-sm text-slate-500">Star a note to keep it here.</p>
              </>
            ) : (
              <>
                <h2 className="mt-4 text-base font-semibold text-slate-900">No notes match these filters</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {rawQuery ? 'Try Intelligent Search with AI above to search by natural language.' : 'Adjust your folder, category, or tag filter.'}
                </p>
                <div className="mt-5 flex gap-2">
                  {rawQuery && (
                    <Button variant="primary" onClick={() => void runSmartSearch()} icon={<Sparkles size={15} />}>
                      Search with AI
                    </Button>
                  )}
                  <Button onClick={clearFilters}>Clear filters</Button>
                </div>
              </>
            )}
          </div>
        ) : variant === 'categories' ? (
          <div className="space-y-8">
            {groupedByCategory.map(([name, list]) => (
              <section key={name} aria-labelledby={`cat-${name}`}>
                <h2 id={`cat-${name}`} className="mb-3 text-sm font-semibold text-slate-700">
                  {name} <span className="font-normal text-slate-400">({list.length})</span>
                </h2>
                <div className={grid}>{list.map(card)}</div>
              </section>
            ))}
          </div>
        ) : variant === 'folders' ? (
          <div className="space-y-8">
            {groupedByFolder.map(([name, list]) => (
              <section key={name} aria-labelledby={`folder-${name}`}>
                <h2 id={`folder-${name}`} className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                  <Folder size={15} className="text-indigo-600" aria-hidden="true" />
                  {name} <span className="font-normal text-slate-400">({list.length})</span>
                </h2>
                <div className={grid}>{list.map(card)}</div>
              </section>
            ))}
          </div>
        ) : (
          <div className={grid}>{visible.map(card)}</div>
        )}
      </div>

      <Modal
        open={toDelete !== null}
        title="Delete this note?"
        onClose={() => setToDelete(null)}
        footer={
          <>
            <Button onClick={() => setToDelete(null)}>Keep note</Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (toDelete) void removeNote(toDelete.id);
                setToDelete(null);
              }}
            >
              Delete note
            </Button>
          </>
        }
      >
        “{toDelete?.title || 'Untitled'}” will be removed. This cannot be undone.
      </Modal>
    </div>
  );
}
