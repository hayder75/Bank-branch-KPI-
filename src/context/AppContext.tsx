import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import {
  Area,
  Cluster,
  Branch,
  KpiDefinition,
  ReportingPeriod,
  User,
  WeeklyCommitment,
  DailyProgress,
  ProgressNote,
  CommitmentHistory,
  AuditLog,
  ThresholdConfig,
  UserRole,
  CalculatedBranchKpi,
  DayOfWeek,
  NoteType,
  ViewDensityMode,
  PromisePlan,
  PromisePeriodType,
  CbsDailyActual,
  CbsUploadBatch,
  CbsParseResult,
  PromisePlanPerformance,
} from '../types';
import {
  INITIAL_AREAS,
  INITIAL_CLUSTERS,
  INITIAL_BRANCHES,
  INITIAL_KPIS,
  INITIAL_PERIODS,
  INITIAL_USERS,
  INITIAL_THRESHOLDS,
  INITIAL_AUDIT_LOGS,
  generateInitialCommitmentsAndProgress,
  generateInitialPromiseData
} from '../data/mockData';
import { computeBranchKpiRecord, calculatePerformanceStatus } from '../utils/calculations';
import { computePlanPerformance, resolvePeriodRange, workingDaysBetween, roundMoney, todayISO, fromISODate } from '../utils/promiseEngine';

interface AppContextType {
  currentUser: User;
  setCurrentUser: (user: User) => void;
  isAuthenticated: boolean;
  login: (credentialsOrUser: User | { usernameOrEmail: string; password?: string }) => boolean;
  logout: () => void;
  switchRole: (role: UserRole, targetId?: number) => void;
  allUsers: User[];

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

  // Periods
  periods: ReportingPeriod[];
  selectedPeriodId: number;
  setSelectedPeriodId: (id: number) => void;
  activePeriod: ReportingPeriod;
  updatePeriodStatus: (id: number, status: ReportingPeriod['status']) => void;
  createPeriod: (period: Omit<ReportingPeriod, 'id'>) => void;

  // Commitments & Progress
  commitments: WeeklyCommitment[];
  dailyProgress: DailyProgress[];
  notes: ProgressNote[];
  histories: CommitmentHistory[];
  thresholds: ThresholdConfig;
  updateThresholds: (thresholds: ThresholdConfig) => void;

  // Actions
  saveDailyProgress: (
    commitmentId: number,
    dayOfWeek: DayOfWeek,
    date: string,
    value: number,
    noteText?: string
  ) => void;
  submitWeeklyCommitment: (branchId: number, kpiValues: { kpiId: number; value: number }[]) => void;
  requestCommitmentRevision: (commitmentId: number, newValue: number, reason: string) => void;
  addSupervisorNote: (commitmentId: number, content: string, noteType: NoteType) => void;

  // Audit Logs
  auditLogs: AuditLog[];
  logAuditEvent: (action: string, entityType: string, entityId: number | string, details: string, oldState?: string, newState?: string) => void;

  // Computed Scoped Data
  calculatedBranchKpis: CalculatedBranchKpi[];
  filteredBranches: Branch[];

