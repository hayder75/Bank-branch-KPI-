import React, { useState } from 'react';
import { 
  Building2, 
  Smartphone, 
  Monitor, 
  ChevronDown, 
  Calendar, 
  Shield, 
  FileSpreadsheet, 
  Activity, 
  Users, 
  RotateCcw,
  Sparkles,
  Sliders,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Info,
  Layers,
  LogOut
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { UserRole } from '../types';
import { getRoleConfig, isTabAllowed } from '../utils/rolePermissions';
import { RoleInfoModal } from './RoleInfoModal';

export const Header: React.FC = () => {
  const { 
    currentUser, 
    periods, 
    selectedPeriodId, 
    setSelectedPeriodId, 
    activePeriod, 
    activeTab, 
    setActiveTab, 
    isMobileSimulator, 
    setIsMobileSimulator,
    viewDensity,
    setViewDensity,
    resetDemoData,
    logout
  } = useApp();

  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const currentRoleConfig = getRoleConfig(currentUser.role);
  const isSystemAdmin = currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';

  return (
    <>
      <header className="bg-slate-900 text-white sticky top-0 z-40 shadow-md border-b border-slate-800">
        {/* Top Banner: Regional Branding & Controls */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          
          {/* Brand & System Title */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-blue-500/20 text-white font-bold text-lg">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white leading-tight">
                  Branch KPI Performance Monitor
                </h1>
                <span className="hidden sm:inline-flex px-2 py-0.5 text-xs font-semibold rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  Southern Region (100 Branches)
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Weekly KPI Commitment & Daily Progress Monitoring System
              </p>
            </div>
          </div>

          {/* Action Controls: Period Selector, Authenticated User Identity Badge, View Modes, Mobile Sim Toggle, Logout */}
          <div className="flex flex-wrap items-center gap-2.5">
            
            {/* Reporting Period Selector */}
            <div className="flex items-center bg-slate-800/90 rounded-lg px-2.5 py-1.5 border border-slate-700 text-xs">
              <Calendar className="w-4 h-4 text-blue-400 mr-2 shrink-0" />
              <select
                id="period-select"
                value={selectedPeriodId}
                onChange={(e) => setSelectedPeriodId(parseInt(e.target.value, 10))}
                className="bg-transparent text-slate-200 focus:outline-none text-xs font-medium cursor-pointer"
              >
                {periods.map(p => (
                  <option key={p.id} value={p.id} className="bg-slate-900 text-white">
                    {p.label} {p.status === 'Open' ? '🟢' : '🔒'}
                  </option>
                ))}
              </select>
            </div>

            {/* Authenticated User & Role Scope Badge */}
            <div 
              id="active-user-badge-header"
              className="flex items-center gap-2 bg-slate-800/90 rounded-xl px-3 py-1.5 border border-slate-700 text-xs shadow-inner"
              title={`Logged in as ${currentUser.fullName} (${currentRoleConfig.title})`}
            >
              <div className="w-6 h-6 rounded-lg bg-slate-700 flex items-center justify-center text-xs font-bold text-white shrink-0 border border-slate-600">
                <Shield className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-white text-xs leading-none">{currentUser.fullName}</span>
                  <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${currentRoleConfig.badgeClass}`}>
                    {currentRoleConfig.title}
                  </span>
                </div>
                <span className="text-[10px] text-slate-400 leading-tight">
                  {currentUser.role === 'BRANCH_MANAGER' || currentUser.role === 'BRANCH_STAFF'
                    ? 'Hawassa Main (BR-001)'
                    : currentUser.role === 'AREA_MANAGER'
                    ? 'Area 1 (35 Branches)'
                    : currentUser.role === 'AREA_CLUSTER' || currentUser.role === 'CLUSTER_OFFICER'
                    ? 'Cluster 1A (10 Branches)'
                    : currentUser.role === 'REGIONAL_DIRECTOR'
                    ? 'Southern Region (100 Branches)'
                    : 'System Administration'}
                </span>
              </div>
            </div>

            {/* Role Matrix & Permissions Modal Trigger Button (System Admin only) */}
            {isSystemAdmin && (
              <button
                id="open-role-matrix-btn"
                type="button"
                onClick={() => setIsRoleModalOpen(true)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-semibold transition"
                title="View Complete Role-Based Access Control (RBAC) matrix for all 6 roles"
              >
                <Layers className="w-3.5 h-3.5 text-blue-400" />
                <span className="hidden sm:inline">Role Matrix</span>
              </button>
            )}

            {/* UI Setting: Toggle between 'Mobile-Friendly' (large) and 'Compact' (dense) view modes */}
            <div 
              id="view-density-setting-control"
              className="flex items-center bg-slate-800/90 rounded-lg p-0.5 border border-slate-700 text-xs shadow-inner"
              title="Desktop View Density: Toggle between Mobile-Friendly (large touch targets) and Compact (dense data view)"
            >
              <button
                id="view-mode-mobile-friendly-btn"
                type="button"
                onClick={() => setViewDensity('mobile-friendly')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                  viewDensity === 'mobile-friendly'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/60'
                }`}
                title="Mobile-Friendly Mode: Large touch targets, comfortable card padding, and spacious typography"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Mobile-Friendly</span>
                <span className="sm:hidden">Large</span>
              </button>
              <button
                id="view-mode-compact-btn"
                type="button"
                onClick={() => setViewDensity('compact')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                  viewDensity === 'compact'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/60'
                }`}
                title="Compact Mode: Dense tables, tighter layout padding, and maximized screen real estate for desktop users"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Compact</span>
                <span className="sm:hidden">Dense</span>
              </button>
            </div>

            {/* Mobile Simulator Toggle */}
            <button
              id="toggle-mobile-sim"
              onClick={() => setIsMobileSimulator(!isMobileSimulator)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                isMobileSimulator 
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm' 
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
              title="Toggle Mobile Simulator Frame for testing Branch Manager smartphone touch interface"
            >
              {isMobileSimulator ? <Monitor className="w-3.5 h-3.5" /> : <Smartphone className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isMobileSimulator ? 'Desktop View' : 'Mobile View'}</span>
            </button>

            {/* Reset Demo Button (System Admin only) */}
            {isSystemAdmin && (
              <button
                id="reset-demo-btn"
                onClick={resetDemoData}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 border border-slate-700 transition"
                title="Reset dataset to initial baseline (System Admin only)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Sign Out / Switch to Login Page */}
            <button
              id="header-logout-btn"
              onClick={logout}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 hover:text-white border border-rose-800/60 text-xs font-semibold transition cursor-pointer"
              title="Sign Out / Return to Role Login Page"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-400" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs - Dynamically filtered strictly by current role permissions */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between overflow-x-auto border-t border-slate-800 scrollbar-none">
          <nav className="flex space-x-1 py-1">
            
            {/* 1. Regional Director / Executive Dashboard Tab */}
            {isTabAllowed(currentUser.role, 'dashboard') && (
              <button
                id="nav-tab-dashboard"
                onClick={() => setActiveTab('dashboard')}
                className={`px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap transition flex items-center gap-1.5 ${
                  activeTab === 'dashboard'
                    ? 'bg-blue-600 text-white shadow-sm font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                Regional Dashboard
              </button>
            )}

            {/* 2. Branch Manager & Branch Staff Daily Entry Portal Tab */}
            {isTabAllowed(currentUser.role, 'branch-portal') && (
              <button
                id="nav-tab-branch-portal"
                onClick={() => setActiveTab('branch-portal')}
                className={`px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap transition flex items-center gap-1.5 ${
                  activeTab === 'branch-portal'
                    ? (currentUser.role === 'BRANCH_STAFF' ? 'bg-teal-600 text-white font-semibold' : 'bg-amber-600 text-white font-semibold')
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                {currentUser.role === 'BRANCH_STAFF' 
                  ? 'Branch Staff Daily Entry (Maker)' 
                  : 'Branch Daily Entry & Commitments'}
              </button>
            )}

            {/* 3. Supervisor / Cluster / Area Oversight Portal Tab */}
            {isTabAllowed(currentUser.role, 'supervisor-portal') && (
              <button
                id="nav-tab-supervisor"
                onClick={() => setActiveTab('supervisor-portal')}
                className={`px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap transition flex items-center gap-1.5 ${
                  activeTab === 'supervisor-portal'
                    ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                {currentUser.role === 'AREA_CLUSTER' || currentUser.role === 'CLUSTER_OFFICER'
                  ? 'Cluster Oversight'
                  : 'Area & Cluster Oversight'}
              </button>
            )}

            {/* 4. Reports & Analytical Export Tab */}
            {isTabAllowed(currentUser.role, 'reports') && (
              <button
                id="nav-tab-reports"
                onClick={() => setActiveTab('reports')}
                className={`px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap transition flex items-center gap-1.5 ${
                  activeTab === 'reports'
                    ? 'bg-blue-600 text-white shadow-sm font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Reports & Export
              </button>
            )}

            {/* 5. Admin & Hierarchy Control Panel Tab */}
            {isTabAllowed(currentUser.role, 'admin-panel') && (
              <button
                id="nav-tab-admin"
                onClick={() => setActiveTab('admin-panel')}
                className={`px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap transition flex items-center gap-1.5 ${
                  activeTab === 'admin-panel'
                    ? 'bg-purple-600 text-white shadow-sm font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                Admin & Hierarchy
              </button>
            )}

            {/* 6. Audit Trail Logs Tab */}
            {isTabAllowed(currentUser.role, 'audit-trail') && (
              <button
                id="nav-tab-audit"
                onClick={() => setActiveTab('audit-trail')}
                className={`px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap transition flex items-center gap-1.5 ${
                  activeTab === 'audit-trail'
                    ? 'bg-slate-700 text-white shadow-sm font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Audit Logs
              </button>
            )}
          </nav>

          {/* Current Active Context Badge */}
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>Logged in as <strong className="text-white">{currentUser.fullName}</strong></span>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${currentRoleConfig.badgeClass}`}>
              {currentRoleConfig.title}
            </span>
          </div>
        </div>
      </header>

      {/* Role Matrix Modal */}
      <RoleInfoModal 
        isOpen={isRoleModalOpen}
        onClose={() => setIsRoleModalOpen(false)}
      />
    </>
  );
};

