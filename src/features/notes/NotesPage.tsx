import { useMemo, useState } from 'react';
import { FileText, Folder, Plus, Sparkles, Star } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { Select } from '../../components/ui/Input';
import { CardSkeleton } from '../../components/ui/Skeleton';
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

  if (loading) {
    return (
      <div className={grid}>
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{titles[variant]}</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {visible.length} {visible.length === 1 ? 'note' : 'notes'}
            {rawQuery && ` matching “${rawQuery}”`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {rawQuery && (
            <Button
              variant="secondary"
              loading={smartSearching}
              icon={<Sparkles size={15} />}
              onClick={() => void runSmartSearch()}
            >
              {smartSearching ? 'Searching with AI…' : 'Ask AI about this query'}
            </Button>
          )}
          <Button variant="primary" icon={<Plus size={15} aria-hidden="true" />} onClick={() => navigate('/notes/new')}>
            New note
          </Button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Select aria-label="Filter by folder" value={folder} onChange={(e) => setFolder(e.target.value)} className="w-auto">
          <option value="all">All folders</option>
          {folders.map((f) => (
            <option key={f} value={f}>
              Folder: {f}
            </option>
          ))}
          {notes.some((n) => !(n.folder ?? '').trim()) && <option value={UNFILED}>{UNFILED}</option>}
        </Select>

        <Select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)} className="w-auto">
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          {notes.some((n) => !n.category.trim()) && <option value={UNCATEGORIZED}>{UNCATEGORIZED}</option>}
        </Select>

        <Select aria-label="Filter by tag" value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} className="w-auto">
          <option value="all">All tags</option>
          {allTags.map((t) => (
            <option key={t} value={t}>
              #{t}
            </option>
          ))}
        </Select>

        {variant !== 'favorites' && (
          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            aria-pressed={favoritesOnly}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors ${
              favoritesOnly
                ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-300'
                : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-slate-600 hover:bg-[var(--bg-subtle)] dark:text-slate-300'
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
        <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-300">
          {smartError}
        </p>
      )}

      {smartResult && (
        <Card aria-label="Intelligent Search Result" className="mt-5 border-indigo-200 bg-indigo-50/40 dark:border-indigo-500/30 dark:bg-indigo-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Sparkles size={15} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Intelligent Search Answer
            </h2>
            <SourceBadge source={smartResult.source} />
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">{smartResult.answer}</p>
          {smartResult.matches.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {smartResult.matches.map((m) => (
                <li key={m.note.id} className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-sm">
                  <Link to={`/notes/${m.note.id}`} className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                    {m.note.title || 'Untitled'}
                  </Link>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{m.relevance}</p>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{smartResult.noteMessage ?? `Completed in ${(smartResult.durationMs / 1000).toFixed(2)} s.`}</span>
            <Button variant="ghost" size="sm" onClick={() => setSmartResult(null)}>
              Close
            </Button>
          </div>
        </Card>
      )}

      <div className="mt-6">
        {visible.length === 0 ? (
          notes.length === 0 ? (
            <EmptyState
              icon={<FileText size={22} />}
              title="No notes yet"
              description="Write your first note. It stays on this device, even offline, and syncs automatically."
              action={
                <Button variant="primary" icon={<Plus size={15} />} onClick={() => navigate('/notes/new')}>
                  Create a note
                </Button>
              }
            />
          ) : variant === 'favorites' && !filtersActive ? (
            <EmptyState
              icon={<Star size={22} />}
              title="No favorites yet"
              description="Star a note to keep quick access to it here."
            />
          ) : (
            <EmptyState
              icon={<FileText size={22} />}
              title="No notes match these filters"
              description={
                rawQuery
                  ? 'Try Intelligent Search with AI above to search by natural language.'
                  : 'Adjust your folder, category, or tag filter.'
              }
              action={
                rawQuery ? (
                  <Button variant="primary" onClick={() => void runSmartSearch()} icon={<Sparkles size={15} />}>
                    Search with AI
                  </Button>
                ) : undefined
              }
              secondaryAction={<Button onClick={clearFilters}>Clear filters</Button>}
            />
          )
        ) : variant === 'categories' ? (
          <div className="space-y-8">
            {groupedByCategory.map(([name, list]) => (
              <section key={name}>
                <h2 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {name} <span className="font-normal text-slate-400">({list.length})</span>
                </h2>
                <div className={grid}>{list.map(card)}</div>
              </section>
            ))}
          </div>
        ) : variant === 'folders' ? (
          <div className="space-y-8">
            {groupedByFolder.map(([name, list]) => (
              <section key={name}>
                <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-300">
                  <Folder size={15} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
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

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this note?"
        description={`“${toDelete?.title || 'Untitled'}” will be removed. This cannot be undone.`}
        confirmLabel="Delete note"
        cancelLabel="Keep note"
        onClose={() => setToDelete(null)}
        onConfirm={() => {
          if (toDelete) void removeNote(toDelete.id);
          setToDelete(null);
        }}
      />
    </div>
  );
}
