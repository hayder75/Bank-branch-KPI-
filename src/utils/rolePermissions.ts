import { UserRole, User } from '../types';

export interface RolePermissionConfig {
  code: UserRole;
  title: string;
  category: 'Executive' | 'Supervisory' | 'Branch Operations' | 'Governance';
  description: string;
  badgeClass: string;
  accentColor: string;
  allowedTabs: ('dashboard' | 'branch-portal' | 'supervisor-portal' | 'promise-calendar' | 'promise-tracker' | 'upload-cbs' | 'admin-users' | 'reports' | 'admin-panel' | 'audit-trail' | 'my-cluster' | 'my-profile' | 'bm-profiles' | 'area-profile' | 'cluster-profile' | 'branch-oversight' | 'plan-cascade')[];
  defaultTab: 'dashboard' | 'branch-portal' | 'supervisor-portal' | 'promise-calendar' | 'promise-tracker' | 'upload-cbs' | 'admin-users' | 'reports' | 'admin-panel' | 'audit-trail' | 'my-cluster' | 'my-profile' | 'bm-profiles' | 'area-profile' | 'cluster-profile' | 'branch-oversight' | 'plan-cascade';
  canManageHierarchy: boolean;
  canConfigureKpis: boolean;
  canLockPeriods: boolean;
  canManageThresholds: boolean;
  canViewAllAreas: boolean;
  canViewSupervisorOversight: boolean;
  canPostSupervisorNotes: boolean;
  canSubmitWeeklyCommitments: boolean;
  canRequestCommitmentRevisions: boolean;
  canEnterDailyProgress: boolean;
  canAddBranchNotes: boolean;
  canViewAuditLogs: boolean;
  canExportReports: boolean;
  canMakePromise: boolean;
  canUploadCbs: boolean;
  canViewPromiseTracker: boolean;
}

