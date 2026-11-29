import { useState } from 'react';
import { Check, Cpu, Loader2, RefreshCw, X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useLocalAIState } from '../../hooks/useLocalAI';
import { describeLocalAI, initializeLocalAI, refreshLocalAI } from '../../services/ai/aiService';
import { modelAvailability } from '../../services/ai/modelAvailability';
import type { InitializeLocalAIResult, Tone } from '../../services/ai/aiTypes';

const dot: Record<Tone, string> = {
  good: 'bg-emerald-500',
  info: 'bg-blue-500',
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
    <section aria-labelledby="local-ai" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 id="local-ai" className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <Cpu size={15} aria-hidden="true" />
        Local AI (Gemini Nano)
      </h2>

      <p className="mt-3 flex items-center gap-2 text-sm font-medium text-slate-900">
        <span className={`h-2 w-2 rounded-full ${dot[view.tone]}`} aria-hidden="true" />
        {view.headline}
      </p>
      {view.detail && <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{view.detail}</p>}

      {downloading && (
        <div className="mt-3">
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-label="Local AI download"
            className="h-2 overflow-hidden rounded-full bg-slate-100"
          >
            <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1 text-xs tabular-nums text-slate-500">{pct}%</p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          disabled={!view.canPrepare || busy}
          onClick={prepare}
          icon={busy || downloading ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : undefined}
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
          className={`mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${result.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}
        >
          {result.ok ? <Check size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> : <X size={15} className="mt-0.5 shrink-0" aria-hidden="true" />}
          {result.message}
        </p>
      )}

      {report && (
        <dl className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <div className="flex justify-between gap-4">
            <dt>Browser</dt>
            <dd>{report.isChromeDesktop ? `Chrome ${report.chromeMajor}` : 'Not Chrome Desktop'}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>CPU cores</dt>
            <dd>{report.hardwareConcurrency ?? 'Unknown'}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>Memory</dt>
            <dd>{report.deviceMemoryGB === null ? 'Unknown' : report.deviceMemoryGB >= 8 ? '8 GB or more' : `${report.deviceMemoryGB} GB`}</dd>
          </div>
          <p className="pt-1 leading-relaxed">
            Browsers cannot report video memory or RAM above 8 GB. These values are hints. Chrome's own check above decides.
          </p>
        </dl>
      )}

      <p className="mt-3 text-xs leading-relaxed text-slate-400">
        When local AI is ready, each request tries your device first. The app does not measure speed: a slow local model is not interrupted.
      </p>
    </section>
  );
}
