import React, { useState, useEffect, lazy, Suspense } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/Sidebar';
import { TopNavbar } from './components/TopNavbar';
import { LoginPage } from './components/LoginPage';
const LazyRegionalDirectorView = lazy(() => import('./components/RegionalDirectorView').then(m => ({ default: m.RegionalDirectorView })));
const LazyBranchManagerView = lazy(() => import('./components/BranchManagerView').then(m => ({ default: m.BranchManagerView })));
const LazySupervisorView = lazy(() => import('./components/SupervisorView').then(m => ({ default: m.SupervisorView })));
const LazyAdminView = lazy(() => import('./components/AdminView').then(m => ({ default: m.AdminView })));
const LazyReportsView = lazy(() => import('./components/ReportsView').then(m => ({ default: m.ReportsView })));
const LazyAuditTrailView = lazy(() => import('./components/AuditTrailView').then(m => ({ default: m.AuditTrailView })));
const LazyPromiseCalendarView = lazy(() => import('./components/PromiseCalendarView').then(m => ({ default: m.PromiseCalendarView })));
const LazyUploadCbsView = lazy(() => import('./components/UploadCbsView').then(m => ({ default: m.UploadCbsView })));
const LazyPromiseTrackerView = lazy(() => import('./components/PromiseTrackerView').then(m => ({ default: m.PromiseTrackerView })));
const LazyClusterManagerView = lazy(() => import('./components/ClusterManagerView').then(m => ({ default: m.ClusterManagerView })));
const LazyMyProfileView = lazy(() => import('./components/MyProfileView').then(m => ({ default: m.MyProfileView })));
const LazyBranchManagerProfilesView = lazy(() => import('./components/BranchManagerProfilesView').then(m => ({ default: m.BranchManagerProfilesView })));
const LazyAreaManagerView = lazy(() => import('./components/AreaManagerView').then(m => ({ default: m.AreaManagerView })));
const LazyClusterProfileView = lazy(() => import('./components/ClusterProfileView').then(m => ({ default: m.ClusterProfileView })));
const LazyBranchOversightView = lazy(() => import('./components/BranchOversightView').then(m => ({ default: m.BranchOversightView })));
const LazyPlanCascadeView = lazy(() => import('./components/PlanCascadeView').then(m => ({ default: m.PlanCascadeView })));

const TabLoader: React.FC = () => (
  <div className="flex items-center justify-center py-20">
    <span className="w-8 h-8 border-2 border-slate-300 border-t-blue-600 rounded-full animate-spin" />
  </div>
);
import { MobileDeviceFrame } from './components/MobileDeviceFrame';
import { CheckCircle2, AlertCircle, ShieldAlert, ArrowRight } from 'lucide-react';
import { getRoleConfig, isTabAllowed } from './utils/rolePermissions';

