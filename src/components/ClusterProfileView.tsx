import React, { useState, useRef } from 'react';
import { Building2, Camera, Save, Trash2, Users, Pencil, ChevronDown, Phone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Cluster, Branch } from '../types';
import { BranchCard } from './BranchManagerProfilesView';

const inputCls = "w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition";
const labelCls = "text-[10px] font-semibold text-slate-500 dark:text-slate-400 block mb-1 uppercase tracking-wide";

const ClusterEditor: React.FC<{ cluster: Cluster; officerOptions: { id: number; name: string }[] }> = ({ cluster, officerOptions }) => {
  const { updateCluster, uploadClusterPhoto, deleteClusterPhoto } = useApp();
  const [name, setName] = useState(cluster.name);
  const [code, setCode] = useState(cluster.code || '');
  const [officerUserId, setOfficerUserId] = useState<number | ''>(cluster.officerUserId || '');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { alert('Please choose an image file.'); return; }
    setBusy(true);
    try { await uploadClusterPhoto(cluster.id, file); } catch {} finally { setBusy(false); if (ref.current) ref.current.value = ''; }
  };

  const remove = async () => { setDel(true); try { await deleteClusterPhoto(cluster.id); } catch {} finally { setDel(false); } };

  const save = async () => {
    setSaving(true);
    await updateCluster(cluster.id, {
      name: name.trim(),
      code: code.trim() || undefined,
      officerUserId: officerUserId === '' ? undefined : Number(officerUserId),
    });
    setSaving(false);
    setDirty(false);
  };

  const initials = (name || '?').split(' ').map(n => n.charAt(0)).slice(0, 2).join('').toUpperCase();

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-5 space-y-4">
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          {cluster.officerPhoto ? (
            <img src={cluster.officerPhoto} alt="" style={{ width: 64, height: 64 }} className="rounded-full object-cover border-2 border-slate-200 dark:border-slate-700" />
          ) : (
            <div style={{ width: 64, height: 64 }} className="rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center text-lg font-bold">{initials}</div>
          )}
          <button
            type="button"
            onClick={() => ref.current?.click()}
            className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow transition cursor-pointer"
            title="Upload photo"
          >
            {busy ? <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
          </button>
          <input ref={ref} type="file" accept="image/*" className="hidden" onChange={handleFile} />
        </div>
        {cluster.officerPhoto && (
          <button
            type="button"
            onClick={remove}
            disabled={del}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 text-xs font-bold transition cursor-pointer"
          >
            {del ? 'Removing…' : <><Trash2 className="w-3.5 h-3.5" /> Remove</>}
          </button>
        )}
        <div className="min-w-0">
          <div className="font-bold text-slate-900 dark:text-white text-sm truncate">{cluster.name}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Code: {cluster.code || '—'}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Cluster Name</label>
          <input className={inputCls} value={name} onChange={e => { setName(e.target.value); setDirty(true); }} />
        </div>
        <div>
          <label className={labelCls}>Code</label>
          <input className={inputCls} value={code} onChange={e => { setCode(e.target.value); setDirty(true); }} placeholder="e.g. CL-01" />
        </div>
      </div>
      <div>
        <label className={labelCls}>Cluster Officer</label>
        <select className={inputCls} value={officerUserId} onChange={e => { setOfficerUserId(e.target.value === '' ? '' : Number(e.target.value)); setDirty(true); }}>
          <option value="">— Unassigned —</option>
          {officerOptions.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={save}
          disabled={!dirty || saving}
          className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer"
        >
          {saving ? 'Saving…' : <><Save className="w-3.5 h-3.5" /> Save Cluster</>}
        </button>
      </div>
    </div>
  );
};

const BranchManagerRow: React.FC<{ branch: Branch; expanded: boolean; onToggle: () => void }> = ({ branch, expanded, onToggle }) => {
  const name = branch.managerName || '';
  const initials = (name || branch.name).split(' ').map(n => n.charAt(0)).slice(0, 2).join('').toUpperCase() || '?';
  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card overflow-hidden">
      <div className="flex items-center gap-3 p-3">
        {branch.managerPhoto ? (
          <img src={branch.managerPhoto} alt={name} className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0" />
        ) : (
          <div className="w-11 h-11 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center text-sm font-bold shrink-0">{initials}</div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white text-sm truncate">
            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            {branch.name}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
            {name ? name : <span className="italic">No manager assigned</span>}
            {branch.managerPhone && <span className="inline-flex items-center gap-1 ml-2"><Phone className="w-3 h-3" />{branch.managerPhone}</span>}
          </div>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 ${
            expanded
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              : 'bg-blue-600 hover:bg-blue-700 text-white'
          }`}
        >
          {expanded ? <><ChevronDown className="w-3.5 h-3.5" /> Close</> : <><Pencil className="w-3.5 h-3.5" /> Edit</>}
        </button>
      </div>
      {expanded && (
        <div className="px-3 pb-3">
          <BranchCard branch={branch} />
        </div>
      )}
    </div>
  );
};

export const ClusterProfileView: React.FC = () => {
  const { currentUser, clusters, branches, allUsers } = useApp();
  const isAdmin = currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const officerOptions = allUsers
    .filter(u => u.role === 'AREA_CLUSTER' || u.role === 'CLUSTER_OFFICER')
    .map(u => ({ id: u.id, name: u.fullName }));

  const myClusterId = currentUser.assignedClusterId;
  let cluster: Cluster | undefined;
  if (isAdmin) cluster = clusters[0];
  else cluster = clusters.find(c => c.id === myClusterId);

  const clusterBranches = cluster ? branches.filter(b => b.clusterId === cluster!.id) : [];

  return (
    <div className="max-w-5xl mx-auto pb-12">
      <div className="flex items-center gap-2.5 mb-5">
        <span className="w-9 h-9 rounded-lg bg-cyan-600 flex items-center justify-center shrink-0 text-white">
          <Building2 className="w-[18px] h-[18px]" />
        </span>
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">Cluster Profile</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isAdmin ? 'Edit cluster details and photo.' : 'Manage your assigned cluster — name, code, officer, photo, and the branch managers below it.'}
          </p>
        </div>
      </div>

      {!cluster ? (
        <div className="text-center text-sm text-slate-400 py-16 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800">
          No cluster assigned.
        </div>
      ) : (
        <>
          <ClusterEditor cluster={cluster} officerOptions={officerOptions} />

          <div className="flex items-center gap-2 mt-8 mb-3">
            <Users className="w-4 h-4 text-slate-400" />
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wide">Branches &amp; Managers</h3>
            <span className="text-[11px] text-slate-400">({clusterBranches.length})</span>
          </div>

          {clusterBranches.length === 0 ? (
            <div className="text-center text-sm text-slate-400 py-10 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800">
              No branches in this cluster.
            </div>
          ) : (
            <div className="space-y-3">
              {clusterBranches.map(b => (
                <BranchManagerRow
                  key={b.id}
                  branch={b}
                  expanded={expandedId === b.id}
                  onToggle={() => setExpandedId(prev => (prev === b.id ? null : b.id))}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
