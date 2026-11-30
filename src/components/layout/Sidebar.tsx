import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  Brain,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HelpCircle,
  Layers,
  LayoutDashboard,
  ListChecks,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Tooltip } from '../ui/Tooltip';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/courses', label: 'My Courses', icon: BookOpen },
      { to: '/documents', label: 'Documents', icon: FolderOpen },
    ],
  },
  {
    label: 'AI Study Tools',
    items: [
      { to: '/ai', label: 'AI Assistant', icon: Sparkles },
      { to: '/summaries', label: 'Summaries', icon: FileSpreadsheet },
      { to: '/quizzes', label: 'Quizzes', icon: HelpCircle },
      { to: '/flashcards', label: 'Flashcards', icon: Layers },
    ],
  },
  {
    label: 'Planning & Growth',
    items: [
      { to: '/planner', label: 'Study Planner', icon: CalendarDays },
      { to: '/progress', label: 'Learning Progress', icon: BarChart3 },
    ],
  },
  {
    label: 'Library',
    items: [
      { to: '/notes', label: 'Notes', icon: FileText },
      { to: '/tasks', label: 'Tasks', icon: ListChecks },
    ],
  },
];

const COLLAPSED_KEY = 'memomind:sidebar-collapsed';

function readCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(readCollapsed);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const renderLink = ({ to, label, icon: Icon, end }: NavItem) => {
    const link = (
      <NavLink
        key={to}
        to={to}
        end={end}
        onClick={onClose}
        className={({ isActive }) =>
          `group relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-indigo-600 ${
            collapsed ? 'justify-center px-2' : ''
          } ${
            isActive
              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
              : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
          }`
        }
      >
        {({ isActive }) => (
          <>
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-indigo-600 dark:bg-indigo-400"
              />
            )}
            <Icon size={17} className="shrink-0" aria-hidden="true" />
            {!collapsed && <span className="truncate">{label}</span>}
          </>
        )}
      </NavLink>
    );

    return collapsed ? (
      <Tooltip key={to} content={label} side="right">
        {link}
      </Tooltip>
    ) : (
      link
    );
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[var(--border-default)] bg-[var(--bg-surface)] transition-all duration-200 lg:static lg:translate-x-0 ${
          collapsed ? 'w-64 lg:w-[72px]' : 'w-64'
        } ${open ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Brand Header */}
        <div className={`flex h-14 shrink-0 items-center border-b border-[var(--border-subtle)] px-4 ${collapsed ? 'lg:justify-center lg:px-2' : 'justify-between'}`}>
          <NavLink to="/" onClick={onClose} className="flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-indigo-600">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-xs">
              <Brain size={17} aria-hidden="true" />
            </span>
            {!collapsed && (
              <span className="flex flex-col leading-none">
                <span className="font-display text-[15px] font-bold tracking-tight text-slate-900 dark:text-slate-50">
                  MemoMind
                </span>
                <span className="text-[10px] font-semibold tracking-wider uppercase text-indigo-600 dark:text-indigo-400">
                  AI Learning
                </span>
              </span>
            )}
          </NavLink>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav aria-label="Main navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {navGroups.map((group) => (
            <div key={group.label}>
              {!collapsed ? (
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                  {group.label}
                </p>
              ) : (
                <div className="mx-2 mb-2 border-t border-[var(--border-subtle)]" aria-hidden="true" />
              )}
              <div className="space-y-0.5">{group.items.map(renderLink)}</div>
            </div>
          ))}
        </nav>

        {/* Footer: Settings & Collapse */}
        <div className="shrink-0 space-y-1 border-t border-[var(--border-subtle)] p-3">
          {renderLink({ to: '/settings', label: 'Settings', icon: Settings })}

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`hidden w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 lg:flex ${
              collapsed ? 'justify-center px-2' : ''
            }`}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            {!collapsed && <span>Collapse sidebar</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
