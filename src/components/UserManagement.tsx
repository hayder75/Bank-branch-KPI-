import React, { useMemo, useState } from 'react';
import { UserPlus, ShieldCheck, ShieldOff, KeyRound, Pencil, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { UserRole } from '../types';

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: 'ADMIN', label: 'System Admin' },
  { value: 'REGIONAL_DIRECTOR', label: 'Regional Director' },
  { value: 'AREA_MANAGER', label: 'Area Manager' },
  { value: 'AREA_CLUSTER', label: 'Area Cluster Officer' },
  { value: 'CLUSTER_OFFICER', label: 'Cluster Officer' },
  { value: 'BRANCH_MANAGER', label: 'Branch Manager' },
];

const inputCls = "w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition";
const labelCls = "text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1.5";

export const UserManagement: React.FC = () => {
  const { allUsers, areas, clusters, branches, addUser, updateUser, deleteUser, showToast, currentUser } = useApp();
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [resetTarget, setResetTarget] = useState<{ id: number; name: string } | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [editTarget, setEditTarget] = useState<any | null>(null);
  const [editDraft, setEditDraft] = useState({ fullName: '', username: '', email: '', phone: '' });
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  // form state
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('BRANCH_MANAGER');
  const [areaId, setAreaId] = useState<number | ''>('');
  const [clusterId, setClusterId] = useState<number | ''>('');
  const [branchId, setBranchId] = useState<number | ''>('');

  // ---- availability rules (mirror server-side validation) ----
  const takenAreaIds = useMemo(
    () => new Set(allUsers.filter(u => u.role === 'AREA_MANAGER' && u.assignedAreaId).map(u => u.assignedAreaId)),
    [allUsers]
  );
  const takenClusterIds = useMemo(
    () => new Set(allUsers.filter(u => ['AREA_CLUSTER', 'CLUSTER_OFFICER'].includes(u.role) && u.assignedClusterId).map(u => u.assignedClusterId)),
    [allUsers]
  );
  const takenBranchIds = useMemo(
    () => new Set(branches.filter(b => b.managerUserId).map(b => b.id)),
    [branches]
  );

  const freeAreas = areas.filter(a => !takenAreaIds.has(a.id));
  const freeClusters = clusters.filter(c =>
    !takenClusterIds.has(c.id) && (areaId === '' || c.areaId === areaId || true)
  );
  const freeBranches = branches.filter(b => !takenBranchIds.has(b.id));

  const resetForm = () => {
    setFullName(''); setUsername(''); setEmail(''); setPhone(''); setPassword('');
    setRole('BRANCH_MANAGER'); setAreaId(''); setClusterId(''); setBranchId('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (role === 'AREA_MANAGER' && areaId === '') { showToast('Select an Area for this Area Manager.', 'warning'); return; }
    if (['AREA_CLUSTER', 'CLUSTER_OFFICER'].includes(role) && clusterId === '') { showToast('Select a Cluster for this officer.', 'warning'); return; }
    if (role === 'BRANCH_MANAGER' && branchId === '') { showToast('Select a Branch for this manager.', 'warning'); return; }

    setSubmitting(true);
    const ok = await addUser({
      username, fullName, email, password, role, phone,
      assignedAreaId: role === 'AREA_MANAGER' ? Number(areaId) || null : null,
      assignedClusterId: ['AREA_CLUSTER', 'CLUSTER_OFFICER'].includes(role) ? Number(clusterId) || null : null,
      assignedBranchId: role === 'BRANCH_MANAGER' ? Number(branchId) || null : null,
    });
    setSubmitting(false);
    if (ok) { resetForm(); setShowForm(false); }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (newPassword.length < 4) { showToast('New password must be at least 4 characters.', 'warning'); return; }
    setResetting(true);
    await updateUser(resetTarget.id, { password: newPassword });
    setResetting(false);
    setResetTarget(null);
    setNewPassword('');
  };

  const openEdit = (u: any) => {
    setEditTarget(u);
    setEditDraft({ fullName: u.fullName, username: u.username, email: u.email, phone: u.phone || '' });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (!editDraft.fullName.trim() || !editDraft.username.trim() || !editDraft.email.trim()) {
      showToast('Name, username and email are required.', 'warning');
      return;
    }
    setSavingEdit(true);
    await updateUser(editTarget.id, {
      fullName: editDraft.fullName.trim(),
      username: editDraft.username.trim(),
      email: editDraft.email.trim(),
      phone: editDraft.phone.trim(),
    });
    setSavingEdit(false);
    setEditTarget(null);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const ok = await deleteUser(deleteTarget.id);
    setDeleting(false);
    if (ok) setDeleteTarget(null);
  };

  const filteredUsers = roleFilter === 'ALL' ? allUsers : allUsers.filter(u => u.role === roleFilter);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">User Management</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Create accounts and assign scope. Areas/clusters/branches already taken by another supervisor are excluded automatically.
          </p>
        </div>
        <button onClick={() => setShowForm(v => !v)} className="h-9 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer inline-flex items-center gap-1.5 shrink-0">
          <UserPlus className="w-3.5 h-3.5" />
          {showForm ? 'Close Form' : '+ Add User'}
        </button>
      </div>

      {/* Create user form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-900 dark:border-blue-600 shadow-card space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Full Name *</label>
              <input value={fullName} onChange={e => setFullName(e.target.value)} className={inputCls} required />
            </div>
            <div>
              <label className={labelCls}>Username *</label>
              <input value={username} onChange={e => setUsername(e.target.value)} placeholder="e.g. bm.ali" className={inputCls} required />
            </div>
            <div>
              <label className={labelCls}>Email *</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@bank.et" className={inputCls} required />
            </div>
            <div>
              <label className={labelCls}>Phone</label>
              <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="+251 ..." className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Password * (min 6)</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} minLength={6} className={inputCls} required />
            </div>
            <div>
              <label className={labelCls}>Role *</label>
              <select value={role} onChange={e => { setRole(e.target.value as UserRole); setAreaId(''); setClusterId(''); setBranchId(''); }} className={inputCls}>
                {ROLE_OPTIONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>

            {role === 'AREA_MANAGER' && (
              <div>
                <label className={labelCls}>Area to Manage *</label>
                <select value={areaId} onChange={e => setAreaId(e.target.value === '' ? '' : parseInt(e.target.value, 10))} className={inputCls} required>
                  <option value="">— select unmanaged area —</option>
                  {freeAreas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
                {freeAreas.length === 0 && <p className="text-[10px] text-amber-600 mt-1">All areas already have managers.</p>}
              </div>
            )}

            {['AREA_CLUSTER', 'CLUSTER_OFFICER'].includes(role) && (
              <div>
                <label className={labelCls}>Cluster to Supervise *</label>
                <select value={clusterId} onChange={e => { const v = e.target.value === '' ? '' : parseInt(e.target.value, 10); setClusterId(v); const c = clusters.find(x => x.id === v); if (c) setAreaId(c.areaId); }} className={inputCls} required>
                  <option value="">— select unassigned cluster —</option>
                  {freeClusters.map(c => {
                    const a = areas.find(x => x.id === c.areaId);
                    return <option key={c.id} value={c.id}>{c.name} · {a?.name?.replace(' Area', '')}</option>;
                  })}
                </select>
              </div>
            )}

            {role === 'BRANCH_MANAGER' && (
              <div>
                <label className={labelCls}>Branch to Manage *</label>
                <select value={branchId} onChange={e => { const v = e.target.value === '' ? '' : parseInt(e.target.value, 10); setBranchId(v); const b = branches.find(x => x.id === v); if (b) { setAreaId(b.areaId); setClusterId(b.clusterId); } }} className={inputCls} required>
                  <option value="">— select branch without manager —</option>
                  {freeBranches.map(b => (
                    <option key={b.id} value={b.id}>{b.name}{b.code ? ` (${b.code})` : ' (no code)'}</option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1">{freeBranches.length} of {branches.length} branches are unassigned.</p>
              </div>
            )}
          </div>
          <button type="submit" disabled={submitting} className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs transition cursor-pointer">
            {submitting ? 'Creating…' : 'Create Account'}
          </button>
        </form>
      )}

      {/* Filter */}
      <div className="flex flex-wrap gap-1.5">
        {['ALL', ...ROLE_OPTIONS.map(r => r.value)].map(r => (
          <button key={r} onClick={() => setRoleFilter(r)}
            className={`px-2.5 py-1.5 rounded-md font-semibold text-[11px] whitespace-nowrap transition cursor-pointer ${
              roleFilter === r ? 'bg-slate-900 dark:bg-blue-600 text-white' : 'bg-slate-50 dark:bg-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}>
            {r === 'ALL' ? 'All' : ROLE_OPTIONS.find(x => x.value === r)?.label}
          </button>
        ))}
      </div>

      {/* Users table (desktop / tablet) */}
      <div className="hidden sm:block bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-[11px] min-w-[600px]">
          <thead>
            <tr className="bg-slate-50/80 dark:bg-slate-800/60 text-[9px] uppercase tracking-wider font-bold text-slate-400 text-left">
              <th className="py-2 px-2.5">User</th>
              <th className="py-2 px-2.5">Username</th>
              <th className="py-2 px-2.5 hidden sm:table-cell">Role</th>
              <th className="py-2 px-2.5 hidden md:table-cell">Scope</th>
              <th className="py-2 px-2.5 text-right">Active</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredUsers.map(u => {
              const scope =
                u.role === 'AREA_MANAGER' ? areas.find(a => a.id === u.assignedAreaId)?.name :
                ['AREA_CLUSTER', 'CLUSTER_OFFICER'].includes(u.role) ? clusters.find(c => c.id === u.assignedClusterId)?.name :
                u.role === 'BRANCH_MANAGER' ? branches.find(b => b.id === u.assignedBranchId)?.name :
                u.role.includes('ADMIN') ? 'Full system' : 'Whole region';
              const isSelf = u.id === currentUser.id;
              return (
                 <tr key={u.id}>
                   <td className="py-2 px-2.5 min-w-0">
                     <div className="flex items-center gap-2">
                       <span className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-600 dark:text-slate-200 overflow-hidden shrink-0">
                         {u.profilePicture ? <img src={u.profilePicture} alt={u.fullName} className="w-full h-full object-cover" /> : u.fullName.split(' ').map(n => n.charAt(0)).slice(0, 2).join('')}
                       </span>
                       <div className="min-w-0">
                         <span className="block font-bold text-slate-800 dark:text-slate-100 truncate max-w-[140px]">{u.fullName}</span>
                         <span className="block text-[9px] text-slate-400 truncate max-w-[140px]">{u.email}</span>
                       </div>
                     </div>
                   </td>
                  <td className="py-2 px-2.5 font-mono text-[10px] text-slate-500">@{u.username}</td>
                  <td className="py-2 px-2.5 hidden sm:table-cell">
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                      u.role.includes('ADMIN') ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800'
                      : u.role === 'REGIONAL_DIRECTOR' ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800'
                      : ['AREA_MANAGER', 'AREA_CLUSTER', 'CLUSTER_OFFICER'].includes(u.role) ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                      : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                    }`}>
                      {(ROLE_OPTIONS.find(r => r.value === u.role)?.label || u.role).replace(' System', '')}
                    </span>
                  </td>
                  <td className="py-2 px-2.5 hidden md:table-cell text-slate-500">{scope || '—'}</td>
                  <td className="py-2 px-2.5 text-right">
                    {isSelf ? (
                      <span className="inline-flex items-center gap-1 text-[9px] font-bold text-slate-400"><ShieldCheck className="w-3 h-3" />You</span>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openEdit(u)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                          title={`Edit ${u.fullName}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => { setResetTarget({ id: u.id, name: u.fullName }); setNewPassword('1234'); }}
                          className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 transition cursor-pointer"
                          title={`Reset ${u.fullName}'s password`}
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(u)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                          title={`Delete ${u.fullName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        {u.role === 'SUPER_ADMIN' ? (
                          <span className="text-[9px] font-bold text-slate-300">Locked</span>
                        ) : (
                      <button
                        onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                        className={`p-1.5 rounded-md inline-flex items-center gap-1 text-[9px] font-bold border transition cursor-pointer ${
                          u.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                        }`}
                        title={u.isActive ? 'Deactivate account' : 'Reactivate account'}
                      >
                        {u.isActive ? <ShieldCheck className="w-3 h-3" /> : <ShieldOff className="w-3 h-3" />}
                        {u.isActive ? 'On' : 'Off'}
                        </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Users cards (mobile) */}
      <div className="sm:hidden space-y-2">
        {filteredUsers.map(u => {
          const scope =
            u.role === 'AREA_MANAGER' ? areas.find(a => a.id === u.assignedAreaId)?.name :
            ['AREA_CLUSTER', 'CLUSTER_OFFICER'].includes(u.role) ? clusters.find(c => c.id === u.assignedClusterId)?.name :
            u.role === 'BRANCH_MANAGER' ? branches.find(b => b.id === u.assignedBranchId)?.name :
            u.role.includes('ADMIN') ? 'Full system' : 'Whole region';
          const isSelf = u.id === currentUser.id;
          const roleLabel = (ROLE_OPTIONS.find(r => r.value === u.role)?.label || u.role).replace(' System', '');
          return (
            <div key={u.id} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
               <div className="min-w-0 flex items-center gap-2">
                 <span className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-600 dark:text-slate-200 overflow-hidden shrink-0">
                   {u.profilePicture ? <img src={u.profilePicture} alt={u.fullName} className="w-full h-full object-cover" /> : u.fullName.split(' ').map(n => n.charAt(0)).slice(0, 2).join('')}
                 </span>
                 <div className="min-w-0">
                   <div className="font-bold text-slate-800 dark:text-slate-100 truncate">{u.fullName}</div>
                   <div className="text-[11px] text-slate-400 truncate">@{u.username} · {u.email}</div>
                 </div>
               </div>
                <span className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                  u.role.includes('ADMIN') ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800'
                  : u.role === 'REGIONAL_DIRECTOR' ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800'
                  : ['AREA_MANAGER', 'AREA_CLUSTER', 'CLUSTER_OFFICER'].includes(u.role) ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                }`}>{roleLabel}</span>
              </div>
              <div className="text-[11px] text-slate-500">Scope: {scope || '—'}</div>
              {isSelf ? (
                <div className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400"><ShieldCheck className="w-3.5 h-3.5" /> This is you</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  <button onClick={() => openEdit(u)} className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"><Pencil className="w-3.5 h-3.5" /> Edit</button>
                  <button onClick={() => { setResetTarget({ id: u.id, name: u.fullName }); setNewPassword('1234'); }} className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-blue-600 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/40 cursor-pointer"><KeyRound className="w-3.5 h-3.5" /> Reset</button>
                  <button onClick={() => setDeleteTarget(u)} className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
                  {u.role !== 'SUPER_ADMIN' && (
                    <button onClick={() => updateUser(u.id, { isActive: !u.isActive })} className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      u.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800' : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                    }`}>
                      {u.isActive ? <><ShieldCheck className="w-3 h-3" /> Active</> : <><ShieldOff className="w-3 h-3" /> Inactive</>}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <form onSubmit={handleResetPassword} className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-xs p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-600" />
              Reset Password
            </h3>
            <p className="text-xs text-slate-500">{resetTarget.name}</p>
            <input type="text" value={newPassword} onChange={e => setNewPassword(e.target.value)} required minLength={4}
              placeholder="New password" autoFocus
              className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-500 font-mono" />
            <p className="text-[10px] text-slate-400">Share it with the user — they can change it themselves afterwards.</p>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setResetTarget(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer">Cancel</button>
              <button type="submit" disabled={resetting} className="px-4 py-2 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50">
                {resetting ? 'Saving…' : 'Reset'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Edit user modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <form onSubmit={handleSaveEdit} className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-sm p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Pencil className="w-4 h-4 text-blue-600" />
                Edit Account
              </h3>
              <button type="button" onClick={() => setEditTarget(null)} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">Full Name</label>
              <input value={editDraft.fullName} onChange={e => setEditDraft({ ...editDraft, fullName: e.target.value })} required
                className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">Username (used to log in)</label>
              <input value={editDraft.username} onChange={e => setEditDraft({ ...editDraft, username: e.target.value })} required
                className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-500 font-mono" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">Email</label>
              <input type="email" value={editDraft.email} onChange={e => setEditDraft({ ...editDraft, email: e.target.value })} required
                className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">Phone</label>
              <input value={editDraft.phone} onChange={e => setEditDraft({ ...editDraft, phone: e.target.value })}
                className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-500" />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditTarget(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer">Cancel</button>
              <button type="submit" disabled={savingEdit} className="px-4 py-2 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50">
                {savingEdit ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete user confirm */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-xs p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-600" />
              Delete Account?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              <strong className="text-slate-800 dark:text-slate-200">{deleteTarget.fullName}</strong> (@{deleteTarget.username}) will be permanently removed.
              Their area / cluster / branch assignment becomes free for someone new.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setDeleteTarget(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer">Cancel</button>
              <button type="button" onClick={handleDelete} disabled={deleting} className="px-4 py-2 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-50">
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      <p className="flex items-start gap-1.5 text-[10px] text-slate-400">
        <X className="w-3 h-3 mt-0.5 rotate-45" />
        Deactivated accounts cannot sign in. The server enforces every assignment rule even if the form is bypassed.
      </p>
    </div>
  );
};
