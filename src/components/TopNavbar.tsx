import React from 'react';
import {
  Menu,
  Sun,
  Moon,
  LogOut,
  Search,
  LayoutGrid
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getRoleConfig } from '../utils/rolePermissions';

interface TopNavbarProps {
  onOpenMobileSidebar: () => void;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({ onOpenMobileSidebar }) => {
  const {
    currentUser,
    activeTab,
    periods,
    selectedPeriodId,
    setSelectedPeriodId,
    theme,
    toggleTheme,
    logout
  } = useApp();

  const getTabTitle = () => {
    switch (activeTab) {
      case 'dashboard':
        return 'Dashboard';
      case 'branch-portal':
        return currentUser.role === 'BRANCH_STAFF' ? 'Daily Entry' : 'Branch Operations';
      case 'supervisor-portal':
        return currentUser.role === 'AREA_CLUSTER' || currentUser.role === 'CLUSTER_OFFICER' ? 'Cluster Oversight' : 'Supervision';
      case 'reports':
        return 'Reports';
      case 'admin-panel':
        return 'Administration';
      case 'audit-trail':
        return 'Audit Log';
      default:
        return 'Dashboard';
    }
  };

  const title = getTabTitle();
  const currentRoleConfig = getRoleConfig(currentUser.role);

  const initials = currentUser.fullName
    .split(' ')
    .map(n => n.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <header className="sticky top-0 z-20 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/70 dark:border-slate-800">
      <div className="h-16 px-4 sm:px-6 flex items-center justify-between gap-3">

        {/* Left: breadcrumb */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            id="mobile-sidebar-toggle-btn"
            type="button"
            onClick={onOpenMobileSidebar}
            className="lg:hidden p-2 -ml-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            aria-label="Open Navigation"
          >
            <Menu className="w-5 h-5" />
          </button>

          <nav className="flex items-center gap-1.5 text-sm min-w-0" aria-label="Breadcrumb">
            <span className="hidden sm:inline text-slate-400 font-medium">Main Menu</span>
            <span className="hidden sm:inline text-slate-300">/</span>
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white truncate">
              <LayoutGrid className="w-4 h-4 text-slate-400" />
              {title}
            </span>
          </nav>
        </div>

        {/* Right: search + controls */}
        <div className="flex items-center gap-2 shrink-0">

          <div className="relative hidden md:block w-56 xl:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search anything..."
              className="w-full h-10 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition"
              aria-label="Global search"
            />
          </div>

          {/* Period selector */}
          <select
            id="header-period-select"
            value={selectedPeriodId}
            onChange={(e) => setSelectedPeriodId(parseInt(e.target.value, 10))}
            className="hidden sm:block h-10 bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-slate-300 dark:focus:border-slate-600 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            aria-label="Reporting period"
          >
            {periods.map(p => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          {/* Theme toggle */}
          <button
            id="theme-toggle-btn"
            type="button"
            onClick={toggleTheme}
            className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>

          <div className="hidden md:block w-px h-6 bg-slate-200 dark:bg-slate-700" />

          {/* User */}
          <div className="hidden lg:flex items-center gap-2.5" title={currentRoleConfig.title}>
            <span className="flex flex-col leading-tight text-right">
              <span className="text-xs font-bold text-slate-900 dark:text-white">{currentUser.fullName}</span>
              <span className="text-[10px] text-slate-400">{currentRoleConfig.title}</span>
            </span>
            <span className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-blue-600 flex items-center justify-center text-white text-[11px] font-bold tracking-wide">
              {initials}
            </span>
          </div>

          <button
            id="topbar-logout-btn"
            onClick={logout}
            className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 transition cursor-pointer"
            title="Sign Out"
          >
            <LogOut className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>
    </header>
  );
};
