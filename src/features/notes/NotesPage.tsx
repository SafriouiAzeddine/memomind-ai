import { useMemo, useState } from 'react';
import { FileText, Plus, Star } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import type { Note } from '../../types/Note';
import { NoteCard } from './NoteCard';
import { removeNote, setFavorite } from './noteService';
import { getCategories, UNCATEGORIZED } from './noteStore';
import { useNotes } from './useNotes';

type Variant = 'all' | 'favorites' | 'categories';

const titles: Record<Variant, string> = { all: 'All Notes', favorites: 'Favorites', categories: 'Categories' };

export default function NotesPage({ variant = 'all' }: { variant?: Variant }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const query = (params.get('q') ?? '').trim().toLowerCase();

  const { notes, loading } = useNotes();

  const [category, setCategory] = useState('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [toDelete, setToDelete] = useState<Note | null>(null);

  const categories = useMemo(() => getCategories(notes), [notes]);
  const onlyFavorites = variant === 'favorites' || favoritesOnly;

  const visible = useMemo(
    () =>
      notes
        .filter((n) => !onlyFavorites || n.isFavorite)
        .filter((n) => category === 'all' || (category === UNCATEGORIZED ? !n.category.trim() : n.category === category))
        .filter(
          (n) =>
            !query ||
            n.title.toLowerCase().includes(query) ||
            n.content.toLowerCase().includes(query) ||
            n.category.toLowerCase().includes(query) ||
            n.tags.some((t) => t.toLowerCase().includes(query)),
        )
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [notes, onlyFavorites, category, query],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, Note[]>();
    for (const n of visible) {
      const key = n.category.trim() || UNCATEGORIZED;
      map.set(key, [...(map.get(key) ?? []), n]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [visible]);

  const filtersActive = query !== '' || category !== 'all' || favoritesOnly;
  const clearFilters = () => {
    setCategory('all');
    setFavoritesOnly(false);
    setParams({}, { replace: true });
  };

  const card = (n: Note) => (
    <NoteCard
      key={n.id}
      note={n}
      onEdit={(id) => navigate(`/notes/${id}`)}
      onDelete={() => setToDelete(n)}
      onToggleFavorite={(id) => void setFavorite(id, !n.isFavorite)}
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
            {query && ` matching “${params.get('q')}”`}
          </p>
        </div>
        <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => navigate('/notes/new')}>
          New note
        </Button>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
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
                <Button className="mt-5" onClick={clearFilters}>
                  Clear filters
                </Button>
              </>
            )}
          </div>
        ) : variant === 'categories' ? (
          <div className="space-y-8">
            {grouped.map(([name, list]) => (
              <section key={name} aria-labelledby={`cat-${name}`}>
                <h2 id={`cat-${name}`} className="mb-3 text-sm font-semibold text-slate-700">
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
