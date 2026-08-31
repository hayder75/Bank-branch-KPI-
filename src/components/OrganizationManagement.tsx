import React, { useState, useMemo } from 'react';
import { Plus, Pencil, Trash2, Building2, Layers, MapPin, X, Search, ShieldOff, ShieldCheck, UserCog, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Area, Cluster, Branch } from '../types';

const inputCls = "w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition";
const labelCls = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1";
const primaryBtn = "h-9 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer inline-flex items-center gap-1.5";
const ghostBtn = "h-9 px-3 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer";

export const OrganizationManagement: React.FC = () => {
  const { areas, clusters, branches, allUsers, addArea, updateArea, deleteArea, addCluster, updateCluster, deleteCluster, addBranch, updateBranch, deleteBranch } = useApp();
  const [tab, setTab] = useState<'AREAS' | 'CLUSTERS' | 'BRANCHES'>('AREAS');
  const [q, setQ] = useState('');

  const areaManagers = useMemo(() => allUsers.filter(u => u.role === 'AREA_MANAGER'), [allUsers]);
  const clusterOfficers = useMemo(() => allUsers.filter(u => u.role === 'AREA_CLUSTER' || u.role === 'CLUSTER_OFFICER'), [allUsers]);

  const [areaDraft, setAreaDraft] = useState<Partial<Area> | null>(null);
  const [clusterDraft, setClusterDraft] = useState<Partial<Cluster> | null>(null);
  const [branchDraft, setBranchDraft] = useState<Partial<Branch> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: string; id: number; name: string } | null>(null);

  const areaName = (id?: number) => areas.find(a => a.id === id)?.name || '—';
  const clusterName = (id?: number) => clusters.find(c => c.id === id)?.name || '—';

  let filtered: any[] = [];
  if (tab === 'AREAS') filtered = areas.filter(a => !q || a.name.toLowerCase().includes(q.toLowerCase()) || (a.code || '').toLowerCase().includes(q.toLowerCase()));
  if (tab === 'CLUSTERS') filtered = clusters.filter(c => !q || c.name.toLowerCase().includes(q.toLowerCase()) || (c.code || '').toLowerCase().includes(q.toLowerCase()));
  if (tab === 'BRANCHES') filtered = branches.filter(b => !q || b.name.toLowerCase().includes(q.toLowerCase()) || (b.code || '').toLowerCase().includes(q.toLowerCase()) || (b.managerName || '').toLowerCase().includes(q.toLowerCase()));

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'area') await deleteArea(deleteTarget.id);
    if (deleteTarget.kind === 'cluster') await deleteCluster(deleteTarget.id);
    if (deleteTarget.kind === 'branch') await deleteBranch(deleteTarget.id);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Organization Hierarchy</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{areas.length} Areas · {clusters.length} Clusters · {branches.length} Branches</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search…" className="w-44 h-9 pl-9 pr-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500" />
          </div>
          <button onClick={() => { if (tab === 'AREAS') setAreaDraft({}); if (tab === 'CLUSTERS') setClusterDraft({}); if (tab === 'BRANCHES') setBranchDraft({}); }} className={primaryBtn}>
            <Plus className="w-3.5 h-3.5" /> Add {tab === 'AREAS' ? 'Area' : tab === 'CLUSTERS' ? 'Cluster' : 'Branch'}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-1.5 shadow-card flex gap-1 w-fit">
        {(['AREAS', 'CLUSTERS', 'BRANCHES'] as const).map(t => (
          <button key={t} onClick={() => { setTab(t); setQ(''); }} className={`px-3.5 h-9 rounded-lg text-xs font-semibold transition cursor-pointer ${tab === t ? 'bg-slate-900 dark:bg-blue-600 text-white' : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
            {t === 'AREAS' ? 'Areas' : t === 'CLUSTERS' ? 'Clusters' : 'Branches'}
          </button>
        ))}
      </div>

      {/* AREAS */}
      {tab === 'AREAS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.map(a => (
            <div key={a.id} className={`p-4 rounded-xl border shadow-card ${a.isActive === false ? 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50' : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'}`}>
              <div className="flex justify-between items-start gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white text-sm truncate">{a.name}</div>
                  <div className="text-[11px] text-slate-400">Code: {a.code || '—'} · {a.branchCount} branches</div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => setAreaDraft(a)} className={ghostBtn + ' p-1.5'} title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                  <button onClick={() => setDeleteTarget({ kind: 'area', id: a.id, name: a.name })} className={ghostBtn + ' p-1.5 hover:text-rose-600'} title="Deactivate"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">Manager: {areaManagers.find(u => u.id === a.managerUserId)?.fullName || 'Unassigned'}</div>
              {a.description && <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{a.description}</p>}
            </div>
          ))}
        </div>
      )}

      {/* CLUSTERS */}
      {tab === 'CLUSTERS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.map(c => (
            <div key={c.id} className={`p-4 rounded-xl border shadow-card ${c.isActive === false ? 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50' : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'}`}>
              <div className="flex justify-between items-start gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white text-sm truncate">{c.name}</div>
                  <div className="text-[11px] text-slate-400">Code: {c.code || '—'} · {areaName(c.areaId)} · {c.branchCount} branches</div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => setClusterDraft(c)} className={ghostBtn + ' p-1.5'} title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                  <button onClick={() => setDeleteTarget({ kind: 'cluster', id: c.id, name: c.name })} className={ghostBtn + ' p-1.5 hover:text-rose-600'} title="Deactivate"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">Officer: {clusterOfficers.find(u => u.id === c.officerUserId)?.fullName || 'Unassigned'}</div>
            </div>
          ))}
        </div>
      )}

      {/* BRANCHES */}
      {tab === 'BRANCHES' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[640px]">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/60 text-[10px] uppercase tracking-wider font-bold text-slate-400">
                <th className="p-3">Branch</th><th className="p-3">Code</th><th className="p-3">Area / Cluster</th><th className="p-3">Manager</th><th className="p-3 text-right">Status</th><th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map(b => (
                <tr key={b.id} className={!b.isActive ? 'opacity-60' : ''}>
                  <td className="p-3 font-semibold text-slate-900 dark:text-white">{b.name}<div className="text-[10px] text-slate-400 font-normal">{b.tier} · {b.city || '—'}</div></td>
                  <td className="p-3 font-mono text-slate-500">{b.code || '—'}</td>
                  <td className="p-3 text-slate-500 dark:text-slate-300">{areaName(b.areaId)} / {clusterName(b.clusterId)}</td>
                  <td className="p-3 text-slate-500 dark:text-slate-300">{b.managerName || <span className="text-slate-400">Unassigned</span>}</td>
                  <td className="p-3 text-right">{b.isActive ? <span className="inline-flex items-center gap-1 text-emerald-600 text-[11px] font-semibold"><ShieldCheck className="w-3 h-3" />Active</span> : <span className="inline-flex items-center gap-1 text-slate-400 text-[11px] font-semibold"><ShieldOff className="w-3 h-3" />Inactive</span>}</td>
                  <td className="p-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button onClick={() => setBranchDraft(b)} className={ghostBtn + ' p-1.5'} title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                      <button onClick={() => setDeleteTarget({ kind: 'branch', id: b.id, name: b.name })} className={ghostBtn + ' p-1.5 hover:text-rose-600'} title="Deactivate"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* AREA MODAL */}
      {areaDraft && (
        <Modal title={areaDraft.id ? 'Edit Area' : 'Add Area'} onClose={() => setAreaDraft(null)}>
          <div className="space-y-3">
            <div><label className={labelCls}>Name *</label><input className={inputCls} value={areaDraft.name || ''} onChange={e => setAreaDraft({ ...areaDraft, name: e.target.value })} /></div>
            <div><label className={labelCls}>Code</label><input className={inputCls} value={areaDraft.code || ''} onChange={e => setAreaDraft({ ...areaDraft, code: e.target.value })} /></div>
            <div><label className={labelCls}>Manager</label><select className={inputCls} value={areaDraft.managerUserId || ''} onChange={e => setAreaDraft({ ...areaDraft, managerUserId: e.target.value ? parseInt(e.target.value, 10) : undefined })}>
              <option value="">Unassigned</option>{areaManagers.map(u => <option key={u.id} value={u.id}>{u.fullName}</option>)}</select></div>
            <div><label className={labelCls}>Description</label><input className={inputCls} value={areaDraft.description || ''} onChange={e => setAreaDraft({ ...areaDraft, description: e.target.value })} /></div>
            {areaDraft.id && <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"><input type="checkbox" checked={areaDraft.isActive !== false} onChange={e => setAreaDraft({ ...areaDraft, isActive: e.target.checked })} /> Active</label>}
            <ModalActions onClose={() => setAreaDraft(null)} onSave={async () => { if (areaDraft.id) await updateArea(areaDraft.id, areaDraft); else if (areaDraft.name) await addArea({ name: areaDraft.name, code: areaDraft.code, description: areaDraft.description, managerUserId: areaDraft.managerUserId }); setAreaDraft(null); }} />
          </div>
        </Modal>
      )}

      {/* CLUSTER MODAL */}
      {clusterDraft && (
        <Modal title={clusterDraft.id ? 'Edit Cluster' : 'Add Cluster'} onClose={() => setClusterDraft(null)}>
          <div className="space-y-3">
            <div><label className={labelCls}>Area *</label><select className={inputCls} value={clusterDraft.areaId || ''} onChange={e => setClusterDraft({ ...clusterDraft, areaId: e.target.value ? parseInt(e.target.value, 10) : undefined })}>
              <option value="">Select area</option>{areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
            <div><label className={labelCls}>Name *</label><input className={inputCls} value={clusterDraft.name || ''} onChange={e => setClusterDraft({ ...clusterDraft, name: e.target.value })} /></div>
            <div><label className={labelCls}>Code</label><input className={inputCls} value={clusterDraft.code || ''} onChange={e => setClusterDraft({ ...clusterDraft, code: e.target.value })} /></div>
            <div><label className={labelCls}>Officer</label><select className={inputCls} value={clusterDraft.officerUserId || ''} onChange={e => setClusterDraft({ ...clusterDraft, officerUserId: e.target.value ? parseInt(e.target.value, 10) : undefined })}>
              <option value="">Unassigned</option>{clusterOfficers.map(u => <option key={u.id} value={u.id}>{u.fullName}</option>)}</select></div>
            {clusterDraft.id && <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"><input type="checkbox" checked={clusterDraft.isActive !== false} onChange={e => setClusterDraft({ ...clusterDraft, isActive: e.target.checked })} /> Active</label>}
            <ModalActions onClose={() => setClusterDraft(null)} onSave={async () => { if (clusterDraft.id) await updateCluster(clusterDraft.id, clusterDraft); else if (clusterDraft.name && clusterDraft.areaId) await addCluster({ name: clusterDraft.name, areaId: clusterDraft.areaId, code: clusterDraft.code, officerUserId: clusterDraft.officerUserId }); setClusterDraft(null); }} />
          </div>
        </Modal>
      )}

      {/* BRANCH MODAL */}
      {branchDraft && (
        <Modal title={branchDraft.id ? 'Edit Branch' : 'Add Branch'} onClose={() => setBranchDraft(null)}>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Name *</label><input className={inputCls} value={branchDraft.name || ''} onChange={e => setBranchDraft({ ...branchDraft, name: e.target.value })} /></div>
              <div><label className={labelCls}>Code</label><input className={inputCls} value={branchDraft.code || ''} onChange={e => setBranchDraft({ ...branchDraft, code: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Area *</label><select className={inputCls} value={branchDraft.areaId || ''} onChange={e => setBranchDraft({ ...branchDraft, areaId: e.target.value ? parseInt(e.target.value, 10) : undefined })}>
                <option value="">Select area</option>{areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
              <div><label className={labelCls}>Cluster *</label><select className={inputCls} value={branchDraft.clusterId || ''} onChange={e => setBranchDraft({ ...branchDraft, clusterId: e.target.value ? parseInt(e.target.value, 10) : undefined })}>
                <option value="">Select cluster</option>{clusters.filter(c => !branchDraft.areaId || c.areaId === branchDraft.areaId).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Tier</label><select className={inputCls} value={branchDraft.tier || 'Grade 3'} onChange={e => setBranchDraft({ ...branchDraft, tier: e.target.value as Branch['tier'] })}>
                {['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Special'].map(t => <option key={t} value={t}>{t}</option>)}</select></div>
              <div><label className={labelCls}>City</label><input className={inputCls} value={branchDraft.city || ''} onChange={e => setBranchDraft({ ...branchDraft, city: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Manager Name</label><input className={inputCls} value={branchDraft.managerName || ''} onChange={e => setBranchDraft({ ...branchDraft, managerName: e.target.value })} /></div>
              <div><label className={labelCls}>Manager Phone</label><input className={inputCls} value={branchDraft.managerPhone || ''} onChange={e => setBranchDraft({ ...branchDraft, managerPhone: e.target.value })} /></div>
            </div>
            {branchDraft.id && <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"><input type="checkbox" checked={branchDraft.isActive !== false} onChange={e => setBranchDraft({ ...branchDraft, isActive: e.target.checked })} /> Active</label>}
            <ModalActions onClose={() => setBranchDraft(null)} onSave={async () => {
              const ok = branchDraft.name && branchDraft.areaId && branchDraft.clusterId;
              if (!ok) return;
              if (branchDraft.id) await updateBranch(branchDraft as Branch);
              else await addBranch({ name: branchDraft.name!, code: branchDraft.code, areaId: branchDraft.areaId!, clusterId: branchDraft.clusterId!, tier: (branchDraft.tier || 'Grade 3') as Branch['tier'], city: branchDraft.city || '', managerName: branchDraft.managerName || '', managerPhone: branchDraft.managerPhone || '' });
              setBranchDraft(null);
            }} />
          </div>
        </Modal>
      )}

      {/* DELETE CONFIRM */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-xs p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2"><Trash2 className="w-4 h-4 text-rose-600" /> Deactivate {deleteTarget.kind}?</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">This will deactivate <strong className="text-slate-800 dark:text-slate-200">{deleteTarget.name}</strong>. Existing promises and actuals are preserved.</p>
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setDeleteTarget(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer">Cancel</button>
              <button onClick={confirmDelete} className="px-4 py-2 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer">Deactivate</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
    <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3 max-h-[90vh] overflow-y-auto">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
        <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-5 h-5" /></button>
      </div>
      {children}
    </div>
  </div>
);

const ModalActions: React.FC<{ onClose: () => void; onSave: () => void }> = ({ onClose, onSave }) => (
  <div className="flex justify-end gap-2 pt-1">
    <button onClick={onClose} className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer">Cancel</button>
    <button onClick={onSave} className={primaryBtn}><CheckCircle2 className="w-3.5 h-3.5" /> Save</button>
  </div>
);
