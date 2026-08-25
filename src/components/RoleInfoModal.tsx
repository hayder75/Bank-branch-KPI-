import React from 'react';
import { 
  Shield, 
  Check, 
  X, 
  Users, 
  Building2, 
  Smartphone, 
  Sliders, 
  FileSpreadsheet, 
  Layers, 
  CheckCircle2,
  Info
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ROLE_PERMISSIONS, RolePermissionConfig } from '../utils/rolePermissions';
import { UserRole } from '../types';

interface RoleInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RoleInfoModal: React.FC<RoleInfoModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, switchRole, allUsers } = useApp();

  if (!isOpen) return null;

  const roleList: { role: UserRole; label: string; count: number }[] = [
    { role: 'ADMIN', label: '1. Admin / System Admin', count: allUsers.filter(u => u.role === 'ADMIN' || u.role === 'SUPER_ADMIN').length },
    { role: 'REGIONAL_DIRECTOR', label: '2. Regional Director', count: allUsers.filter(u => u.role === 'REGIONAL_DIRECTOR').length },
    { role: 'AREA_MANAGER', label: '3. Area Manager', count: allUsers.filter(u => u.role === 'AREA_MANAGER').length },
    { role: 'AREA_CLUSTER', label: '4. Area Cluster Officer', count: allUsers.filter(u => u.role === 'AREA_CLUSTER' || u.role === 'CLUSTER_OFFICER').length },
    { role: 'BRANCH_MANAGER', label: '5. Branch Manager', count: allUsers.filter(u => u.role === 'BRANCH_MANAGER').length },
    { role: 'BRANCH_STAFF', label: '6. Branch Staff / Officer', count: allUsers.filter(u => u.role === 'BRANCH_STAFF').length },
  ];

  const permissionsMatrix = [
    { name: 'System Hierarchy & Branch Management', admin: true, rd: false, am: false, ac: false, bm: false, bs: false },
    { name: 'KPI Master Catalog & Calculation Engine', admin: true, rd: false, am: false, ac: false, bm: false, bs: false },
    { name: 'Weekly Reporting Period Lock / Unlock', admin: true, rd: false, am: false, ac: false, bm: false, bs: false },
    { name: 'Performance Threshold Rules Config', admin: true, rd: false, am: false, ac: false, bm: false, bs: false },
    { name: 'Regional 100-Branch Executive Cockpit', admin: true, rd: true, am: false, ac: false, bm: false, bs: false },
    { name: 'Area & Cluster Supervisory Oversight', admin: true, rd: true, am: true, ac: true, bm: false, bs: false },
    { name: 'Post Supervisory Instructions & Notes', admin: true, rd: true, am: true, ac: true, bm: false, bs: false },
    { name: 'Submit Weekly Branch Commitments', admin: true, rd: false, am: false, ac: false, bm: true, bs: false },
    { name: 'Request Audited Commitment Revisions', admin: true, rd: false, am: false, ac: false, bm: true, bs: false },
    { name: 'Log Daily Branch Progress (Mon-Sat)', admin: true, rd: false, am: false, ac: false, bm: true, bs: true },
    { name: 'Add Operational Daily Notes / Reasons', admin: true, rd: true, am: false, ac: false, bm: true, bs: true },
    { name: 'Access Cryptographic Audit Trail', admin: true, rd: true, am: true, ac: false, bm: false, bs: false },
    { name: 'Export Analytical Reports (Excel/PDF/CSV)', admin: true, rd: true, am: true, ac: true, bm: true, bs: true },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        id="role-info-modal"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-start sm:items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-bold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
                <span className="truncate">Role-Based Access Control (RBAC) Matrix</span>
                <span className="text-[10px] sm:text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 whitespace-nowrap">
                  6 Configured Roles
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Explore permissions, operational boundaries, and quickly switch between roles.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-6 text-sm">
          
          {/* Active User Card */}
          <div className="bg-slate-100 dark:bg-slate-800/60 rounded-xl p-4 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow">
                {currentUser.fullName.split(' ').map(n => n[0]).join('')}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 dark:text-slate-100">{currentUser.fullName}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">({currentUser.email})</span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2 mt-0.5">
                  <span>Current Active Role:</span>
                  <span className="font-bold text-blue-600 dark:text-blue-400">{currentUser.role.replace('_', ' ')}</span>
                  {currentUser.assignedBranchId && (
                    <span className="text-slate-400">• Branch #{currentUser.assignedBranchId}</span>
                  )}
                  {currentUser.assignedAreaId && (
                    <span className="text-slate-400">• Area #{currentUser.assignedAreaId}</span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Active Session
              </span>
            </div>
          </div>

          {/* 6 Role Cards Grid */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-blue-500" />
              Organizational Role Definitions & Operational Boundaries
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {roleList.map((r) => {
                const config = ROLE_PERMISSIONS[r.role] || ROLE_PERMISSIONS.BRANCH_MANAGER;
                const isCurrent = currentUser.role === r.role || (r.role === 'ADMIN' && currentUser.role === 'SUPER_ADMIN') || (r.role === 'AREA_CLUSTER' && currentUser.role === 'CLUSTER_OFFICER');
                const usersInRole = allUsers.filter(u => u.role === r.role || (r.role === 'ADMIN' && u.role === 'SUPER_ADMIN') || (r.role === 'AREA_CLUSTER' && u.role === 'CLUSTER_OFFICER'));
                
                return (
                  <div 
                    key={r.role} 
                    className={`rounded-xl p-4 border transition-all flex flex-col justify-between ${
                      isCurrent 
                        ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-300 dark:border-blue-700 shadow-md ring-1 ring-blue-500/30' 
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className={`px-2 py-0.5 rounded text-xs font-bold border ${config.badgeClass}`}>
                          {config.title}
                        </span>
                        {isCurrent && (
                          <span className="text-[10px] uppercase font-bold text-blue-600 dark:text-blue-400 tracking-wider">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-3">
                        {config.description}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-2">
                        Available Personas ({usersInRole.length}):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {usersInRole.slice(0, 2).map(user => (
                          <button
                            key={user.id}
                            type="button"
                            onClick={() => {
                              switchRole(user.role, user.id);
                              onClose();
                            }}
                            className={`text-xs px-2 py-1 rounded font-medium transition ${
                              currentUser.id === user.id
                                ? 'bg-blue-600 text-white font-bold'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-blue-100 dark:hover:bg-blue-900 hover:text-blue-700 dark:hover:text-blue-200'
                            }`}
                          >
                            {user.fullName.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Permissions Matrix Table */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-emerald-500" />
              Role Capability & Permission Breakdown
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                    <th className="p-2.5 font-semibold">Capability / Permission</th>
                    <th className="p-2.5 text-center font-semibold">Admin</th>
                    <th className="p-2.5 text-center font-semibold">Regional Dir.</th>
                    <th className="p-2.5 text-center font-semibold">Area Mgr.</th>
                    <th className="p-2.5 text-center font-semibold">Area Cluster</th>
                    <th className="p-2.5 text-center font-semibold">Branch Mgr.</th>
                    <th className="p-2.5 text-center font-semibold">Branch Staff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 bg-white dark:bg-slate-900">
                  {permissionsMatrix.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-2.5 font-medium text-slate-800 dark:text-slate-200">{item.name}</td>
                      <td className="p-2.5 text-center">
                        {item.admin ? <Check className="w-4 h-4 text-emerald-600 inline" /> : <X className="w-4 h-4 text-slate-300 dark:text-slate-600 inline" />}
                      </td>
                      <td className="p-2.5 text-center">
                        {item.rd ? <Check className="w-4 h-4 text-emerald-600 inline" /> : <X className="w-4 h-4 text-slate-300 dark:text-slate-600 inline" />}
                      </td>
                      <td className="p-2.5 text-center">
                        {item.am ? <Check className="w-4 h-4 text-emerald-600 inline" /> : <X className="w-4 h-4 text-slate-300 dark:text-slate-600 inline" />}
                      </td>
                      <td className="p-2.5 text-center">
                        {item.ac ? <Check className="w-4 h-4 text-emerald-600 inline" /> : <X className="w-4 h-4 text-slate-300 dark:text-slate-600 inline" />}
                      </td>
                      <td className="p-2.5 text-center">
                        {item.bm ? <Check className="w-4 h-4 text-emerald-600 inline" /> : <X className="w-4 h-4 text-slate-300 dark:text-slate-600 inline" />}
                      </td>
                      <td className="p-2.5 text-center">
                        {item.bs ? <Check className="w-4 h-4 text-emerald-600 inline" /> : <X className="w-4 h-4 text-slate-300 dark:text-slate-600 inline" />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
            <Info className="w-4 h-4 text-blue-500 shrink-0" />
            <span className="truncate">Switch roles anytime via the top header persona selector.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-xs transition shadow-sm shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
