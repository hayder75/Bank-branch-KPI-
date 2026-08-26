import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import {
  Area, Cluster, Branch, KpiDefinition, User, ProgressNote, PerformanceStatus,
  CommitmentHistory, AuditLog, ThresholdConfig, UserRole,
  CalculatedBranchKpi, DayOfWeek, NoteType, ViewDensityMode,
  PromisePlan, PromisePeriodType, CbsDailyActual, CbsUploadBatch,
  CbsParseResult, CbsRowError, PromisePlanPerformance,
} from '../types';
import { computeBranchKpiRecord } from '../utils/calculations';
import {
  computePlanPerformance, resolvePeriodRange, workingDaysBetween,
  roundMoney, todayISO, fromISODate,
} from '../utils/promiseEngine';

// ================= API helper =================
const API = '/api';
const getToken = () => {
  try { return localStorage.getItem('kpi_token'); } catch { return null; }
};

export interface CbsUploadRow {
  rowIndex?: number;
  date: string;
  code: string;
  name: string;
  values: Record<string, number>; // KPI code -> amount
}

interface AppContextType {
  currentUser: User;
  isAuthenticated: boolean;
  dataReady: boolean;
  login: (credentials: { usernameOrEmail: string; password: string }) => Promise<boolean>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
  logout: () => void;
  switchRole: (role: UserRole, targetId?: number) => void;
  allUsers: User[];
  addUser: (input: { username: string; fullName: string; email: string; password: string; role: UserRole; phone?: string; assignedAreaId?: number | null; assignedClusterId?: number | null; assignedBranchId?: number | null }) => Promise<boolean>;
  updateUser: (id: number, patch: { isActive?: boolean; password?: string; fullName?: string; phone?: string; username?: string; email?: string }) => Promise<void>;
  deleteUser: (id: number) => Promise<boolean>;

  // Org hierarchy
  areas: Area[];
  clusters: Cluster[];
  branches: Branch[];
  updateBranch: (branch: Branch) => void;
  addBranch: (branch: Omit<Branch, 'id'>) => void;

  // KPIs
  kpis: KpiDefinition[];
  addKpi: (kpi: Omit<KpiDefinition, 'id'>) => void;
  updateKpi: (kpi: KpiDefinition) => void;
  toggleKpiStatus: (id: number) => void;

  thresholds: ThresholdConfig;
  updateThresholds: (thresholds: ThresholdConfig) => void;

  notes: ProgressNote[];
  histories: CommitmentHistory[];

  // Actions
  requestCommitmentRevision: (planId: number, newValue: number, reason: string) => void;
  addSupervisorNote: (planId: number, content: string, noteType?: NoteType) => void;

  auditLogs: AuditLog[];

  filteredBranches: Branch[];

  // Promise Plan System
  promisePlans: PromisePlan[];
  addPromisePlan: (input: { branchId: number; kpiId: number; anchorDate: string; periodType: PromisePeriodType; totalPromised: number }) => Promise<PromisePlan>;
  cbsActuals: CbsDailyActual[];
  cbsUploads: CbsUploadBatch[];
  uploadCbsBatch: (input: { fileName: string; rows: CbsUploadRow[] }) => Promise<{ acceptedCount: number; rejected: CbsRowError[] }>;
  deleteCbsBatch: (batchId: number) => Promise<void>;
  promisePerformance: PromisePlanPerformance[];

  // Selected promise window
  promiseAnchorDate: string;
  setPromiseAnchorDate: (d: string) => void;
  promiseWindowType: PromisePeriodType;
  setPromiseWindowType: (t: PromisePeriodType) => void;
  promiseKpiRecords: CalculatedBranchKpi[];