  // Promise Plan System
  promisePlans: PromisePlan[];
  promiseAnchorDate: string;
  setPromiseAnchorDate: (d: string) => void;
  promiseWindowType: PromisePeriodType;
  setPromiseWindowType: (t: PromisePeriodType) => void;
  /** Legacy-shaped records (CalculatedBranchKpi) synthesized from the selected promise window */
  promiseKpiRecords: CalculatedBranchKpi[];
  addPromisePlan: (input: { branchId: number; kpiId: number; anchorDate: string; periodType: PromisePeriodType; totalPromised: number }) => PromisePlan;
  deletePromisePlan: (planId: number) => void;
  cbsActuals: CbsDailyActual[];
  cbsUploads: CbsUploadBatch[];
  uploadCbsBatch: (input: { fileName: string; parsed: CbsParseResult }) => CbsUploadBatch;
  deleteCbsBatch: (batchId: number) => void;
  promisePerformance: PromisePlanPerformance[];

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

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Authentication state — persisted so refresh keeps BOTH the session AND the exact role
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('kpi_auth');
      if (saved !== null) return saved === 'true';
    } catch {
      // ignore
    }
    return true; // Default signed-in for immediate evaluation, with direct Logout option
  });

  const [currentUser, setCurrentUser] = useState<User>(() => {
    try {
      const savedId = localStorage.getItem('kpi_user_id');
      if (savedId) {
        const found = INITIAL_USERS.find(u => u.id === parseInt(savedId, 10));
        if (found) return found;
      }
    } catch {
      // ignore
    }
    return INITIAL_USERS[1];
  });
  const [allUsers, setAllUsers] = useState<User[]>(INITIAL_USERS);

  // Authentication Login
  const login = (credentialsOrUser: User | { usernameOrEmail: string; password?: string }): boolean => {
    let targetUser: User | undefined;
    if ('role' in credentialsOrUser && 'id' in credentialsOrUser) {
      targetUser = credentialsOrUser as User;
    } else {
      const query = credentialsOrUser.usernameOrEmail.trim().toLowerCase();
      targetUser = allUsers.find(
        u => u.username.toLowerCase() === query || u.email.toLowerCase() === query
      );
    }

    if (targetUser) {
      setCurrentUser(targetUser);
      setIsAuthenticated(true);
      try {
        localStorage.setItem('kpi_auth', 'true');
        localStorage.setItem('kpi_user_id', String(targetUser.id));
      } catch {}

      // Navigate to corresponding primary role view
      if (targetUser.role === 'BRANCH_MANAGER') {
        setSelectedDrillDownBranchId(targetUser.assignedBranchId || 1);
        setActiveTab('branch-portal');
      } else if (targetUser.role === 'REGIONAL_DIRECTOR') {
        setActiveTab('dashboard');
        setSelectedDrillDownAreaId(null);
        setSelectedDrillDownClusterId(null);
      } else if (targetUser.role === 'AREA_MANAGER') {
        setActiveTab('supervisor-portal');
        setSelectedDrillDownAreaId(targetUser.assignedAreaId || 1);
        setSelectedDrillDownClusterId(null);
      } else if (targetUser.role === 'AREA_CLUSTER' || targetUser.role === 'CLUSTER_OFFICER') {
        setActiveTab('supervisor-portal');
        setSelectedDrillDownClusterId(targetUser.assignedClusterId || 1);
      } else if (targetUser.role === 'ADMIN' || targetUser.role === 'SUPER_ADMIN') {
        setActiveTab('admin-panel');
      }

      logAuditEvent(
        'USER_LOGIN',
        'auth_session',
        targetUser.id,
        `User ${targetUser.fullName} (${targetUser.role}) signed in successfully`
      );
      showToast(`Welcome back, ${targetUser.fullName}! (${targetUser.role.replace('_', ' ')})`, 'success');
      return true;
    } else {
      showToast('Authentication failed: user account not found. Please choose a role profile or check credentials.', 'warning');
      return false;
    }
  };

  const logout = () => {
    logAuditEvent(
      'USER_LOGOUT',
      'auth_session',
      currentUser.id,
      `User ${currentUser.fullName} (${currentUser.role}) signed out`
    );
    setIsAuthenticated(false);
    try {
      localStorage.setItem('kpi_auth', 'false');
      localStorage.removeItem('kpi_user_id');
    } catch {}
    showToast('You have signed out. Please authenticate to access the KPI Portal.', 'info');
  };
  const [areas, setAreas] = useState<Area[]>(INITIAL_AREAS);
  const [clusters, setClusters] = useState<Cluster[]>(INITIAL_CLUSTERS);
  const [branches, setBranches] = useState<Branch[]>(INITIAL_BRANCHES);
  const [kpis, setKpis] = useState<KpiDefinition[]>(INITIAL_KPIS);
  const [periods, setPeriods] = useState<ReportingPeriod[]>(INITIAL_PERIODS);
  const [selectedPeriodId, setSelectedPeriodId] = useState<number>(1);
  const [thresholds, setThresholds] = useState<ThresholdConfig>(INITIAL_THRESHOLDS);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(INITIAL_AUDIT_LOGS);

  // Initialize commitment and daily records
  const initialGenerated = useMemo(() => generateInitialCommitmentsAndProgress(), []);
  const [commitments, setCommitments] = useState<WeeklyCommitment[]>(initialGenerated.commitments);
  const [dailyProgress, setDailyProgress] = useState<DailyProgress[]>(initialGenerated.dailyProgress);
  const [notes, setNotes] = useState<ProgressNote[]>(initialGenerated.notes);
  const [histories, setHistories] = useState<CommitmentHistory[]>(initialGenerated.histories);

  // Promise Plan System state
  const initialPromiseData = useMemo(() => generateInitialPromiseData(), []);
  const [promisePlans, setPromisePlans] = useState<PromisePlan[]>(initialPromiseData.promisePlans);
  const [cbsActuals, setCbsActuals] = useState<CbsDailyActual[]>(initialPromiseData.cbsActuals);
  const [cbsUploads, setCbsUploads] = useState<CbsUploadBatch[]>(initialPromiseData.cbsUploads);

  // Selected promise window (drives every dashboard chart via promiseKpiRecords)
  const [promiseAnchorDate, setPromiseAnchorDate] = useState<string>(todayISO());
  const [promiseWindowType, setPromiseWindowType] = useState<PromisePeriodType>('WEEKLY');

  // UI state
  const [activeTab, setActiveTabState] = useState<string>(() => {
    try {
      return localStorage.getItem('kpi_active_tab') || 'dashboard';
    } catch {
      return 'dashboard';
    }
  });
  const setActiveTab = (tab: string) => {
    setActiveTabState(tab);
    try {
      localStorage.setItem('kpi_active_tab', tab);
    } catch {}
  };
  const [isMobileSimulator, setIsMobileSimulator] = useState<boolean>(false);
  const [viewDensity, setViewDensityState] = useState<ViewDensityMode>(() => {
    try {
      const saved = localStorage.getItem('kpi_view_density');
      if (saved === 'mobile-friendly' || saved === 'compact') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'compact'; // Default to compact for desktop users
  });

  const setViewDensity = (density: ViewDensityMode) => {
    setViewDensityState(density);
    try {
      localStorage.setItem('kpi_view_density', density);
    } catch {
      // ignore
    }
    showToast(
      density === 'compact' 
        ? 'Switched to Compact (Dense Data) desktop mode.' 
        : 'Switched to Mobile-Friendly (Large Touch) mode.',
      'info'
    );
  };

  const toggleViewDensity = () => {
    setViewDensity(viewDensity === 'compact' ? 'mobile-friendly' : 'compact');
  };

  // Theme state (light / dark), persisted and applied to <html> as .dark
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('kpi_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    try {
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch {
      // ignore
    }
    return 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('kpi_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = () => setTheme(t => (t === 'dark' ? 'light' : 'dark'));

  const [selectedDrillDownBranchId, setSelectedDrillDownBranchId] = useState<number | null>(1); // Hawassa Main by default
  const [selectedDrillDownAreaId, setSelectedDrillDownAreaId] = useState<number | null>(null);
  const [selectedDrillDownClusterId, setSelectedDrillDownClusterId] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' | 'warning' } | null>(null);

  const showToast = (text: string, type: 'success' | 'info' | 'warning' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  const activePeriod = useMemo(() => {
    return periods.find(p => p.id === selectedPeriodId) || periods[0];
  }, [periods, selectedPeriodId]);

  const logAuditEvent = (
    action: string,
    entityType: string,
    entityId: number | string,
    details: string,
    oldState?: string,
    newState?: string
  ) => {
    const newLog: AuditLog = {
      id: Date.now(),
      userId: currentUser.id,
      userName: `${currentUser.fullName} (${currentUser.role})`,
      userRole: currentUser.role,
      action,
      entityType,
      entityId,
      details,
      oldState,
      newState,
      ipAddress: '197.156.78.42',
      createdAt: new Date().toISOString(),
    };
    setAuditLogs(prev => [newLog, ...prev]);
  };

  // Switch role helper
  const switchRole = (role: UserRole, targetId?: number) => {
    let foundUser: User | undefined;
    if (targetId) {
      foundUser = allUsers.find(u => u.id === targetId);
    } else {
      foundUser = allUsers.find(u => u.role === role);
    }
    if (foundUser) {
      setCurrentUser(foundUser);
      try {
        localStorage.setItem('kpi_user_id', String(foundUser.id));
        localStorage.setItem('kpi_auth', 'true');
      } catch {}
      if (foundUser.role === 'BRANCH_MANAGER') {
        setSelectedDrillDownBranchId(foundUser.assignedBranchId || 1);
        setActiveTab('branch-portal');
      } else if (foundUser.role === 'REGIONAL_DIRECTOR') {
        setActiveTab('dashboard');
        setSelectedDrillDownAreaId(null);
        setSelectedDrillDownClusterId(null);
      } else if (foundUser.role === 'AREA_MANAGER') {
        setActiveTab('supervisor-portal');
        setSelectedDrillDownAreaId(foundUser.assignedAreaId || 1);
        setSelectedDrillDownClusterId(null);
      } else if (foundUser.role === 'AREA_CLUSTER' || foundUser.role === 'CLUSTER_OFFICER') {
        setActiveTab('supervisor-portal');
        setSelectedDrillDownClusterId(foundUser.assignedClusterId || 1);
      } else if (foundUser.role === 'ADMIN' || foundUser.role === 'SUPER_ADMIN') {
        setActiveTab('admin-panel');
      }
      showToast(`Switched active view to ${foundUser.fullName} (${foundUser.role.replace('_', ' ')})`, 'info');
    }
  };

  // Branch Manager saves daily progress
  const saveDailyProgress = (
    commitmentId: number,
    dayOfWeek: DayOfWeek,
    date: string,
    value: number,
    noteText?: string
  ) => {
    const existingIndex = dailyProgress.findIndex(
      p => p.commitmentId === commitmentId && (p.dayOfWeek === dayOfWeek || p.entryDate === date)
    );

    let updatedList = [...dailyProgress];
    if (existingIndex >= 0) {
      const oldVal = updatedList[existingIndex].dailyValue;
      updatedList[existingIndex] = {
        ...updatedList[existingIndex],
        dailyValue: value,
        submittedByUserId: currentUser.id,
        recordedAt: new Date().toISOString(),
      };
      logAuditEvent(
        'DAILY_PROGRESS_UPDATED',
        'daily_progress',
        commitmentId,
        `Updated ${dayOfWeek} entry from ${oldVal} to ${value} for commitment #${commitmentId}`,
        JSON.stringify({ dailyValue: oldVal }),
        JSON.stringify({ dailyValue: value })
      );
    } else {
      const newEntry: DailyProgress = {
        id: Date.now(),
        commitmentId,
        entryDate: date,
        dayOfWeek,
        dailyValue: value,
        submittedByUserId: currentUser.id,
        recordedAt: new Date().toISOString(),
      };
      updatedList.push(newEntry);
      logAuditEvent(
        'DAILY_PROGRESS_RECORDED',
        'daily_progress',
        commitmentId,
        `Recorded new ${dayOfWeek} entry (${value}) for commitment #${commitmentId}`,
        undefined,
        JSON.stringify(newEntry)
      );
    }
    setDailyProgress(updatedList);

    // Save note if provided
    if (noteText && noteText.trim()) {
      const newNote: ProgressNote = {
        id: Date.now() + 1,
        commitmentId,
        authorUserId: currentUser.id,
        authorName: currentUser.fullName,
        authorRole: currentUser.role,
        noteType: 'BRANCH_MANAGER_NOTE',
        entryDate: date,
        content: noteText.trim(),
        createdAt: new Date().toISOString(),
      };
      setNotes(prev => [...prev, newNote]);
      logAuditEvent(
        'BM_NOTE_ADDED',
        'progress_notes',
        commitmentId,
        `Added Branch Manager note for ${dayOfWeek}: "${noteText.trim()}"`
      );
    }

    showToast(`Saved ${dayOfWeek} progress (${value.toLocaleString()} ETB) successfully!`, 'success');
  };

  // Submit batch weekly commitment
  const submitWeeklyCommitment = (branchId: number, kpiValues: { kpiId: number; value: number }[]) => {
    let newCommitments = [...commitments];
    let createdCount = 0;

    kpiValues.forEach(({ kpiId, value }) => {
      const existingIdx = newCommitments.findIndex(
        c => c.periodId === selectedPeriodId && c.branchId === branchId && c.kpiId === kpiId
      );

      if (existingIdx >= 0) {
        newCommitments[existingIdx] = {
          ...newCommitments[existingIdx],
          committedValue: value,
          submittedAt: new Date().toISOString(),
          status: 'Submitted',
        };
      } else {
        newCommitments.push({
          id: Date.now() + Math.floor(Math.random() * 1000),
          periodId: selectedPeriodId,
          branchId,
          kpiId,
          committedValue: value,
          submittedByUserId: currentUser.id,
          submittedAt: new Date().toISOString(),
          status: 'Submitted',
        });
        createdCount++;
      }
    });

    setCommitments(newCommitments);
    logAuditEvent(
      'WEEKLY_COMMITMENT_SUBMITTED',
      'weekly_commitments',
      `BR-${branchId}-P${selectedPeriodId}`,
      `Submitted weekly commitments for ${kpiValues.length} KPIs on Branch #${branchId}`
    );
    showToast(`Weekly commitments for ${kpiValues.length} KPIs successfully submitted!`, 'success');
  };

  // Request commitment revision with mandatory reason and audit record.
  // Works for BOTH systems: promise plans (new) and weekly commitments (legacy).
  const requestCommitmentRevision = (commitmentId: number, newValue: number, reason: string) => {
    const planIdx = promisePlans.findIndex(p => p.id === commitmentId);
    if (planIdx >= 0) {
      const plan = promisePlans[planIdx];
      if (todayISO() > plan.endDate) {
        showToast('Closed promises cannot be revised.', 'warning');
        return;
      }
      const oldVal = plan.totalPromised;
      const kpiDef = kpis.find(k => k.id === plan.kpiId);
      const newDailyTarget = kpiDef?.isCurrency === false
        ? Math.max(1, Math.round(newValue / plan.workingDayCount))
        : roundMoney(newValue / plan.workingDayCount);
      const updated = [...promisePlans];
      updated[planIdx] = { ...plan, totalPromised: newValue, dailyTarget: newDailyTarget };
      setPromisePlans(updated);

      const newHistory: CommitmentHistory = {
        id: Date.now(),
        commitmentId: plan.id,
        oldValue: oldVal,
        newValue,
        changedByUserId: currentUser.id,
        changedByName: currentUser.fullName,
        reason,
        createdAt: new Date().toISOString(),
      };
      setHistories(prev => [newHistory, ...prev]);
      logAuditEvent(
        'PROMISE_PLAN_REVISED',
        'promise_plans',
        plan.id,
        `Revised ${plan.periodType.toLowerCase()} promise from ${oldVal.toLocaleString()} to ${newValue.toLocaleString()} (daily target now ${newDailyTarget.toLocaleString()} × ${plan.workingDayCount}). Reason: ${reason}`,
        JSON.stringify({ totalPromised: oldVal }),
        JSON.stringify({ totalPromised: newValue })
      );
      showToast(`Promise revised to ${newValue.toLocaleString()} — daily target updated.`, 'success');
      return;
    }

    const commitmentIdx = commitments.findIndex(c => c.id === commitmentId);
    if (commitmentIdx === -1) return;

    const oldVal = commitments[commitmentIdx].committedValue;
    const updatedCommitments = [...commitments];
    updatedCommitments[commitmentIdx] = {
      ...updatedCommitments[commitmentIdx],
      committedValue: newValue,
      status: 'Revised',
    };
    setCommitments(updatedCommitments);

    const newHistory: CommitmentHistory = {
      id: Date.now(),
      commitmentId,
      oldValue: oldVal,
      newValue,
      changedByUserId: currentUser.id,
      changedByName: currentUser.fullName,
      reason,
      createdAt: new Date().toISOString(),
    };
    setHistories(prev => [newHistory, ...prev]);

    logAuditEvent(
      'COMMITMENT_REVISED',
      'weekly_commitments',
      commitmentId,
      `Revised target from ${oldVal.toLocaleString()} to ${newValue.toLocaleString()}. Reason: ${reason}`,
      JSON.stringify({ committedValue: oldVal }),
      JSON.stringify({ committedValue: newValue })
    );

    showToast('Commitment revised and logged into immutable audit trail.', 'success');
  };

  // Add supervisor follow up note
  const addSupervisorNote = (commitmentId: number, content: string, noteType: NoteType) => {
    const newNote: ProgressNote = {
      id: Date.now(),
      commitmentId,
      authorUserId: currentUser.id,
      authorName: currentUser.fullName,
      authorRole: currentUser.role,
      noteType,
      entryDate: new Date().toISOString().split('T')[0],
      content: content.trim(),
      createdAt: new Date().toISOString(),
    };
    setNotes(prev => [...prev, newNote]);
    logAuditEvent(
      'SUPERVISOR_NOTE_ADDED',
      'progress_notes',
      commitmentId,
      `Added ${noteType.replace(/_/g, ' ')}: "${content.trim()}"`
    );
    showToast('Supervisor follow-up note recorded successfully.', 'success');
  };

  // Admin KPI management
  const addKpi = (newKpiData: Omit<KpiDefinition, 'id'>) => {
    const newKpi: KpiDefinition = {
      ...newKpiData,
      id: Date.now(),
    };
    setKpis(prev => [...prev, newKpi]);
    logAuditEvent('KPI_CREATED', 'kpi_definitions', newKpi.id, `Created new KPI: ${newKpi.name} (${newKpi.code})`);
    showToast(`KPI "${newKpi.name}" created successfully.`, 'success');
  };

  const updateKpi = (updatedKpi: KpiDefinition) => {
    setKpis(prev => prev.map(k => (k.id === updatedKpi.id ? updatedKpi : k)));
    logAuditEvent('KPI_UPDATED', 'kpi_definitions', updatedKpi.id, `Updated KPI definition for ${updatedKpi.name}`);
    showToast(`KPI "${updatedKpi.name}" updated.`, 'success');
  };

  const toggleKpiStatus = (id: number) => {
    const target = kpis.find(k => k.id === id);
    if (!target) return;

    // Guard: the system must always show at least one KPI
    if (target.isActive && kpis.filter(k => k.isActive).length <= 1) {
      showToast('Cannot deactivate the last active KPI — at least one must stay visible system-wide.', 'warning');
      return;
    }

    setKpis(prev => prev.map(k => k.id === id ? { ...k, isActive: !k.isActive } : k));
    logAuditEvent(
      'KPI_STATUS_TOGGLED',
      'kpi_definitions',
      id,
      `${target.isActive ? 'Deactivated' : 'Activated'} KPI "${target.name}" (${target.code}) — ${target.isActive ? 'now hidden from' : 'restored across'} all roles, dashboards, entries and reports`
    );
    showToast(
      target.isActive
        ? `"${target.name}" hidden — every dashboard, entry form and report now excludes it.`
        : `"${target.name}" restored — visible across the whole system again.`,
      target.isActive ? 'warning' : 'success'
    );
  };

  // Admin Branch management
  const addBranch = (branchData: Omit<Branch, 'id'>) => {
    const newBranch: Branch = {
      ...branchData,
      id: Date.now(),
    };
    setBranches(prev => [...prev, newBranch]);
    logAuditEvent('BRANCH_CREATED', 'branches', newBranch.id, `Added new branch: ${newBranch.name}`);
    showToast(`Branch "${newBranch.name}" created successfully.`, 'success');
  };

  const updateBranch = (updatedBranch: Branch) => {
    setBranches(prev => prev.map(b => (b.id === updatedBranch.id ? updatedBranch : b)));
    logAuditEvent('BRANCH_UPDATED', 'branches', updatedBranch.id, `Updated branch: ${updatedBranch.name}`);
    showToast(`Branch "${updatedBranch.name}" updated.`, 'success');
  };

  // Period control
  const updatePeriodStatus = (id: number, status: ReportingPeriod['status']) => {
    setPeriods(prev => prev.map(p => p.id === id ? { ...p, status } : p));
    logAuditEvent('REPORTING_PERIOD_STATUS_CHANGED', 'reporting_periods', id, `Set status of period #${id} to ${status}`);
    showToast(`Reporting period status updated to ${status}.`, 'info');
  };

  const createPeriod = (periodData: Omit<ReportingPeriod, 'id'>) => {
    const newPeriod: ReportingPeriod = {
      ...periodData,
      id: Date.now(),
    };
    setPeriods(prev => [...prev, newPeriod]);
    logAuditEvent('REPORTING_PERIOD_CREATED', 'reporting_periods', newPeriod.id, `Created ${newPeriod.label}`);
    showToast(`Reporting period "${newPeriod.label}" created.`, 'success');
  };

  const updateThresholds = (newThresholds: ThresholdConfig) => {
    setThresholds(newThresholds);
    logAuditEvent('THRESHOLDS_UPDATED', 'system_settings', 'GLOBAL', 'Updated performance status calculation thresholds');
    showToast('Performance thresholds updated successfully.', 'success');
  };

  // ============ PROMISE PLAN SYSTEM ============

  // Branch Manager (or Admin) submits a promise: total amount is auto-split across
  // working days of the chosen week/month, excluding Sundays. Goes live immediately.
  const addPromisePlan: AppContextType['addPromisePlan'] = ({
    branchId,
    kpiId,
    anchorDate,
    periodType,
    totalPromised,
  }) => {
    const kpi = kpis.find(k => k.id === kpiId);
    if (!kpi) throw new Error('Unknown KPI');
    if (!Number.isFinite(totalPromised) || totalPromised <= 0) {
      throw new Error('Promised amount must be greater than zero');
    }

    const range = resolvePeriodRange(anchorDate, periodType);
    const wdays = workingDaysBetween(range.startDate, range.endDate);
    if (wdays.length === 0) throw new Error('The selected window has no working days');

    // Upsert: replace an existing OPEN plan for same branch+kpi+window instead of duplicating
    let plans = [...promisePlans];
    const existingIdx = plans.findIndex(
      p => p.branchId === branchId && p.kpiId === kpiId && p.periodType === periodType &&
           p.startDate === range.startDate && p.endDate === range.endDate && todayISO() <= p.endDate
    );

    const dailyTarget = kpi.isCurrency ? roundMoney(totalPromised / wdays.length) : Math.max(1, Math.round(totalPromised / wdays.length));

    let saved: PromisePlan;
    if (existingIdx >= 0) {
      saved = {
        ...plans[existingIdx],
        totalPromised,
        workingDayCount: wdays.length,
        dailyTarget,
        status: 'Open',
        submittedByUserId: currentUser.id,
        submittedByName: currentUser.fullName,
        createdAt: new Date().toISOString(),
      };
      plans[existingIdx] = saved;
      logAuditEvent(
        'PROMISE_PLAN_UPDATED',
        'promise_plans',
        saved.id,
        `Updated ${periodType.toLowerCase()} promise for ${kpi.name}: ${totalPromised.toLocaleString()} over ${wdays.length} working days`
      );
    } else {
      saved = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        branchId,
        kpiId,
        periodType,
        startDate: range.startDate,
        endDate: range.endDate,
        totalPromised,
        workingDayCount: wdays.length,
        dailyTarget,
        status: 'Open',
        submittedByUserId: currentUser.id,
        submittedByName: currentUser.fullName,
        createdAt: new Date().toISOString(),
      };
      plans.push(saved);
      logAuditEvent(
        'PROMISE_PLAN_CREATED',
        'promise_plans',
        saved.id,
        `New ${periodType.toLowerCase()} promise for ${kpi.name}: ${totalPromised.toLocaleString()} split into ${wdays.length} daily targets of ${dailyTarget.toLocaleString()} (Sundays excluded)`
      );
    }

    setPromisePlans(plans);
    showToast(`Promise is live: ${dailyTarget.toLocaleString()} × ${wdays.length} working days.`, 'success');
    return saved;
  };

  const deletePromisePlan = (planId: number) => {
    const plan = promisePlans.find(p => p.id === planId);
    if (!plan) return;
    if (todayISO() > plan.endDate) {
      showToast('Closed promises cannot be deleted.', 'warning');
      return;
    }
    setPromisePlans(prev => prev.filter(p => p.id !== planId));
    logAuditEvent(
      'PROMISE_PLAN_DELETED',
      'promise_plans',
      planId,
      `Deleted open ${plan.periodType.toLowerCase()} promise (${plan.totalPromised.toLocaleString()}) for branch #${plan.branchId}`
    );
    showToast('Open promise removed.', 'info');
  };

  // Admin uploads a CBS daily file: every row is validated against the branch master
  // list (code first, then name). Accepted rows upsert into the actuals ledger.
  const uploadCbsBatch: AppContextType['uploadCbsBatch'] = ({ fileName, parsed }) => {
    const batch: CbsUploadBatch = {
      id: Date.now(),
      fileName,
      businessDate: parsed.accepted[0]?.date || todayISO(),
      uploadedByUserId: currentUser.id,
      uploadedByName: currentUser.fullName,
      uploadedAt: new Date().toISOString(),
      rowsTotal: parsed.rowsTotal,
      rowsAccepted: parsed.accepted.length,
      rowsRejected: parsed.rejected.length,
    };

    if (parsed.accepted.length > 0) {
      setCbsActuals(prev => {
        const map = new Map<string, CbsDailyActual>();
        prev.forEach(a => map.set(`${a.date}|${a.branchId}|${a.kpiId}`, a));
        parsed.accepted.forEach(r => {
          map.set(`${r.date}|${r.branchId}|${r.kpiId}`, {
            id: Date.now() + Math.floor(Math.random() * 100000),
            date: r.date,
            branchId: r.branchId,
            kpiId: r.kpiId,
            amount: r.amount,
            uploadId: batch.id,
          });
        });
        return Array.from(map.values());
      });
    }

    setCbsUploads(prev => [batch, ...prev]);
    logAuditEvent(
      'CBS_FILE_UPLOADED',
      'cbs_uploads',
      batch.id,
      `Uploaded "${fileName}": ${batch.rowsAccepted} rows accepted, ${batch.rowsRejected} rejected`,
      undefined,
      JSON.stringify({ accepted: batch.rowsAccepted, rejected: batch.rowsRejected })
    );
    return batch;
  };

  const deleteCbsBatch = (batchId: number) => {
    const batch = cbsUploads.find(b => b.id === batchId);
    if (!batch) return;
    setCbsUploads(prev => prev.filter(b => b.id !== batchId));
    setCbsActuals(prev => prev.filter(a => a.uploadId !== batchId));
    logAuditEvent(
      'CBS_UPLOAD_DELETED',
      'cbs_uploads',
      batchId,
      `Removed upload "${batch.fileName}" and its ${batch.rowsAccepted} actual entries`
    );
    showToast('Upload batch removed along with its daily figures.', 'info');
  };

  // Legacy-shaped records for the SELECTED promise window — powers all role dashboards
  // (KPI cards, DailyPaceChart, notes, follow-ups) with live promise/CBS data.
  const promiseKpiRecords = useMemo<CalculatedBranchKpi[]>(() => {
    const range = resolvePeriodRange(promiseAnchorDate, promiseWindowType);
    const out: CalculatedBranchKpi[] = [];

    promisePlans.forEach(plan => {
      if (plan.startDate !== range.startDate || plan.endDate !== range.endDate) return;
      const kpi = kpis.find(k => k.id === plan.kpiId);
      const branch = branches.find(b => b.id === plan.branchId);
      if (!kpi || !branch || !kpi.isActive) return;

      const perf = computePlanPerformance(plan, kpi, branch, cbsActuals, thresholds);

      const dailyEntries: Record<DayOfWeek, DailyProgress | undefined> = {
        Monday: undefined, Tuesday: undefined, Wednesday: undefined,
        Thursday: undefined, Friday: undefined, Saturday: undefined,
      };
      cbsActuals.forEach(a => {
        if (a.branchId !== plan.branchId || a.kpiId !== plan.kpiId) return;
        if (a.date < plan.startDate || a.date > plan.endDate) return;
        const dayName = fromISODate(a.date).toLocaleDateString('en-US', { weekday: 'long' }) as DayOfWeek;
        dailyEntries[dayName] = {
          id: a.id,
          commitmentId: plan.id,
          entryDate: a.date,
          dayOfWeek: dayName,
          dailyValue: a.amount,
          submittedByUserId: 0,
          recordedAt: '',
        };
      });

      out.push({
        commitment: {
          id: plan.id,
          periodId: 0,
          branchId: plan.branchId,
          kpiId: plan.kpiId,
          committedValue: plan.totalPromised,
          submittedByUserId: plan.submittedByUserId,
          submittedAt: plan.createdAt,
          status: 'Submitted',
        },
        kpi,
        branch,
        dailyEntries,
        cumulativeActual: perf.actualToDate,
        achievementPct: perf.achievementPct,
        gap: perf.actualToDate - plan.totalPromised,
        expectedPacePct: perf.expectedPacePct,
        paceVariance: perf.variancePct,
        status: calculatePerformanceStatus(perf.achievementPct, perf.expectedPacePct, thresholds),
        notes: notes.filter(n => n.commitmentId === plan.id),
        history: histories.filter(h => h.commitmentId === plan.id),
      });
    });

    return out.sort((a, b) => a.kpi.displayOrder - b.kpi.displayOrder);
  }, [promisePlans, cbsActuals, kpis, branches, notes, histories, thresholds, promiseAnchorDate, promiseWindowType]);

  // Live comparison of every promise vs CBS actuals (scoped to role happens in views)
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

  const resetDemoData = () => {
    const fresh = generateInitialCommitmentsAndProgress();
    setCommitments(fresh.commitments);
    setDailyProgress(fresh.dailyProgress);
    setNotes(fresh.notes);
    setHistories(fresh.histories);
    setAuditLogs(INITIAL_AUDIT_LOGS);
    setThresholds(INITIAL_THRESHOLDS);
    setBranches(INITIAL_BRANCHES);
    setKpis(INITIAL_KPIS);
    const freshPromise = generateInitialPromiseData();
    setPromisePlans(freshPromise.promisePlans);
    setCbsActuals(freshPromise.cbsActuals);
    setCbsUploads(freshPromise.cbsUploads);
    showToast('Demo dataset refreshed to initial standard baseline.', 'info');
  };

  // Filter branches based on logged-in user role
  const filteredBranches = useMemo(() => {
    if (currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'REGIONAL_DIRECTOR') {
      return branches;
    }
    if (currentUser.role === 'AREA_MANAGER') {
      return branches.filter(b => b.areaId === currentUser.assignedAreaId);
    }
    if (currentUser.role === 'CLUSTER_OFFICER' || currentUser.role === 'AREA_CLUSTER') {
      return branches.filter(b => b.clusterId === currentUser.assignedClusterId);
    }
    if (currentUser.role === 'BRANCH_MANAGER') {
      return branches.filter(b => b.id === (currentUser.assignedBranchId || 1));
    }
    return branches;
  }, [branches, currentUser]);

  // Compute calculated KPI records for all active commitments in current period
  const calculatedBranchKpis = useMemo(() => {
    const periodCommitments = commitments.filter(c => c.periodId === selectedPeriodId);
    const results: CalculatedBranchKpi[] = [];

    periodCommitments.forEach(commitment => {
      const branch = branches.find(b => b.id === commitment.branchId);
      const kpi = kpis.find(k => k.id === commitment.kpiId);
      if (branch && kpi && kpi.isActive) {
        results.push(
          computeBranchKpiRecord(
            commitment,
            kpi,
            branch,
            dailyProgress,
            notes,
            histories,
            thresholds
          )
        );
      }
    });

    return results;
  }, [commitments, selectedPeriodId, branches, kpis, dailyProgress, notes, histories, thresholds]);

  return (
    <AppContext.Provider
      value={{
        currentUser,
        setCurrentUser,
        isAuthenticated,
        login,
        logout,
        switchRole,
        allUsers,
        areas,
        clusters,
        branches,
        updateBranch,
        addBranch,
        kpis,
        addKpi,
        updateKpi,
        toggleKpiStatus,
        periods,
        selectedPeriodId,
        setSelectedPeriodId,
        activePeriod,
        updatePeriodStatus,
        createPeriod,
        commitments,
        dailyProgress,
        notes,
        histories,
        thresholds,
        updateThresholds,
        saveDailyProgress,
        submitWeeklyCommitment,
        requestCommitmentRevision,
        addSupervisorNote,
        auditLogs,
        logAuditEvent,
        calculatedBranchKpis,
        filteredBranches,
        promisePlans,
        promiseAnchorDate,
        setPromiseAnchorDate,
        promiseWindowType,
        setPromiseWindowType,
        promiseKpiRecords,
        addPromisePlan,
        deletePromisePlan,
        cbsActuals,
        cbsUploads,
        uploadCbsBatch,
        deleteCbsBatch,
        promisePerformance,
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
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
