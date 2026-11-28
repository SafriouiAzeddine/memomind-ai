import type { LocalModelStatus } from '../../types/ai';

/**
 * Requirements below come from the official docs (checked 2026-11-28):
 *  - Firebase AI Logic hybrid (web): Chrome Desktop >= 139, SDK >= 12.5.0.
 *  - Chrome built-in AI: 22 GB free on the Chrome profile volume;
 *    GPU with strictly > 4 GB VRAM, OR CPU path with >= 16 GB RAM and >= 4 cores.
 *
 * IMPORTANT: browsers do not expose GPU VRAM or real RAM above 8 GB
 * (navigator.deviceMemory is capped at 8). So the hardware part here is only
 * a HINT shown in the UI. The authoritative signal is LanguageModel.availability().
 */
export const MIN_CHROME_MAJOR = 139;
export const REQUIRED_FREE_STORAGE_GB = 22;

export type HardwareEstimate = 'cpu-path-unlikely' | 'unknown';

export interface DeviceEnv {
  userAgent: string;
  isMobile: boolean;
  deviceMemoryGB: number | null;
  hardwareConcurrency: number | null;
  /** Calls LanguageModel.availability() (or returns 'unsupported-browser'). */
  probeLocalModel: () => Promise<LocalModelStatus>;
  estimateStorage: () => Promise<{ quota: number; usage: number } | null>;
}

export interface DeviceCapabilityReport {
  isChromeDesktop: boolean;
  chromeMajor: number | null;
  meetsMinVersion: boolean;
  deviceMemoryGB: number | null; // capped at 8 by Chrome
  hardwareConcurrency: number | null;
  /** quota - usage from navigator.storage.estimate(). NOT real free disk space. */
  storageHeadroomGB: number | null;
  hardwareEstimate: HardwareEstimate;
  /** Human-readable notes for the Settings / Transparency pages. */
  notes: string[];
  /** Authoritative. */
  localModelStatus: LocalModelStatus;
  checkedAt: number;
}

export function parseChrome(userAgent: string): { isChrome: boolean; major: number | null } {
  // Edge / Opera / Brave-with-OPR include "Chrome/" too; the docs only promise Chrome.
  if (/\b(Edg|EdgA|EdgiOS|OPR|Opera)\//.test(userAgent)) return { isChrome: false, major: null };
  const m = /\bChrome\/(\d+)/.exec(userAgent);
  return m ? { isChrome: true, major: Number(m[1]) } : { isChrome: false, major: null };
}

const toGB = (bytes: number) => Math.round((bytes / 1024 ** 3) * 10) / 10;

export function readBrowserEnv(): DeviceEnv {
  const nav: any = typeof navigator === 'undefined' ? {} : navigator;
  return {
    userAgent: nav.userAgent ?? '',
    isMobile: Boolean(nav.userAgentData?.mobile) || /Android|iPhone|iPad|Mobile/i.test(nav.userAgent ?? ''),
    deviceMemoryGB: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    hardwareConcurrency: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
    probeLocalModel: probeLanguageModel,
    estimateStorage: async () => (nav.storage?.estimate ? nav.storage.estimate() : null),
  };
}

/** Maps LanguageModel.availability() to our status. Never throws. */
export async function probeLanguageModel(): Promise<LocalModelStatus> {
  const LM = (globalThis as any).LanguageModel;
  if (!LM || typeof LM.availability !== 'function') return 'unsupported-browser';
  try {
    const a: string = await LM.availability({
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    });
    if (a === 'available' || a === 'downloadable' || a === 'downloading' || a === 'unavailable') return a;
    return 'unknown';
  } catch {
    return 'unavailable';
  }
}

export async function assessDevice(env: DeviceEnv = readBrowserEnv()): Promise<DeviceCapabilityReport> {
  const { isChrome, major } = parseChrome(env.userAgent);
  const isChromeDesktop = isChrome && !env.isMobile;
  const meetsMinVersion = major !== null && major >= MIN_CHROME_MAJOR;
  const notes: string[] = [];

  let storageHeadroomGB: number | null = null;
  try {
    const est = await env.estimateStorage();
    if (est && est.quota > 0) storageHeadroomGB = toGB(est.quota - est.usage);
  } catch {
    /* ignore: hint only */
  }

  let hardwareEstimate: HardwareEstimate = 'unknown';
  if (
    (env.hardwareConcurrency !== null && env.hardwareConcurrency < 4) ||
    (env.deviceMemoryGB !== null && env.deviceMemoryGB < 8)
  ) {
    hardwareEstimate = 'cpu-path-unlikely';
    notes.push(
      'Low CPU/RAM signals: the CPU path (16 GB RAM, 4+ cores) is unlikely. A GPU with more than 4 GB VRAM would still work, but browsers cannot report VRAM.',
    );
  } else {
    notes.push('Browsers cannot report GPU VRAM or RAM above 8 GB, so hardware cannot be confirmed from here.');
  }
  if (storageHeadroomGB !== null && storageHeadroomGB < REQUIRED_FREE_STORAGE_GB) {
    notes.push(
      `Browser storage headroom is ${storageHeadroomGB} GB (an estimate, not real free disk). Chrome asks for ${REQUIRED_FREE_STORAGE_GB} GB free.`,
    );
  }

  let localModelStatus: LocalModelStatus;
  if (!isChromeDesktop || !meetsMinVersion) {
    localModelStatus = 'unsupported-browser';
    notes.push(`On-device AI needs Chrome Desktop ${MIN_CHROME_MAJOR}+. Cloud AI will be used when online.`);
  } else {
    localModelStatus = await env.probeLocalModel();
  }

  return {
    isChromeDesktop,
    chromeMajor: major,
    meetsMinVersion,
    deviceMemoryGB: env.deviceMemoryGB,
    hardwareConcurrency: env.hardwareConcurrency,
    storageHeadroomGB,
    hardwareEstimate,
    notes,
    localModelStatus,
    checkedAt: Date.now(),
  };
}
