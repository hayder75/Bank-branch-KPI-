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
  PromisePlan,
  PromisePeriodType,
  CbsDailyActual,
  CbsUploadBatch,
} from '../types';
import { UserRole } from '../types';
import { ORG_AREAS, ORG_CLUSTERS, ORG_BRANCHES } from './orgData';
import { resolvePeriodRange, workingDaysBetween, roundMoney, todayISO, addDays } from '../utils/promiseEngine';

export const INITIAL_THRESHOLDS: ThresholdConfig = {
  exceededMinPct: 100,
  onTrackMinVariance: -5,
  atRiskMinVariance: -15,
  expectedPaceMon: 20,
  expectedPaceTue: 40,
  expectedPaceWed: 60,
  expectedPaceThu: 80,
  expectedPaceFri: 100,
  expectedPaceSat: 100,
};

export const INITIAL_USERS: User[] = [
  // 1. Admin
  {
    id: 1,
    username: 'admin',
    fullName: 'Solomon Bekele',
    email: 'admin.solomon@bank.et',
    role: 'ADMIN',
    phone: '+251 911 234 567',
  },
  // 2. Regional Director
  {
    id: 2,
    username: 'rd.dagnachew',
    fullName: 'Dr. Dagnachew Assefa',
    email: 'rd.dagnachew@bank.et',
    role: 'REGIONAL_DIRECTOR',
    phone: '+251 911 345 678',
  },
  // 3-5. Area Managers (South Region: Habtamu / Shamil / Yonas)
  {
    id: 3,
    username: 'am.habtamu',
    fullName: 'Habtamu',
    email: 'habtamu.a@bank.et',
    role: 'AREA_MANAGER',
    assignedAreaId: 1,
    phone: '+251 911 456 789',
  },
  {
    id: 4,
    username: 'am.shamil',
    fullName: 'Shamil',
    email: 'shamil.a@bank.et',
    role: 'AREA_MANAGER',
    assignedAreaId: 2,
    phone: '+251 911 567 890',
  },
  {
    id: 5,
    username: 'am.yonas',
    fullName: 'Yonas',
    email: 'yonas.a@bank.et',
    role: 'AREA_MANAGER',
    assignedAreaId: 3,
    phone: '+251 911 678 901',
  },
  // 6-16. Cluster Officers (from CBS master data)
  ...ORG_CLUSTERS.map((c, i) => ({
    id: c.officerUserId,
    username: `co.${c.officerName.toLowerCase().replace(/\s+/g, '.')}`,
    fullName: c.officerName,
    email: `${c.officerName.toLowerCase().replace(/\s+/g, '.')}.co@bank.et`,
    role: (i % 2 === 0 ? 'AREA_CLUSTER' : 'CLUSTER_OFFICER') as UserRole,
    assignedAreaId: c.areaId,
    assignedClusterId: c.id,
    phone: `+251 912 ${String(100 + i * 11).padStart(3, '0')} ${String(200 + i * 7).padStart(3, '0')}`,
  })),
  // 17-20. Branch Managers — the last level of the hierarchy
  {
    id: 17,
    username: 'bm.ahmed',
    fullName: 'Ahmed Mohammed',
    email: 'ahmed.m@bank.et',
    role: 'BRANCH_MANAGER',
    assignedAreaId: 1,
    assignedClusterId: 6,
    assignedBranchId: 52, // Hawassa Branch (code 191932)
    phone: '+251 913 777 888',
  },
  {
    id: 18,
    username: 'bm.senait',
    fullName: 'Senait Desta',
    email: 'senait.d@bank.et',
    role: 'BRANCH_MANAGER',
    assignedAreaId: 1,
    assignedClusterId: 6,
    assignedBranchId: 32, // Dilla Branch (code 85415)
    phone: '+251 913 888 999',
  },
  {
    id: 19,
    username: 'bm.mulugeta',
    fullName: 'Mulugeta Kebede',
    email: 'mulugeta.k@bank.et',
    role: 'BRANCH_MANAGER',
    assignedAreaId: 1,
    assignedClusterId: 7,
    assignedBranchId: 83, // Shashemene Branch
    phone: '+251 913 123 456',
  },
  {
    id: 20,
    username: 'bm.chala',
    fullName: 'Chala Gemechu',
    email: 'chala.g@bank.et',
    role: 'BRANCH_MANAGER',
    assignedAreaId: 1,
    assignedClusterId: 6,
    assignedBranchId: 54, // Hawassa Menaharia
    phone: '+251 913 234 567',
  }
];

