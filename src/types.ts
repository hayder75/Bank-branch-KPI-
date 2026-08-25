export type UserRole = 
  | 'ADMIN'
  | 'SUPER_ADMIN' 
  | 'REGIONAL_DIRECTOR' 
  | 'AREA_MANAGER' 
  | 'AREA_CLUSTER'
  | 'CLUSTER_OFFICER' 
  | 'BRANCH_MANAGER'
  | 'BRANCH_STAFF';

export type ViewDensityMode = 'mobile-friendly' | 'compact';

export interface User {
  id: number;
  username: string;
  fullName: string;
  email: string;
  role: UserRole;
  assignedAreaId?: number;
  assignedClusterId?: number;
  assignedBranchId?: number;
  phone?: string;
  avatarUrl?: string;
}

export interface Area {
  id: number;
  code: string;
  name: string;
  managerUserId: number;
  managerName: string;
  branchCount: number;
  description?: string;
}

export interface Cluster {
  id: number;
  areaId: number;
  code: string;
  name: string;
  officerUserId: number;
  officerName: string;
  branchCount: number;
}

export interface Branch {
  id: number;
  code: string;
  name: string;
  areaId: number;
  clusterId: number;
  tier: 'Grade 1' | 'Grade 2' | 'Grade 3' | 'Grade 4' | 'Special';
  city: string;
  managerUserId: number;
  managerName: string;
  managerPhone: string;
  isActive: boolean;
}

export type KpiCategory = 'Deposit' | 'Credit & Loans' | 'Customer & Growth' | 'Digital Banking' | 'Operations';
export type KpiUnit = 'ETB' | 'Count' | 'Ratio' | 'Percentage';
export type KpiCalculationType = 'SUM_DAILY' | 'LATEST_SNAPSHOT' | 'AVERAGE';

export interface KpiDefinition {
  id: number;
  code: string;
  name: string;
  category: KpiCategory;
  unit: KpiUnit;
  calculationType: KpiCalculationType;
  requiresDailyEntry: boolean;
  displayOrder: number;
  isActive: boolean;
  description: string;
  isCurrency: boolean;
}

export type PeriodStatus = 'Draft' | 'Open' | 'Locked' | 'Closed';

export interface ReportingPeriod {
  id: number;
  year: number;
  weekNumber: number;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  commitmentDeadline: string; // ISO string
  status: PeriodStatus;
  label: string; // e.g. "Week 34 (Aug 18 - Aug 23, 2026)"
}

export type CommitmentStatus = 'Draft' | 'Submitted' | 'Approved' | 'Revised' | 'Locked';

export interface WeeklyCommitment {
  id: number;
  periodId: number;
  branchId: number;
  kpiId: number;
  committedValue: number;
  submittedByUserId: number;
  submittedAt: string;
  status: CommitmentStatus;
  notes?: string;
}

export type DayOfWeek = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';

export interface DailyProgress {
  id: number;
  commitmentId: number;
  entryDate: string; // YYYY-MM-DD
  dayOfWeek: DayOfWeek;
  dailyValue: number;
  submittedByUserId: number;
  recordedAt: string;
}

export type NoteType = 'BRANCH_MANAGER_NOTE' | 'SUPERVISOR_FOLLOW_UP' | 'EXECUTIVE_FLAG';

export interface ProgressNote {
  id: number;
  commitmentId: number;
  authorUserId: number;
  authorName: string;
  authorRole: UserRole;
  noteType: NoteType;
  entryDate: string;
  content: string;
  createdAt: string;
}

export interface CommitmentHistory {
  id: number;
  commitmentId: number;
  oldValue: number;
  newValue: number;
  changedByUserId: number;
  changedByName: string;
  reason: string;
  createdAt: string;
}

export interface AuditLog {
  id: number;
  userId: number;
  userName: string;
  userRole: UserRole;
  action: string;
  entityType: string;
  entityId: number | string;
  details: string;
  oldState?: string;
  newState?: string;
  ipAddress: string;
  createdAt: string;
}

export type PerformanceStatus = 'EXCEEDED' | 'ON_TRACK' | 'AT_RISK' | 'BEHIND_TARGET';

export interface ThresholdConfig {
  exceededMinPct: number;      // e.g. 100% or pace >= +15%
  onTrackMinVariance: number;  // e.g. >= -5% from expected
  atRiskMinVariance: number;   // e.g. >= -15% from expected
  // < -15% is Behind Target
  expectedPaceMon: number;     // 20%
  expectedPaceTue: number;     // 40%
  expectedPaceWed: number;     // 60%
  expectedPaceThu: number;     // 80%
  expectedPaceFri: number;     // 100%
  expectedPaceSat: number;     // 100%
}

export interface CalculatedBranchKpi {
  commitment: WeeklyCommitment;
  kpi: KpiDefinition;
  branch: Branch;
  dailyEntries: Record<DayOfWeek, DailyProgress | undefined>;
  cumulativeActual: number;
  achievementPct: number;
  gap: number;
  expectedPacePct: number;
  paceVariance: number;
  status: PerformanceStatus;
  notes: ProgressNote[];
  history: CommitmentHistory[];
}
