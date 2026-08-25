import { 
  CalculatedBranchKpi, 
  DailyProgress, 
  DayOfWeek, 
  KpiDefinition, 
  PerformanceStatus, 
  ProgressNote, 
  ThresholdConfig, 
  WeeklyCommitment, 
  Branch, 
  CommitmentHistory 
} from '../types';

export function formatCurrency(amount: number): string {
  if (Math.abs(amount) >= 1_000_000_000) {
    return `${(amount / 1_000_000_000).toFixed(2)}B ETB`;
  }
  if (Math.abs(amount) >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(2)}M ETB`;
  }
  if (Math.abs(amount) >= 1_000) {
    return `${(amount / 1_000).toFixed(1)}K ETB`;
  }
  return `${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} ETB`;
}

export function formatValue(value: number, kpi: KpiDefinition): string {
  if (kpi.unit === 'ETB') {
    return formatCurrency(value);
  }
  if (kpi.unit === 'Percentage' || kpi.unit === 'Ratio') {
    return `${value.toFixed(1)}%`;
  }
  return value.toLocaleString('en-US');
}

export function formatCompactNumber(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${(value / 1_000).toFixed(1)}K`;
  }
  return value.toLocaleString('en-US');
}

export function getExpectedPaceForDay(day: DayOfWeek, config: ThresholdConfig): number {
  switch (day) {
    case 'Monday': return config.expectedPaceMon;
    case 'Tuesday': return config.expectedPaceTue;
    case 'Wednesday': return config.expectedPaceWed;
    case 'Thursday': return config.expectedPaceThu;
    case 'Friday': return config.expectedPaceFri;
    case 'Saturday': return config.expectedPaceSat;
    default: return 100;
  }
}

export function getCurrentActiveDayExpectedPace(config: ThresholdConfig): { day: DayOfWeek; pace: number } {
  // Friday is the active reporting checkpoint in our demo
  return { day: 'Friday', pace: config.expectedPaceFri };
}

export function calculatePerformanceStatus(
  achievementPct: number,
  expectedPacePct: number,
  config: ThresholdConfig
): PerformanceStatus {
  if (achievementPct >= config.exceededMinPct) {
    return 'EXCEEDED';
  }
  
  const variance = achievementPct - expectedPacePct;
  if (variance >= 15) {
    return 'EXCEEDED';
  }
  if (variance >= config.onTrackMinVariance) {
    return 'ON_TRACK';
  }
  if (variance >= config.atRiskMinVariance) {
    return 'AT_RISK';
  }
  return 'BEHIND_TARGET';
}

export function getStatusBadgeInfo(status: PerformanceStatus): {
  label: string;
  badgeClass: string;
  dotColor: string;
  iconSymbol: string;
  bgLight: string;
  textColor: string;
} {
  switch (status) {
    case 'EXCEEDED':
      return {
        label: 'Exceeded',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
        dotColor: 'bg-blue-500',
        iconSymbol: '🔵',
        bgLight: 'bg-blue-50/70',
        textColor: 'text-blue-700 dark:text-blue-400'
      };
    case 'ON_TRACK':
      return {
        label: 'On Track',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
        dotColor: 'bg-emerald-500',
        iconSymbol: '🟢',
        bgLight: 'bg-emerald-50/70',
        textColor: 'text-emerald-700 dark:text-emerald-400'
      };
    case 'AT_RISK':
      return {
        label: 'At Risk',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
        dotColor: 'bg-amber-500',
        iconSymbol: '🟡',
        bgLight: 'bg-amber-50/70',
        textColor: 'text-amber-700 dark:text-amber-400'
      };
    case 'BEHIND_TARGET':
      return {
        label: 'Behind Target',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
        dotColor: 'bg-rose-500',
        iconSymbol: '🔴',
        bgLight: 'bg-rose-50/70',
        textColor: 'text-rose-700 dark:text-rose-400'
      };
  }
}

export function computeBranchKpiRecord(
  commitment: WeeklyCommitment,
  kpi: KpiDefinition,
  branch: Branch,
  allDailyProgress: DailyProgress[],
  allNotes: ProgressNote[],
  allHistories: CommitmentHistory[],
  config: ThresholdConfig
): CalculatedBranchKpi {
  const commitmentProgress = allDailyProgress.filter(p => p.commitmentId === commitment.id);
  const commitmentNotes = allNotes.filter(n => n.commitmentId === commitment.id);
  const commitmentHistories = allHistories.filter(h => h.commitmentId === commitment.id);

  const dailyEntries: Record<DayOfWeek, DailyProgress | undefined> = {
    Monday: commitmentProgress.find(p => p.dayOfWeek === 'Monday'),
    Tuesday: commitmentProgress.find(p => p.dayOfWeek === 'Tuesday'),
    Wednesday: commitmentProgress.find(p => p.dayOfWeek === 'Wednesday'),
    Thursday: commitmentProgress.find(p => p.dayOfWeek === 'Thursday'),
    Friday: commitmentProgress.find(p => p.dayOfWeek === 'Friday'),
    Saturday: commitmentProgress.find(p => p.dayOfWeek === 'Saturday'),
  };

  let cumulativeActual = 0;
  if (kpi.calculationType === 'SUM_DAILY') {
    cumulativeActual = commitmentProgress.reduce((sum, p) => sum + (p.dailyValue || 0), 0);
  } else if (kpi.calculationType === 'LATEST_SNAPSHOT') {
    const sorted = [...commitmentProgress].sort((a, b) => b.entryDate.localeCompare(a.entryDate));
    cumulativeActual = sorted.length > 0 ? (sorted[0].dailyValue || 0) : 0;
  } else {
    const nonZero = commitmentProgress.filter(p => p.dailyValue > 0);
    cumulativeActual = nonZero.length > 0
      ? commitmentProgress.reduce((sum, p) => sum + p.dailyValue, 0) / nonZero.length
      : 0;
  }

  const achievementPct = commitment.committedValue > 0
    ? (cumulativeActual / commitment.committedValue) * 100
    : 0;

  const gap = cumulativeActual - commitment.committedValue;

  const { pace: expectedPacePct } = getCurrentActiveDayExpectedPace(config);
  const paceVariance = achievementPct - expectedPacePct;
  const status = calculatePerformanceStatus(achievementPct, expectedPacePct, config);

  return {
    commitment,
    kpi,
    branch,
    dailyEntries,
    cumulativeActual,
    achievementPct,
    gap,
    expectedPacePct,
    paceVariance,
    status,
    notes: commitmentNotes,
    history: commitmentHistories,
  };
}

export function exportToCsv(data: Record<string, any>[], filename: string): void {
  if (data.length === 0) return;
  const headers = Object.keys(data[0]);
  const rows = data.map(obj => 
    headers.map(header => {
      const val = obj[header];
      if (val === null || val === undefined) return '""';
      const escaped = String(val).replace(/"/g, '""');
      return `"${escaped}"`;
    }).join(',')
  );

  const csvContent = [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
