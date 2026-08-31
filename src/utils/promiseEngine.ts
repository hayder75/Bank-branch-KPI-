import {
  PromisePlan,
  PromisePlanStatus,
  PromisePerfStatus,
  PromisePlanPerformance,
  KpiDefinition,
  Branch,
  CbsDailyActual,
  ThresholdConfig,
} from '../types';

/** Same benchmark values as the admin-configurable thresholds; kept local to avoid an import cycle. */
const DEFAULT_THRESHOLDS: ThresholdConfig = {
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

// ============ DATE HELPERS (all dates are local YYYY-MM-DD strings) ============

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function isSunday(iso: string): boolean {
  return fromISODate(iso).getDay() === 0;
}

export function addDays(iso: string, n: number): string {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** Monday of the week containing the given date. */
export function startOfWeek(iso: string): string {
  const d = fromISODate(iso);
  const dow = d.getDay(); // 0 Sun .. 6 Sat
  const diff = dow === 0 ? -6 : 1 - dow;
  return addDays(iso, diff);
}

/** Saturday of the week containing the given date. */
export function endOfWeek(iso: string): string {
  return addDays(startOfWeek(iso), 5); // Mon + 5 = Sat
}

export function startOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

export function endOfMonth(iso: string): string {
  const d = fromISODate(iso);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return `${iso.slice(0, 7)}-${String(last).padStart(2, '0')}`;
}

/** All calendar days from start to end inclusive. */
export function eachDay(startISO: string, endISO: string): string[] {
  const out: string[] = [];
  let cur = startISO;
  let guard = 0;
  while (cur <= endISO && guard < 500) {
    out.push(cur);
    cur = addDays(cur, 1);
    guard++;
  }
  return out;
}

/** Working days = every day EXCEPT Sunday. */
export function workingDaysBetween(startISO: string, endISO: string): string[] {
  return eachDay(startISO, endISO).filter(d => !isSunday(d));
}

/**
 * Resolve the promise window for a clicked date.
 * WEEKLY -> Mon..Sat of that week. MONTHLY -> 1st..last day of that month.
 */
export function resolvePeriodRange(anchorISO: string, periodType: 'WEEKLY' | 'MONTHLY'): { startDate: string; endDate: string } {
  if (periodType === 'WEEKLY') {
    return { startDate: startOfWeek(anchorISO), endDate: endOfWeek(anchorISO) };
  }
  return { startDate: startOfMonth(anchorISO), endDate: endOfMonth(anchorISO) };
}

// ============ STATUS DERIVATION ============

/** Live status: Open while today <= plan end (or plan not started yet), Closed once the window has fully passed. */
export function derivePlanStatus(plan: Pick<PromisePlan, 'startDate' | 'endDate'>, today = todayISO()): PromisePlanStatus {
  return today > plan.endDate ? 'Closed' : 'Open';
}

// ============ BALANCE INCREMENT HELPERS ============

/** Find the most recent CBS balance for a branch/kpi on or before a given date. */
function findBalanceOnOrBefore(
  allActuals: CbsDailyActual[],
  branchId: number,
  kpiId: number,
  date: string,
): number {
  let found = '';
  for (const a of allActuals) {
    if (a.branchId === branchId && a.kpiId === kpiId && a.date <= date) {
      if (!found || a.date > found) found = a.date;
    }
  }
  if (!found) return 0;
  let total = 0;
  for (const a of allActuals) {
    if (a.branchId === branchId && a.kpiId === kpiId && a.date === found) {
      total += a.amount;
    }
  }
  return total;
}

/** Find the balance for a branch/kpi on the day just BEFORE the given date.
 *  Returns 0 if no prior data exists. */
function findBalanceBefore(
  allActuals: CbsDailyActual[],
  branchId: number,
  kpiId: number,
  date: string,
): number {
  let bestDate = '';
  for (const a of allActuals) {
    if (a.branchId === branchId && a.kpiId === kpiId && a.date < date) {
      if (!bestDate || a.date > bestDate) bestDate = a.date;
    }
  }
  if (!bestDate) return 0;
  let total = 0;
  for (const a of allActuals) {
    if (a.branchId === branchId && a.kpiId === kpiId && a.date === bestDate) {
      total += a.amount;
    }
  }
  return total;
}

// ============ PERFORMANCE ============

export function computePlanPerformance(
  plan: PromisePlan,
  kpi: KpiDefinition,
  branch: Branch,
  allActuals: CbsDailyActual[],
  thresholds: ThresholdConfig = DEFAULT_THRESHOLDS,
  today = todayISO()
): PromisePlanPerformance {
  const days = workingDaysBetween(plan.startDate, plan.endDate);
  const elapsedDays = days.filter(d => d <= today);

  // --- balance-increment model ---
  // "Actual" = closing balance on the last available date within the period
  //            MINUS opening balance on the day before the period started.
  // This correctly measures the DELTA (increment) delivered, not a flow sum.
  const lastAvailableDate = today < plan.endDate ? today : plan.endDate;
  const closingBalance = findBalanceOnOrBefore(allActuals, branch.id, kpi.id, lastAvailableDate);
  const openingBalance = findBalanceBefore(allActuals, branch.id, kpi.id, plan.startDate);
  const actualToDate = closingBalance - openingBalance;

  // Expected: linear pace from opening balance toward opening + totalPromised
  const dailyTarget = plan.dailyTarget || (days.length ? plan.totalPromised / days.length : 0);
  const expectedToDate = roundMoney(openingBalance + dailyTarget * elapsedDays.length);
  // Expected pace % = how much of the promised increment we've passed through
  const expectedPacePct = days.length ? (elapsedDays.length / days.length) * 100 : 0;

  const achievementPct = plan.totalPromised > 0 ? (actualToDate / plan.totalPromised) * 100 : 0;
  const variancePct = achievementPct - expectedPacePct;

  let status: PromisePerfStatus;
  if (elapsedDays.length === 0) {
    status = 'NO_DATA';
  } else if (actualToDate <= 0) {
    status = 'BEHIND_TARGET';
  } else if (achievementPct >= thresholds.exceededMinPct) {
    status = 'EXCEEDED';
  } else if (variancePct >= thresholds.onTrackMinVariance) {
    status = 'ON_TRACK';
  } else if (variancePct >= thresholds.atRiskMinVariance) {
    status = 'AT_RISK';
  } else {
    status = 'BEHIND_TARGET';
  }

  return {
    plan,
    kpi,
    branch,
    actualToDate,
    expectedToDate,
    workingDayCount: days.length,
    elapsedWorkingDays: elapsedDays.length,
    achievementPct,
    expectedPacePct,
    variancePct,
    status,
    planStatus: derivePlanStatus(plan, today),
  };
}

// ============ FORMAT HELPERS ============

export function roundMoney(v: number): number {
  return Math.round(v / 1000) * 1000;
}

export function formatETB(v: number, compact = false): string {
  if (compact) {
    if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(Math.abs(v) >= 10_000_000 ? 0 : 1)}M`;
    if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
    return v.toFixed(0);
  }
  return v.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

export function formatDayLabel(iso: string): string {
  return fromISODate(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
