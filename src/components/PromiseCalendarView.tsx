import React, { useMemo, useState } from 'react';
import {
  ChevronLeft, ChevronRight, CalendarDays, Target, Sun, Trash2,
  TrendingUp, CheckCircle2, AlertTriangle, XCircle, Info, Loader2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getRoleConfig } from '../utils/rolePermissions';
import {
  toISODate, fromISODate, todayISO, isSunday, startOfWeek, endOfWeek,
  resolvePeriodRange, workingDaysBetween, derivePlanStatus,
  computePlanPerformance, formatETB, formatDayLabel,
} from '../utils/promiseEngine';
import { PromisePeriodType, PromisePerfStatus } from '../types';

const KPI_COLORS = ['#2563eb', '#0d9488', '#d97706', '#7c3aed', '#db2777', '#059669'];

const PERF_CHIP: Record<PromisePerfStatus, { cls: string; icon: React.ElementType; label: string }> = {
  EXCEEDED: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800', icon: CheckCircle2, label: 'Exceeded' },
  ON_TRACK: { cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800', icon: TrendingUp, label: 'On Track' },
  AT_RISK: { cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800', icon: AlertTriangle, label: 'At Risk' },
  BEHIND_TARGET: { cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800', icon: XCircle, label: 'Behind' },
  NO_DATA: { cls: 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800', icon: Info, label: 'Not Started' },
};

export const PromiseCalendarView: React.FC = () => {
  const {
    currentUser, branches, kpis, promisePlans, promisePerformance,
    addPromisePlan, deletePromisePlan, showToast,
  } = useApp();

  const roleCfg = getRoleConfig(currentUser.role);
  const isAdmin = currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';
  const canMake = roleCfg.canMakePromise;
  const myBranchId = isAdmin ? null : (currentUser.assignedBranchId || 1);
  const [selectedBranchId, setSelectedBranchId] = useState<number>(myBranchId || branches[0]?.id || 1);
  const branchId = myBranchId ?? selectedBranchId;

  const today = todayISO();
  const [viewYear, setViewYear] = useState(fromISODate(today).getFullYear());
  const [viewMonth, setViewMonth] = useState(fromISODate(today).getMonth()); // 0-based
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  // Form state
  const [periodType, setPeriodType] = useState<PromisePeriodType>('WEEKLY');
  const [kpiIdInput, setKpiIdInput] = useState<number>(kpis[0]?.id || 1);
  const [amountInput, setAmountInput] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const activeKpis = kpis.filter(k => k.isActive);

  const monthPlans = useMemo(
    () => promisePlans.filter(p => p.branchId === branchId && p.startDate.slice(0, 7) <= `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}` && p.endDate.slice(0, 7) >= `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`),
    [promisePlans, branchId, viewYear, viewMonth]
  );

  const branchPerf = useMemo(() => promisePerformance.filter(r => r.branch.id === branchId), [promisePerformance, branchId]);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDow = new Date(viewYear, viewMonth, 1).getDay(); // 0 Sun
  const leadingBlanks = (firstDow === 0 ? 6 : firstDow - 1); // week starts Monday

  const plansForDay = (iso: string) => monthPlans.filter(p => p.startDate <= iso && p.endDate >= iso && !isSunday(iso));

  const selRange = selectedDay ? resolvePeriodRange(selectedDay, periodType) : null;
  const selWorkingDays = selRange ? workingDaysBetween(selRange.startDate, selRange.endDate) : [];
  const amountNum = parseFloat(amountInput.replace(/,/g, ''));
  const previewDaily = selWorkingDays.length && Number.isFinite(amountNum) && amountNum > 0 ? amountNum / selWorkingDays.length : null;

  const conflicting = selRange
    ? promisePlans.filter(p =>
        p.branchId === branchId && p.kpiId === kpiIdInput &&
        p.periodType === periodType && p.startDate === selRange.startDate &&
        p.endDate === selRange.endDate && derivePlanStatus(p) === 'Open')
    : [];

  const handleSubmit = () => {
    if (!selectedDay) return;
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      showToast('Enter a valid promised amount first.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      addPromisePlan({ branchId, kpiId: kpiIdInput, anchorDate: selectedDay, periodType, totalPromised: amountNum });
      setAmountInput('');
      setSelectedDay(null);
    } catch (e: any) {
      showToast(e?.message || 'Could not save the promise.', 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  const shiftMonth = (delta: number) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    setViewMonth(m);
    setViewYear(y);
    setSelectedDay(null);
  };

  // Weekly/monthly summary cards
  const thisWeekStart = startOfWeek(today);
  const thisWeekEnd = endOfWeek(today);
  const thisMonthPrefix = today.slice(0, 7);
  const sumRange = (from: string, to: string) => {
    const rows = branchPerf.filter(r => r.plan.startDate >= from && r.plan.startDate <= to);
    return {
      promised: rows.reduce((s, r) => s + r.plan.totalPromised, 0),
      actual: rows.reduce((s, r) => s + r.actualToDate, 0),
    };
  };
  const weekSum = sumRange(thisWeekStart, thisWeekEnd);
  const monthSum = sumRange(`${thisMonthPrefix}-01`, `${thisMonthPrefix}-31`);

  const renderPerfChip = (status: PromisePerfStatus) => {
    const chip = PERF_CHIP[status];
    const Icon = chip.icon;
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold ${chip.cls}`}>
        <Icon className="w-3 h-3" />{chip.label}
      </span>
    );
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4 pb-8">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-blue-600" />
              Promise Plan
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Pick a day, choose weekly or monthly, enter your promised amount — it is split equally across working days. Sundays are excluded everywhere.
            </p>
          </div>
          {isAdmin && (
            <select
              value={branchId}
              onChange={e => { setSelectedBranchId(parseInt(e.target.value, 10)); setSelectedDay(null); }}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold max-w-[240px] truncate cursor-pointer"
            >
              {branches.map(b => (
                <option key={b.id} value={b.id}>{b.name}{b.code ? ` · ${b.code}` : ' · no code'}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'This Week · Promised', value: weekSum.promised, accent: 'text-slate-900 dark:text-white' },
          { label: 'This Week · Collected (CBS)', value: weekSum.actual, accent: 'text-blue-600 dark:text-blue-400' },
          { label: 'This Month · Promised', value: monthSum.promised, accent: 'text-slate-900 dark:text-white' },
          { label: 'This Month · Collected (CBS)', value: monthSum.actual, accent: 'text-emerald-600 dark:text-emerald-400' },
        ].map(c => (
          <div key={c.label} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <p className="text-[11px] font-bold tracking-wide uppercase text-slate-400">{c.label}</p>
            <p className={`text-base font-extrabold mt-1 ${c.accent}`}>{formatETB(c.value)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">ETB</p>
          </div>
        ))}
      </div>

      {/* Calendar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-card">
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => shiftMonth(-1)} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer" aria-label="Previous month"><ChevronLeft className="w-4 h-4" /></button>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {fromISODate(`${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </h2>
          <button onClick={() => shiftMonth(1)} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer" aria-label="Next month"><ChevronRight className="w-4 h-4" /></button>
        </div>

        <div className="grid grid-cols-7 gap-1.5 mb-1">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => (
            <div key={d} className={`text-center text-[11px] font-bold py-1 uppercase tracking-wide ${d === 'Sun' ? 'text-slate-300 dark:text-slate-700' : 'text-slate-400'}`}>{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: leadingBlanks }).map((_, i) => <div key={`blank-${i}`} />)}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const iso = toISODate(new Date(viewYear, viewMonth, i + 1));
            const sunday = isSunday(iso);
            const isToday = iso === today;
            const isSelected = iso === selectedDay;
            const dayPlans = plansForDay(iso);
            const closed = iso < today;
            return (
              <button
                key={iso}
                disabled={sunday || !canMake}
                onClick={() => setSelectedDay(iso === selectedDay ? null : iso)}
                className={`min-h-[64px] sm:min-h-[76px] p-1.5 rounded-lg border text-left align-top transition relative ${
                  sunday
                    ? 'bg-slate-50 dark:bg-slate-950 border-slate-100 dark:border-slate-900 cursor-not-allowed'
                    : closed
                    ? `bg-slate-50/70 dark:bg-slate-950/60 ${isSelected ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'} cursor-pointer`
                    : `bg-white dark:bg-slate-900 hover:border-blue-400 cursor-pointer ${isSelected ? 'border-blue-600 ring-2 ring-blue-600/30' : 'border-slate-200 dark:border-slate-800'}`
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-[12px] font-bold ${isToday ? 'w-5 h-5 inline-flex items-center justify-center rounded-full bg-blue-600 text-white' : sunday ? 'text-slate-300 dark:text-slate-700' : closed ? 'text-slate-400' : 'text-slate-700 dark:text-slate-200'}`}>
                    {i + 1}
                  </span>
                  {sunday && <Sun className="w-3 h-3 text-slate-300 dark:text-slate-700" />}
                </div>
                {!sunday && (
                  <div className="mt-1 space-y-0.5">
                    {dayPlans.slice(0, 2).map(p => {
                      const kpi = activeKpis.find(k => k.id === p.kpiId);
                      const color = KPI_COLORS[(p.kpiId - 1) % KPI_COLORS.length];
                      return (
                        <div key={p.id} className="flex items-center gap-1 text-[10px] leading-tight">
                          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                          <span className="font-semibold text-slate-600 dark:text-slate-300 truncate">{kpi?.code}</span>
                          <span className="text-slate-400 truncate">{formatETB(p.dailyTarget, true)}</span>
                        </div>
                      );
                    })}
                    {dayPlans.length > 2 && <div className="text-[10px] text-slate-400 font-semibold pl-2.5">+{dayPlans.length - 2} more</div>}
                  </div>
                )}
                {sunday && <span className="absolute bottom-1 right-1.5 text-[10px] font-bold uppercase text-slate-300 dark:text-slate-700">Closed</span>}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          {activeKpis.map((k, i) => (
            <span key={k.id} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: KPI_COLORS[i % KPI_COLORS.length] }} />{k.code}
            </span>
          ))}
          <span className="text-[11px] text-slate-400 ml-auto">Click any working day to make a promise</span>
        </div>
      </div>

      {/* Promise form */}
      {selectedDay && canMake && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-blue-600/40 shadow-lg p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-blue-600" />
              New Promise — {formatDayLabel(selectedDay)}
            </h3>
            <button onClick={() => setSelectedDay(null)} className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer">Cancel</button>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {/* Period type */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-1.5">Period</label>
              <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 rounded-xl p-1">
                {(['WEEKLY', 'MONTHLY'] as PromisePeriodType[]).map(t => (
                  <button
                    key={t}
                    onClick={() => setPeriodType(t)}
                    className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${periodType === t ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-sm border border-slate-200 dark:border-slate-700' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                  >
                    {t === 'WEEKLY' ? 'Weekly' : 'Monthly'}
                  </button>
                ))}
              </div>
              {selRange && (
                <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-2">
                  <strong>{formatDayLabel(selRange.startDate)}</strong> → <strong>{formatDayLabel(selRange.endDate)}</strong>
                  {' '}· {selWorkingDays.length} working days <span className="text-slate-400">(Sundays excluded)</span>
                </p>
              )}
            </div>

            {/* KPI */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-1.5">KPI</label>
              <select
                value={kpiIdInput}
                onChange={e => setKpiIdInput(parseInt(e.target.value, 10))}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold cursor-pointer"
              >
                {activeKpis.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
              </select>
              {conflicting.length > 0 && (
                <p className="text-[12px] text-amber-600 dark:text-amber-400 mt-1.5 font-semibold">
                  An open promise already exists for this window — submitting replaces it.
                </p>
              )}
            </div>
          </div>

          {/* Amount */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-1.5">
              Total Promised Amount ({activeKpis.find(k => k.id === kpiIdInput)?.unit === 'ETB' ? 'ETB' : 'units'})
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={amountInput}
              onChange={e => setAmountInput(e.target.value.replace(/[^\d.,]/g, ''))}
              placeholder="e.g. 20,000,000"
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-base font-bold focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Preview */}
          {previewDaily !== null && selRange && (
            <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 rounded-xl p-3.5 flex items-start gap-3">
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Your promise of <strong className="text-slate-900 dark:text-white">{formatETB(amountNum)}</strong> becomes a daily target of{' '}
                <strong className="text-blue-700 dark:text-blue-400 text-sm">{Math.round(previewDaily).toLocaleString()}</strong> per working day
                across <strong>{selWorkingDays.length} days</strong> ({selWorkingDays.map(d => fromISODate(d).getDate()).join(', ')}).
                The Regional Director sees this live on their dashboard.
              </div>
            </div>
          )}

          <button
            onClick={handleSubmit}
            disabled={submitting || !Number.isFinite(amountNum) || amountNum <= 0}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs shadow-md shadow-blue-600/20 transition cursor-pointer"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Submit Promise — Goes Live Immediately
          </button>
        </div>
      )}

      {/* My promises table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-card">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            All Promises — {branches.find(b => b.id === branchId)?.name}
            <span className="ml-2 text-[11px] font-mono text-slate-400">{branches.find(b => b.id === branchId)?.code || 'no code'}</span>
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 text-left text-[11px] uppercase tracking-wide text-slate-400">
                <th className="p-3 font-bold">Window</th>
                <th className="p-3 font-bold">KPI</th>
                <th className="p-3 font-bold text-right">Promised</th>
                <th className="p-3 font-bold text-right">Daily Target</th>
                <th className="p-3 font-bold text-right">Collected</th>
                <th className="p-3 font-bold text-right">Achieved</th>
                <th className="p-3 font-bold">Performance</th>
                <th className="p-3 font-bold">Status</th>
                <th className="p-3"></th>
              </tr>
            </thead>
            <tbody>
              {branchPerf.length === 0 && (
                <tr><td colSpan={9} className="p-6 text-center text-slate-400">No promises yet — click a day on the calendar above.</td></tr>
              )}
              {[...branchPerf].sort((a, b) => b.plan.startDate.localeCompare(a.plan.startDate)).map(r => (
                <tr key={r.plan.id} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                  <td className="p-3 whitespace-nowrap">
                    <span className="font-bold text-slate-700 dark:text-slate-200">{r.plan.periodType}</span>
                    <div className="text-[11px] text-slate-400">{r.plan.startDate} → {r.plan.endDate}</div>
                  </td>
                  <td className="p-3">
                    <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: KPI_COLORS[(r.kpi.id - 1) % KPI_COLORS.length] }} />
                    <span className="font-semibold text-slate-600 dark:text-slate-300">{r.kpi.code}</span>
                  </td>
                  <td className="p-3 text-right font-bold text-slate-800 dark:text-slate-100">{formatETB(r.plan.totalPromised)}</td>
                  <td className="p-3 text-right text-slate-500">{formatETB(r.plan.dailyTarget)}<span className="text-[10px] text-slate-400"> ×{r.workingDayCount}</span></td>
                  <td className="p-3 text-right font-semibold text-blue-600 dark:text-blue-400">{formatETB(r.actualToDate)}</td>
                  <td className="p-3 text-right">
                    <span className={`font-bold ${r.achievementPct >= 100 ? 'text-emerald-600' : r.variancePct >= -5 ? 'text-blue-600' : r.variancePct >= -15 ? 'text-amber-600' : 'text-rose-600'}`}>
                      {r.elapsedWorkingDays > 0 ? `${r.achievementPct.toFixed(0)}%` : '—'}
                    </span>
                    <div className="text-[10px] text-slate-400">pace {r.expectedPacePct.toFixed(0)}%</div>
                  </td>
                  <td className="p-3">{renderPerfChip(r.status)}</td>
                  <td className="p-3">
                    <span className={`inline-flex px-2 py-0.5 rounded-full border text-[11px] font-bold ${r.planStatus === 'Open' ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800' : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800'}`}>
                      {r.planStatus}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    {canMake && r.planStatus === 'Open' && (
                      <button onClick={() => deletePromisePlan(r.plan.id)} className="p-1.5 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer" title="Delete open promise">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
