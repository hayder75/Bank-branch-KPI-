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
  ThresholdConfig 
} from '../types';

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
  // 3. Area Manager
  {
    id: 3,
    username: 'am.tariku',
    fullName: 'Tariku Mengistu',
    email: 'tariku.m@bank.et',
    role: 'AREA_MANAGER',
    assignedAreaId: 1,
    phone: '+251 911 456 789',
  },
  {
    id: 4,
    username: 'am.almaz',
    fullName: 'Almaz Wolde',
    email: 'almaz.w@bank.et',
    role: 'AREA_MANAGER',
    assignedAreaId: 2,
    phone: '+251 911 567 890',
  },
  {
    id: 5,
    username: 'am.kassahun',
    fullName: 'Kassahun Tadesse',
    email: 'kassahun.t@bank.et',
    role: 'AREA_MANAGER',
    assignedAreaId: 3,
    phone: '+251 911 678 901',
  },
  // 4. Area Cluster / Cluster Officer
  {
    id: 6,
    username: 'co.john',
    fullName: 'John Haile',
    email: 'john.h@bank.et',
    role: 'AREA_CLUSTER',
    assignedAreaId: 1,
    assignedClusterId: 1,
    phone: '+251 912 111 222',
  },
  {
    id: 7,
    username: 'co.samuel',
    fullName: 'Samuel Geda',
    email: 'samuel.g@bank.et',
    role: 'AREA_CLUSTER',
    assignedAreaId: 1,
    assignedClusterId: 2,
    phone: '+251 912 333 444',
  },
  {
    id: 8,
    username: 'co.helen',
    fullName: 'Helen Berhanu',
    email: 'helen.b@bank.et',
    role: 'AREA_CLUSTER',
    assignedAreaId: 2,
    assignedClusterId: 5,
    phone: '+251 912 555 666',
  },
  // 5. Branch Manager
  {
    id: 9,
    username: 'bm.ahmed',
    fullName: 'Ahmed Mohammed',
    email: 'ahmed.m@bank.et',
    role: 'BRANCH_MANAGER',
    assignedAreaId: 1,
    assignedClusterId: 1,
    assignedBranchId: 1, // Hawassa Main Branch
    phone: '+251 913 777 888',
  },
  {
    id: 10,
    username: 'bm.senait',
    fullName: 'Senait Desta',
    email: 'senait.d@bank.et',
    role: 'BRANCH_MANAGER',
    assignedAreaId: 1,
    assignedClusterId: 1,
    assignedBranchId: 2, // Tabor Branch
    phone: '+251 913 888 999',
  },
  {
    id: 11,
    username: 'bm.mulugeta',
    fullName: 'Mulugeta Kebede',
    email: 'mulugeta.k@bank.et',
    role: 'BRANCH_MANAGER',
    assignedAreaId: 2,
    assignedClusterId: 5,
    assignedBranchId: 31, // Wolaita Sodo Branch
    phone: '+251 913 123 456',
  },
  {
    id: 12,
    username: 'bm.chala',
    fullName: 'Chala Gemechu',
    email: 'chala.g@bank.et',
    role: 'BRANCH_MANAGER',
    assignedAreaId: 3,
    assignedClusterId: 9,
    assignedBranchId: 61, // Moyale Border Branch
    phone: '+251 913 234 567',
  },
  // 6. Branch Staff / Maker
  {
    id: 13,
    username: 'bs.bethlehem',
    fullName: 'Bethlehem Tadesse',
    email: 'bethlehem.t@bank.et',
    role: 'BRANCH_STAFF',
    assignedAreaId: 1,
    assignedClusterId: 1,
    assignedBranchId: 1, // Hawassa Main Branch CSO / Maker
    phone: '+251 914 112 233',
  },
  {
    id: 14,
    username: 'bs.yared',
    fullName: 'Yared Alemayehu',
    email: 'yared.a@bank.et',
    role: 'BRANCH_STAFF',
    assignedAreaId: 1,
    assignedClusterId: 1,
    assignedBranchId: 2, // Tabor Branch Officer
    phone: '+251 914 223 344',
  },
  {
    id: 15,
    username: 'bs.tigist',
    fullName: 'Tigist Haile',
    email: 'tigist.h@bank.et',
    role: 'BRANCH_STAFF',
    assignedAreaId: 2,
    assignedClusterId: 5,
    assignedBranchId: 31, // Wolaita Sodo Branch Staff
    phone: '+251 914 334 455',
  }
];

