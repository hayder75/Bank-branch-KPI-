import React, { useState, useMemo } from 'react';
import {
  Building2, Users, Phone, Search, ListChecks, ChevronDown,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { resolvePeriodRange } from '../utils/promiseEngine';
import { PromisePerfStatus } from '../types';
import { BranchDetailView } from './BranchDetailView';

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 });

const PERF_LABEL: Record<PromisePerfStatus, string> = {
  EXCEEDED: 'Exceeded', ON_TRACK: 'On Track', AT_RISK: 'At Risk', BEHIND_TARGET: 'Behind', NO_DATA: 'No Promise',
};
const PERF_CHIP: Record<PromisePerfStatus, string> = {
  EXCEEDED: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  ON_TRACK: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
  AT_RISK: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  BEHIND_TARGET: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  NO_DATA: 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800',
};

export const BranchOversightView: React.FC = () => {
  const {
    currentUser, areas, clusters, branches, kpis, allUsers,
    promisePerformance, juneBaseline,
    promiseAnchorDate, promiseWindowType,
    selectedDrillDownBranchId, setSelectedDrillDownBranchId,
  } = useApp();

  const [kpiFilter, setKpiFilter] = useState<number | 'ALL'>('ALL');
  const [search, setSearch] = useState('');

  const selectedBranch = branches.find(b => b.id === selectedDrillDownBranchId) || null;
  const isAreaMgr = currentUser.role === 'AREA_MANAGER';
  const isCluster = currentUser.role === 'CLUSTER_OFFICER' || currentUser.role === 'AREA_CLUSTER';

  const scopedBranches = useMemo(() => {
    if (isAreaMgr) return branches.filter(b => b.areaId === currentUser.assignedAreaId);
    if (isCluster) return branches.filter(b => b.clusterId === currentUser.assignedClusterId);
    return branches;
  }, [branches, currentUser, isAreaMgr, isCluster]);

  const range = resolvePeriodRange(promiseAnchorDate, promiseWindowType);

  const rows = useMemo(() => {
    return scopedBranches
      .map(branch => {
        const perfs = promisePerformance.filter(p =>
          p.branch.id === branch.id &&
          p.plan.startDate === range.startDate && p.plan.endDate === range.endDate &&
          (kpiFilter === 'ALL' || p.kpi.id === kpiFilter)
        );
        const promised = perfs.reduce((s, p) => s + p.plan.totalPromised, 0);
        const actual = perfs.reduce((s, p) => s + p.actualToDate, 0);
        const achievementPct = promised > 0 ? (actual / promised) * 100 : 0;

        let status: PromisePerfStatus = 'NO_DATA';
        if (perfs.length > 0) {
          const worstOrder: PromisePerfStatus[] = ['BEHIND_TARGET', 'AT_RISK', 'ON_TRACK', 'EXCEEDED'];
          status = perfs.reduce((w, p) => (worstOrder.indexOf(p.status) < worstOrder.indexOf(w) ? p.status : w), 'EXCEEDED');
        }

        const june = juneBaseline[branch.id] || 0;
        const vsJune = actual - june;
        const growthVsJunePct = june > 0 ? (vsJune / june) * 100 : 0;

        const cluster = clusters.find(c => c.id === branch.clusterId);
        const supervisor = cluster?.officerUserId ? allUsers.find(u => u.id === cluster.officerUserId) : null;

        return { branch, cluster, supervisor, promised, actual, achievementPct, status, june, vsJune, growthVsJunePct };
      })
      .filter(r => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          r.branch.name.toLowerCase().includes(q) ||
          r.branch.code.toLowerCase().includes(q) ||
          (r.branch.managerName || '').toLowerCase().includes(q) ||
          (r.cluster?.name || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.branch.name.localeCompare(b.branch.name));
  }, [scopedBranches, promisePerformance, range.startDate, range.endDate, kpiFilter, search, clusters, allUsers, juneBaseline]);

  const scopeLabel = isAreaMgr ? areas.find(a => a.id === currentUser.assignedAreaId)?.name
    : isCluster ? clusters.find(c => c.id === currentUser.assignedClusterId)?.name
    : 'All Areas';

  if (selectedBranch) {
    return (
      <BranchDetailView
        branch={selectedBranch}
        onClose={() => setSelectedDrillDownBranchId(null)}
      />
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-8">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-card">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center shrink-0 text-white">
            <ListChecks className="w-[18px] h-[18px]" />
          </span>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">Branch Oversight</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Every branch in <strong className="text-slate-700 dark:text-slate-200">{scopeLabel}</strong> · window {range.startDate} → {range.endDate}
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 grid grid-cols-2 md:grid-cols-3 gap-2 shadow-card">
        <div className="relative col-span-2 md:col-span-2">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search branch, code, manager or cluster…"
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-3 py-2 text-xs font-semibold focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="relative">
          <select
            value={String(kpiFilter)}
            onChange={e => setKpiFilter(e.target.value === 'ALL' ? 'ALL' : parseInt(e.target.value, 10))}
            className="w-full appearance-none bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-3 pr-7 py-2 text-xs font-semibold cursor-pointer"
          >
            <option value="ALL">All KPIs</option>
            {kpis.filter(k => k.isActive).map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
          <ChevronDown className="w-3 h-3 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] sm:text-[12px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 text-left text-[10px] uppercase tracking-wide text-slate-400">
                <th className="p-2 font-bold sticky left-0 bg-slate-50 dark:bg-slate-950">Branch</th>
                <th className="p-2 font-bold">Cluster</th>
                <th className="p-2 font-bold">Supervisor</th>
                <th className="p-2 font-bold">Branch Mgr</th>
                <th className="p-2 font-bold text-right">Promised</th>
                <th className="p-2 font-bold text-right">Actual</th>
                <th className="p-2 font-bold text-right">%</th>
                <th className="p-2 font-bold text-right hidden lg:table-cell">June</th>
                <th className="p-2 font-bold text-right hidden lg:table-cell">Vs June</th>
                <th className="p-2 font-bold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map(r => {
                const isSel = r.branch.id === selectedDrillDownBranchId;
                const pctColor = r.achievementPct >= 100 ? 'text-emerald-600 dark:text-emerald-400' : r.achievementPct >= 80 ? 'text-slate-900 dark:text-white' : 'text-amber-600 dark:text-amber-400';
                const juneColor = r.june > 0
                  ? (r.vsJune >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500')
                  : 'text-slate-400';
                return (
                  <tr
                    key={r.branch.id}
                    onClick={() => setSelectedDrillDownBranchId(isSel ? null : r.branch.id)}
                    className={`cursor-pointer transition-colors ${isSel ? 'bg-slate-50 dark:bg-slate-800/70' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'}`}
                  >
                    <td className="p-2 sticky left-0 bg-inherit min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate max-w-[140px]">{r.branch.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{r.branch.code || 'no code'}</div>
                    </td>
                    <td className="p-2 text-slate-500 dark:text-slate-400">{r.cluster?.name?.replace(' Cluster', '') || '—'}</td>
                    <td className="p-2 text-slate-500 dark:text-slate-400">{r.supervisor?.fullName || '—'}</td>
                    <td className="p-2 min-w-0">
                      <div className="text-slate-700 dark:text-slate-200 font-medium truncate max-w-[130px]">{r.branch.managerName || <span className="italic text-slate-400">unassigned</span>}</div>
                      <div className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                        <Phone className="w-2.5 h-2.5" />{r.branch.managerPhone || '—'}
                      </div>
                    </td>
                    <td className="p-2 text-right font-bold text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                      {r.promised > 0 ? fmt(r.promised) : <span className="text-slate-300 dark:text-slate-600 font-medium">—</span>}
                    </td>
                    <td className="p-2 text-right font-semibold text-blue-600 dark:text-blue-400 tabular-nums whitespace-nowrap">
                      {r.actual > 0 ? fmt(r.actual) : <span className="text-slate-300 dark:text-slate-600 font-medium">—</span>}
                    </td>
                    <td className="p-2 text-right">
                      {r.promised > 0
                        ? <span className={`font-bold tabular-nums ${pctColor}`}>{r.achievementPct.toFixed(0)}%</span>
                        : <span className="text-slate-300 dark:text-slate-600">—</span>}
                    </td>
                    <td className="p-2 text-right text-slate-400 tabular-nums whitespace-nowrap hidden lg:table-cell">
                      {r.june > 0 ? fmt(r.june) : '—'}
                    </td>
                    <td className={`p-2 text-right tabular-nums whitespace-nowrap hidden lg:table-cell ${juneColor}`}>
                      {r.june > 0
                        ? <>{r.vsJune >= 0 ? '+' : ''}{fmt(r.vsJune)}<div className="text-[10px] font-semibold">{r.growthVsJunePct >= 0 ? '▲' : '▼'} {Math.abs(r.growthVsJunePct).toFixed(0)}%</div></>
                        : '—'}
                    </td>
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
        {rows.length === 0 && (
          <div className="p-8 text-center text-slate-400 text-xs">No branches match your search.</div>
        )}
      </div>
    </div>
  );
};