export const ROLE_PERMISSIONS: Record<string, RolePermissionConfig> = {
  ADMIN: {
    code: 'ADMIN',
    title: 'Admin / System Admin',
    category: 'Governance',
    description: 'Complete system control over master KPI catalog, reporting week lockouts, organization hierarchy (3 Areas / 100 Branches), status threshold benchmarks, and cryptographic audit trails.',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800',
    accentColor: 'text-purple-600 dark:text-purple-400',
    allowedTabs: ['dashboard', 'branch-portal', 'supervisor-portal', 'promise-calendar', 'promise-tracker', 'upload-cbs', 'admin-users', 'reports', 'admin-panel', 'audit-trail', 'my-profile', 'bm-profiles', 'area-profile', 'cluster-profile', 'branch-oversight', 'plan-cascade'],
    defaultTab: 'admin-panel',
    canManageHierarchy: true,
    canConfigureKpis: true,
    canLockPeriods: true,
    canManageThresholds: true,
    canViewAllAreas: true,
    canViewSupervisorOversight: true,
    canPostSupervisorNotes: true,
    canSubmitWeeklyCommitments: true,
    canRequestCommitmentRevisions: true,
    canEnterDailyProgress: true,
    canAddBranchNotes: true,
    canViewAuditLogs: true,
    canExportReports: true,
    canMakePromise: true,
    canUploadCbs: true,
    canViewPromiseTracker: true,
  },
  SUPER_ADMIN: {
    code: 'SUPER_ADMIN',
    title: 'Admin / System Admin',
    category: 'Governance',
    description: 'Complete system control over master KPI catalog, reporting week lockouts, organization hierarchy (3 Areas / 100 Branches), status threshold benchmarks, and cryptographic audit trails.',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800',
    accentColor: 'text-purple-600 dark:text-purple-400',
    allowedTabs: ['dashboard', 'branch-portal', 'supervisor-portal', 'promise-calendar', 'promise-tracker', 'upload-cbs', 'admin-users', 'reports', 'admin-panel', 'audit-trail', 'my-profile', 'bm-profiles', 'area-profile', 'cluster-profile', 'branch-oversight', 'plan-cascade'],
    defaultTab: 'admin-panel',
    canManageHierarchy: true,
    canConfigureKpis: true,
    canLockPeriods: true,
    canManageThresholds: true,
    canViewAllAreas: true,
    canViewSupervisorOversight: true,
    canPostSupervisorNotes: true,
    canSubmitWeeklyCommitments: true,
    canRequestCommitmentRevisions: true,
    canEnterDailyProgress: true,
    canAddBranchNotes: true,
    canViewAuditLogs: true,
    canExportReports: true,
    canMakePromise: true,
    canUploadCbs: true,
    canViewPromiseTracker: true,
  },
  REGIONAL_DIRECTOR: {
    code: 'REGIONAL_DIRECTOR',
    title: 'Regional Director',
    category: 'Executive',
    description: 'Executive command center across Southern Region (3 Areas, 100 Branches). Monitors aggregate pace vs. target, identifies at-risk clusters, compares Area performance, and issues executive notes.',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
    accentColor: 'text-blue-600 dark:text-blue-400',
    allowedTabs: ['dashboard', 'supervisor-portal', 'branch-portal', 'promise-tracker', 'reports', 'audit-trail', 'my-profile', 'plan-cascade'],
    defaultTab: 'dashboard',
    canManageHierarchy: false,
    canConfigureKpis: false,
    canLockPeriods: false,
    canManageThresholds: false,
    canViewAllAreas: true,
    canViewSupervisorOversight: true,
    canPostSupervisorNotes: true,
    canSubmitWeeklyCommitments: false,
    canRequestCommitmentRevisions: false,
    canEnterDailyProgress: false,
    canAddBranchNotes: true,
    canViewAuditLogs: true,
    canExportReports: true,
    canMakePromise: false,
    canUploadCbs: false,
    canViewPromiseTracker: true,
  },
  AREA_MANAGER: {
    code: 'AREA_MANAGER',
    title: 'Area Manager',
    category: 'Supervisory',
    description: 'Supervisory command over assigned Area (30-40 Branches across multiple Clusters). Tracks area target gap, ranks branches, evaluates daily pace curves, and issues supervisory follow-up directives.',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
    accentColor: 'text-emerald-600 dark:text-emerald-400',
    allowedTabs: ['supervisor-portal', 'promise-tracker', 'reports', 'my-profile', 'area-profile', 'branch-oversight', 'plan-cascade'],
    defaultTab: 'supervisor-portal',
    canManageHierarchy: false,
    canConfigureKpis: false,
    canLockPeriods: false,
    canManageThresholds: false,
    canViewAllAreas: false,
    canViewSupervisorOversight: true,
    canPostSupervisorNotes: true,
    canSubmitWeeklyCommitments: false,
    canRequestCommitmentRevisions: false,
    canEnterDailyProgress: false,
    canAddBranchNotes: false,
    canViewAuditLogs: false,
    canExportReports: true,
    canMakePromise: false,
    canUploadCbs: false,
    canViewPromiseTracker: true,
  },
  AREA_CLUSTER: {
    code: 'AREA_CLUSTER',
    title: 'Area Cluster Officer',
    category: 'Supervisory',
    description: 'Direct field supervision over assigned Cluster of 10 branches. Continuously monitors daily progress, identifies behind-target branches, and guides branch managers with direct supervisory notes.',
    badgeClass: 'bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800',
    accentColor: 'text-cyan-600 dark:text-cyan-400',
    allowedTabs: ['supervisor-portal', 'promise-tracker', 'reports', 'my-cluster', 'my-profile', 'bm-profiles', 'cluster-profile'],
    defaultTab: 'supervisor-portal',
    canManageHierarchy: false,
    canConfigureKpis: false,
    canLockPeriods: false,
    canManageThresholds: false,
    canViewAllAreas: false,
    canViewSupervisorOversight: true,
    canPostSupervisorNotes: true,
    canSubmitWeeklyCommitments: true,
    canRequestCommitmentRevisions: false,
    canEnterDailyProgress: true,
    canAddBranchNotes: false,
    canViewAuditLogs: false,
    canExportReports: true,
    canMakePromise: true,
    canUploadCbs: false,
    canViewPromiseTracker: true,
  },
  CLUSTER_OFFICER: {
    code: 'CLUSTER_OFFICER',
    title: 'Area Cluster Officer',
    category: 'Supervisory',
    description: 'Direct field supervision over assigned Cluster of 10 branches. Continuously monitors daily progress, identifies behind-target branches, and guides branch managers with direct supervisory notes.',
    badgeClass: 'bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800',
    accentColor: 'text-cyan-600 dark:text-cyan-400',
    allowedTabs: ['supervisor-portal', 'promise-tracker', 'reports', 'my-cluster', 'cluster-profile', 'plan-cascade'],
    defaultTab: 'supervisor-portal',
    canManageHierarchy: false,
    canConfigureKpis: false,
    canLockPeriods: false,
    canManageThresholds: false,
    canViewAllAreas: false,
    canViewSupervisorOversight: true,
    canPostSupervisorNotes: true,
    canSubmitWeeklyCommitments: true,
    canRequestCommitmentRevisions: false,
    canEnterDailyProgress: true,
    canAddBranchNotes: false,
    canViewAuditLogs: false,
    canExportReports: true,
    canMakePromise: true,
    canUploadCbs: false,
    canViewPromiseTracker: true,
  },
  BRANCH_MANAGER: {
    code: 'BRANCH_MANAGER',
    title: 'Branch Manager',
    category: 'Branch Operations',
    description: 'Branch operational head. Submits weekly KPI commitments, reviews daily progress, logs operational explanations, initiates audited commitment revisions with reasons, and drives target achievement.',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    accentColor: 'text-amber-600 dark:text-amber-400',
    allowedTabs: ['branch-portal', 'promise-calendar', 'reports', 'my-profile', 'bm-profiles', 'plan-cascade'],
    defaultTab: 'branch-portal',
    canManageHierarchy: false,
    canConfigureKpis: false,
    canLockPeriods: false,
    canManageThresholds: false,
    canViewAllAreas: false,
    canViewSupervisorOversight: false,
    canPostSupervisorNotes: false,
    canSubmitWeeklyCommitments: true,
    canRequestCommitmentRevisions: true,
    canEnterDailyProgress: true,
    canAddBranchNotes: true,
    canViewAuditLogs: false,
    canExportReports: true,
    canMakePromise: true,
    canUploadCbs: false,
    canViewPromiseTracker: false,
  },
};

export function getRoleConfig(role: UserRole): RolePermissionConfig {
  return ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS.BRANCH_MANAGER;
}

export function isTabAllowed(role: UserRole, tab: string): boolean {
  const config = getRoleConfig(role);
  return config.allowedTabs.includes(tab as any);
}
