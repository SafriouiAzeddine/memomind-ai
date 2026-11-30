import { LogOut, Moon, Settings, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/authContext';
import { signOutUser } from '../../features/auth/authService';
import { useTheme } from '../../hooks/useTheme';
import { Dropdown } from '../ui/Dropdown';

export function UserMenu() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const label = user?.displayName || user?.email || 'Account';
  const initial = label.trim().charAt(0).toUpperCase() || 'U';

  return (
    <Dropdown
      align="right"
      trigger={
        <button
          type="button"
          aria-label="Account menu"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-semibold text-white shadow-xs transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          {initial}
        </button>
      }
      header={
        <div>
          {user?.displayName && <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{user.displayName}</p>}
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
        </div>
      }
      items={[
        {
          id: 'theme',
          label: isDark ? 'Light mode' : 'Dark mode',
          icon: isDark ? <Sun size={15} /> : <Moon size={15} />,
          onSelect: toggleTheme,
        },
        {
          id: 'settings',
          label: 'Settings',
          icon: <Settings size={15} />,
          onSelect: () => navigate('/settings'),
        },
        {
          id: 'signout',
          label: 'Sign out',
          icon: <LogOut size={15} />,
          danger: true,
          onSelect: () => void signOutUser(),
        },
      ]}
    />
  );
}
