import React, { useMemo, useState } from 'react';
import {
  TrendingUp, Target, AlertTriangle, CheckCircle2, CalendarDays,
  Building2, ArrowUpRight, ArrowDownRight, Info
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  resolvePeriodRange, workingDaysBetween, todayISO, fromISODate,
  formatETB, formatDayLabel,
} from '../utils/promiseEngine';
import { PromisePerfStatus } from '../types';

interface PromiseInsightsProps {
  /** Pin the block to a single branch (used in the BM portal); otherwise scope follows the signed-in role. */
  fixedBranchId?: number;
}

const PERF_CHIP: Record<PromisePerfStatus, string> = {
  EXCEEDED: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  ON_TRACK: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
  AT_RISK: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  BEHIND_TARGET: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  NO_DATA: 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800',
};

function fmtCompact(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(v >= 10_000_000 || v <= -10_000_000 ? 0 : 1)}M`;
  if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
  return v.toFixed(0);
}

export const PromiseInsights: React.FC<PromiseInsightsProps> = ({ fixedBranchId }) => {
  const {
    currentUser, branches, areas, clusters, kpis, promisePerformance, cbsActuals,
  } = useApp();

  const [windowType, setWindowType] = useState<'WEEKLY' | 'MONTHLY'>('WEEKLY');
  const today = todayISO();
  const range = useMemo(() => resolvePeriodRange(today, windowType), [today, windowType]);
  const wdays = useMemo(() => workingDaysBetween(range.startDate, range.endDate), [range]);

  // ---- Role-based scope ----
  const scopeBranches = useMemo(() => {
    if (fixedBranchId) return branches.filter(b => b.id === fixedBranchId);
    switch (currentUser.role) {
      case 'BRANCH_MANAGER':
        return branches.filter(b => b.id === (currentUser.assignedBranchId || -1));
      case 'AREA_MANAGER':
        return branches.filter(b => b.areaId === currentUser.assignedAreaId);
      case 'AREA_CLUSTER':
      case 'CLUSTER_OFFICER':
        return branches.filter(b => b.clusterId === currentUser.assignedClusterId);
      default:
        return branches;
    }
  }, [branches, currentUser, fixedBranchId]);
  const scopeIds = useMemo(() => new Set(scopeBranches.map(b => b.id)), [scopeBranches]);

  // ---- Records inside the selected window ----
  const records = useMemo(
    () => promisePerformance.filter(r =>
      scopeIds.has(r.branch.id) &&
      r.plan.startDate === range.startDate && r.plan.endDate === range.endDate),
    [promisePerformance, scopeIds, range]
  );

  const stats = useMemo(() => {
    const promised = records.reduce((s, r) => s + r.plan.totalPromised, 0);
    const collected = records.reduce((s, r) => s + r.actualToDate, 0);
    const expected = records.reduce((s, r) => s + r.expectedToDate, 0);
    const behind = records.filter(r => r.status === 'BEHIND_TARGET' || r.status === 'AT_RISK').length;
    const ahead = records.filter(r => r.status === 'EXCEEDED' || r.status === 'ON_TRACK').length;
    return {
      promised,
      collected,
      expected,
      achievement: promised > 0 ? (collected / promised) * 100 : 0,
      pace: promised > 0 ? (expected / promised) * 100 : 0,
      behind,
      ahead,
    };
  }, [records]);

  // ---- Daily chart series (cumulative target vs cumulative CBS actual) ----
  const trackedPairs = useMemo(
    () => new Set(records.map(r => `${r.branch.id}|${r.kpi.id}`)),
    [records]
  );
  const dailySeries = useMemo(() => {
    let cumTarget = 0;
    let cumActual = 0;
    return wdays.map(d => {
      const targetDay = records.reduce((s, r) => (d >= r.plan.startDate ? s + r.plan.dailyTarget : s), 0);
      let actualDay = 0;
      cbsActuals.forEach(a => {
        if (a.date === d && trackedPairs.has(`${a.branchId}|${a.kpiId}`)) actualDay += a.amount;
      });
      cumTarget += targetDay;
      cumActual += actualDay;
      return {
        date: d,
        short: fromISODate(d).toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: fromISODate(d).getDate(),
        targetDay,
        actualDay,
        cumTarget,
        cumActual,
        isToday: d === today,
        isFuture: d > today,
      };
    });
  }, [wdays, records, cbsActuals, trackedPairs, today]);

  const maxCum = Math.max(1, ...dailySeries.map(d => Math.max(d.cumTarget, d.cumActual)));

  // ---- Per-KPI breakdown ----
  const kpiRows = useMemo(() => {
    const map = new Map<number, { kpiName: string; kpiCode: string; promised: number; collected: number; expected: number }>();
    records.forEach(r => {
      const cur = map.get(r.kpi.id) || { kpiName: r.kpi.name, kpiCode: r.kpi.code, promised: 0, collected: 0, expected: 0 };
      cur.promised += r.plan.totalPromised;
      cur.collected += r.actualToDate;
      cur.expected += r.expectedToDate;
      map.set(r.kpi.id, cur);
    });
    return Array.from(map.entries()).map(([id, v]) => ({ id, ...v }));
  }, [records]);

  // ---- Multi-branch extras ----
  const areaRows = useMemo(() => {
    if (scopeBranches.length <= 1) return [];
    const map = new Map<number, { name: string; promised: number; collected: number; expected: number }>();
    records.forEach(r => {
      const a = areas.find(x => x.id === r.branch.areaId);
      const key = r.branch.areaId;
      const cur = map.get(key) || { name: a?.name?.replace(' Area', '') || `Area ${key}`, promised: 0, collected: 0, expected: 0 };
      cur.promised += r.plan.totalPromised;
      cur.collected += r.actualToDate;
      cur.expected += r.expectedToDate;
      map.set(key, cur);
    });
    return Array.from(map.values()).sort((x, y) => (y.collected / (y.promised || 1)) - (x.collected / (x.promised || 1)));
  }, [records, areas, scopeBranches]);

  const ranked = useMemo(() => {
    if (scopeBranches.length <= 1) return { top: [], bottom: [] };
    const byBranch = new Map<number, { name: string; code: string; variance: number; status: PromisePerfStatus }>();
    records.forEach(r => {
      const variance = r.variancePct;
      const cur = byBranch.get(r.branch.id);
      if (!cur) {
        byBranch.set(r.branch.id, { name: r.branch.name, code: r.branch.code, variance, status: r.status });
      } else {
        cur.variance = (cur.variance + variance) / 2;
      }
    });
    const arr = Array.from(byBranch.values());
    return {
      top: [...arr].sort((a, b) => b.variance - a.variance).slice(0, 5),
      bottom: [...arr].sort((a, b) => a.variance - b.variance).slice(0, 5),
    };
  }, [records, scopeBranches]);

  const scopeLabel =
    fixedBranchId ? branches.find(b => b.id === fixedBranchId)?.name :
    currentUser.role === 'AREA_MANAGER' ? areas.find(a => a.id === currentUser.assignedAreaId)?.name :
    (currentUser.role === 'AREA_CLUSTER' || currentUser.role === 'CLUSTER_OFFICER') ? clusters.find(c => c.id === currentUser.assignedClusterId)?.name :
    'Southern Region';

  if (records.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center">
        <CalendarDays className="w-7 h-7 mx-auto text-slate-300" />
        <h3 className="mt-2 text-sm font-bold text-slate-700 dark:text-slate-200">
          No promises for this {windowType.toLowerCase()} yet
        </h3>
        <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
          {currentUser.role === 'BRANCH_MANAGER'
            ? 'Create one from the Promise Plan page — charts and tracking appear here instantly.'
            : 'Once Branch Managers submit their promises (and Admin uploads CBS figures), live charts appear here.'}
        </p>
        <div className="inline-flex mt-3 bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
          {(['WEEKLY', 'MONTHLY'] as const).map(w => (
            <button key={w} onClick={() => setWindowType(w)}
              className={`px-3 py-1 rounded-md text-[11px] font-bold cursor-pointer ${windowType === w ? 'bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-white' : 'text-slate-400'}`}>
              {w === 'WEEKLY' ? 'Weekly' : 'Monthly'}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Section header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-4.5 h-4.5 text-blue-600" />
            Promise Performance — {scopeLabel}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {formatDayLabel(range.startDate)} → {formatDayLabel(range.endDate)} · Sundays excluded · fed by CBS uploads
          </p>
        </div>
        <div className="inline-flex bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
          {(['WEEKLY', 'MONTHLY'] as const).map(w => (
            <button key={w} onClick={() => setWindowType(w)}
              className={`px-3 py-1.5 rounded-md text-[11px] font-bold transition cursor-pointer ${windowType === w ? 'bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-white' : 'text-slate-400 hover:text-slate-600'}`}>
              This {w === 'WEEKLY' ? 'Week' : 'Month'}
            </button>
          ))}
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1"><Target className="w-3 h-3" />Promised</p>
          <p className="text-lg font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">{formatETB(stats.promised)}</p>
          <p className="text-[10px] text-slate-400">{records.length} promise{records.length !== 1 ? 's' : ''} · {windowType.toLowerCase()}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Collected (CBS)</p>
          <p className="text-lg font-extrabold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">{formatETB(stats.collected)}</p>
          <p className={`text-[10px] font-semibold ${stats.achievement >= stats.pace ? 'text-emerald-500' : 'text-rose-500'}`}>
            {stats.achievement.toFixed(1)}% vs {stats.pace.toFixed(0)}% expected pace
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />On Track / Exceeded</p>
          <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">{stats.ahead}</p>
          <p className="text-[10px] text-slate-400">promise{stats.ahead !== 1 ? 's' : ''} performing</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1"><AlertTriangle className="w-3 h-3" />At Risk / Behind</p>
          <p className="text-lg font-extrabold text-rose-500 mt-1 tabular-nums">{stats.behind}</p>
          <p className="text-[10px] text-slate-400">need{stats.behind === 1 ? 's' : ''} attention</p>
        </div>
      </div>

      {/* Daily pace chart */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h4 className="text-[13px] font-bold text-slate-900 dark:text-white">Daily Pace — Cumulative Promised vs Collected</h4>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800">
            Day {Math.min(dailySeries.filter(d => !d.isFuture).length, wdays.length)} of {wdays.length}
          </span>
        </div>

        <div className="relative pt-6 pb-1">
          <div className="relative h-44 flex items-end justify-between gap-2 sm:gap-3 px-1 border-b border-slate-200 dark:border-slate-700">
            {dailySeries.map(item => {
              const targetH = Math.max(2, (item.cumTarget / maxCum) * 100);
              const actualH = item.cumActual > 0 ? Math.max(3, (item.cumActual / maxCum) * 100) : 0;
              const onTrack = item.cumActual >= item.cumTarget * 0.999;
              const future = item.isFuture;

              return (
                <div key={item.date} className="flex-1 flex flex-col items-center h-full justify-end relative z-10 group">
                  {/* Hover tooltip */}
                  <div className="absolute -top-1 left-1/2 -translate-x-1/2 -translate-y-full opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-30">
                    <div className="bg-slate-900 dark:bg-slate-700 text-white text-[10px] font-bold rounded-md px-2 py-1 whitespace-nowrap shadow-lg">
                      {item.short} {item.dayNum} · {formatETB(item.cumActual)} / {formatETB(item.cumTarget)}
                    </div>
                    <div className="w-2 h-2 bg-slate-900 dark:bg-slate-700 rotate-45 mx-auto -mt-1" />
                  </div>

                  {/* Ghost target bar */}
                  {!future && (
                    <div
                      className="absolute bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[34px] rounded-t-[6px] z-0"
                      style={{
                        height: `${targetH}%`,
                        backgroundImage: 'repeating-linear-gradient(45deg, rgba(148,163,184,0.28) 0 4px, transparent 4px 8px)',
                        backgroundColor: 'rgba(148,163,184,0.12)',
                      }}
                    />
                  )}

                  {/* Actual bar */}
                  <div
                    className={`relative w-full max-w-[22px] rounded-t-[6px] transition-all duration-300 z-10 ${
                      future
                        ? 'bg-transparent'
                        : item.cumActual > 0
                        ? (onTrack ? 'bg-emerald-500' : 'bg-slate-900 dark:bg-blue-500')
                        : 'bg-slate-200 dark:bg-slate-700'
                    } ${item.isToday ? 'ring-2 ring-blue-500/60 ring-offset-2 ring-offset-white dark:ring-offset-slate-900' : ''}`}
                    style={{ height: future ? '2px' : `${actualH}%` }}
                  >
                    {!future && item.actualDay > 0 && (
                      <span className="text-[8px] font-extrabold text-white mb-1 leading-none drop-shadow-sm block text-center">
                        +{fmtCompact(item.actualDay)}
                      </span>
                    )}
                  </div>

                  {/* Label */}
                  <div className="absolute -bottom-[32px] text-center w-full">
                    <span className={`block text-[11px] font-bold ${item.isToday ? 'text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-300'}`}>
                      {item.short} {item.dayNum}
                    </span>
                    <span className="block text-[9px] text-slate-400 font-medium tabular-nums">
                      {future ? '—' : `${item.cumTarget > 0 ? ((item.cumActual / item.cumTarget) * 100).toFixed(0) : 0}%`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 pt-9 px-1">
            <div className="flex items-center gap-3.5">
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-slate-900 dark:bg-blue-500 inline-block" />Collected (cumulative)</span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm inline-block border border-slate-300 dark:border-slate-600"
                  style={{ backgroundImage: 'repeating-linear-gradient(45deg, rgba(148,163,184,0.5) 0 2px, transparent 2px 5px)' }} />
                Promised pace
              </span>
            </div>
            <span>Hover a day for exact figures</span>
          </div>
        </div>
      </div>

      {/* Per-KPI breakdown */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3">
        <h4 className="text-[13px] font-bold text-slate-900 dark:text-white">Breakdown by KPI</h4>
        {kpiRows.map(row => {
          const pct = row.promised > 0 ? (row.collected / row.promised) * 100 : 0;
          const pacePct = row.promised > 0 ? (row.expected / row.promised) * 100 : 0;
          const good = pct >= pacePct;
          return (
            <div key={row.id}>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-bold text-slate-700 dark:text-slate-200 truncate">{row.kpiName}</span>
                <span className="tabular-nums shrink-0 ml-2">
                  <strong className={good ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>{pct.toFixed(0)}%</strong>
                  <span className="text-slate-400"> · {formatETB(row.collected, true)} / {formatETB(row.promised, true)}</span>
                </span>
              </div>
              <div className="relative h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-visible">
                <div
                  className={`absolute left-0 top-0 h-full rounded-full ${good ? 'bg-emerald-500' : 'bg-blue-500'}`}
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
                {/* Expected pace marker */}
                <div
                  className="absolute top-[-3px] h-[16px] w-[2px] bg-slate-400 rounded"
                  style={{ left: `${Math.min(100, pacePct)}%` }}
                  title={`Expected pace ${pacePct.toFixed(0)}%`}
                />
              </div>
            </div>
          );
        })}
        <p className="text-[10px] text-slate-400 flex items-center gap-1 pt-1">
          <Info className="w-3 h-3" />The grey marker on each bar is where you should be by today (pace).
        </p>
      </div>

      {/* Multi-branch: area comparison + rankings */}
      {scopeBranches.length > 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Area comparison */}
          {areaRows.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card p-4 sm:p-5 lg:col-span-2">
              <h4 className="text-[13px] font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />Areas — Promised vs Collected
              </h4>
              <div className="space-y-3">
                {areaRows.map(a => {
                  const pct = a.promised > 0 ? (a.collected / a.promised) * 100 : 0;
                  const pacePct = a.promised > 0 ? (a.expected / a.promised) * 100 : 0;
                  return (
                    <div key={a.name}>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-bold text-slate-700 dark:text-slate-200">{a.name}</span>
                        <span className="tabular-nums text-slate-400">{formatETB(a.collected, true)} / {formatETB(a.promised, true)}</span>
                      </div>
                      <div className="relative h-2 bg-slate-100 dark:bg-slate-800 rounded-full">
                        <div className={`absolute left-0 top-0 h-full rounded-full ${pct >= pacePct ? 'bg-emerald-500' : 'bg-blue-500'}`} style={{ width: `${Math.min(100, pct)}%` }} />
                        <div className="absolute top-[-3px] h-[14px] w-[2px] bg-slate-400" style={{ left: `${Math.min(100, pacePct)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Rankings */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3">
            <div>
              <h4 className="text-[13px] font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-1.5 text-emerald-600">
                <ArrowUpRight className="w-3.5 h-3.5" />Top performers
              </h4>
              {ranked.top.slice(0, 3).map(b => (
                <div key={b.name} className="flex items-center justify-between text-[11px] py-1 border-b border-slate-50 dark:border-slate-800/60 last:border-0">
                  <span className="truncate font-semibold text-slate-600 dark:text-slate-300">{b.name}{b.code ? ` · ${b.code}` : ''}</span>
                  <span className={`font-bold shrink-0 ml-2 ${PERF_CHIP[b.status].split(' ')[1]}`}>{b.variance >= 0 ? '+' : ''}{b.variance.toFixed(0)} pts</span>
                </div>
              ))}
              {ranked.top.length === 0 && <p className="text-[11px] text-slate-400">No data</p>}
            </div>
            <div>
              <h4 className="text-[13px] font-bold text-rose-500 mb-2 flex items-center gap-1.5">
                <ArrowDownRight className="w-3.5 h-3.5" />Needs follow-up
              </h4>
              {ranked.bottom.slice(0, 3).map(b => (
                <div key={b.name} className="flex items-center justify-between text-[11px] py-1 border-b border-slate-50 dark:border-slate-800/60 last:border-0">
                  <span className="truncate font-semibold text-slate-600 dark:text-slate-300">{b.name}{b.code ? ` · ${b.code}` : ''}</span>
                  <span className="font-bold shrink-0 ml-2 text-rose-500">{b.variance >= 0 ? '+' : ''}{b.variance.toFixed(0)} pts</span>
                </div>
              ))}
              {ranked.bottom.length === 0 && <p className="text-[11px] text-slate-400">No data</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
