import React from 'react';
import { 
  Activity, 
  Smartphone, 
  Users, 
  FileSpreadsheet, 
  Sliders, 
  Shield 
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isTabAllowed } from '../utils/rolePermissions';

export const MobileBottomNav: React.FC = () => {
  const { currentUser, activeTab, setActiveTab } = useApp();

  const allTabs = [
    {
      id: 'dashboard',
      label: 'Regional',
      icon: Activity,
      allowed: isTabAllowed(currentUser.role, 'dashboard'),
    },
    {
      id: 'branch-portal',
      label: 'Branch',
      icon: Smartphone,
      allowed: isTabAllowed(currentUser.role, 'branch-portal'),
    },
    {
      id: 'supervisor-portal',
      label: 'Supervisor',
      icon: Users,
      allowed: isTabAllowed(currentUser.role, 'supervisor-portal'),
    },
    {
      id: 'reports',
      label: 'Reports',
      icon: FileSpreadsheet,
      allowed: isTabAllowed(currentUser.role, 'reports'),
    },
    {
      id: 'admin-panel',
      label: 'Admin',
      icon: Sliders,
      allowed: isTabAllowed(currentUser.role, 'admin-panel'),
    },
  ];

  const visibleTabs = allTabs.filter(t => t.allowed);

  // If only 1 tab is available, don't show the bottom bar
  if (visibleTabs.length <= 1) {
    return null;
  }

  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 py-1.5 shadow-lg safe-area-bottom">
      <div className="flex items-center justify-around">
        {visibleTabs.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition cursor-pointer min-w-[60px] touch-manipulation ${
                isActive 
                  ? 'text-blue-600 font-bold' 
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <div className={`p-1 rounded-lg ${isActive ? 'bg-blue-50' : ''}`}>
                <Icon className={`w-5 h-5 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
              </div>
              <span className="text-[10px] tracking-tight mt-0.5">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
