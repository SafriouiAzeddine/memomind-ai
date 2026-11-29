import { useMemo } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { getCategories, useNoteStore } from '../notes/noteStore';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function DashboardPage() {
  const navigate = useNavigate();
  const notes = useNoteStore((s) => s.notes);

  const recent = useMemo(() => [...notes].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5), [notes]);
  const favorites = notes.filter((n) => n.isFavorite).length;
  const categories = getCategories(notes).length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
        <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => navigate('/notes/new')}>
          New note
        </Button>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section aria-labelledby="recent" className="rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
          <h2 id="recent" className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-slate-900">
            Recently edited
          </h2>
          {recent.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">Your latest notes will show up here.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((n) => (
                <li key={n.id}>
                  <Link to={`/notes/${n.id}`} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-slate-50">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-900">{n.title || 'Untitled'}</span>
                      <span className="block truncate text-xs text-slate-500">{n.category || 'Uncategorized'}</span>
                    </span>
                    <time className="shrink-0 text-xs text-slate-500">{dateFormat.format(n.updatedAt)}</time>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section aria-labelledby="overview" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 id="overview" className="text-sm font-semibold text-slate-900">
              Overview
            </h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              {[
                ['Notes', notes.length],
                ['Favorites', favorites],
                ['Categories', categories],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="text-lg font-semibold tabular-nums text-slate-900">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="ai" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 id="ai" className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Sparkles size={15} aria-hidden="true" />
              AI usage
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              AI is not connected yet. Once it is, this panel will show how many requests ran on your device and how many in the cloud.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
