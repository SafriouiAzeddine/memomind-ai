import { useState } from 'react';
import { Check, Cpu, RefreshCw, X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { useLocalAIState } from '../../hooks/useLocalAI';
import { describeLocalAI, initializeLocalAI, refreshLocalAI } from '../../services/ai/aiService';
import { modelAvailability } from '../../services/ai/modelAvailability';
import type { InitializeLocalAIResult, Tone } from '../../services/ai/aiTypes';

const dot: Record<Tone, string> = {
  good: 'bg-emerald-500',
  info: 'bg-indigo-500',
  warn: 'bg-amber-500',
  neutral: 'bg-slate-400',
};

export function LocalAIPanel() {
  const state = useLocalAIState();
  const view = describeLocalAI(state);
  const report = modelAvailability.getReport();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<InitializeLocalAIResult | null>(null);

  // Must run from the click handler: Chrome requires a user gesture to start the download.
  const prepare = async () => {
    setBusy(true);
    setResult(null);
    try {
      setResult(await initializeLocalAI());
    } finally {
      setBusy(false);
    }
  };

  const downloading = state.status === 'downloading';
  const pct = Math.round((view.progress ?? 0) * 100);

  return (
    <Card aria-labelledby="local-ai">
      <h2 id="local-ai" className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
        <Cpu size={15} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
        Local AI (Gemini Nano)
      </h2>

      <p className="mt-3 flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
        <span className={`h-2 w-2 rounded-full ${dot[view.tone]}`} aria-hidden="true" />
        {view.headline}
      </p>
      {view.detail && <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{view.detail}</p>}

      {downloading && (
        <div className="mt-3">
          <ProgressBar value={pct} label="Downloading local model" showValue tone="warning" size="sm" />
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          disabled={!view.canPrepare || busy}
          loading={busy || downloading}
          onClick={prepare}
        >
          {busy || downloading ? 'Preparing…' : state.status === 'available' ? 'Local AI ready' : 'Prepare Local AI'}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => void refreshLocalAI()} icon={<RefreshCw size={14} aria-hidden="true" />}>
          Check again
        </Button>
      </div>

      {result && (
        <p
          role="status"
          className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
            result.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-300'
          }`}
        >
          {result.ok ? <Check size={14} className="mt-0.5 shrink-0" aria-hidden="true" /> : <X size={14} className="mt-0.5 shrink-0" aria-hidden="true" />}
          {result.message}
        </p>
      )}

      {report && (
        <dl className="mt-4 space-y-1.5 border-t border-[var(--border-subtle)] pt-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex justify-between gap-4">
            <dt>Browser</dt>
            <dd className="font-medium text-slate-700 dark:text-slate-300">
              {report.isChromeDesktop ? `Chrome ${report.chromeMajor}` : 'Not Chrome Desktop'}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>CPU cores</dt>
            <dd className="font-medium text-slate-700 dark:text-slate-300">{report.hardwareConcurrency ?? 'Unknown'}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>Memory</dt>
            <dd className="font-medium text-slate-700 dark:text-slate-300">
              {report.deviceMemoryGB === null ? 'Unknown' : report.deviceMemoryGB >= 8 ? '8 GB or more' : `${report.deviceMemoryGB} GB`}
            </dd>
          </div>
          <p className="pt-1 text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
            Browsers cannot report video memory or RAM above 8 GB. Chrome&apos;s own check above decides availability.
          </p>
        </dl>
      )}

      <p className="mt-3 text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
        When local AI is ready, each eligible request tries your device first without interrupting slow local runs.
      </p>
    </Card>
  );
}