  // UI state
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isMobileSimulator: boolean;
  setIsMobileSimulator: (val: boolean) => void;
  viewDensity: ViewDensityMode;
  setViewDensity: (density: ViewDensityMode) => void;
  toggleViewDensity: () => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  selectedDrillDownBranchId: number | null;
  setSelectedDrillDownBranchId: (id: number | null) => void;
  selectedDrillDownAreaId: number | null;
  setSelectedDrillDownAreaId: (id: number | null) => void;
  selectedDrillDownClusterId: number | null;
  setSelectedDrillDownClusterId: (id: number | null) => void;
  toastMessage: { text: string; type: 'success' | 'info' | 'warning' } | null;
  showToast: (text: string, type?: 'success' | 'info' | 'warning') => void;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// Fallback shell while bootstrap loads a persisted session
function readStoredUser(): User {
  try {
    const raw = localStorage.getItem('kpi_user');
    if (raw) return JSON.parse(raw);
  } catch {}
  return { id: -1, username: '', fullName: '', email: '', role: 'REGIONAL_DIRECTOR' };
}

const DEFAULT_THRESHOLDS: ThresholdConfig = {
  exceededMinPct: 100, onTrackMinVariance: -5, atRiskMinVariance: -15,
  expectedPaceMon: 20, expectedPaceTue: 40, expectedPaceWed: 60,
  expectedPaceThu: 80, expectedPaceFri: 100, expectedPaceSat: 100,
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try { return localStorage.getItem('kpi_auth') === 'true'; } catch { return false; }
  });
  const [currentUser, setCurrentUser] = useState<User>(readStoredUser);
  const [dataReady, setDataReady] = useState<boolean>(false);

  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [kpis, setKpis] = useState<KpiDefinition[]>([]);
  const [thresholds, setThresholds] = useState<ThresholdConfig>(DEFAULT_THRESHOLDS);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notes, setNotes] = useState<ProgressNote[]>([]);
  const [histories, setHistories] = useState<CommitmentHistory[]>([]);
  const [promisePlans, setPromisePlans] = useState<PromisePlan[]>([]);
  const [cbsActuals, setCbsActuals] = useState<CbsDailyActual[]>([]);
  const [cbsUploads, setCbsUploads] = useState<CbsUploadBatch[]>([]);

  // Selected promise window
  const [promiseAnchorDate, setPromiseAnchorDateState] = useState<string>(() => {
    try { return localStorage.getItem('kpi_anchor') || todayISO(); } catch { return todayISO(); }
  });
  const setPromiseAnchorDate = (d: string) => {
    setPromiseAnchorDateState(d);
    try { localStorage.setItem('kpi_anchor', d); } catch {}
  };
  const [promiseWindowType, setPromiseWindowType] = useState<PromisePeriodType>('WEEKLY');

  const showToast = (text: string, type: 'success' | 'info' | 'warning' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // ---- fetch helper ----
  const apiFetch = async (path: string, options: RequestInit = {}) => {
    const token = getToken();
    const res = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });
    let body: any = {};
    try { body = await res.json(); } catch {}
    if (!res.ok) {
      if (res.status === 401 && path !== '/auth/login') {
        doLogout(false);
      }
      throw new Error(body.error || `Request failed (${res.status})`);
    }
    return body;
  };

  const persistSession = (user: User, token?: string) => {
    try {
      localStorage.setItem('kpi_auth', 'true');
      localStorage.setItem('kpi_user', JSON.stringify(user));
      if (user.id > 0) localStorage.setItem('kpi_user_id', String(user.id));
      if (token) localStorage.setItem('kpi_token', token);
    } catch {}
  };

  const applyBootstrap = (data: any) => {
    // Defensive: normalize any date that arrives with a time component
    const d10 = (v: any) => (typeof v === 'string' ? v.slice(0, 10) : v);
    data.promisePlans = (data.promisePlans || []).map((p: any) => ({ ...p, startDate: d10(p.startDate), endDate: d10(p.endDate) }));
    data.cbsActuals = (data.cbsActuals || []).map((a: any) => ({ ...a, date: d10(a.date) }));
    data.cbsUploads = (data.cbsUploads || []).map((u: any) => ({ ...u, businessDate: d10(u.businessDate) }));
    setCurrentUser(data.user);
    setAllUsers(data.users);
    setAreas(data.areas);
    setClusters(data.clusters);
    setBranches(data.branches);
    setKpis(data.kpis);
    setThresholds({ ...DEFAULT_THRESHOLDS, ...data.thresholds });
    setAuditLogs(data.auditLogs);
    setNotes(data.notes);
    setHistories(data.histories);
    setPromisePlans(data.promisePlans);
    setCbsActuals(data.cbsActuals);
    setCbsUploads(data.cbsUploads);
    persistSession(data.user);
    setDataReady(true);
  };

  const doLogout = (callApi = true) => {
    try {
      localStorage.removeItem('kpi_token');
      localStorage.setItem('kpi_auth', 'false');
      localStorage.removeItem('kpi_user_id');
    } catch {}
    setDataReady(false);
    setIsAuthenticated(false);
    setCurrentUser(readStoredUser());
    if (callApi) showToast('You have signed out.', 'info');
  };
  const logoutRef = React.useRef(doLogout);

  // ---- bootstrap on auth ----
  useEffect(() => {
    let cancelled = false;
    if (!isAuthenticated) { setDataReady(false); return; }
    (async () => {
      try {
        const data = await apiFetch('/bootstrap');
        if (!cancelled) applyBootstrap(data);
      } catch (e: any) {
        if (!cancelled && String(e.message).includes('Not authenticated')) {
          logoutRef.current(false);
          showToast('Session expired — please sign in again.', 'warning');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [isAuthenticated]);

  // ---- auth actions ----
  const login = async ({ usernameOrEmail, password }: { usernameOrEmail: string; password: string }): Promise<boolean> => {
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ usernameOrEmail, password }),
      });
      setCurrentUser(data.user);
      persistSession(data.user, data.token);
      setIsAuthenticated(true);
      setDataReady(false); // triggers bootstrap effect
      setPromiseAnchorDateState(todayISO());
      try { localStorage.removeItem('kpi_anchor'); } catch {}
      showToast(`Welcome back, ${data.user.fullName}!`, 'success');
      return true;
    } catch (e: any) {
      showToast(e?.message || 'Login failed', 'warning');
      return false;
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string): Promise<boolean> => {
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      showToast('Password changed successfully.', 'success');
      return true;
    } catch (e: any) {
      showToast(e.message, 'warning');
      return false;
    }
  };

  const logout = () => doLogout(true);

  // Demo persona switching (client-side view change only)
  const switchRole = (role: UserRole, targetId?: number) => {
    const foundUser = targetId ? allUsers.find(u => u.id === targetId) : allUsers.find(u => u.role === role);
    if (foundUser) {
      setCurrentUser(foundUser);
      persistSession(foundUser);
      if (foundUser.role === 'BRANCH_MANAGER') {
        setSelectedDrillDownBranchId(foundUser.assignedBranchId || null);
        setActiveTab('branch-portal');
      } else if (foundUser.role === 'REGIONAL_DIRECTOR') {
        setActiveTab('dashboard');
        setSelectedDrillDownAreaId(null);
        setSelectedDrillDownClusterId(null);
      } else if (foundUser.role === 'AREA_MANAGER') {
        setActiveTab('supervisor-portal');
        setSelectedDrillDownAreaId(foundUser.assignedAreaId || null);
        setSelectedDrillDownClusterId(null);
      } else if (foundUser.role === 'AREA_CLUSTER' || foundUser.role === 'CLUSTER_OFFICER') {
        setActiveTab('supervisor-portal');
        setSelectedDrillDownClusterId(foundUser.assignedClusterId || null);
      } else {
        setActiveTab('admin-panel');
      }
      showToast(`Switched active view to ${foundUser.fullName} (${foundUser.role.replace('_', ' ')})`, 'info');
    }
  };

  // ---- org mutations ----
  const updateBranch = async (updated: Branch) => {
    try {
      const data = await apiFetch(`/branches/${updated.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: updated.name, code: updated.code, tier: updated.tier,
          managerName: updated.managerName, managerPhone: updated.managerPhone, isActive: updated.isActive,
        }),
      });
      setBranches(prev => prev.map(b => (b.id === data.branch.id ? data.branch : b)));
      showToast(`Branch "${data.branch.name}" updated.`, 'success');
    } catch (e: any) { showToast(e.message, 'warning'); }
  };

  const addBranch = async (branch: Omit<Branch, 'id'>) => {
    try {
      const data = await apiFetch('/branches', { method: 'POST', body: JSON.stringify(branch) });
      setBranches(prev => [...prev, data.branch]);
      showToast(`Branch "${data.branch.name}" created.`, 'success');
    } catch (e: any) { showToast(e.message, 'warning'); }
  };

  // ---- KPI mutations ----
  const addKpi = async (kpi: Omit<KpiDefinition, 'id'>) => {
    try {
      const data = await apiFetch('/kpis', {
        method: 'POST',
        body: JSON.stringify({
          code: kpi.code, name: kpi.name, category: kpi.category, unit: kpi.unit,
          description: kpi.description, displayOrder: kpi.displayOrder, isCurrency: kpi.isCurrency,
        }),
      });
      setKpis(prev => [...prev, data.kpi]);
      showToast(`KPI "${data.kpi.name}" created.`, 'success');
    } catch (e: any) { showToast(e.message, 'warning'); }
  };

  const updateKpi = async (kpi: KpiDefinition) => {
    try {
      const data = await apiFetch(`/kpis/${kpi.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: kpi.name, description: kpi.description }),
      });
      setKpis(prev => prev.map(k => (k.id === data.kpi.id ? data.kpi : k)));
      showToast(`KPI "${data.kpi.name}" updated.`, 'success');
    } catch (e: any) { showToast(e.message, 'warning'); }
  };

  const toggleKpiStatus = async (id: number) => {
    const target = kpis.find(k => k.id === id);
    if (!target) return;
    try {
      const data = await apiFetch(`/kpis/${id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !target.isActive }) });
      setKpis(prev => prev.map(k => (k.id === id ? data.kpi : k)));
      showToast(
        !target.isActive
          ? `"${target.name}" restored across the system.`
          : `"${target.name}" hidden from every dashboard, form and report.`,
        !target.isActive ? 'success' : 'warning'
      );
    } catch (e: any) { showToast(e.message, 'warning'); }
  };

  const updateThresholds = async (t: ThresholdConfig) => {
    try {
      const data = await apiFetch('/thresholds', { method: 'PUT', body: JSON.stringify(t) });
      setThresholds({ ...DEFAULT_THRESHOLDS, ...data.thresholds });
      showToast('Performance thresholds saved.', 'success');
    } catch (e: any) { showToast(e.message, 'warning'); }
  };

  // ---- promise plan actions ----
  const addPromisePlan: AppContextType['addPromisePlan'] = async ({ branchId, kpiId, anchorDate, periodType, totalPromised }) => {
    const data = await apiFetch('/plans', {
      method: 'POST',
      body: JSON.stringify({ branchId, kpiId, anchorDate, periodType, totalPromised }),
    });
    setPromisePlans(prev => {
      const idx = prev.findIndex(p => p.id === data.plan.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = data.plan;
        return copy;
      }
      return [data.plan, ...prev];
    });
    showToast(
      data.updated
        ? 'Promise updated — daily target recalculated.'
        : `Promise is live: ${Number(data.plan.dailyTarget).toLocaleString()} × ${data.plan.workingDayCount} working days.`,
      'success'
    );
    return data.plan;
  };

  const requestCommitmentRevision = async (planId: number, newValue: number, reason: string) => {
    try {
      const data = await apiFetch(`/plans/${planId}/revise`, {
        method: 'POST',
        body: JSON.stringify({ newValue, reason }),
      });
      setPromisePlans(prev => prev.map(p => (p.id === data.plan.id ? data.plan : p)));
      setHistories(prev => [data.history, ...prev]);
      showToast('Revision saved and logged into the audit trail.', 'success');
    } catch (e: any) { showToast(e.message, 'warning'); }
  };

  const addSupervisorNote = async (planId: number, content: string, _noteType?: NoteType) => {
    try {
      const data = await apiFetch('/notes', {
        method: 'POST',
        body: JSON.stringify({ planId, content }),
      });
      setNotes(prev => [data.note, ...prev]);
      showToast('Note recorded successfully.', 'success');
    } catch (e: any) { showToast(e.message, 'warning'); }
  };

  // ---- CBS uploads ----
  const uploadCbsBatch: AppContextType['uploadCbsBatch'] = async ({ fileName, rows }) => {
    const data = await apiFetch('/cbs/upload', {
      method: 'POST',
      body: JSON.stringify({ fileName, rows }),
    });
    setCbsUploads(prev => [data.batch, ...prev]);
    // refresh actuals for this batch from server truth
    try {
      const fresh = await apiFetch('/bootstrap');
      setCbsActuals(fresh.cbsActuals);
      setAuditLogs(fresh.auditLogs);
    } catch {}
    return { acceptedCount: data.acceptedCount, rejected: data.rejected };
  };

  const deleteCbsBatch = async (batchId: number) => {
    try {
      await apiFetch(`/cbs/upload/${batchId}`, { method: 'DELETE' });
      setCbsUploads(prev => prev.filter(b => b.id !== batchId));
      setCbsActuals(prev => prev.filter(a => a.uploadId !== batchId));
      showToast('Upload batch removed along with its figures.', 'info');
    } catch (e: any) { showToast(e.message, 'warning'); }
  };

  // ---- demo reset ----
  const resetDemoData = async () => {
    try {
      await apiFetch('/demo/reseed', { method: 'POST' });
      const fresh = await apiFetch('/bootstrap');
      applyBootstrap(fresh);
      showToast('All promise/CBS demo data cleared.', 'info');
    } catch (e: any) { showToast(e.message, 'warning'); }
  };

  // ---- user management (Admin) ----
  const addUser: AppContextType['addUser'] = async (input) => {
    try {
      const data = await apiFetch('/users', { method: 'POST', body: JSON.stringify(input) });
      setAllUsers(prev => [...prev, data.user]);
      showToast(`User "${data.user.fullName}" created as ${data.user.role.replace(/_/g, ' ')}.`, 'success');
      return true;
    } catch (e: any) {
      showToast(e.message, 'warning');
      return false;
    }
  };

  const updateUser = async (id: number, patch: { isActive?: boolean; password?: string; fullName?: string; phone?: string; username?: string; email?: string }) => {
    try {
      const data = await apiFetch(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      setAllUsers(prev => prev.map(u => (u.id === id ? data.user : u)));
      if (currentUser.id === id) setCurrentUser(data.user);
      // keep branch manager names in sync across the app
      if (data.user.role === 'BRANCH_MANAGER' && patch.fullName) {
        setBranches(prev => prev.map(b => (b.managerUserId === id ? { ...b, managerName: data.user.fullName } : b)));
      }
      showToast('Account updated.', 'success');
    } catch (e: any) {
      showToast(e.message, 'warning');
    }
  };

  const deleteUser = async (id: number): Promise<boolean> => {
    try {
      await apiFetch(`/users/${id}`, { method: 'DELETE' });
      setAllUsers(prev => prev.filter(u => u.id !== id));
      // free the branch/area/cluster locally too
      setBranches(prev => prev.map(b => (b.managerUserId === id ? { ...b, managerUserId: undefined, managerName: '' } : b)));
      setAreas(prev => prev.map(a => (a.managerUserId === id ? { ...a, managerUserId: undefined } : a)));
      setClusters(prev => prev.map(c => (c.officerUserId === id ? { ...c, officerUserId: undefined } : c)));
      showToast('Account deleted — their assignment is now free.', 'success');
      return true;
    } catch (e: any) {
      showToast(e.message, 'warning');
      return false;
    }
  };

  const [activeTab, setActiveTabState] = useState<string>(() => {
    try { return localStorage.getItem('kpi_active_tab') || 'dashboard'; } catch { return 'dashboard'; }
  });
  const setActiveTab = (tab: string) => {
    setActiveTabState(tab);
    try { localStorage.setItem('kpi_active_tab', tab); } catch {}
  };

  const filteredBranches = useMemo(() => {
    if (['SUPER_ADMIN', 'ADMIN', 'REGIONAL_DIRECTOR'].includes(currentUser.role)) return branches;
    if (currentUser.role === 'AREA_MANAGER') return branches.filter(b => b.areaId === currentUser.assignedAreaId);
    if (currentUser.role === 'CLUSTER_OFFICER' || currentUser.role === 'AREA_CLUSTER') {
      return branches.filter(b => b.clusterId === currentUser.assignedClusterId);
    }
    if (currentUser.role === 'BRANCH_MANAGER') {
      return branches.filter(b => b.id === currentUser.assignedBranchId);
    }
    return branches;
  }, [branches, currentUser]);

  // Live comparison of every promise vs CBS actuals
  const promisePerformance = useMemo<PromisePlanPerformance[]>(() => {
    return promisePlans
      .map(plan => {
        const kpi = kpis.find(k => k.id === plan.kpiId);
        const branch = branches.find(b => b.id === plan.branchId);
        if (!kpi || !branch) return null;
        return computePlanPerformance(plan, kpi, branch, cbsActuals, thresholds);
      })
      .filter((x): x is PromisePlanPerformance => x !== null);
  }, [promisePlans, kpis, branches, cbsActuals, thresholds]);

  // Legacy-shaped records for the SELECTED promise window — powers all role dashboards
  const promiseKpiRecords = useMemo<CalculatedBranchKpi[]>(() => {
    const range = resolvePeriodRange(promiseAnchorDate, promiseWindowType);
    const out: CalculatedBranchKpi[] = [];
    promisePlans.forEach(plan => {
      if (plan.startDate !== range.startDate || plan.endDate !== range.endDate) return;
      const kpi = kpis.find(k => k.id === plan.kpiId);
      const branch = branches.find(b => b.id === plan.branchId);
      if (!kpi || !branch || !kpi.isActive) return;

      const perf = computePlanPerformance(plan, kpi, branch, cbsActuals, thresholds);

      const dailyEntries: Record<DayOfWeek, DailyProgressShim | undefined> = {
        Monday: undefined, Tuesday: undefined, Wednesday: undefined,
        Thursday: undefined, Friday: undefined, Saturday: undefined,
      };
      cbsActuals.forEach(a => {
        if (a.branchId !== plan.branchId || a.kpiId !== plan.kpiId) return;
        if (a.date < plan.startDate || a.date > plan.endDate) return;
        const dayName = fromISODate(a.date).toLocaleDateString('en-US', { weekday: 'long' }) as DayOfWeek;
        dailyEntries[dayName] = {
          id: a.id, commitmentId: plan.id, entryDate: a.date,
          dayOfWeek: dayName, dailyValue: a.amount,
          submittedByUserId: 0, recordedAt: '',
        };
      });

      out.push({
        commitment: {
          id: plan.id, periodId: 0, branchId: plan.branchId, kpiId: plan.kpiId,
          committedValue: plan.totalPromised,
          submittedByUserId: plan.submittedByUserId, submittedAt: plan.createdAt,
          status: 'Submitted',
        },
        kpi, branch, dailyEntries: dailyEntries as any,
        cumulativeActual: perf.actualToDate,
        achievementPct: perf.achievementPct,
        gap: perf.actualToDate - plan.totalPromised,
        expectedPacePct: perf.expectedPacePct,
        paceVariance: perf.variancePct,
        status: calculateStatus(perf),
        notes: notes.filter(n => n.commitmentId === plan.id),
        history: histories.filter(h => h.commitmentId === plan.id),
      });
    });
    return out.sort((a, b) => a.kpi.displayOrder - b.kpi.displayOrder);
  }, [promisePlans, cbsActuals, kpis, branches, notes, histories, thresholds, promiseAnchorDate, promiseWindowType]);

  function calculateStatus(perf: PromisePlanPerformance): PerformanceStatus {
    if (perf.elapsedWorkingDays === 0 || perf.actualToDate <= 0) return 'BEHIND_TARGET';
    if (perf.achievementPct >= thresholds.exceededMinPct) return 'EXCEEDED';
    const variance = perf.variancePct;
    if (variance >= -5) return 'ON_TRACK';
    if (variance >= thresholds.atRiskMinVariance) return 'AT_RISK';
    return 'BEHIND_TARGET';
  }

  type DailyProgressShim = { id: number; commitmentId: number; entryDate: string; dayOfWeek: DayOfWeek; dailyValue: number; submittedByUserId: number; recordedAt: string };

  // ---- UI state ----
  const [isMobileSimulator, setIsMobileSimulator] = useState<boolean>(false);
  const [viewDensity, setViewDensityState] = useState<ViewDensityMode>(() => {
    try {
      const saved = localStorage.getItem('kpi_view_density');
      if (saved === 'mobile-friendly' || saved === 'compact') return saved;
    } catch {}
    return 'compact';
  });
  const setViewDensity = (density: ViewDensityMode) => {
    setViewDensityState(density);
    try { localStorage.setItem('kpi_view_density', density); } catch {}
  };
  const toggleViewDensity = () => setViewDensity(viewDensity === 'compact' ? 'mobile-friendly' : 'compact');

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('kpi_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {}
    try {
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    } catch {}
    return 'light';
  });
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark'); else root.classList.remove('dark');
    try { localStorage.setItem('kpi_theme', theme); } catch {}
  }, [theme]);
  const toggleTheme = () => setTheme(t => (t === 'dark' ? 'light' : 'dark'));

  const [selectedDrillDownBranchId, setSelectedDrillDownBranchId] = useState<number | null>(null);
  const [selectedDrillDownAreaId, setSelectedDrillDownAreaId] = useState<number | null>(null);
  const [selectedDrillDownClusterId, setSelectedDrillDownClusterId] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' | 'warning' } | null>(null);

  return (
    <AppContext.Provider
      value={{
        currentUser,
        isAuthenticated,
        dataReady,
        login,
        changePassword,
        logout,
        switchRole,
        allUsers,
        addUser,
        updateUser,
        deleteUser,
        areas,
        clusters,
        branches,
        updateBranch,
        addBranch,
        kpis,
        addKpi,
        updateKpi,
        toggleKpiStatus,
        thresholds,
        updateThresholds,
        notes,
        histories,
        requestCommitmentRevision,
        addSupervisorNote,
        auditLogs,
        filteredBranches,
        promisePlans,
        addPromisePlan,
        cbsActuals,
        cbsUploads,
        uploadCbsBatch,
        deleteCbsBatch,
        promisePerformance,
        promiseAnchorDate,
        setPromiseAnchorDate,
        promiseWindowType,
        setPromiseWindowType,
        promiseKpiRecords,
        activeTab,
        setActiveTab,
        isMobileSimulator,
        setIsMobileSimulator,
        viewDensity,
        setViewDensity,
        toggleViewDensity,
        theme,
        toggleTheme,
        selectedDrillDownBranchId,
        setSelectedDrillDownBranchId,
        selectedDrillDownAreaId,
        setSelectedDrillDownAreaId,
        selectedDrillDownClusterId,
        setSelectedDrillDownClusterId,
        toastMessage,
        showToast,
        resetDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
};
