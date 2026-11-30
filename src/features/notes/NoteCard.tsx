import { Folder, Pencil, Star, Trash2 } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { IconButton } from '../../components/ui/IconButton';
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
    <Card interactive padding="sm" className="flex flex-col">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 text-[15px] font-semibold leading-snug text-slate-900 dark:text-slate-100">
          <button
            type="button"
            onClick={() => onEdit(note.id)}
            className="text-left transition-colors hover:text-indigo-600 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:hover:text-indigo-400"
          >
            {note.title || 'Untitled'}
          </button>
        </h3>
        <IconButton
          size="sm"
          label={note.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          aria-pressed={note.isFavorite}
          icon={<Star size={15} className={note.isFavorite ? 'fill-amber-400 text-amber-500' : ''} />}
          onClick={() => onToggleFavorite(note.id)}
        />
      </div>

      <p className={`mt-2 flex-1 text-sm leading-relaxed ${text ? 'text-slate-600 dark:text-slate-300' : 'italic text-slate-400 dark:text-slate-500'}`}>
        {text || 'No content yet'}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {folder && (
          <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
            <Folder size={11} aria-hidden="true" />
            {folder}
          </span>
        )}
        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
          {note.category || UNCATEGORIZED}
        </span>
        {note.tags.map((t) =>
          onTagClick ? (
            <button
              key={t}
              type="button"
              onClick={() => onTagClick(t)}
              className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-xs text-slate-600 transition-colors hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              #{t}
            </button>
          ) : (
            <span key={t} className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-xs text-slate-600 dark:text-slate-300">
              #{t}
            </span>
          ),
        )}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
        <time dateTime={new Date(note.updatedAt).toISOString()} className="text-xs text-slate-500 dark:text-slate-400">
          Edited {dateFormat.format(note.updatedAt)}
        </time>
        <div className="flex gap-1">
          <IconButton size="sm" label={`Edit ${note.title || 'note'}`} icon={<Pencil size={14} />} onClick={() => onEdit(note.id)} />
          <IconButton size="sm" variant="danger" label={`Delete ${note.title || 'note'}`} icon={<Trash2 size={14} />} onClick={() => onDelete(note.id)} />
        </div>
      </div>
    </Card>
  );
}
