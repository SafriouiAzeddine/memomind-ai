import { Menu, Plus, Search, Sparkles, Wifi, WifiOff } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { Button } from '../ui/Button';

const LIST_ROUTES = ['/notes', '/favorites', '/categories'];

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

        {/* Placeholder until Firebase AI Logic is connected: never claims a source it has not verified. */}
        <span
          title="AI is not connected yet"
          className="hidden items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 md:inline-flex"
        >
          <Sparkles size={13} aria-hidden="true" />
          AI not connected
        </span>

        <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => navigate('/notes/new')}>
          <span className="hidden sm:inline">New Note</span>
          <span className="sm:hidden">New</span>
        </Button>

        <button
          type="button"
          title="Sign-in arrives with Firebase Auth"
          aria-label="User profile"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-300"
        >
          G
        </button>
      </div>
    </header>
  );
}
