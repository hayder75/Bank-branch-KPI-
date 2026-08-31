import React, { useState, useRef } from 'react';
import { UserCog, Camera, Save, Phone, Building2, Search, Lock, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Branch } from '../types';

const inputCls = "w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition";
const labelCls = "text-[10px] font-semibold text-slate-500 dark:text-slate-400 block mb-1 uppercase tracking-wide";

export const BranchCard: React.FC<{ branch: Branch }> = ({ branch }) => {
  const { updateBranch, uploadBranchPhoto, deleteBranchPhoto } = useApp();
  const [name, setName] = useState(branch.managerName || '');
  const [phone, setPhone] = useState(branch.managerPhone || '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const save = async () => {
    setSaving(true);
    await updateBranch({ ...branch, managerName: name, managerPhone: phone });
    setSaving(false);
    setDirty(false);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { alert('Please choose an image file.'); return; }
    setUploading(true);
    try { await uploadBranchPhoto(branch.id, file); } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try { await deleteBranchPhoto(branch.id); } finally { setDeleting(false); }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="relative shrink-0">
          {branch.managerPhoto ? (
            <img src={branch.managerPhoto} alt={name} className="w-16 h-16 rounded-full object-cover border-2 border-slate-200 dark:border-slate-700" />
          ) : (
            <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center text-lg font-bold">
              {(name || branch.name).split(' ').map(n => n.charAt(0)).slice(0, 2).join('').toUpperCase() || '?'}
            </div>
          )}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow transition cursor-pointer"
            title="Upload manager photo"
          >
            {uploading ? <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
          {branch.managerPhoto && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="absolute -top-1 -left-1 w-6 h-6 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow transition cursor-pointer"
              title="Remove photo"
            >
              {deleting ? <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-slate-900 dark:text-white font-bold text-sm truncate">
            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            {branch.name}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Code: {branch.code || '—'}{!branch.isActive && <span className="ml-2 text-amber-500 font-semibold">Inactive</span>}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Manager Name</label>
          <input className={inputCls} value={name} onChange={e => { setName(e.target.value); setDirty(true); }} placeholder="Branch manager name" />
        </div>
        <div>
          <label className={labelCls}>Manager Phone</label>
          <div className="relative">
            <Phone className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={`${inputCls} pl-8`} value={phone} onChange={e => { setPhone(e.target.value); setDirty(true); }} placeholder="+251 ..." />
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={save}
          disabled={!dirty || saving}
          className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer"
        >
          {saving ? 'Saving…' : <><Save className="w-3.5 h-3.5" /> Save</>}
        </button>
      </div>
    </div>
  );
};

export const BranchManagerProfilesView: React.FC = () => {
  const { currentUser, branches, clusters, areas } = useApp();
  const [q, setQ] = useState('');

  let list = branches;
  if (currentUser.role === 'BRANCH_MANAGER') {
    list = branches.filter(b => b.id === currentUser.assignedBranchId);
  } else if (currentUser.role === 'CLUSTER_OFFICER' || currentUser.role === 'AREA_CLUSTER') {
    list = branches.filter(b => b.clusterId === currentUser.assignedClusterId);
  }
  if (q.trim()) {
    const t = q.toLowerCase();
    list = list.filter(b => b.name.toLowerCase().includes(t) || (b.managerName || '').toLowerCase().includes(t) || (b.code || '').toLowerCase().includes(t));
  }

  const clusterName = (id?: number) => clusters.find(c => c.id === id)?.name || '';
  const areaName = (id?: number) => areas.find(a => a.id === id)?.name || '';

  return (
    <div className="max-w-5xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-blue-600 flex items-center justify-center shrink-0 text-white">
            <UserCog className="w-[18px] h-[18px]" />
          </span>
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">Branch Manager Profiles</h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {currentUser.role === 'BRANCH_MANAGER'
                ? 'Edit your own branch manager details and photo.'
                : currentUser.role === 'CLUSTER_OFFICER' || currentUser.role === 'AREA_CLUSTER'
                ? `Branches in your cluster (${clusterName(currentUser.assignedClusterId)}). You can edit names, phones and upload photos — but not passwords.`
                : 'All branch manager profiles across the region.'}
            </p>
          </div>
        </div>
        <div className="relative sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search branch / manager…" className="w-full h-9 pl-9 pr-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500" />
        </div>
      </div>

      {list.length === 0 ? (
        <div className="text-center text-sm text-slate-400 py-16 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800">
          No branches found.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {list.map(b => <BranchCard key={b.id} branch={b} />)}
        </div>
      )}

      <p className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-4">
        <Lock className="w-3 h-3" />
        Cluster officers can update manager name, phone and photo, but password changes must be done by the manager themselves or an admin.
      </p>
    </div>
  );
};