export const INITIAL_AREAS: Area[] = [
  {
    id: 1,
    code: 'AREA-01',
    name: 'Area 1 - Central Rift Valley',
    managerUserId: 3,
    managerName: 'Tariku Mengistu',
    branchCount: 30,
    description: 'Covering Hawassa Metro, Sidama Highlands, Gedeo, and Halaba zones.'
  },
  {
    id: 2,
    code: 'AREA-02',
    name: 'Area 2 - Western Highlands & Lakes',
    managerUserId: 4,
    managerName: 'Almaz Wolde',
    branchCount: 30,
    description: 'Covering Wolaita, Gamo, Gofa, South Omo, and Basketo zones.'
  },
  {
    id: 3,
    code: 'AREA-03',
    name: 'Area 3 - Southern Border & Commercial',
    managerUserId: 5,
    managerName: 'Kassahun Tadesse',
    branchCount: 40,
    description: 'Covering Borana, Guji, West Guji, Liben, and Southern Frontier corridors.'
  }
];

export const INITIAL_CLUSTERS: Cluster[] = [
  // Area 1 Clusters (4 clusters, 30 branches total: 8, 8, 7, 7)
  { id: 1, areaId: 1, code: 'CLUST-1A', name: 'Hawassa Metro Cluster', officerUserId: 6, officerName: 'John Haile', branchCount: 8 },
  { id: 2, areaId: 1, code: 'CLUST-1B', name: 'Sidama North Cluster', officerUserId: 7, officerName: 'Samuel Geda', branchCount: 8 },
  { id: 3, areaId: 1, code: 'CLUST-1C', name: 'Gedeo & Dilla Corridor Cluster', officerUserId: 6, officerName: 'John Haile', branchCount: 7 },
  { id: 4, areaId: 1, code: 'CLUST-1D', name: 'Halaba & West Arsi Cluster', officerUserId: 7, officerName: 'Samuel Geda', branchCount: 7 },

  // Area 2 Clusters (4 clusters, 30 branches total: 8, 8, 7, 7)
  { id: 5, areaId: 2, code: 'CLUST-2A', name: 'Wolaita Sodo Cluster', officerUserId: 8, officerName: 'Helen Berhanu', branchCount: 8 },
  { id: 6, areaId: 2, code: 'CLUST-2B', name: 'Arba Minch & Gamo Cluster', officerUserId: 8, officerName: 'Helen Berhanu', branchCount: 8 },
  { id: 7, areaId: 2, code: 'CLUST-2C', name: 'Gofa & Sawla Cluster', officerUserId: 8, officerName: 'Helen Berhanu', branchCount: 7 },
  { id: 8, areaId: 2, code: 'CLUST-2D', name: 'South Omo & Jinka Cluster', officerUserId: 8, officerName: 'Helen Berhanu', branchCount: 7 },

  // Area 3 Clusters (5 clusters, 40 branches total: 8, 8, 8, 8, 8)
  { id: 9, areaId: 3, code: 'CLUST-3A', name: 'Bule Hora & West Guji Cluster', officerUserId: 6, officerName: 'Dawit Legesse', branchCount: 8 },
  { id: 10, areaId: 3, code: 'CLUST-3B', name: 'Negele Borena & Liben Cluster', officerUserId: 7, officerName: 'Fatuma Osman', branchCount: 8 },
  { id: 11, areaId: 3, code: 'CLUST-3C', name: 'Yabello & Borana Central Cluster', officerUserId: 8, officerName: 'Abdi Wako', branchCount: 8 },
  { id: 12, areaId: 3, code: 'CLUST-3D', name: 'Moyale Border & Trade Corridor', officerUserId: 6, officerName: 'Kenenisa Jilo', branchCount: 8 },
  { id: 13, areaId: 3, code: 'CLUST-3E', name: 'Shakiso & Mining District Cluster', officerUserId: 7, officerName: 'Birhanu Negash', branchCount: 8 }
];

