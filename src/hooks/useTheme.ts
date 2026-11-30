import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '../features/auth/authContext';
import { db } from '../services/database/db';

export type ThemeMode = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'memomind:theme';

function readStoredTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    /* ignore storage restrictions */
  }
  return 'system';
}

function resolveDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyThemeToDOM(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const isDark = resolveDark(mode);
  document.documentElement.classList.toggle('dark', isDark);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDark ? '#0b1120' : '#4f46e5');
}

let currentMode: ThemeMode = readStoredTheme();
const listeners = new Set<() => void>();

function setGlobalTheme(mode: ThemeMode) {
  currentMode = mode;
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* ignore */
  }
  applyThemeToDOM(mode);
  listeners.forEach((l) => l());
}

if (typeof window !== 'undefined') {
  applyThemeToDOM(currentMode);
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', () => {
    if (currentMode === 'system') {
      applyThemeToDOM('system');
      listeners.forEach((l) => l());
    }
  });
}

export function useTheme() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const mode = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => currentMode,
  );

  // Sync persisted user preference from Dexie on sign-in.
  useEffect(() => {
    if (!uid) return;
    let active = true;
    void db.settings.get(`theme:${uid}`).then((row) => {
      if (!active || !row) return;
      const val = row.value;
      if ((val === 'light' || val === 'dark' || val === 'system') && val !== currentMode) {
        setGlobalTheme(val);
      }
    });
    return () => {
      active = false;
    };
  }, [uid]);

  const setTheme = useCallback(
    async (next: ThemeMode) => {
      setGlobalTheme(next);
      if (uid) {
        await db.settings.put({ key: `theme:${uid}`, value: next });
      }
    },
    [uid],
  );

  const isDark = resolveDark(mode);

  const toggleTheme = useCallback(() => {
    void setTheme(isDark ? 'light' : 'dark');
  }, [isDark, setTheme]);

  return { mode, isDark, setTheme, toggleTheme };
}
