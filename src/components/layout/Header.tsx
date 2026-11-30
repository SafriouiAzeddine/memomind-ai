import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Menu, Moon, Plus, Sparkles, Sun, Wifi, WifiOff } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAISettings } from '../../hooks/useAISettings';
import { useLocalAIState } from '../../hooks/useLocalAI';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useTheme } from '../../hooks/useTheme';
import { useTasks } from '../../features/tasks/useTasks';
import { describeExecutionScenario } from '../../services/ai/aiService';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { SearchInput } from '../ui/SearchInput';
import { SyncBadge } from './SyncBadge';
import { UserMenu } from './UserMenu';

const LIST_ROUTES = ['/notes', '/favorites', '/folders', '/categories'];

function AIStatusBadge({ online }: { online: boolean }) {
  const ai = useLocalAIState();
  const { settings } = useAISettings();
  const scenario = describeExecutionScenario(ai, online, settings);

  let style = 'bg-indigo-50 text-indigo-700 border-indigo-200/70 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-500/30';
  let label = scenario.badge;

  if (ai.status === 'unknown') {
    style = 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    label = 'Checking AI…';
  } else if (ai.status === 'downloading') {
    style = 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-500/30';
    label = `Local AI ${Math.round((ai.downloadProgress ?? 0) * 100)}%`;
  } else if (scenario.tone === 'good') {
    style = 'bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/30';
  } else if (scenario.tone === 'warn') {
    style = 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }

  return (
    <Link
      to="/settings"
      title={scenario.description}
      className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-opacity hover:opacity-85 xl:inline-flex ${style}`}
    >
      <Sparkles size={12} aria-hidden="true" />
      {label}
    </Link>
  );
}

interface HeaderProps {
  onMenuClick: () => void;
}

export function Header({ onMenuClick }: HeaderProps) {
  const online = useOnlineStatus();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const searchRef = useRef<HTMLInputElement>(null);

  const { tasks } = useTasks();
  const [todayISO] = useState(() => new Date().toISOString().slice(0, 10));
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const alerts = useMemo(() => {
    const overdue = tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < todayISO);
    const dueToday = tasks.filter((t) => t.status !== 'done' && t.dueDate === todayISO);
    const list: { id: string; title: string; detail: string; to: string }[] = [];
    if (overdue.length > 0) {
      list.push({
        id: 'overdue',
        title: `${overdue.length} overdue ${overdue.length === 1 ? 'task' : 'tasks'}`,
        detail: overdue[0].title,
        to: '/tasks',
      });
    }
    if (dueToday.length > 0) {
      list.push({
        id: 'due-today',
        title: `${dueToday.length} ${dueToday.length === 1 ? 'task' : 'tasks'} due today`,
        detail: dueToday[0].title,
        to: '/tasks',
      });
    }
    if (!online) {
      list.push({
        id: 'offline',
        title: 'Working offline',
        detail: 'Changes are saved locally in IndexedDB and will sync automatically.',
        to: '/settings',
      });
    }
    return list;
  }, [tasks, todayISO, online]);

  // Global keyboard shortcut: Ctrl/Cmd + K focuses search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'Escape') setNotifOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    const onDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [notifOpen]);

  const onSearch = (value: string) => {
    if (LIST_ROUTES.includes(pathname)) {
      setParams(value ? { q: value } : {}, { replace: true });
    } else {
      navigate(value ? `/notes?q=${encodeURIComponent(value)}` : '/notes');
    }
  };

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-[var(--border-default)] bg-[var(--bg-surface)]/85 px-4 backdrop-blur-md sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Open menu"
        className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
      >
        <Menu size={20} />
      </button>

      <SearchInput
        inputRef={searchRef}
        value={query}
        onChange={onSearch}
        placeholder="Search notes, courses, or topics…"
        aria-label="Global search"
        shortcutHint="Ctrl K"
        className="max-w-md flex-1"
      />

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
        <span
          title={online ? 'Connected to the Internet' : 'Offline: notes are saved locally'}
          className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium md:inline-flex ${
            online
              ? 'border-emerald-200/70 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'border-amber-200/70 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300'
          }`}
        >
          {online ? <Wifi size={12} aria-hidden="true" /> : <WifiOff size={12} aria-hidden="true" />}
          {online ? 'Online' : 'Offline'}
        </span>

        <SyncBadge online={online} />
        <AIStatusBadge online={online} />

        <IconButton
          label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          icon={isDark ? <Sun size={16} /> : <Moon size={16} />}
          onClick={toggleTheme}
        />

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <IconButton
            label="Notifications"
            icon={
              <span className="relative inline-flex">
                <Bell size={16} />
                {alerts.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-indigo-600 dark:bg-indigo-400" />
                )}
              </span>
            }
            onClick={() => setNotifOpen((v) => !v)}
          />
          {notifOpen && (
            <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-2 shadow-[var(--shadow-lg)]">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-2.5 py-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">Notifications</span>
                <span className="text-[11px] text-slate-400">{alerts.length}</span>
              </div>
              {alerts.length === 0 ? (
                <p className="px-3 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                  You&apos;re all caught up.
                </p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {alerts.map((a) => (
                    <li key={a.id}>
                      <Link
                        to={a.to}
                        onClick={() => setNotifOpen(false)}
                        className="block rounded-lg px-2.5 py-2 transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{a.title}</p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{a.detail}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <Button variant="primary" size="sm" icon={<Plus size={15} aria-hidden="true" />} onClick={() => navigate('/notes/new')}>
          <span className="hidden sm:inline">New Note</span>
          <span className="sm:hidden">New</span>
        </Button>

        <UserMenu />
      </div>
    </header>
  );
}