// Helper to generate 100 realistic Ethiopian branches
const AREA1_BRANCH_NAMES = [
  'Hawassa Main', 'Tabor', 'Piazza Hawassa', 'Menahariya Hawassa', 'Adare', 'Alamora', 'Chefe', 'Dato',
  'Yirgalem Main', 'Apostro', 'Aleta Wondo', 'Chuko', 'Dara', 'Hula', 'Bona Zuria', 'Leku',
  'Dilla Main', 'Dilla University', 'Wonago', 'Yirgacheffe', 'Chelelektu', 'Gedeb', 'Dilla Piazza',
  'Halaba Kulito', 'Arsi Negele', 'Shashemene Main', 'Shashemene Arada', 'Kofele', 'Siraro', 'Wondo Genet'
];

const AREA2_BRANCH_NAMES = [
  'Wolaita Sodo Main', 'Sodo Piazza', 'Boditi', 'Areka', 'Bedessa', 'Gununo', 'Tebela', 'Gesuba',
  'Arba Minch Main', 'Sikela Arba Minch', 'Shecha', 'Chencha', 'Gidole', 'Mirab Abaya', 'Selam Ber', 'Kamba',
  'Sawla Main', 'Bulki', 'Laha', 'Uba Debre Tsehay', 'Malo Koza', 'Geleba', 'Zaba',
  'Jinka Main', 'Turmi', 'Dimeka', 'Key Afer', 'Omorate Border', 'Hana', 'Maji'
];

const AREA3_BRANCH_NAMES = [
  'Bule Hora Main', 'Gerba', 'Hageremariam', 'Finchawa', 'Dugda Dawa', 'Melka Soda', 'Bule Hora University', 'Kercha',
  'Negele Borena Main', 'Wadera', 'Adola Rede', 'Shakiso Mining', 'Kibre Mengist', 'Goro Dola', 'Liben Center', 'Dolo Odo Border',
  'Yabello Main', 'Dubluk', 'Mega Frontier', 'Teltele', 'Miyo', 'Dillo', 'Arero', 'Surupa',
  'Moyale Ethiopian Side', 'Moyale Customs Port', 'Moyale Commercial', 'Tuqa', 'Wachile', 'Hiddi', 'Banya', 'Torbi',
  'Shakiso Town', 'Lega Dembi', 'Oddo Shakiso', 'Bore Gold District', 'Uraga High', 'Anferara', 'Guji Highland', 'Chire'
];

export const INITIAL_BRANCHES: Branch[] = [
  // 30 branches for Area 1
  ...AREA1_BRANCH_NAMES.map((name, i) => {
    const clusterId = i < 8 ? 1 : i < 16 ? 2 : i < 23 ? 3 : 4;
    return {
      id: i + 1,
      code: `BR-1${(i + 1).toString().padStart(2, '0')}`,
      name: `${name} Branch`,
      areaId: 1,
      clusterId,
      tier: (i % 4 === 0 ? 'Grade 1' : i % 3 === 0 ? 'Grade 2' : 'Grade 3') as Branch['tier'],
      city: name.includes('Hawassa') ? 'Hawassa' : name.includes('Dilla') ? 'Dilla' : name.includes('Shashemene') ? 'Shashemene' : 'Regional Hub',
      managerUserId: 9 + (i % 3),
      managerName: i === 0 ? 'Ahmed Mohammed' : i === 1 ? 'Senait Desta' : `Manager ${name.split(' ')[0]}`,
      managerPhone: `+251 911 ${100 + i} ${200 + i}`,
      isActive: true,
    };
  }),

  // 30 branches for Area 2 (IDs 31-60)
  ...AREA2_BRANCH_NAMES.map((name, i) => {
    const clusterId = i < 8 ? 5 : i < 16 ? 6 : i < 23 ? 7 : 8;
    return {
      id: 31 + i,
      code: `BR-2${(i + 1).toString().padStart(2, '0')}`,
      name: `${name} Branch`,
      areaId: 2,
      clusterId,
      tier: (i % 4 === 0 ? 'Grade 1' : i % 2 === 0 ? 'Grade 2' : 'Grade 3') as Branch['tier'],
      city: name.includes('Sodo') ? 'Wolaita Sodo' : name.includes('Arba Minch') ? 'Arba Minch' : name.includes('Jinka') ? 'Jinka' : 'Zonal Center',
      managerUserId: 11,
      managerName: i === 0 ? 'Mulugeta Kebede' : `Manager ${name.split(' ')[0]}`,
      managerPhone: `+251 912 ${200 + i} ${300 + i}`,
      isActive: true,
    };
  }),

  // 40 branches for Area 3 (IDs 61-100)
  ...AREA3_BRANCH_NAMES.map((name, i) => {
    const clusterId = i < 8 ? 9 : i < 16 ? 10 : i < 24 ? 11 : i < 32 ? 12 : 13;
    return {
      id: 61 + i,
      code: `BR-3${(i + 1).toString().padStart(2, '0')}`,
      name: `${name} Branch`,
      areaId: 3,
      clusterId,
      tier: (i % 5 === 0 ? 'Special' : i % 3 === 0 ? 'Grade 1' : 'Grade 2') as Branch['tier'],
      city: name.includes('Moyale') ? 'Moyale' : name.includes('Yabello') ? 'Yabello' : name.includes('Bule Hora') ? 'Bule Hora' : 'Border / Mining',
      managerUserId: 12,
      managerName: i === 0 ? 'Chala Gemechu' : `Manager ${name.split(' ')[0]}`,
      managerPhone: `+251 913 ${300 + i} ${400 + i}`,
      isActive: true,
    };
  })
];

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