const MainContent: React.FC = () => {
  const { isAuthenticated, currentUser, activeTab, setActiveTab, toastMessage, isMobileSimulator, viewDensity, dataReady } = useApp();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Auto redirect if the currently selected tab is not allowed for the user's role
  useEffect(() => {
    if (isAuthenticated && !isTabAllowed(currentUser.role, activeTab)) {
      const roleConfig = getRoleConfig(currentUser.role);
      setActiveTab(roleConfig.defaultTab);
    }
  }, [isAuthenticated, currentUser.role, activeTab, setActiveTab]);

  // If user is not authenticated, show modern mobile-first Login Page
  if (!isAuthenticated) {
    return (
      <>
        <LoginPage />
        {/* Floating Toast Notification for Login Feedback */}
        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-50 animate-in slide-in-from-bottom-5 duration-300">
            <div className="flex items-center gap-2.5 px-4 py-3 max-w-[calc(100vw-2.5rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl text-xs font-medium text-slate-700 dark:text-slate-200">
              <span className={`w-1 self-stretch shrink-0 ${
                toastMessage.type === 'success'
                  ? 'bg-emerald-500'
                  : toastMessage.type === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-blue-500'
              }`} />
              {toastMessage.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
              {toastMessage.type === 'warning' && <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
              <span className="font-semibold">{toastMessage.text}</span>
            </div>
          </div>
        )}
      </>
    );
  }

  // Show a loader while the authenticated session pulls its data from the backend
  if (isAuthenticated && !dataReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f7f8fa] dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <span className="w-8 h-8 border-2 border-slate-300 border-t-blue-600 rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-400">Loading your workspace…</p>
        </div>
      </div>
    );
  }

  const roleConfig = getRoleConfig(currentUser.role);

  const renderActiveTab = () => {
    // Strict Role-Based Access Guard
    if (!isTabAllowed(currentUser.role, activeTab)) {
      return (
        <div className="max-w-xl mx-auto my-12 bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center justify-center text-rose-600 dark:text-rose-400">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Access Restricted to Authorized Roles
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              This portal view is outside the operational scope for <strong>{currentUser.fullName}</strong> ({roleConfig.title}). Information is strictly partitioned according to organizational roles.
            </p>
          </div>
          <button
            onClick={() => setActiveTab(roleConfig.defaultTab)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-600/20 transition cursor-pointer"
          >
            <span>Return to Authorized Portal</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      );
    }

    switch (activeTab) {
      case 'dashboard':
        return <LazyRegionalDirectorView />;
      case 'branch-portal':
        return <LazyBranchManagerView />;
      case 'supervisor-portal':
        return <LazySupervisorView />;
      case 'admin-panel':
        return <LazyAdminView />;
      case 'admin-users':
        return <LazyAdminView initialSubTab="USERS" />;
      case 'promise-calendar':
        return <LazyPromiseCalendarView />;
      case 'upload-cbs':
        return <LazyUploadCbsView />;
      case 'promise-tracker':
        return <LazyPromiseTrackerView />;
      case 'my-cluster':
        return <LazyClusterManagerView />;
      case 'my-profile':
        return <LazyMyProfileView />;
      case 'bm-profiles':
        return <LazyBranchManagerProfilesView />;
      case 'area-profile':
        return <LazyAreaManagerView />;
      case 'cluster-profile':
        return <LazyClusterProfileView />;
      case 'branch-oversight':
        return <LazyBranchOversightView />;
      case 'plan-cascade':
        return <LazyPlanCascadeView />;
      case 'reports':
        return <LazyReportsView />;
      case 'audit-trail':
        return <LazyAuditTrailView />;
      default:
        return <LazyBranchManagerView />;
    }
  };

  return (
    <div
      className={`min-h-screen bg-[#f7f8fa] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex font-sans antialiased ${
        viewDensity === 'compact' ? 'density-compact' : 'density-mobile-friendly'
      }`}
    >
      {/* 1. Left Sidebar (Fixed / Collapsible on Desktop, Drawer on Mobile) */}
      <Sidebar
        isMobileOpen={isMobileSidebarOpen}
        setIsMobileOpen={setIsMobileSidebarOpen}
      />

      {/* 2. Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen overflow-x-hidden">
        {/* Top Navbar */}
        <TopNavbar onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)} />

        {/* Dynamic Portal View Container */}
        <main className="flex-1 w-full p-3 sm:p-5">
          <MobileDeviceFrame>
            <Suspense fallback={<TabLoader />}>
              {renderActiveTab()}
            </Suspense>
          </MobileDeviceFrame>
        </main>

        {/* Footer */}
        <footer className="py-4 px-4 sm:px-6 text-center text-[11px] text-slate-400 dark:text-slate-500 mt-auto">
          <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-1">
            <span className="font-medium">Banking Regional Office KPI Commitment & Performance Monitoring System</span>
            <span>
              Southern Region · 100 Branches · 3 Areas · Role-Based Access Control
            </span>
          </div>
        </footer>
      </div>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 animate-in slide-in-from-bottom-5 duration-300">
          <div className="flex items-center gap-2.5 px-4 py-3 max-w-[calc(100vw-2.5rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl text-xs font-medium text-slate-700 dark:text-slate-200">
            <span className={`w-1 self-stretch shrink-0 ${
              toastMessage.type === 'success'
                ? 'bg-emerald-500'
                : toastMessage.type === 'warning'
                ? 'bg-amber-500'
                : 'bg-blue-500'
            }`} />
            {toastMessage.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            {toastMessage.type === 'warning' && <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
            <span className="font-semibold">{toastMessage.text}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainContent />
    </AppProvider>
  );
}
