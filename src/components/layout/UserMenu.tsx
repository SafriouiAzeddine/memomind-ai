import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { useAuth } from '../../features/auth/authContext';
import { signOutUser } from '../../features/auth/authService';

export function UserMenu() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const label = user?.displayName || user?.email || 'Account';
  const initial = label.trim().charAt(0).toUpperCase() || 'U';

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Account menu"
        aria-expanded={open}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-sm font-semibold text-blue-700 hover:bg-blue-200"
      >
        {initial}
      </button>
      {open && (
        <>
          <button type="button" aria-label="Close menu" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
            <div className="px-3 py-2">
              {user?.displayName && <p className="truncate text-sm font-medium text-slate-900">{user.displayName}</p>}
              <p className="truncate text-xs text-slate-500">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
            >
              <LogOut size={15} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </>
      )}
    </div>
  );
}
