import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft, Building2, Phone, Users, Calendar, ChevronDown, TrendingUp, Upload,
  MessageSquare, History as HistoryIcon, AlertCircle, Target, Flag, FileText,
  Download, Camera,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getStatusBadgeInfo, formatValue, formatCurrency, formatCompactNumber, exportToCsv,
} from '../utils/calculations';
import {
  resolvePeriodRange, computePlanPerformance, workingDaysBetween,
  startOfMonth, endOfMonth, startOfWeek, endOfWeek, fromISODate, formatDayLabel,
} from '../utils/promiseEngine';
import {
  Branch, KpiDefinition, PromisePlan, PromisePlanPerformance, PromisePerfStatus,
} from '../types';

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 });

const PERF_LABEL: Record<PromisePerfStatus, string> = {
  EXCEEDED: 'Exceeded', ON_TRACK: 'On Track', AT_RISK: 'At Risk', BEHIND_TARGET: 'Behind', NO_DATA: 'No Promise',
};
const PERF_CHIP: Record<PromisePerfStatus, string> = {
  EXCEEDED: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
  ON_TRACK: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  AT_RISK: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  BEHIND_TARGET: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  NO_DATA: 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800',
};

function monthLabel(iso: string): string {
  return fromISODate(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}
function weekLabel(start: string, end: string): string {
  const s = fromISODate(start);
  const e = fromISODate(end);
  const sameMonth = s.getMonth() === e.getMonth();
  const sPart = s.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const ePart = sameMonth
    ? e.toLocaleDateString('en-US', { day: 'numeric' })
    : e.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${sPart} – ${ePart}, ${e.getFullYear()}`;
}
function shortWeekday(iso: string): string {
  return fromISODate(iso).toLocaleDateString('en-US', { weekday: 'short' });
}
function fmtDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Build per-KPI performance for one branch over a resolved window, honoring the
 *  same weekly/monthly derivation rules used by the rest of the app. */
function buildWindowRecords(
  branch: Branch,
  anchor: string,
  type: 'WEEKLY' | 'MONTHLY',
  promisePlans: PromisePlan[],
  kpis: KpiDefinition[],
  cbsActuals: { branchId: number; kpiId: number; date: string; amount: number }[],
  thresholds: any,
  today: string,
) {
  const range = resolvePeriodRange(anchor, type);
  const out: {
    kpi: KpiDefinition;
    hasPlan: boolean;
    plan?: PromisePlan;
    perf?: PromisePlanPerformance;
    derived?: boolean;
  }[] = [];

  for (const kpi of kpis.filter(k => k.isActive)) {
    const exact = promisePlans.find(
      p => p.branchId === branch.id && p.kpiId === kpi.id && p.periodType === type &&
        p.startDate === range.startDate && p.endDate === range.endDate,
    );

    let plan: PromisePlan | undefined = exact;
    let derived = false;

    if (!plan && type === 'WEEKLY') {
      const ms = startOfMonth(range.startDate), me = endOfMonth(range.startDate);
      const monthly = promisePlans.find(
        p => p.branchId === branch.id && p.kpiId === kpi.id && p.periodType === 'MONTHLY' &&
          p.startDate === ms && p.endDate === me,
      );
      if (monthly) {
        const weekWD = workingDaysBetween(range.startDate, range.endDate).length;
        const monthWD = workingDaysBetween(ms, me).length;
        const total = monthWD ? (Number(monthly.totalPromised) * weekWD) / monthWD : 0;
        plan = { ...monthly, startDate: range.startDate, endDate: range.endDate, totalPromised: total } as PromisePlan;
        derived = true;
      }
    } else if (!plan && type === 'MONTHLY') {
      const ms = startOfMonth(range.startDate), me = endOfMonth(range.startDate);
      const weeklies = promisePlans.filter(
        p => p.branchId === branch.id && p.kpiId === kpi.id && p.periodType === 'WEEKLY' &&
          p.startDate >= ms && p.startDate <= me,
      );
      if (weeklies.length) {
        const total = weeklies.reduce((s, p) => s + Number(p.totalPromised), 0);
        plan = {
          id: -1, branchId: branch.id, kpiId: kpi.id, periodType: 'MONTHLY',
          startDate: ms, endDate: me, totalPromised: total, workingDayCount: workingDaysBetween(ms, me).length,
          dailyTarget: total / Math.max(1, workingDaysBetween(ms, me).length), status: 'Closed',
          submittedByUserId: 0, submittedByName: 'Aggregated', createdAt: '',
        } as PromisePlan;
        derived = true;
      }
    }

    if (!plan) {
      out.push({ kpi, hasPlan: false });
      continue;
    }
    const perf = computePlanPerformance(plan, kpi, branch, cbsActuals as any, thresholds, today);
    out.push({ kpi, hasPlan: true, plan, perf, derived });
  }

  return { range, out };
}

interface Props {
  branch: Branch;
  onClose: () => void;
}

export const BranchDetailView: React.FC<Props> = ({ branch, onClose }) => {
  const {
    currentUser, areas, clusters, branches, kpis, allUsers,
    promisePlans, cbsActuals, cbsUploads, juneBaseline,
    notes, histories, thresholds,
    addSupervisorNote, showToast,
  } = useApp();

  const today = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  // ---- available periods for this branch ----
  const weeklyOpts = useMemo(() => {
    const set = new Map<string, string>();
    promisePlans.forEach(p => {
      if (p.branchId === branch.id && p.periodType === 'WEEKLY') set.set(p.startDate, endOfWeek(p.startDate));
    });
    return [...set.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([s, e]) => ({ anchor: s, start: s, end: e, label: weekLabel(s, e) }));
  }, [promisePlans, branch.id]);

  const monthlyOpts = useMemo(() => {
    const set = new Map<string, string>();
    promisePlans.forEach(p => {
      if (p.branchId === branch.id && p.periodType === 'MONTHLY') set.set(p.startDate, endOfMonth(p.startDate));
    });
    return [...set.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([s, e]) => ({ anchor: s, start: s, end: e, label: monthLabel(s) }));
  }, [promisePlans, branch.id]);

  const [type, setType] = useState<'WEEKLY' | 'MONTHLY'>('WEEKLY');
  const [anchor, setAnchor] = useState<string>('');

  useEffect(() => {
    if (weeklyOpts.length) { setType('WEEKLY'); setAnchor(weeklyOpts[0].anchor); }
    else if (monthlyOpts.length) { setType('MONTHLY'); setAnchor(monthlyOpts[0].anchor); }
    else { setAnchor(''); }
  }, [branch.id, weeklyOpts.length, monthlyOpts.length]);

  const opts = type === 'WEEKLY' ? weeklyOpts : monthlyOpts;

  const branchActuals = useMemo(
    () => cbsActuals.filter(a => a.branchId === branch.id),
    [cbsActuals, branch.id],
  );

  const { range, out } = useMemo(() => {
    if (!anchor) return { range: null, out: [] as any[] };
    return buildWindowRecords(branch, anchor, type, promisePlans, kpis, branchActuals, thresholds, today) as any;
  }, [branch, anchor, type, promisePlans, kpis, branchActuals, thresholds, today]);

  const hasAnyPlan = out.some(r => r.hasPlan);

  // ---- aggregates for the window ----
  const agg = useMemo(() => {
    if (!range) return null;
    const promised = out.reduce((s, r) => s + (r.hasPlan ? Number(r.plan.totalPromised) : 0), 0);
    const actual = out.reduce((s, r) => s + (r.hasPlan ? r.perf.actualToDate : 0), 0);
    const achievementPct = promised > 0 ? (actual / promised) * 100 : 0;
    const june = juneBaseline[branch.id] || 0;
    const vsJune = closingBalance - june;
    const growthVsJunePct = june > 0 ? (vsJune / june) * 100 : 0;

    let status: PromisePerfStatus = 'NO_DATA';
    if (hasAnyPlan) {
      const worstOrder: PromisePerfStatus[] = ['BEHIND_TARGET', 'AT_RISK', 'ON_TRACK', 'EXCEEDED'];
      status = out.reduce((w, r) => {
        if (!r.hasPlan) return w;
        return worstOrder.indexOf(r.perf.status) < worstOrder.indexOf(w) ? r.perf.status : w;
      }, 'EXCEEDED' as PromisePerfStatus);
    }
    return { promised, actual, achievementPct, june, vsJune, growthVsJunePct, status };
  }, [range, out, juneBaseline, branch.id, hasAnyPlan]);

  // ---- opening balance: the balance on the day before the period started ----
  const openingBalance = useMemo(() => {
    if (!range) return 0;
    let bestDate = '';
    for (const a of branchActuals) {
      if (a.date < range.startDate && (!bestDate || a.date > bestDate)) bestDate = a.date;
    }
    if (!bestDate) return 0;
    return branchActuals
      .filter(a => a.date === bestDate)
      .reduce((s, a) => s + a.amount, 0);
  }, [range, branchActuals]);

  // closing balance = most recent available balance within the period
  const closingBalance = useMemo(() => {
    if (!range) return 0;
    const today = (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
    const lastDate = today < range.endDate ? today : range.endDate;
    let bestDate = '';
    for (const a of branchActuals) {
      if (a.date <= lastDate && (!bestDate || a.date > bestDate)) bestDate = a.date;
    }
    if (!bestDate) return 0;
    return branchActuals
      .filter(a => a.date === bestDate)
      .reduce((s, a) => s + a.amount, 0);
  }, [range, branchActuals]);

  // ---- trend: running balance vs expected trajectory ----
  // Each bucket shows the actual running balance at the end of that bucket
  // vs the expected balance (opening + expected pace).
  const buckets = useMemo(() => {
    if (!range) return [] as {
      label: string; days: string[]; actualBal: number; expectedBal: number;
      pct: number; expPct: number;
    }[];

    // Build the daily balance series: forward-fill the most recent balance for each day
    const wd = workingDaysBetween(range.startDate, range.endDate);
    // Build a map: date -> balance (most recent on or before that date, forward-filled)
    const balMap = new Map<string, number>();
    let lastBal = openingBalance;
    for (const d of wd) {
      const dayBal = branchActuals
        .filter(a => a.date === d)
        .reduce((s, a) => s + a.amount, 0);
      if (dayBal !== 0) lastBal = dayBal;
      balMap.set(d, lastBal);
    }

    // Build buckets: daily for weekly, weekly for monthly
    let base: { label: string; days: string[] }[];
    if (type === 'WEEKLY') {
      base = wd.map(d => ({ label: shortWeekday(d), days: [d] }));
    } else {
      const map = new Map<string, string[]>();
      wd.forEach(d => {
        const wk = startOfWeek(d);
        if (!map.has(wk)) map.set(wk, []);
        map.get(wk)!.push(d);
      });
      base = [...map.entries()].map(([wk, days]) => ({
        label: `Wk ${fromISODate(wk).getDate()}`,
        days,
      }));
    }

    const totalPromised = out.reduce((s, r) => s + (r.hasPlan ? Number(r.plan.totalPromised) : 0), 0);
    const dailyTargetTotal = out.reduce((s, r) => {
      if (!r.hasPlan) return s;
      const pc = r.plan as PromisePlan;
      const dt = pc.dailyTarget || (pc.workingDayCount ? Number(pc.totalPromised) / pc.workingDayCount : 0);
      return s + dt;
    }, 0);

    let elapsed = 0;
    return base.map(b => {
      const lastDay = b.days[b.days.length - 1];
      const actualBal = balMap.get(lastDay) ?? openingBalance;
      elapsed += b.days.length;
      const expectedBal = openingBalance + dailyTargetTotal * elapsed;
      const pct = totalPromised > 0 ? ((actualBal - openingBalance) / totalPromised) * 100 : 0;
      const expPct = totalPromised > 0 && dailyTargetTotal > 0
        ? (elapsed / (totalPromised / dailyTargetTotal)) * 100
        : 0;
      return { ...b, actualBal, expectedBal, pct, expPct };
    });
  }, [range, type, out, branchActuals, openingBalance]);

  // ---- CBS uploads + daily coverage for window ----
  const windowUploads = useMemo(() => {
    if (!range) return [];
    return cbsUploads
      .filter(u => u.businessDate >= range.startDate && u.businessDate <= range.endDate)
      .sort((a, b) => (a.businessDate < b.businessDate ? 1 : -1));
  }, [cbsUploads, range]);

  const coverage = useMemo(() => {
    if (!range) return { withData: 0, total: 0 };
    const wd = workingDaysBetween(range.startDate, range.endDate);
    const withData = wd.filter(d => branchActuals.some(a => a.date === d)).length;
    return { withData, total: wd.length };
  }, [range, branchActuals]);

  // ---- supervisory log for the window's plans ----
  const planIds = out.filter(r => r.hasPlan).map(r => r.plan!.id).filter(id => id > 0);
  const logNotes = useMemo(
    () => notes.filter(n => planIds.includes(n.commitmentId)).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    [notes, planIds],
  );
  const logHistory = useMemo(
    () => histories.filter(h => planIds.includes(h.commitmentId)).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    [histories, planIds],
  );

  const [noteText, setNoteText] = useState('');

  const cluster = clusters.find(c => c.id === branch.clusterId);
  const area = areas.find(a => a.id === branch.areaId);
  const supervisor = cluster?.officerUserId ? allUsers.find(u => u.id === cluster.officerUserId) : null;

  const handleNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    if (!planIds.length) {
      showToast('No promise plan in this window to attach a note to.', 'warning');
      return;
    }
    planIds.forEach(id => addSupervisorNote(id, noteText.trim(), 'SUPERVISOR_FOLLOW_UP'));
    setNoteText('');
    showToast('Supervisory note posted to this branch’s promise log.', 'success');
  };

  const exportRows = () => {
    const data = out.map(r => ({
      KPI: r.kpi.name,
      Promised: r.hasPlan ? Number(r.plan!.totalPromised) : 0,
      Actual: r.hasPlan ? r.perf.actualToDate : 0,
      AchievementPct: r.hasPlan ? Number(r.perf.achievementPct.toFixed(1)) : 0,
      Status: r.hasPlan ? PERF_LABEL[r.perf.status] : 'No Promise',
      SubmittedBy: r.hasPlan ? r.plan!.submittedByName : '',
    }));
    exportToCsv(data, `branch-${branch.code}-${type}-${anchor}`);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-8">
      {/* Back + header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card">
        <div className="p-4 sm:p-5 flex flex-col gap-3">
          <button
            onClick={onClose}
            className="self-start inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Branch Oversight
          </button>

          <div className="flex items-start gap-3.5 flex-wrap">
            <span className="w-12 h-12 rounded-xl bg-slate-900 dark:bg-blue-600 flex items-center justify-center shrink-0 overflow-hidden">
              {branch.managerPhoto
                ? <img src={branch.managerPhoto} alt="" className="w-full h-full object-cover" />
                : <Building2 className="w-5 h-5 text-white" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">{branch.name}</h1>
                <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">{branch.tier}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-400">
                <span className="font-mono">{branch.code}</span>
                <span>· {branch.city || '—'}</span>
                <span>· {cluster?.name || '—'} / {area?.name || '—'}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">BM: <strong className="text-slate-800 dark:text-slate-200">{branch.managerName || '—'}</strong></span>
                {branch.managerPhone && (
                  <span className="inline-flex items-center gap-1 text-slate-400 tabular-nums"><Phone className="w-3 h-3" />{branch.managerPhone}</span>
                )}
                <span className="text-slate-500 dark:text-slate-400">Supervisor: <strong className="text-slate-800 dark:text-slate-200">{supervisor?.fullName || '—'}</strong></span>
              </div>
            </div>
            {agg && (
              <span className={`px-2.5 py-1 rounded-md text-[11px] font-bold border shrink-0 ${PERF_CHIP[agg.status]}`}>
                {PERF_LABEL[agg.status]}
              </span>
            )}
          </div>
        </div>

        {/* Range selector */}
        <div className="px-4 sm:px-5 pb-4 flex flex-col sm:flex-row sm:items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
            {(['WEEKLY', 'MONTHLY'] as const).map(t => {
              const disabled = t === 'WEEKLY' ? weeklyOpts.length === 0 : monthlyOpts.length === 0;
              return (
                <button
                  key={t}
                  disabled={disabled}
                  onClick={() => { setType(t); const o = t === 'WEEKLY' ? weeklyOpts : monthlyOpts; if (o.length) setAnchor(o[0].anchor); else setAnchor(''); }}
                  className={`px-3 py-1.5 text-xs font-bold transition ${type === t ? 'bg-slate-900 text-white dark:bg-blue-600' : 'bg-white text-slate-500 dark:bg-slate-900 dark:text-slate-400'} ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  {t === 'WEEKLY' ? 'Weekly' : 'Monthly'}
                </button>
              );
            })}
          </div>
          <div className="relative flex-1 sm:max-w-xs">
            <select
              value={anchor}
              onChange={e => setAnchor(e.target.value)}
              disabled={opts.length === 0}
              className="w-full appearance-none bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-7 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {opts.length === 0 && <option value="">No {type.toLowerCase()} periods</option>}
              {opts.map(o => <option key={o.anchor} value={o.anchor}>{o.label}</option>)}
            </select>
            <Calendar className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <ChevronDown className="w-3 h-3 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
          {agg && (
            <button
              onClick={exportRows}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
          )}
        </div>
      </div>

      {/* No data state */}
      {!hasAnyPlan && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card p-10 text-center">
          <AlertCircle className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
          <h3 className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-200">No promise plan recorded</h3>
          <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
            {opts.length === 0
              ? `This branch has no ${type.toLowerCase()} promise plans in the system yet. Try the other period type or check back once a promise is submitted.`
              : `No promise plan exists for ${branch.name} in ${opts.find(o => o.anchor === anchor)?.label || 'this window'}. Switch to another ${type.toLowerCase()} period or the other period type to see recorded commitments.`}
          </p>
        </div>
      )}

      {hasAnyPlan && agg && range && (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <SummaryCard label="Opening Balance" value={openingBalance > 0 ? fmt(openingBalance) : '—'} icon={<FileText className="w-4 h-4" />} accent="text-slate-500 dark:text-slate-400" />
            <SummaryCard label="Promised Increment" value={fmt(agg.promised)} icon={<Target className="w-4 h-4" />} accent="text-slate-900 dark:text-white" />
            <SummaryCard
              label="Delivered Increment"
              value={fmt(agg.actual)}
              icon={<TrendingUp className="w-4 h-4" />}
              accent="text-blue-600 dark:text-blue-400"
              sub={`${agg.achievementPct.toFixed(0)}% of promise`}
            />
            <SummaryCard label="Closing Balance" value={closingBalance > 0 ? fmt(closingBalance) : '—'} icon={<FileText className="w-4 h-4" />} accent="text-slate-500 dark:text-slate-400" />
            <SummaryCard
              label="Vs June"
              value={agg.june > 0 ? `${agg.vsJune >= 0 ? '+' : ''}${fmt(agg.vsJune)}` : '—'}
              icon={<TrendingUp className="w-4 h-4" />}
              accent={agg.june > 0 ? (agg.vsJune >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500') : 'text-slate-400'}
              sub={agg.june > 0 ? `${agg.growthVsJunePct >= 0 ? '▲' : '▼'} ${Math.abs(agg.growthVsJunePct).toFixed(0)}% vs June` : undefined}
            />
          </div>

          {/* KPI breakdown */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-card">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center"><Target className="w-3.5 h-3.5 text-slate-500" /></span>
              <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">KPI Breakdown · {opts.find(o => o.anchor === anchor)?.label}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] sm:text-[12px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 text-left text-[10px] uppercase tracking-wide text-slate-400">
                    <th className="p-2 font-bold">KPI</th>
                    <th className="p-2 font-bold text-right">Promised</th>
                    <th className="p-2 font-bold text-right">Actual</th>
                    <th className="p-2 font-bold text-right">%</th>
                    <th className="p-2 font-bold text-right hidden md:table-cell">Gap</th>
                    <th className="p-2 font-bold text-right">Status</th>
                    <th className="p-2 font-bold hidden lg:table-cell">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {out.map(r => {
                    const pctColor = r.hasPlan
                      ? (r.perf.achievementPct >= 100 ? 'text-emerald-600 dark:text-emerald-400' : r.perf.achievementPct >= 80 ? 'text-slate-900 dark:text-white' : 'text-amber-600 dark:text-amber-400')
                      : 'text-slate-300 dark:text-slate-600';
                    return (
                      <tr key={r.kpi.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="p-2">
                          <div className="font-bold text-slate-900 dark:text-white">{r.kpi.name}</div>
                          <div className="text-[10px] text-slate-400">{r.kpi.category}{r.derived ? ' · derived' : ''}</div>
                        </td>
                        <td className="p-2 text-right font-bold text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                          {r.hasPlan ? fmt(Number(r.plan!.totalPromised)) : <span className="text-slate-300 dark:text-slate-600">—</span>}
                        </td>
                        <td className="p-2 text-right font-semibold text-blue-600 dark:text-blue-400 tabular-nums whitespace-nowrap">
                          {r.hasPlan ? fmt(r.perf.actualToDate) : <span className="text-slate-300 dark:text-slate-600">—</span>}
                        </td>
                        <td className="p-2 text-right">
                          {r.hasPlan
                            ? <span className={`font-bold tabular-nums ${pctColor}`}>{r.perf.achievementPct.toFixed(0)}%</span>
                            : <span className="text-slate-300 dark:text-slate-600">—</span>}
                        </td>
                        <td className="p-2 text-right hidden md:table-cell tabular-nums whitespace-nowrap">
                          {r.hasPlan
                            ? <span className={r.perf.actualToDate - Number(r.plan!.totalPromised) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
                                {r.perf.actualToDate - Number(r.plan!.totalPromised) >= 0 ? '+' : ''}{fmt(r.perf.actualToDate - Number(r.plan!.totalPromised))}
                              </span>
                            : '—'}
                        </td>
                        <td className="p-2 text-right">
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${PERF_CHIP[r.hasPlan ? r.perf.status : 'NO_DATA']}`}>
                            {PERF_LABEL[r.hasPlan ? r.perf.status : 'NO_DATA']}
                          </span>
                        </td>
                        <td className="p-2 hidden lg:table-cell text-[10px] text-slate-400">
                          {r.hasPlan && r.plan!.submittedByName ? `${r.plan!.submittedByName}` : '—'}
                          <div>{r.hasPlan ? fmtDateTime(r.plan!.createdAt) : ''}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Trend */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center"><TrendingUp className="w-3.5 h-3.5 text-slate-500" /></span>
                <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
                  Balance Trajectory {type === 'WEEKLY' ? '(by working day)' : '(by week)'}
                </h3>
              </div>
              {openingBalance > 0 && (
                <div className="flex items-center gap-3 text-[11px] text-slate-400">
                  <span>Opening: <strong className="text-slate-600 dark:text-slate-200">{fmt(openingBalance)}</strong></span>
                  <span>Closing: <strong className="text-slate-600 dark:text-slate-200">{fmt(closingBalance)}</strong></span>
                </div>
              )}
            </div>
            <div className="p-4 space-y-2">
              {buckets.map((b, i) => {
                const onTrack = b.expPct > 0 ? b.pct >= b.expPct : true;
                const max = Math.max(100, b.expPct, b.pct);
                return (
                  <div key={i} className="flex items-center gap-3">
                    <div className="w-12 sm:w-14 text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">{b.label}</div>
                    <div className="flex-1 h-7 relative bg-slate-50 dark:bg-slate-800 rounded-md overflow-hidden">
                      <div
                        className={`absolute inset-y-0 left-0 rounded-md ${b.actualBal > openingBalance ? (onTrack ? 'bg-emerald-500/80' : 'bg-slate-900/80 dark:bg-blue-500/80') : 'bg-rose-400/60'}`}
                        style={{ width: `${Math.min(100, (b.pct / max) * 100)}%` }}
                      />
                      {b.expPct > 0 && (
                        <div className="absolute inset-y-0 border-r-2 border-dashed border-amber-400/80" style={{ left: `${Math.min(100, (b.expPct / max) * 100)}%` }} title="Expected pace" />
                      )}
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-600 dark:text-slate-200 tabular-nums">
                        {fmt(b.actualBal)}
                        <span className="text-slate-400 font-medium"> · {b.pct.toFixed(0)}%</span>
                      </span>
                    </div>
                    <div className="w-16 text-right text-[10px] text-slate-400 tabular-nums shrink-0 hidden sm:block">
                      exp {b.expPct.toFixed(0)}%
                    </div>
                  </div>
                );
              })}
              <div className="flex items-center gap-4 pt-1 text-[10px] text-slate-400">
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-emerald-500/80 inline-block" /> Increment on track</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-slate-900/80 dark:bg-blue-500/80 inline-block" /> Increment behind pace</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-rose-400/60 inline-block" /> Balance decreased</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 border-r-2 border-dashed border-amber-400/80 inline-block" /> Expected pace</span>
              </div>
            </div>
          </div>

          {/* Two column: CBS + Log */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* CBS uploads */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center"><Upload className="w-3.5 h-3.5 text-slate-500" /></span>
                <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">CBS Snapshots in Window</h3>
              </div>
              <div className="p-4 space-y-2">
                <div className="text-[11px] text-slate-400 mb-1">
                  Daily coverage: <strong className={coverage.withData === coverage.total && coverage.total > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                    {coverage.withData}/{coverage.total}
                  </strong> working days have actuals.
                </div>
                {windowUploads.length === 0 ? (
                  <div className="text-xs text-slate-400 py-4 text-center">No CBS uploads recorded in this window.</div>
                ) : (
                  windowUploads.map(u => (
                    <div key={u.id} className="flex items-center justify-between gap-2 text-[11px] border border-slate-100 dark:border-slate-800 rounded-lg px-2.5 py-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-700 dark:text-slate-200 truncate">{u.fileName}</div>
                        <div className="text-slate-400">{fmtDateTime(u.businessDate)} · {u.uploadedByName}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-emerald-600 dark:text-emerald-400 font-bold tabular-nums">{u.rowsAccepted} ok</div>
                        {u.rowsRejected > 0 && <div className="text-rose-500 font-bold tabular-nums">{u.rowsRejected} rejected</div>}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Supervisory log + feedback */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card flex flex-col">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center"><MessageSquare className="w-3.5 h-3.5 text-slate-500" /></span>
                <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">Supervisory Log</h3>
              </div>
              <div className="p-4 flex-1 space-y-2 max-h-72 overflow-y-auto">
                {logNotes.length === 0 && logHistory.length === 0 && (
                  <div className="text-xs text-slate-400 py-4 text-center">No notes or revisions recorded for this window.</div>
                )}
                {logHistory.map(h => (
                  <div key={`h${h.id}`} className="flex items-start gap-2 text-[11px] border-l-2 border-amber-300 pl-2">
                    <HistoryIcon className="w-3.5 h-3.5 text-amber-500 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-slate-600 dark:text-slate-300">
                        Revised <strong className="tabular-nums">{fmt(h.oldValue)}</strong> → <strong className="tabular-nums text-emerald-600 dark:text-emerald-400">{fmt(h.newValue)}</strong>
                      </div>
                      <div className="text-slate-400">{h.changedByName} · {h.reason} · {fmtDateTime(h.createdAt)}</div>
                    </div>
                  </div>
                ))}
                {logNotes.map(n => (
                  <div key={`n${n.id}`} className="flex items-start gap-2 text-[11px] border-l-2 border-blue-300 pl-2">
                    <MessageSquare className="w-3.5 h-3.5 text-blue-500 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-slate-600 dark:text-slate-300">{n.content}</div>
                      <div className="text-slate-400">{n.authorName} ({n.authorRole.replace('_', ' ')}) · {fmtDateTime(n.createdAt)}</div>
                    </div>
                  </div>
                ))}
              </div>
              <form onSubmit={handleNote} className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <textarea
                  rows={2}
                  value={noteText}
                  onChange={e => setNoteText(e.target.value)}
                  placeholder="Post coaching feedback to this branch’s promise log…"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 resize-none"
                />
                <div className="flex justify-end">
                  <button type="submit" className="h-8 px-3 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-bold text-xs rounded-lg transition cursor-pointer">
                    Post Feedback
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

function SummaryCard({ label, value, sub, icon, accent }: { label: string; value: string; sub?: string; icon: React.ReactNode; accent: string }) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</span>
        <span className="text-slate-400">{icon}</span>
      </div>
      <div className={`mt-1.5 text-lg font-extrabold tabular-nums ${accent}`}>{value}</div>
      {sub && <div className="text-[10px] text-slate-400 mt-0.5">{sub}</div>}
    </div>
  );
}
