import { Folder, Pencil, Star, Trash2 } from 'lucide-react';
import type { Note } from '../../types/Note';
import { UNCATEGORIZED } from './noteStore';

interface NoteCardProps {
  note: Note;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onTagClick?: (tag: string) => void;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function excerpt(content: string, max = 140): string {
  const flat = content.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max).trimEnd()}…` : flat;
}

export function NoteCard({ note, onEdit, onDelete, onToggleFavorite, onTagClick }: NoteCardProps) {
  const text = excerpt(note.content);
  const folder = (note.folder ?? '').trim();
  return (
    <article className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 text-[15px] font-semibold leading-snug text-slate-900">
          <button
            type="button"
            onClick={() => onEdit(note.id)}
            className="text-left hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {note.title || 'Untitled'}
          </button>
        </h3>
        <button
          type="button"
          onClick={() => onToggleFavorite(note.id)}
          aria-pressed={note.isFavorite}
          aria-label={note.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-amber-500"
        >
          <Star size={16} className={note.isFavorite ? 'fill-amber-400 text-amber-500' : ''} />
        </button>
      </div>

      <p className={`mt-2 flex-1 text-sm leading-relaxed ${text ? 'text-slate-600' : 'italic text-slate-400'}`}>{text || 'No content yet'}</p>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {folder && (
          <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
            <Folder size={11} aria-hidden="true" />
            {folder}
          </span>
        )}
        <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">{note.category || UNCATEGORIZED}</span>
        {note.tags.map((t) =>
          onTagClick ? (
            <button
              key={t}
              type="button"
              onClick={() => onTagClick(t)}
              className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-200"
            >
              #{t}
            </button>
          ) : (
            <span key={t} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
              #{t}
            </span>
          ),
        )}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
        <time dateTime={new Date(note.updatedAt).toISOString()} className="text-xs text-slate-500">
          Edited {dateFormat.format(note.updatedAt)}
        </time>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => onEdit(note.id)}
            aria-label={`Edit ${note.title || 'note'}`}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            onClick={() => onDelete(note.id)}
            aria-label={`Delete ${note.title || 'note'}`}
            className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    </article>
  );
}
