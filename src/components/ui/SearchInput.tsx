import type { InputHTMLAttributes, Ref } from 'react';
import { Search, X } from 'lucide-react';

interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  shortcutHint?: string;
  inputRef?: Ref<HTMLInputElement>;
}

export function SearchInput({
  value,
  onChange,
  shortcutHint,
  placeholder = 'Search…',
  className = '',
  inputRef,
  ...rest
}: SearchInputProps) {
  return (
    <div className={`relative ${className}`}>
      <Search
        size={15}
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"
      />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] pl-9 pr-14 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:bg-[var(--bg-surface)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:text-slate-100 dark:placeholder:text-slate-500"
        {...rest}
      />
      <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
        {value ? (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Clear search"
            className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
          >
            <X size={14} />
          </button>
        ) : (
          shortcutHint && (
            <kbd className="hidden rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-slate-400 sm:inline-block">
              {shortcutHint}
            </kbd>
          )
        )}
      </div>
    </div>
  );
}
