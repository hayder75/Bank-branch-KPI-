import React, { useMemo, useState } from 'react';
import { TrendingUp, Search, CheckCircle2, AlertTriangle, XCircle, Info, ChevronDown } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PromisePerfStatus } from '../types';
import { formatETB } from '../utils/promiseEngine';

const PERF_CHIP: Record<PromisePerfStatus, string> = {
  EXCEEDED: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  ON_TRACK: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
  AT_RISK: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  BEHIND_TARGET: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  NO_DATA: 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800',
};

const PERF_LABEL: Record<PromisePerfStatus, string> = {
  EXCEEDED: 'Exceeded', ON_TRACK: 'On Track', AT_RISK: 'At Risk', BEHIND_TARGET: 'Behind', NO_DATA: 'Not Started',
};

export const PromiseTrackerView: React.FC = () => {
  const {
    currentUser, areas, clusters, branches, kpis,
    promisePerformance,
  } = useApp();

  const isExec = ['ADMIN', 'SUPER_ADMIN', 'REGIONAL_DIRECTOR'].includes(currentUser.role);
  const isAreaMgr = currentUser.role === 'AREA_MANAGER';
  const isCluster = currentUser.role === 'AREA_CLUSTER' || currentUser.role === 'CLUSTER_OFFICER';

  const visibleBranches = useMemo(() => {
    if (isExec) return branches;
    if (isAreaMgr) return branches.filter(b => b.areaId === currentUser.assignedAreaId);
    if (isCluster) return branches.filter(b => b.clusterId === currentUser.assignedClusterId);
    return branches;
  }, [branches, isExec, isAreaMgr, isCluster, currentUser]);

  const visibleBranchIds = useMemo(() => new Set(visibleBranches.map(b => b.id)), [visibleBranches]);

  // Aggregate to one row per branch across the filtered KPI + window
  const [kpiFilter, setKpiFilter] = useState<number | 'ALL'>('ALL');
  const [areaFilter, setAreaFilter] = useState<number | 'ALL'>('ALL');
  const [clusterFilter, setClusterFilter] = useState<number | 'ALL'>('ALL');
  const [windowFilter, setWindowFilter] = useState<'OPEN' | 'CLOSED' | 'ALL'>('OPEN');
  const [search, setSearch] = useState('');

  const activeKpis = kpis.filter(k => k.isActive);

  const rows = useMemo(() => {
    // group performance records by branch
    type Agg = {
      branchId: number;
      promised: number;
      actual: number;
      expected: number;
      planStatuses: Set<string>;
      statuses: PromisePerfStatus[];
    };
    const map = new Map<number, Agg>();

    promisePerformance.forEach(r => {
      if (!visibleBranchIds.has(r.branch.id)) return;
      if (kpiFilter !== 'ALL' && r.kpi.id !== kpiFilter) return;
      if (windowFilter === 'OPEN' && r.planStatus !== 'Open') return;
      if (windowFilter === 'CLOSED' && r.planStatus !== 'Closed') return;

      let a = map.get(r.branch.id);
      if (!a) {
        a = { branchId: r.branch.id, promised: 0, actual: 0, expected: 0, planStatuses: new Set(), statuses: [] };
        map.set(r.branch.id, a);
      }
      a.promised += r.plan.totalPromised;
      a.actual += r.actualToDate;
      a.expected += r.expectedToDate;
      a.planStatuses.add(r.planStatus);
      if (r.elapsedWorkingDays > 0) a.statuses.push(r.status);
    });

    return Array.from(map.values())
      .map(a => {
        const branch = branches.find(b => b.id === a.branchId)!;
        const achievementPct = a.promised > 0 ? (a.actual / a.promised) * 100 : 0;
        const pacePct = a.promised > 0 ? (a.expected / a.promised) * 100 : 0;
        const variance = achievementPct - pacePct;

        let status: PromisePerfStatus = 'NO_DATA';
        if (a.statuses.length > 0) {
          const worstOrder: PromisePerfStatus[] = ['BEHIND_TARGET', 'AT_RISK', 'ON_TRACK', 'EXCEEDED'];
          status = a.statuses.reduce((worst, s) => worstOrder.indexOf(s) < worstOrder.indexOf(worst) ? s : worst, 'EXCEEDED' as PromisePerfStatus);
        }

        return {
          branch,
          area: areas.find(x => x.id === branch.areaId),
          cluster: clusters.find(c => c.id === branch.clusterId),
          promised: a.promised,
          actual: a.actual,
          expected: a.expected,
          achievementPct,
          pacePct,
          variance,
          status,
          planStatuses: a.planStatuses,
        };
      })
      .filter(r =>
        (areaFilter === 'ALL' || r.branch.areaId === areaFilter) &&
        (clusterFilter === 'ALL' || r.branch.clusterId === clusterFilter) &&
        (!search || r.branch.name.toLowerCase().includes(search.toLowerCase()) || r.branch.code.includes(search))
      )
      .sort((x, y) => y.variance - x.variance);
  }, [promisePerformance, visibleBranchIds, kpiFilter, windowFilter, areaFilter, clusterFilter, search, branches, areas, clusters]);

  const totals = useMemo(() => ({
    promised: rows.reduce((s, r) => s + r.promised, 0),
    actual: rows.reduce((s, r) => s + r.actual, 0),
    behind: rows.filter(r => r.status === 'BEHIND_TARGET').length,
    exceeded: rows.filter(r => r.status === 'EXCEEDED').length,
  }), [rows]);
  const overallPct = totals.promised > 0 ? (totals.actual / totals.promised) * 100 : 0;

  const scopeLabel = isExec ? 'All Areas' : isAreaMgr ? areas.find(a => a.id === currentUser.assignedAreaId)?.name || '' : clusters.find(c => c.id === currentUser.assignedClusterId)?.name || '';

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-8">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-card">
        <h1 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-blue-600" />
          Promise Tracker
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Branch promises vs real CBS collections · scope: <strong className="text-slate-700 dark:text-slate-200">{scopeLabel}</strong> · {rows.length} branches with promises
        </p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Promised', value: formatETB(totals.promised), sub: 'ETB in selected window', cls: 'text-slate-900 dark:text-white' },
          { label: 'Collected (CBS)', value: formatETB(totals.actual), sub: `${overallPct.toFixed(1)}% of promise`, cls: 'text-blue-600 dark:text-blue-400' },
          { label: 'Exceeding Promise', value: String(totals.exceeded), sub: 'branches ahead of plan', cls: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Behind Promise', value: String(totals.behind), sub: 'need supervisory follow-up', cls: 'text-rose-600 dark:text-rose-400' },
        ].map(c => (
          <div key={c.label} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <p className="text-[11px] font-bold tracking-wide uppercase text-slate-400">{c.label}</p>
            <p className={`text-lg font-extrabold mt-1 ${c.cls}`}>{c.value}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">{c.sub}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2 shadow-card">
        <div className="relative col-span-2">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search branch or code…"
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-3 py-2 text-xs font-semibold focus:outline-none focus:border-blue-500"
          />
        </div>
        {[
          { allLabel: 'All KPIs', value: kpiFilter, set: setKpiFilter, options: activeKpis.map(k => ({ v: k.id as any, l: k.code })) },
          ...(isExec ? [{ allLabel: 'All Areas', value: areaFilter, set: setAreaFilter, options: areas.map(a => ({ v: a.id as any, l: a.name.replace(' Area', '') })) }] : []),
          ...(isExec || isAreaMgr
            ? [{
                allLabel: isAreaMgr ? 'All Clusters' : 'All Clusters',
                value: clusterFilter, set: setClusterFilter,
                options: (isAreaMgr ? clusters.filter(c => c.areaId === currentUser.assignedAreaId) : clusters).map(c => ({ v: c.id as any, l: c.name.replace(' Cluster', '') })),
              }]
            : []),
        ].map((sel, i) => (
          <div key={i} className="relative">
            <select
              value={String(sel.value)}
              onChange={e => sel.set(e.target.value === 'ALL' ? 'ALL' : parseInt(e.target.value, 10))}
              className="w-full appearance-none bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-3 pr-7 py-2 text-xs font-semibold cursor-pointer"
            >
              <option value="ALL">{sel.allLabel}</option>
              {sel.options.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
            </select>
            <ChevronDown className="w-3 h-3 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
        ))}
        <div className="relative">
          <select
            value={windowFilter}
            onChange={e => setWindowFilter(e.target.value as any)}
            className="w-full appearance-none bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-3 pr-7 py-2 text-xs font-semibold cursor-pointer"
          >
            <option value="OPEN">Open plans</option>
            <option value="CLOSED">Closed plans</option>
            <option value="ALL">All windows</option>
          </select>
          <ChevronDown className="w-3 h-3 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        </div>
      </div>

      {/* Table — fits the screen, no side-scrolling */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-card">
        <table className="w-full text-[11px] sm:text-[12px]">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-950 text-left text-[10px] uppercase tracking-wide text-slate-400">
              <th className="p-2 font-bold">Branch</th>
              <th className="p-2 font-bold text-right">Promised</th>
              <th className="p-2 font-bold text-right hidden sm:table-cell">Expected</th>
              <th className="p-2 font-bold text-right">Collected</th>
              <th className="p-2 font-bold text-right">%</th>
              <th className="p-2 font-bold hidden md:table-cell">Area</th>
              <th className="p-2 font-bold text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={7} className="p-8 text-center text-slate-400">No promises match the current filters.</td></tr>
            )}
            {rows.map(r => {
              const pctColor = r.variance >= -5 ? 'text-emerald-600 dark:text-emerald-400' : r.variance >= -15 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-500';
              return (
                <tr key={r.branch.id} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                  <td className="p-2 min-w-0">
                    <span className="block font-bold text-slate-800 dark:text-slate-100 truncate max-w-[105px] sm:max-w-none">{r.branch.name}</span>
                    <span className="block text-[10px] text-slate-400 font-mono">{r.branch.code || 'no code'}<span className="md:hidden"> · {r.cluster?.name?.replace(' Cluster', '')}</span></span>
                  </td>
                  <td className="p-2 text-right font-bold text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">{formatETB(r.promised, true)}</td>
                  <td className="p-2 text-right text-slate-400 tabular-nums whitespace-nowrap hidden sm:table-cell">{formatETB(r.expected, true)}</td>
                  <td className="p-2 text-right font-semibold text-blue-600 dark:text-blue-400 tabular-nums whitespace-nowrap">{formatETB(r.actual, true)}</td>
                  <td className="p-2 text-right">
                    <span className={`font-bold tabular-nums ${pctColor}`}>{r.achievementPct.toFixed(0)}%</span>
                    <div className={`text-[10px] font-semibold ${r.variance >= 0 ? 'text-emerald-500' : 'text-rose-400'}`}>
                      {r.variance >= 0 ? '+' : ''}{r.variance.toFixed(0)}
                    </div>
                  </td>
                  <td className="p-2 text-slate-500 hidden md:table-cell">{r.area?.name?.replace(' Area', '')}</td>
                  <td className="p-2 text-right">
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${PERF_CHIP[r.status]}`}>
                      {PERF_LABEL[r.status]}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="flex items-start gap-2 text-[12px] text-slate-400 px-1">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        Expected-by-now uses each promise's equal daily split across working days (Sundays excluded). "Achieved" compares CBS-collected money against the full promise.
      </p>
    </div>
  );
};
