import React, { useState } from 'react';
import {
  Activity,
  Smartphone,
  Users,
  FileSpreadsheet,
  Sliders,
  Shield,
  Calendar,
  CalendarCheck,
  TrendingUp,
  CloudUpload,
  LogOut,
  KeyRound,
  UserCog,
  Layers,
  ChevronLeft,
  ChevronRight,
  X,
  RotateCcw,
  ChevronDown,
  Plus,
  Building2,
  MapPin,
  ListChecks
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ChangePasswordModal } from './ChangePasswordModal';
import { getRoleConfig, isTabAllowed } from '../utils/rolePermissions';
import { RoleInfoModal } from './RoleInfoModal';

interface SidebarProps {
  isMobileOpen: boolean;
  setIsMobileOpen: (open: boolean) => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
  allowed: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({ isMobileOpen, setIsMobileOpen }) => {
  const {
    currentUser,
    activeTab,
    setActiveTab,
    resetDemoData,
    seedDemoData,
    logout
  } = useApp();

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isDemoMenuOpen, setIsDemoMenuOpen] = useState(false);

  const currentRoleConfig = getRoleConfig(currentUser.role);
  const isSystemAdmin = currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';

  const handleTabClick = (tabKey: string) => {
    setActiveTab(tabKey);
    setIsMobileOpen(false);
  };

