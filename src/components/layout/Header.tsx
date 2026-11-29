import { Menu, Plus, Search, Sparkles, Wifi, WifiOff } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useLocalAIState } from '../../hooks/useLocalAI';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { Button } from '../ui/Button';
import { SyncBadge } from './SyncBadge';
import { UserMenu } from './UserMenu';

const LIST_ROUTES = ['/notes', '/favorites', '/categories'];

/**
 * Shows the route AI requests will take. The source of each completed request
 * (on device or cloud) is shown next to its result, straight from the SDK.
 */
function AIStatusBadge({ online }: { online: boolean }) {
  const ai = useLocalAIState();
  let style = 'bg-blue-50 text-blue-700';
  let label = 'Cloud AI';
  let title = 'AI requests run in the cloud';

  if (ai.status === 'unknown') {
    style = 'bg-slate-100 text-slate-600';
    label = 'Checking AI…';
    title = 'Checking whether this device can run AI locally';
  } else if (ai.status === 'downloading') {
    style = 'bg-amber-50 text-amber-700';
    label = `Local AI ${Math.round((ai.downloadProgress ?? 0) * 100)}%`;
    title = 'Local model is downloading';
  } else if (ai.status === 'available') {
    style = 'bg-emerald-50 text-emerald-700';
    label = 'Local AI ready';
    title = 'Requests try your device first';
  } else if (!online) {
    style = 'bg-slate-100 text-slate-600';
    label = 'AI unavailable offline';
    title = 'Local AI is not ready and you are offline. Notes still work.';
  }

  return (
    <span title={title} className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium md:inline-flex ${style}`}>
      <Sparkles size={13} aria-hidden="true" />
      {label}
    </span>
  );
}

interface HeaderProps {
  onMenuClick: () => void;
}

export function Header({ onMenuClick }: HeaderProps) {
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';

  const onSearch = (value: string) => {
    if (LIST_ROUTES.includes(pathname)) {
      setParams(value ? { q: value } : {}, { replace: true });
    } else {
      navigate(value ? `/notes?q=${encodeURIComponent(value)}` : '/notes');
    }
  };

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Open menu"
        className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
      >
        <Menu size={20} />
      </button>

      <div className="relative max-w-md flex-1">
        <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search notes"
          aria-label="Search notes"
          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
        />
      </div>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        {/* Real browser state. Offline still lets you use every note feature. */}
        <span
          title={online ? 'Connected to the Internet' : 'Offline: notes are saved on this device'}
          className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex ${
            online ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
          }`}
        >
          {online ? <Wifi size={13} aria-hidden="true" /> : <WifiOff size={13} aria-hidden="true" />}
          {online ? 'Online' : 'Offline'}
        </span>

        <SyncBadge online={online} />

        <AIStatusBadge online={online} />

        <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => navigate('/notes/new')}>
          <span className="hidden sm:inline">New Note</span>
          <span className="sm:hidden">New</span>
        </Button>

        <UserMenu />
      </div>
    </header>
  );
}