export const INITIAL_AREAS: Area[] = ORG_AREAS;

export const INITIAL_CLUSTERS: Cluster[] = ORG_CLUSTERS;

export const INITIAL_BRANCHES: Branch[] = ORG_BRANCHES;

// Helper arrays removed — branches now come from the real CBS master list (orgData.ts).

export const INITIAL_KPIS: KpiDefinition[] = [
  {
    id: 1,
    code: 'CONV_DEP',
    name: 'Conventional Deposit',
    category: 'Deposit',
    unit: 'ETB',
    calculationType: 'SUM_DAILY',
    requiresDailyEntry: true,
    displayOrder: 1,
    isActive: true,
    description: 'Incremental growth in conventional savings, current, and time deposit balances.',
    isCurrency: true
  },
  {
    id: 2,
    code: 'IFB_DEP',
    name: 'Interest-Free Banking (IFB) Deposit',
    category: 'Deposit',
    unit: 'ETB',
    calculationType: 'SUM_DAILY',
    requiresDailyEntry: true,
    displayOrder: 2,
    isActive: true,
    description: 'Incremental growth in Sharia-compliant Wadiah, Amanah and Mudarabah accounts.',
    isCurrency: true
  },
  {
    id: 3,
    code: 'LOAN_REC',
    name: 'Loan Recovery & Collection',
    category: 'Credit & Loans',
    unit: 'ETB',
    calculationType: 'SUM_DAILY',
    requiresDailyEntry: true,
    displayOrder: 3,
    isActive: true,
    description: 'Recovery of non-performing loans and scheduled weekly amortization collections.',
    isCurrency: true
  },
  {
    id: 4,
    code: 'LOAN_DISB',
    name: 'New Loan Disbursement',
    category: 'Credit & Loans',
    unit: 'ETB',
    calculationType: 'SUM_DAILY',
    requiresDailyEntry: true,
    displayOrder: 4,
    isActive: true,
    description: 'Disbursed retail, SME, and commercial credit facility volumes.',
    isCurrency: true
  },
  {
    id: 5,
    code: 'NEW_CUST',
    name: 'New Customer Acquisition',
    category: 'Customer & Growth',
    unit: 'Count',
    calculationType: 'SUM_DAILY',
    requiresDailyEntry: true,
    displayOrder: 5,
    isActive: true,
    description: 'Total newly onboarded KYC-verified personal and business accounts.',
    isCurrency: false
  },
  {
    id: 6,
    code: 'DIGITAL_TXN',
    name: 'Digital Banking Onboarding',
    category: 'Digital Banking',
    unit: 'Count',
    calculationType: 'SUM_DAILY',
    requiresDailyEntry: true,
    displayOrder: 6,
    isActive: true,
    description: 'New mobile banking app activations, USSD registrations, and Debit cards issued.',
    isCurrency: false
  }
];

export const INITIAL_PERIODS: ReportingPeriod[] = [
  {
    id: 1,
    year: 2026,
    weekNumber: 34,
    startDate: '2026-08-18',
    endDate: '2026-08-23',
    commitmentDeadline: '2026-08-18T10:00:00.000Z',
    status: 'Open',
    label: 'Week 34 (Aug 18 - Aug 23, 2026) - Current'
  },
  {
    id: 2,
    year: 2026,
    weekNumber: 33,
    startDate: '2026-08-11',
    endDate: '2026-08-16',
    commitmentDeadline: '2026-08-11T10:00:00.000Z',
    status: 'Closed',
    label: 'Week 33 (Aug 11 - Aug 16, 2026) - Closed'
  },
  {
    id: 3,
    year: 2026,
    weekNumber: 32,
    startDate: '2026-08-04',
    endDate: '2026-08-09',
    commitmentDeadline: '2026-08-04T10:00:00.000Z',
    status: 'Closed',
    label: 'Week 32 (Aug 04 - Aug 09, 2026) - Closed'
  },
  {
    id: 4,
    year: 2026,
    weekNumber: 35,
    startDate: '2026-08-25',
    endDate: '2026-08-30',
    commitmentDeadline: '2026-08-25T10:00:00.000Z',
    status: 'Draft',
    label: 'Week 35 (Aug 25 - Aug 30, 2026) - Upcoming'
  }
];

