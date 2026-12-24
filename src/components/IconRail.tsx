import React from 'react';
import {
  Calendar,
  CheckSquare,
  FileText,
  GitFork,
  Home,
  Search,
  SlidersHorizontal,
  Table2,
} from 'lucide-react';
import { ActiveView } from '../core/types';

interface IconRailProps {
  activeView: ActiveView;
  onNavigateView: (view: ActiveView) => void;
  onOpenSettings: () => void;
}

const RAIL_ITEMS: Array<{
  view: ActiveView;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}> = [
  { view: 'home', label: 'Home', icon: Home },
  { view: 'editor', label: 'Editor', icon: FileText },
  { view: 'search', label: 'Search', icon: Search },
  { view: 'daily', label: 'Daily Notes', icon: Calendar },
  { view: 'tasks', label: 'Tasks', icon: CheckSquare },
  { view: 'db', label: 'Databases', icon: Table2 },
  { view: 'graph', label: 'Graph', icon: GitFork },
];

export const IconRail: React.FC<IconRailProps> = ({
  activeView,
  onNavigateView,
  onOpenSettings,
}) => {
  const settingsActive = activeView === 'settings' || activeView === 'trash';

  return (
    <aside
      aria-label="Workspace navigation"
      className="hidden sm:flex w-14 shrink-0 bg-white dark:bg-[#16171B] rounded-[26px] py-4 flex-col items-center justify-between pane-shadow border border-white/80 dark:border-white/[0.06] h-full"
    >
      <nav className="flex flex-col items-center gap-2">
        {RAIL_ITEMS.map(({ view, label, icon: Icon }) => {
          const active = activeView === view;
          return (
            <button
              key={view}
              type="button"
              title={label}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigateView(view)}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-[140ms] ${
                active
                  ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] shadow-sm'
                  : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={1.5} />
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={onOpenSettings}
        aria-label="Rail Settings"
        title="Settings"
        className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-[140ms] ${
          settingsActive
            ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] shadow-sm'
            : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
        }`}
      >
        <SlidersHorizontal className="w-4 h-4" strokeWidth={1.5} />
      </button>
    </aside>
  );
};
