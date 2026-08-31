import React, { useState, useRef, useEffect, useMemo } from 'react';
import { MapPin, Camera, Save, Trash2, Building2, Users, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Area, Cluster } from '../types';

const inputCls = "w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition";
const labelCls = "text-[10px] font-semibold text-slate-500 dark:text-slate-400 block mb-1 uppercase tracking-wide";

const PhotoEditor: React.FC<{
  photo: string | undefined;
  onUpload: (file: File) => Promise<void>;
  onDelete: () => Promise<void>;
  size?: number;
}> = ({ photo, onUpload, onDelete, size = 16 }) => {
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  const handle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { alert('Please choose an image file.'); return; }
    setBusy(true);
    try { await onUpload(file); } catch {} finally { setBusy(false); if (ref.current) ref.current.value = ''; }
  };

  const remove = async () => {
    setDel(true);
    try { await onDelete(); } catch {} finally { setDel(false); }
  };

  const dim = { width: size * 4, height: size * 4 };

  return (
    <div className="flex items-center gap-3">
      <div className="relative shrink-0">
        {photo ? (
          <img src={photo} alt="" style={dim} className="rounded-full object-cover border-2 border-slate-200 dark:border-slate-700" />
        ) : (
          <div style={dim} className="rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center text-lg font-bold">?</div>
        )}
        <button
          type="button"
          onClick={() => ref.current?.click()}
          className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow transition cursor-pointer"
          title="Upload photo"
        >
          {busy ? <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
        </button>
        <input ref={ref} type="file" accept="image/*" className="hidden" onChange={handle} />
      </div>
      {photo && (
        <button
          type="button"
          onClick={remove}
          disabled={del}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 text-xs font-bold transition cursor-pointer"
        >
          {del ? 'Removing…' : <><Trash2 className="w-3.5 h-3.5" /> Remove</>}
        </button>
      )}
    </div>
  );
};

const AreaEditor: React.FC<{ area: Area; managerOptions: { id: number; name: string }[] }> = ({ area, managerOptions }) => {
  const { updateArea, uploadAreaPhoto, deleteAreaPhoto } = useApp();
  const [name, setName] = useState(area.name);
  const [code, setCode] = useState(area.code || '');
  const [description, setDescription] = useState((area as any).description || '');
  const [managerUserId, setManagerUserId] = useState<number | ''>(area.managerUserId || '');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const save = async () => {
    setSaving(true);
    await updateArea(area.id, {
      name: name.trim(),
      code: code.trim() || undefined,
      description,
      managerUserId: managerUserId === '' ? undefined : Number(managerUserId),
    });
    setSaving(false);
    setDirty(false);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-5 space-y-4">
      <PhotoEditor
        photo={area.managerPhoto}
        onUpload={(f) => uploadAreaPhoto(area.id, f)}
        onDelete={() => deleteAreaPhoto(area.id)}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Area Name</label>
          <input className={inputCls} value={name} onChange={e => { setName(e.target.value); setDirty(true); }} />
        </div>
        <div>
          <label className={labelCls}>Code</label>
          <input className={inputCls} value={code} onChange={e => { setCode(e.target.value); setDirty(true); }} placeholder="e.g. AREA-01" />
        </div>
      </div>
      <div>
        <label className={labelCls}>Description</label>
        <textarea className={`${inputCls} h-auto py-2`} rows={2} value={description} onChange={e => { setDescription(e.target.value); setDirty(true); }} placeholder="Optional description" />
      </div>
      <div>
        <label className={labelCls}>Area Manager</label>
        <select className={inputCls} value={managerUserId} onChange={e => { setManagerUserId(e.target.value === '' ? '' : Number(e.target.value)); setDirty(true); }}>
          <option value="">— Unassigned —</option>
          {managerOptions.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={save}
          disabled={!dirty || saving}
          className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer"
        >
          {saving ? 'Saving…' : <><Save className="w-3.5 h-3.5" /> Save Area</>}
        </button>
      </div>
    </div>
  );
};

const ClusterEditor: React.FC<{ cluster: Cluster; officerOptions: { id: number; name: string }[] }> = ({ cluster, officerOptions }) => {
  const { updateCluster, uploadClusterPhoto, deleteClusterPhoto } = useApp();
  const [name, setName] = useState(cluster.name);
  const [code, setCode] = useState(cluster.code || '');
  const [officerUserId, setOfficerUserId] = useState<number | ''>(cluster.officerUserId || '');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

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

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 space-y-3">
      <PhotoEditor
        photo={cluster.officerPhoto}
        onUpload={(f) => uploadClusterPhoto(cluster.id, f)}
        onDelete={() => deleteClusterPhoto(cluster.id)}
        size={14}
      />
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

export const AreaManagerView: React.FC = () => {
  const { currentUser, areas, clusters, allUsers } = useApp();
  const isAdmin = currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';

  const managerOptions = useMemo(
    () => allUsers.filter(u => u.role === 'AREA_MANAGER').map(u => ({ id: u.id, name: u.fullName })),
    [allUsers]
  );
  const officerOptions = useMemo(
    () => allUsers.filter(u => u.role === 'AREA_CLUSTER' || u.role === 'CLUSTER_OFFICER').map(u => ({ id: u.id, name: u.fullName })),
    [allUsers]
  );

  const myAreaId = currentUser.assignedAreaId;
  const [selectedAreaId, setSelectedAreaId] = useState<number | null>(isAdmin ? (areas[0]?.id ?? null) : (myAreaId ?? null));

  useEffect(() => {
    if (!isAdmin && myAreaId) setSelectedAreaId(myAreaId);
    else if (isAdmin && areas.length && !selectedAreaId) setSelectedAreaId(areas[0].id);
  }, [isAdmin, myAreaId, areas, selectedAreaId]);

  const area = areas.find(a => a.id === selectedAreaId) || null;
  const areaClusters = clusters.filter(c => c.areaId === selectedAreaId);

  return (
    <div className="max-w-5xl mx-auto pb-12">
      <div className="flex items-center gap-2.5 mb-5">
        <span className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center shrink-0 text-white">
          <MapPin className="w-[18px] h-[18px]" />
        </span>
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">Area Profile</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isAdmin
              ? 'Edit any area and its clusters, including photos.'
              : 'Manage your assigned area and its clusters — name, code, officer and photo.'}
          </p>
        </div>
      </div>

      {isAdmin && (
        <div className="mb-4 max-w-xs">
          <label className={labelCls}>Select Area</label>
          <select className={inputCls} value={selectedAreaId ?? ''} onChange={e => setSelectedAreaId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">— Choose —</option>
            {areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
      )}

      {!area ? (
        <div className="text-center text-sm text-slate-400 py-16 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800">
          No area assigned.
        </div>
      ) : (
        <>
          <AreaEditor area={area} managerOptions={managerOptions} />

          <div className="flex items-center gap-2 mt-8 mb-3">
            <Building2 className="w-4 h-4 text-slate-400" />
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wide">Clusters in {area.name}</h3>
            <span className="text-[11px] text-slate-400">({areaClusters.length})</span>
          </div>

          {areaClusters.length === 0 ? (
            <div className="text-center text-sm text-slate-400 py-10 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800">
              No clusters in this area.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {areaClusters.map(c => <ClusterEditor key={c.id} cluster={c} officerOptions={officerOptions} />)}
            </div>
          )}
        </>
      )}
    </div>
  );
};
