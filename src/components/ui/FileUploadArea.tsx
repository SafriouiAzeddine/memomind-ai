import { useId, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { FileUp } from 'lucide-react';

interface FileUploadAreaProps {
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  title?: string;
  subtitle?: string;
  formatsHint?: string;
  onFilesSelected: (files: File[]) => void;
  className?: string;
}

export function FileUploadArea({
  accept = '.pdf,.txt,.md,.markdown',
  multiple = false,
  disabled = false,
  title = 'Drop your course files here',
  subtitle = 'or click to browse from your computer',
  formatsHint = 'Supports PDF, TXT, and Markdown',
  onFilesSelected,
  className = '',
}: FileUploadAreaProps) {
  const inputId = useId();
  const [dragging, setDragging] = useState(false);

  const emitFiles = (list: FileList | null) => {
    if (!list || list.length === 0 || disabled) return;
    onFilesSelected(Array.from(list));
  };

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    emitFiles(e.dataTransfer.files);
  };

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    emitFiles(e.target.files);
    e.target.value = '';
  };

  return (
    <label
      htmlFor={inputId}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={`group flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-all ${
        disabled
          ? 'cursor-not-allowed border-[var(--border-default)] bg-[var(--bg-subtle)] opacity-60'
          : dragging
            ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/30'
            : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-indigo-400 hover:bg-indigo-50/30 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-950/20'
      } ${className}`}
    >
      <span
        className={`flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-150 group-hover:scale-105 ${
          dragging
            ? 'bg-indigo-600 text-white'
            : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300'
        }`}
      >
        <FileUp size={20} aria-hidden="true" />
      </span>
      <span className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</span>
      <span className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</span>
      {formatsHint && (
        <span className="mt-2.5 rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {formatsHint}
        </span>
      )}
      <input id={inputId} type="file" accept={accept} multiple={multiple} disabled={disabled} onChange={onChange} className="sr-only" />
    </label>
  );
}
