import { Cloud, Cpu, Database, HelpCircle } from 'lucide-react';
import type { RecordedSource } from '../../types/ai';

interface SourceBadgeProps {
  source: RecordedSource | 'LOCAL_INDEX';
}

export function SourceBadge({ source }: SourceBadgeProps) {
  if (source === 'ON_DEVICE') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
        <Cpu size={13} aria-hidden="true" />
        Ran on your device (Gemini Nano)
      </span>
    );
  }
  if (source === 'IN_CLOUD') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
        <Cloud size={13} aria-hidden="true" />
        Ran in the cloud (Firebase AI Logic)
      </span>
    );
  }
  if (source === 'LOCAL_INDEX') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
        <Database size={13} aria-hidden="true" />
        Offline smart index
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
      <HelpCircle size={13} aria-hidden="true" />
      Source not reported
    </span>
  );
}