  const mainMenu: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: Activity,
      allowed: isTabAllowed(currentUser.role, 'dashboard')
    },
    {
      id: 'promise-tracker',
      label: 'Promise Tracker',
      icon: TrendingUp,
      allowed: isTabAllowed(currentUser.role, 'promise-tracker')
    },
    {
      id: 'branch-portal',
      label: 'Branch Operations',
      icon: Smartphone,
      allowed: isTabAllowed(currentUser.role, 'branch-portal')
    },
    {
      id: 'promise-calendar',
      label: 'Promise Plan',
      icon: CalendarCheck,
      allowed: isTabAllowed(currentUser.role, 'promise-calendar')
    },
    {
      id: 'supervisor-portal',
      label: currentUser.role === 'AREA_CLUSTER' || currentUser.role === 'CLUSTER_OFFICER'
        ? 'Cluster Oversight'
        : 'Supervision',
      icon: Users,
      allowed: isTabAllowed(currentUser.role, 'supervisor-portal')
    },
    {
      id: 'my-cluster',
      label: 'My Cluster',
      icon: Layers,
      allowed: isTabAllowed(currentUser.role, 'my-cluster')
    },
    {
      id: 'bm-profiles',
      label: 'Branch Managers',
      icon: UserCog,
      allowed: isTabAllowed(currentUser.role, 'bm-profiles')
    },
    {
      id: 'area-profile',
      label: 'My Area',
      icon: MapPin,
      allowed: isTabAllowed(currentUser.role, 'area-profile')
    },
    {
      id: 'cluster-profile',
      label: 'My Cluster Profile',
      icon: Building2,
      allowed: isTabAllowed(currentUser.role, 'cluster-profile')
    },
    {
      id: 'branch-oversight',
      label: 'Branch Oversight',
      icon: ListChecks,
      allowed: isTabAllowed(currentUser.role, 'branch-oversight')
    },
    {
      id: 'plan-cascade',
      label: 'Plan Cascade',
      icon: Layers,
      allowed: isTabAllowed(currentUser.role, 'plan-cascade')
    },
  ].filter(i => i.allowed);

  const profileMenu: NavItem[] = [
    {
      id: 'my-profile',
      label: 'My Profile',
      icon: Users,
      allowed: isTabAllowed(currentUser.role, 'my-profile')
    },
  ].filter(i => i.allowed);

  const systemMenu: NavItem[] = [
    {
      id: 'upload-cbs',
      label: 'Upload CBS',
      icon: CloudUpload,
      allowed: isTabAllowed(currentUser.role, 'upload-cbs')
    },
    {
      id: 'reports',
      label: 'Reports',
      icon: FileSpreadsheet,
      allowed: isTabAllowed(currentUser.role, 'reports')
    },
    {
      id: 'admin-panel',
      label: 'Administration',
      icon: Sliders,
      allowed: isTabAllowed(currentUser.role, 'admin-panel')
    },
    {
      id: 'audit-trail',
      label: 'Audit Log',
      icon: Shield,
      allowed: isTabAllowed(currentUser.role, 'audit-trail')
    },
  ].filter(i => i.allowed);

  const initials = currentUser.fullName
    .split(' ')
    .map(n => n.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        id={`sidebar-nav-${item.id}`}
        onClick={() => handleTabClick(item.id)}
        className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-[15px] transition cursor-pointer text-left ${
          isActive
            ? 'bg-white text-slate-900 font-bold border border-slate-200 shadow-card'
            : 'text-slate-900 dark:text-slate-100 hover:bg-slate-100/70 border border-transparent font-semibold'
        }`}
        title={item.label}
      >
        <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-slate-900 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`} />
        {!isCollapsed && <span className="truncate">{item.label}</span>}
      </button>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200/70 select-none">

      {/* Brand */}
      <div className="h-16 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className={`w-9 h-9 rounded-lg bg-slate-900 flex items-center justify-center shrink-0 ${isCollapsed ? 'mx-auto' : ''}`}>
            <Activity className="w-[18px] h-[18px] text-white" />
          </div>
          {!isCollapsed && (
            <div className="overflow-hidden min-w-0 leading-tight">
              <h2 className="text-[15px] font-extrabold text-slate-900 tracking-tight truncate">
                Bank KPI
              </h2>
              <p className="text-[10px] text-slate-400 font-medium truncate mt-0.5">
                Southern Region Office
              </p>
            </div>
          )}
        </div>

        {!isCollapsed && (
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="hidden lg:flex p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
        <button
          onClick={() => setIsMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-[18px] h-[18px]" />
        </button>
      </div>

      {isCollapsed && (
        <div className="px-2 pb-2 flex justify-center">
          <button
            onClick={() => setIsCollapsed(false)}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            title="Expand sidebar"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        {!isCollapsed && (
          <div className="px-3 pt-1 pb-2 text-[11px] font-bold tracking-[0.12em] text-slate-500 dark:text-slate-400 uppercase">
            Main Menu
          </div>
        )}
        <div className="space-y-1">
          {mainMenu.map(renderNavItem)}
        </div>

        {!isCollapsed && (
          <div className="px-3 pt-5 pb-2 text-[11px] font-bold tracking-[0.12em] text-slate-500 dark:text-slate-400 uppercase">
            System
          </div>
        )}
        {isCollapsed && <div className="border-t border-slate-100 my-3 mx-2" />}
        <div className="space-y-1">
          {systemMenu.map(renderNavItem)}
        </div>

        {/* Admin-only tools */}
        {isSystemAdmin && (
          <>
            {!isCollapsed && (
              <div className="px-3 pt-5 pb-2 text-[11px] font-bold tracking-[0.12em] text-slate-500 dark:text-slate-400 uppercase">
                Settings
              </div>
            )}
            {isCollapsed && <div className="border-t border-slate-100 my-3 mx-2" />}
            <div className="space-y-1">
              <button
                onClick={() => handleTabClick('admin-users')}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-[15px] transition cursor-pointer text-left ${
                  activeTab === 'admin-users'
                    ? 'bg-white text-slate-900 font-bold border border-slate-200 shadow-card'
                    : 'text-slate-900 dark:text-slate-100 hover:bg-slate-100/70 border border-transparent font-semibold'
                }`}
                title="Create users, reset passwords"
              >
                <UserCog className="w-5 h-5 text-slate-500 shrink-0" />
                {!isCollapsed && <span className="truncate">Users & Passwords</span>}
              </button>

              <button
                id="sidebar-role-matrix-btn"
                onClick={() => setIsRoleModalOpen(true)}
                className="w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-[15px] text-slate-900 dark:text-slate-100 hover:bg-slate-100/70 border border-transparent transition cursor-pointer"
                title="Role Permissions Matrix (Admin only)"
              >
                <Layers className="w-5 h-5 text-slate-500 shrink-0" />
                {!isCollapsed && <span className="truncate">Role Matrix</span>}
              </button>

              <div className="space-y-0.5">
                <button
                  id="sidebar-reset-demo-btn"
                  onClick={() => setIsDemoMenuOpen(v => !v)}
                  className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-[15px] transition cursor-pointer text-left ${
                    isDemoMenuOpen
                      ? 'bg-white text-slate-900 dark:text-slate-100 font-bold border border-slate-200 shadow-card'
                      : 'text-slate-900 dark:text-slate-100 hover:bg-slate-100/70 border border-transparent font-semibold'
                  }`}
                  title="Demo data options (Admin only)"
                >
                  <RotateCcw className={`w-5 h-5 shrink-0 ${isDemoMenuOpen ? 'text-rose-500' : 'text-slate-500'}`} />
                  {!isCollapsed && (
                    <>
                      <span className="flex-1 truncate">Demo Data</span>
                      <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${isDemoMenuOpen ? 'rotate-180 text-slate-400' : 'text-slate-400'}`} />
                    </>
                  )}
                </button>

                {isDemoMenuOpen && !isCollapsed && (
                  <div className="ml-7 mr-2 mb-1 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 space-y-2 animate-in slide-in-from-top-1 duration-150">
                    <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                      Seeds realistic promise &amp; CBS figures for the last and current month so dashboards look populated. Branches, users and KPIs stay untouched.
                    </p>
                    <button
                      onClick={seedDemoData}
                      className="w-full h-8 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3 h-3" />
                      Seed Demo Data
                    </button>
                    <button
                      onClick={resetDemoData}
                      className="w-full h-8 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Clear All Demo Data
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </nav>

      {/* User card */}
      <div className={`p-3 border-t border-slate-100 shrink-0 ${isCollapsed ? 'flex flex-col items-center gap-2' : ''}`}>
        {!isCollapsed ? (
          <div className="flex items-center gap-2.5 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
            <span
              onClick={() => handleTabClick('my-profile')}
              className="w-10 h-10 rounded-lg bg-slate-900 flex items-center justify-center text-white text-xs font-bold tracking-wide shrink-0 overflow-hidden cursor-pointer"
              title="My Profile"
            >
              {currentUser.profilePicture
                ? <img src={currentUser.profilePicture} alt={currentUser.fullName} className="w-full h-full object-cover" />
                : initials}
            </span>
            <div className="flex-1 min-w-0 leading-tight">
              <div className="font-bold text-slate-900 text-sm truncate">
                {currentUser.fullName}
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5" title={currentRoleConfig.title}>
                {currentRoleConfig.title}
              </div>
            </div>
            <button
              id="sidebar-profile-btn"
              onClick={() => handleTabClick('my-profile')}
              className="p-2 rounded-md text-slate-500 hover:text-blue-600 hover:bg-white transition cursor-pointer shrink-0"
              title="My Profile"
            >
              <Users className="w-5 h-5" />
            </button>
            <button
              id="sidebar-logout-btn"
              onClick={logout}
              className="p-2 rounded-md text-slate-500 hover:text-rose-600 hover:bg-white transition cursor-pointer shrink-0"
              title="Sign Out / Switch Account"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <>
            <div
              onClick={() => handleTabClick('my-profile')}
              className="w-9 h-9 rounded-lg bg-slate-900 flex items-center justify-center text-white text-[11px] font-bold cursor-pointer overflow-hidden"
              title={`${currentUser.fullName} — My Profile`}
            >
              {currentUser.profilePicture
                ? <img src={currentUser.profilePicture} alt={currentUser.fullName} className="w-full h-full object-cover" />
                : currentUser.fullName.charAt(0)}
            </div>
            <button
              onClick={() => setIsPasswordModalOpen(true)}
              className="p-2 rounded-md text-slate-500 hover:text-blue-600 hover:bg-slate-100 transition cursor-pointer"
              title="Change my password"
            >
              <KeyRound className="w-5 h-5" />
            </button>
            <button
              onClick={() => handleTabClick('my-profile')}
              className="p-2 rounded-md text-slate-500 hover:text-blue-600 hover:bg-slate-100 transition cursor-pointer"
              title="My Profile"
            >
              <Users className="w-5 h-5" />
            </button>
            <button
              onClick={logout}
              className="p-2 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      <RoleInfoModal
        isOpen={isRoleModalOpen}
        onClose={() => setIsRoleModalOpen(false)}
      />
      {isPasswordModalOpen && (
        <ChangePasswordModal onClose={() => setIsPasswordModalOpen(false)} />
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden lg:flex flex-col flex-shrink-0 transition-all duration-200 h-screen sticky top-0 z-30 ${
          isCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileOpen(false)}
          />
          <div className="relative flex-1 flex flex-col max-w-[280px] w-full shadow-xl animate-in slide-in-from-left duration-200">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
