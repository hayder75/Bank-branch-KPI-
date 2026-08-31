import React, { useState, useRef } from 'react';
import { User, Mail, Phone, Camera, Save, Lock, CheckCircle2, ShieldCheck, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ChangePasswordModal } from './ChangePasswordModal';

const inputCls = "w-full h-10 px-3 bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition";
const labelCls = "text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1.5";

export const MyProfileView: React.FC = () => {
  const { currentUser, updateProfile, uploadAvatar, deleteAvatar } = useApp();
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [email, setEmail] = useState(currentUser.email);
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const initials = currentUser.fullName.split(' ').map(n => n.charAt(0)).slice(0, 2).join('').toUpperCase();
  const isBM = currentUser.role === 'BRANCH_MANAGER';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) return;
    setSaving(true);
    await updateProfile({ fullName: fullName.trim(), email: email.trim(), phone: phone.trim() });
    setSaving(false);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { alert('Please choose an image file.'); return; }
    setUploading(true);
    try { await uploadAvatar(file); } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  return (
    <div className="max-w-3xl mx-auto pb-12">
      <div className="flex items-center gap-2.5 mb-5">
        <span className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-blue-600 flex items-center justify-center shrink-0 text-white">
          <User className="w-[18px] h-[18px]" />
        </span>
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">My Profile</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">Manage your personal details and photo.</p>
        </div>
      </div>

      <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-5 sm:p-6 space-y-6">
        {/* Avatar */}
        <div className="flex items-center gap-4">
          <div className="relative">
            {currentUser.profilePicture ? (
              <img src={currentUser.profilePicture} alt={currentUser.fullName} className="w-20 h-20 rounded-full object-cover border-2 border-slate-200 dark:border-slate-700" />
            ) : (
              <div className="w-20 h-20 rounded-full bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center text-xl font-bold">
                {initials}
              </div>
            )}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-lg transition cursor-pointer"
              title="Upload photo"
            >
              {uploading ? <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Camera className="w-4 h-4" />}
            </button>
            {currentUser.profilePicture && (
              <button
                type="button"
                onClick={deleteAvatar}
                className="absolute -top-1 -left-1 w-7 h-7 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-lg transition cursor-pointer"
                title="Remove photo"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div>
            <button type="button" onClick={() => fileRef.current?.click()} className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">
              {currentUser.profilePicture ? 'Change photo' : 'Upload photo'}
            </button>
            <p className="text-[10px] text-slate-400 mt-1">JPG / PNG / WEBP, max 3 MB.</p>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Full Name</label>
            <input className={inputCls} value={fullName} onChange={e => setFullName(e.target.value)} required />
          </div>
          <div>
            <label className={labelCls}>Email</label>
            <input type="email" className={inputCls} value={email} onChange={e => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className={labelCls}>Phone</label>
            <input className={inputCls} value={phone} onChange={e => setPhone(e.target.value)} placeholder="+251 ..." />
          </div>
          <div>
            <label className={labelCls}>Username</label>
            <div className="relative">
              <input className={`${inputCls} pr-9 font-mono`} value={currentUser.username} readOnly disabled />
              <Lock className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            </div>
            <p className="text-[10px] text-slate-400 mt-1">
              {isBM ? 'Locked — your username is your branch code and cannot be changed here.' : 'Locked for security. Ask an admin to change it.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-dashed border-slate-200 dark:border-slate-700">
          <button type="button" onClick={() => setPwOpen(true)} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer">
            <Lock className="w-3.5 h-3.5" /> Change Password
          </button>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer">
            {saving ? 'Saving…' : <><Save className="w-3.5 h-3.5" /> Save Changes</>}
          </button>
        </div>
      </form>

      <div className="mt-4 flex items-center gap-2 text-[11px] text-slate-400">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
        Signed in as <span className="font-semibold text-slate-500 dark:text-slate-300">{currentUser.fullName}</span> ({currentUser.role.replace('_', ' ')})
        {currentUser.isActive && <span className="inline-flex items-center gap-1 text-emerald-600"><CheckCircle2 className="w-3 h-3" /> Active</span>}
      </div>

      {pwOpen && <ChangePasswordModal onClose={() => setPwOpen(false)} />}
    </div>
  );
};