// Sample data removed — system starts clean. Branch Managers create their own promises,
// Admin uploads real CBS files, and every number shown afterwards comes from those actions.
export function generateInitialCommitmentsAndProgress(): {
  commitments: WeeklyCommitment[];
  dailyProgress: DailyProgress[];
  notes: ProgressNote[];
  histories: CommitmentHistory[];
} {
  /* SAMPLE DATA DISABLED
  const commitments: WeeklyCommitment[] = [];
  const dailyProgress: DailyProgress[] = [];
  const notes: ProgressNote[] = [];
  const histories: CommitmentHistory[] = [];

  let commitmentIdCounter = 1;
  let progressIdCounter = 1;
  let noteIdCounter = 1;

  // Specific high-profile data for Hawassa Main (Branch 1) matching user's spec:
  // Conventional Deposit: 5M committed, actual 4.2M (84%, At Risk), Mon 800k, Tue 900k, Wed 1100k, Thu 1300k, Fri 100k
  // IFB Deposit: 2M committed, actual 2.2M (110%, Exceeded)
  INITIAL_BRANCHES.forEach((branch) => {
    INITIAL_KPIS.forEach((kpi) => {
      const cId = commitmentIdCounter++;
      let committedVal = 0;
      
      if (kpi.code === 'CONV_DEP') {
        committedVal = branch.id === 1 ? 5000000 : branch.tier === 'Grade 1' ? 4500000 : branch.tier === 'Grade 2' ? 3000000 : 2000000;
      } else if (kpi.code === 'IFB_DEP') {
        committedVal = branch.id === 1 ? 2000000 : branch.tier === 'Grade 1' ? 1800000 : branch.tier === 'Grade 2' ? 1200000 : 800000;
      } else if (kpi.code === 'LOAN_REC') {
        committedVal = branch.tier === 'Grade 1' ? 1500000 : 800000;
      } else if (kpi.code === 'LOAN_DISB') {
        committedVal = branch.tier === 'Grade 1' ? 3500000 : 1500000;
      } else if (kpi.code === 'NEW_CUST') {
        committedVal = branch.tier === 'Grade 1' ? 250 : 120;
      } else if (kpi.code === 'DIGITAL_TXN') {
        committedVal = branch.tier === 'Grade 1' ? 180 : 90;
      }

      // Add commitment record
      commitments.push({
        id: cId,
        periodId: 1, // Week 34
        branchId: branch.id,
        kpiId: kpi.id,
        committedValue: committedVal,
        submittedByUserId: branch.managerUserId,
        submittedAt: '2026-08-18T08:30:00.000Z',
        status: 'Submitted',
        notes: branch.id === 1 ? 'Target aligned with regional deposit mobilization campaign' : undefined,
      });

      // Daily progress simulation (Friday is current active day)
      const days: { day: DailyProgress['dayOfWeek']; date: string; factor: number }[] = [
        { day: 'Monday', date: '2026-08-18', factor: 0.18 },
        { day: 'Tuesday', date: '2026-08-19', factor: 0.20 },
        { day: 'Wednesday', date: '2026-08-20', factor: 0.22 },
        { day: 'Thursday', date: '2026-08-21', factor: 0.24 },
        { day: 'Friday', date: '2026-08-22', factor: 0.16 },
      ];

      // Exact values for Hawassa Main Conventional Deposit
      if (branch.id === 1 && kpi.code === 'CONV_DEP') {
        const customVals = [800000, 900000, 1100000, 1300000, 100000];
        days.forEach((d, idx) => {
          dailyProgress.push({
            id: progressIdCounter++,
            commitmentId: cId,
            entryDate: d.date,
            dayOfWeek: d.day,
            dailyValue: customVals[idx],
            submittedByUserId: branch.managerUserId,
            recordedAt: `${d.date}T16:45:00.000Z`,
          });
        });

        // Add Branch Manager note & Supervisor note
        notes.push({
          id: noteIdCounter++,
          commitmentId: cId,
          authorUserId: branch.managerUserId,
          authorName: 'Ahmed Mohammed',
          authorRole: 'BRANCH_MANAGER',
          noteType: 'BRANCH_MANAGER_NOTE',
          entryDate: '2026-08-21',
          content: 'Large corporate deposit from Hawassa Industrial Park processed on Thursday afternoon.',
          createdAt: '2026-08-21T16:50:00.000Z',
        });

        notes.push({
          id: noteIdCounter++,
          commitmentId: cId,
          authorUserId: 6,
          authorName: 'Segni', // Cluster Officer (CBS master data)
          authorRole: 'CLUSTER_OFFICER',
          noteType: 'SUPERVISOR_FOLLOW_UP',
          entryDate: '2026-08-22',
          content: 'Cluster Officer monitoring: Branch is at 84% on Friday; follow-up requested on remaining 800K gap before Saturday close.',
          createdAt: '2026-08-22T09:15:00.000Z',
        });

      } else if (branch.id === 1 && kpi.code === 'IFB_DEP') {
        // Exceeded: 2.2M total on 2M commitment
        const customVals = [450000, 500000, 550000, 400000, 300000];
        days.forEach((d, idx) => {
          dailyProgress.push({
            id: progressIdCounter++,
            commitmentId: cId,
            entryDate: d.date,
            dayOfWeek: d.day,
            dailyValue: customVals[idx],
            submittedByUserId: branch.managerUserId,
            recordedAt: `${d.date}T16:45:00.000Z`,
          });
        });
      } else {
        // Deterministic pseudo-random variation per branch to generate realistic distribution
        // (Area 1 ~78%, Area 2 ~64%, Area 3 ~59%)
        const areaModifier = branch.areaId === 1 ? 0.82 : branch.areaId === 2 ? 0.68 : 0.62;
        const branchVariance = 0.85 + (((branch.id * 17) % 35) / 100);
        const achievementTarget = areaModifier * branchVariance;

        days.forEach((d, idx) => {
          // Mon to Fri
          const dayPortion = (committedVal * achievementTarget * d.factor);
          const roundedVal = kpi.isCurrency 
            ? Math.round(dayPortion / 1000) * 1000 
            : Math.max(1, Math.round(dayPortion));
          
          dailyProgress.push({
            id: progressIdCounter++,
            commitmentId: cId,
            entryDate: d.date,
            dayOfWeek: d.day,
            dailyValue: roundedVal,
            submittedByUserId: branch.managerUserId,
            recordedAt: `${d.date}T17:00:00.000Z`,
          });
        });

        // Add sample note on some branches
        if (branch.id % 7 === 0 && kpi.id === 1) {
          notes.push({
            id: noteIdCounter++,
            commitmentId: cId,
            authorUserId: branch.managerUserId,
            authorName: branch.managerName,
            authorRole: 'BRANCH_MANAGER',
            noteType: 'BRANCH_MANAGER_NOTE',
            entryDate: '2026-08-20',
            content: 'Market day collection underway; merchant volume strong.',
            createdAt: '2026-08-20T16:30:00.000Z',
          });
        }
      }
    });
  });

  // Seed sample revision history
  histories.push({
    id: 1,
    commitmentId: 1,
    oldValue: 4500000,
    newValue: 5000000,
    changedByUserId: 17,
    changedByName: 'Ahmed Mohammed',
    reason: 'Upward adjustment after confirming institutional client commitment from Hawassa University payroll contract.',
    createdAt: '2026-08-18T09:45:00.000Z',
  });

  return { commitments, dailyProgress, notes, histories };
  END OF SAMPLE DATA DISABLED */
  return { commitments: [], dailyProgress: [], notes: [], histories: [] };
}