// Generate initial commitments and daily progress for all 100 branches for Week 34
export function generateInitialCommitmentsAndProgress(): {
  commitments: WeeklyCommitment[];
  dailyProgress: DailyProgress[];
  notes: ProgressNote[];
  histories: CommitmentHistory[];
} {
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
          authorUserId: 6, // John Haile (Cluster Officer)
          authorName: 'John Haile',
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
    changedByUserId: 9,
    changedByName: 'Ahmed Mohammed',
    reason: 'Upward adjustment after confirming institutional client commitment from Hawassa University payroll contract.',
    createdAt: '2026-08-18T09:45:00.000Z',
  });

  return { commitments, dailyProgress, notes, histories };
}

export const INITIAL_AUDIT_LOGS: AuditLog[] = [
  {
    id: 1,
    userId: 9,
    userName: 'Ahmed Mohammed (BM)',
    userRole: 'BRANCH_MANAGER',
    action: 'COMMITMENT_SUBMIT',
    entityType: 'weekly_commitments',
    entityId: 'BR-101-W34',
    details: 'Submitted Week 34 commitments across 6 KPIs for Hawassa Main Branch.',
    ipAddress: '197.156.78.42',
    createdAt: '2026-08-18T08:30:00.000Z',
  },
  {
    id: 2,
    userId: 9,
    userName: 'Ahmed Mohammed (BM)',
    userRole: 'BRANCH_MANAGER',
    action: 'COMMITMENT_REVISED',
    entityType: 'weekly_commitments',
    entityId: '1',
    details: 'Revised Conventional Deposit from 4,500,000 to 5,000,000 ETB. Reason: Institutional client payroll.',
    oldState: '{"committedValue": 4500000}',
    newState: '{"committedValue": 5000000}',
    ipAddress: '197.156.78.42',
    createdAt: '2026-08-18T09:45:00.000Z',
  },
  {
    id: 3,
    userId: 6,
    userName: 'John Haile (Cluster Officer)',
    userRole: 'CLUSTER_OFFICER',
    action: 'SUPERVISOR_NOTE_ADDED',
    entityType: 'progress_notes',
    entityId: '1',
    details: 'Logged supervisor follow-up note for Hawassa Main Conventional Deposit.',
    ipAddress: '197.156.78.11',
    createdAt: '2026-08-22T09:15:00.000Z',
  },
  {
    id: 4,
    userId: 1,
    userName: 'Solomon Bekele (Admin)',
    userRole: 'SUPER_ADMIN',
    action: 'REPORTING_PERIOD_OPENED',
    entityType: 'reporting_periods',
    entityId: '1',
    details: 'Opened Reporting Week 34 for Regional KPI submissions.',
    ipAddress: '10.0.4.15',
    createdAt: '2026-08-18T06:00:00.000Z',
  }
];