export const INITIAL_AUDIT_LOGS: AuditLog[] = [];

// ============================================================
// PROMISE PLAN + CBS ACTUALS STARTER DATA
// Six branches across all three areas hold weekly promises (Conventional
// + IFB Deposit) and three days of CBS actuals each, with different
// performance personalities so the hierarchy views are meaningful:
//   RD sees region aggregates · Area/Cluster see their scope · BM sees own.
// Every other branch stays registered at zero for future onboarding.
// ============================================================

export function generateInitialPromiseData(): {
  promisePlans: PromisePlan[];
  cbsActuals: CbsDailyActual[];
  cbsUploads: CbsUploadBatch[];
} {
  const promisePlans: PromisePlan[] = [];
  const cbsActuals: CbsDailyActual[] = [];
  const cbsUploads: CbsUploadBatch[] = [];

  const today = todayISO();

  // Current week window (Mon -> Sat, Sundays excluded)
  const range = resolvePeriodRange(today, 'WEEKLY');
  const wdays = workingDaysBetween(range.startDate, range.endDate);
  if (wdays.length === 0 || wdays.length < 3) return { promisePlans, cbsActuals, cbsUploads };

  let planId = 1;
  let actualId = 1;
  let batchId = 1;

  // Weekly plan sizes per tier (matching what the app itself would compute)
  const weeklyByTier: Record<Branch['tier'], { conv: number; ifb: number }> = {
    'Grade 1': { conv: 20_000_000, ifb: 1_000_000 },
    'Grade 2': { conv: 12_000_000, ifb: 700_000 },
    'Grade 3': { conv: 7_000_000, ifb: 400_000 },
    'Grade 4': { conv: 5_000_000, ifb: 300_000 },
    'Special': { conv: 24_000_000, ifb: 1_400_000 },
  };

  // Seed personalities: [name match, area spread, daily-fill multipliers for CONV and IFB on Mon/Tue/Wed]
  // null = that KPI was NOT reported to CBS that day ("they didn't fill the money")
  type SeedSpec = {
    nameIncludes: string;
    convFills: [number | null, number | null, number | null];
    ifbFills: [number | null, number | null, number | null];
    convTotal?: number;
    ifbTotal?: number;
  };

  const seedSpecs: SeedSpec[] = [
    // Area 1 — Habtamu
    { nameIncludes: 'Hawassa', convFills: [1.05, 0.63, null], ifbFills: [1.02, null, 0.9] },                   // the working branch (exact 20M / 1M)
    { nameIncludes: 'Dilla', convFills: [1.18, 1.22, 1.15], ifbFills: [1.1, 1.25, 1.2] },                      // exceeding everywhere
    { nameIncludes: 'Shashemene', convFills: [0.98, 1.02, 0.95], ifbFills: [0.95, 1.0, 0.98] },                // riding the pace line
    // Area 2 — Shamil
    { nameIncludes: 'Abaro', convFills: [0.45, null, null], ifbFills: [null, null, 0.3] },                     // barely reporting
    { nameIncludes: 'Abosto', convFills: [0.9, 0.75, null], ifbFills: [0.8, null, 0.7] },                      // slipping behind
    // Area 3 — Yonas
    { nameIncludes: 'Agarfa', convFills: [1.25, 1.18, 1.3], ifbFills: [1.2, 1.28, 1.15] },                     // star of Yonas area
  ];

  seedSpecs.forEach(spec => {
    const branch = INITIAL_BRANCHES.find(b => b.name.toLowerCase().includes(spec.nameIncludes.toLowerCase()));
    if (!branch) return;

    const base = weeklyByTier[branch.tier] || weeklyByTier['Grade 3'];
    const convTotal = spec.convTotal ?? base.conv;
    const ifbTotal = spec.ifbTotal ?? base.ifb;

    // Two weekly promises (CONV_DEP = kpi 1, IFB_DEP = kpi 2), live immediately
    ([{ kpiId: 1, total: convTotal }, { kpiId: 2, total: ifbTotal }] as const).forEach(({ kpiId, total }) => {
      const dailyTarget = roundMoney(total / wdays.length);
      promisePlans.push({
        id: planId++,
        branchId: branch.id,
        kpiId,
        periodType: 'WEEKLY',
        startDate: range.startDate,
        endDate: range.endDate,
        totalPromised: total,
        workingDayCount: wdays.length,
        dailyTarget,
        status: 'Open',
        submittedByUserId: branch.managerUserId,
        submittedByName: branch.managerName,
        createdAt: `${range.startDate}T08:30:00.000Z`,
      });
    });

    // Three days of CBS actuals following the personality pattern
    const fillsByKpi: Record<number, (number | null)[]> = { 1: spec.convFills, 2: spec.ifbFills };
    [0, 1, 2].forEach(dayIdx => {
      const day = wdays[dayIdx];
      if (!day || day > today) return;
      ([1, 2] as const).forEach(kpiId => {
        const mult = fillsByKpi[kpiId][dayIdx];
        if (mult === null || mult <= 0) return;
        const plan = promisePlans.find(p => p.branchId === branch.id && p.kpiId === kpiId);
        if (!plan) return;
        cbsActuals.push({
          id: actualId++,
          date: day,
          branchId: branch.id,
          kpiId,
          amount: roundMoney(plan.dailyTarget * mult),
          uploadId: batchId,
        });
      });
    });
  });

  // One admin upload batch per business day covering the seeded branches
  [0, 1, 2].forEach(dayIdx => {
    const day = wdays[dayIdx];
    if (!day || day > today) return;
    const dayFigures = cbsActuals.filter(a => a.date === day).length;
    if (dayFigures === 0) return;
    cbsUploads.push({
      id: batchId++,
      fileName: `CBS_Deposit_Export_${day}.xlsx`,
      businessDate: day,
      uploadedByUserId: 1,
      uploadedByName: 'Solomon Bekele',
      uploadedAt: `${day}T18:10:00.000Z`,
      rowsTotal: ORG_BRANCHES.length,
      rowsAccepted: dayFigures,
      rowsRejected: 0,
    });
  });

  return { promisePlans, cbsActuals, cbsUploads };
}
