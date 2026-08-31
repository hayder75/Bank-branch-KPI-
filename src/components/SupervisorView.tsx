import React, { useState, useMemo } from 'react';
import {
  Users,
  Building2,
  CalendarOff,
} from 'lucide-react';
import { PromiseInsights } from './PromiseInsights';
import { WindowPickerCalendar } from './WindowPickerCalendar';
import { useApp } from '../context/AppContext';
import { formatValue } from '../utils/calculations';
import { MiniSparkline } from './MiniSparkline';
import { resolvePeriodRange, startOfWeek, startOfMonth } from '../utils/promiseEngine';

export const SupervisorView: React.FC = () => {
  const {
    currentUser,
    areas,
    clusters,
    kpis,
    promiseKpiRecords,
    promisePlans,
    promiseAnchorDate,
    setPromiseAnchorDate,
    promiseWindowType,
    setPromiseWindowType,
  } = useApp();

  const [selectedKpiId, setSelectedKpiId] = useState<number>(1);
  const [selectedAreaId, setSelectedAreaId] = useState<number>(currentUser.assignedAreaId || 1);
  const [selectedClusterFilter, setSelectedClusterFilter] = useState<string>('ALL');

  const activeKpi = useMemo(() => {
    return kpis.find(k => k.id === selectedKpiId && k.isActive)
        || kpis.find(k => k.isActive)
        || kpis[0];
  }, [kpis, selectedKpiId]);

  const isAreaManager = currentUser.role === 'AREA_MANAGER';
  const isClusterOfficer = currentUser.role === 'CLUSTER_OFFICER' || currentUser.role === 'AREA_CLUSTER';
  const isRegionalOrAdmin = currentUser.role === 'REGIONAL_DIRECTOR' || currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';

  const scopedArea = useMemo(() => {
    if (isAreaManager || isClusterOfficer) {
      return areas.find(a => a.id === currentUser.assignedAreaId) || areas[0];
    }
    return areas.find(a => a.id === selectedAreaId) || areas[0];
  }, [currentUser, areas, selectedAreaId, isAreaManager, isClusterOfficer]);

  const scopedClusters = useMemo(() => {
    if (isClusterOfficer) {
      return clusters.filter(c => c.id === currentUser.assignedClusterId);
    }
    return clusters.filter(c => c.areaId === scopedArea.id);
  }, [currentUser, clusters, scopedArea, isClusterOfficer]);

  const scopedBranchRecords = useMemo(() => {
    return promiseKpiRecords.filter(r => {
      if (r.kpi.id !== activeKpi.id) return false;
      if (isClusterOfficer) {
        if (r.branch.clusterId !== currentUser.assignedClusterId) return false;
      } else {
        if (r.branch.areaId !== scopedArea.id) return false;
      }
      if (selectedClusterFilter !== 'ALL' && r.branch.clusterId.toString() !== selectedClusterFilter) {
        return false;
      }
      return true;
    });
  }, [promiseKpiRecords, activeKpi.id, currentUser, scopedArea, selectedClusterFilter, isClusterOfficer]);

  const totalCommitment = useMemo(() => {
    return scopedBranchRecords.reduce((s, r) => s + r.commitment.committedValue, 0);
  }, [scopedBranchRecords]);

  const totalActual = useMemo(() => {
    return scopedBranchRecords.reduce((s, r) => s + r.cumulativeActual, 0);
  }, [scopedBranchRecords]);

  const overallPct = totalCommitment > 0 ? (totalActual / totalCommitment) * 100 : 0;

  const atRiskCount = useMemo(() => {
    return scopedBranchRecords.filter(r => r.status === 'BEHIND_TARGET' || r.status === 'AT_RISK').length;
  }, [scopedBranchRecords]);

  // Weekly cumulative curve for the sparkline
  const sparkValues = useMemo(() => {
    const days: ('Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday')[] =
      ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    let running = 0;
    return days.map(d => {
      running += scopedBranchRecords.reduce((s, r) => s + (r.dailyEntries[d]?.dailyValue || 0), 0);
      return running;
    });
  }, [scopedBranchRecords]);

  // Dates that already have a submitted promise — shaded green on the calendar
  const filledWeeks = useMemo(() => {
    const s = new Set<string>();
    promisePlans.forEach(p => { if (p.periodType === 'WEEKLY') s.add(startOfWeek(p.startDate)); });
    return Array.from(s);
  }, [promisePlans]);
  const filledMonths = useMemo(() => {
    const s = new Set<string>();
    promisePlans.forEach(p => { if (p.periodType === 'MONTHLY') s.add(startOfMonth(p.startDate)); });
    return Array.from(s);
  }, [promisePlans]);

  const range = resolvePeriodRange(promiseAnchorDate, promiseWindowType);
  const hasPlan = scopedBranchRecords.length > 0;

  const statCards = [
    {
      icon: Users,
      label: 'Total Commitment',
      value: formatValue(totalCommitment, activeKpi),
      delta: `${scopedBranchRecords.length} branches`,
      tone: 'neutral' as const,
      spark: null as number[] | null,
    },
    {
      icon: Building2,
      label: 'Total Achieved',
      value: formatValue(totalActual, activeKpi),
      delta: `${overallPct.toFixed(1)}% of plan`,
      tone: (totalActual >= totalCommitment ? 'up' : 'down') as 'up' | 'down',
      spark: sparkValues,
    },
    {
      icon: Users,
      label: 'Overall Pace',
      value: `${overallPct.toFixed(1)}%`,
      delta: 'week-to-date pace',
      tone: 'neutral' as const,
      spark: null as number[] | null,
    },
    {
      icon: Building2,
      label: 'Attention Needed',
      value: `${atRiskCount}`,
      delta: 'branches behind / at risk',
      tone: (atRiskCount > 0 ? 'down' : 'up') as 'up' | 'down',
      spark: null as number[] | null,
    },
  ];

  return (
    <div className="space-y-5 w-full pb-16 lg:pb-8">

      {/* Reporting window selector */}
      <WindowPickerCalendar
        anchorDate={promiseAnchorDate}
        windowType={promiseWindowType}
        onPick={setPromiseAnchorDate}
        onToggleWindow={setPromiseWindowType}
        filledMonths={filledMonths}
        filledWeeks={filledWeeks}
      />

      {/* Welcome header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {scopedArea.name}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Supervisory field oversight · {currentUser.fullName} ({currentUser.role.replace('_', ' ').toLowerCase()})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isRegionalOrAdmin && (
            <label className="flex items-center gap-2 h-10 pl-3 pr-1.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-lg text-xs shadow-card cursor-pointer hover:border-slate-300 dark:hover:border-slate-600 transition max-w-full">
              <span className="text-slate-400 font-medium">Area</span>
              <select
                id="supervisor-area-select"
                value={selectedAreaId}
                onChange={(e) => setSelectedAreaId(parseInt(e.target.value, 10))}
                className="bg-transparent text-slate-900 dark:text-slate-100 font-semibold focus:outline-none cursor-pointer pr-0.5"
              >
                {areas.map(a => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
          )}

          <label className="flex items-center gap-2 h-10 pl-3 pr-1.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-lg text-xs shadow-card cursor-pointer hover:border-slate-300 dark:hover:border-slate-600 transition max-w-full">
            <span className="text-slate-400 font-medium">KPI</span>
            <select
              id="supervisor-kpi-select"
              value={selectedKpiId}
              onChange={(e) => setSelectedKpiId(parseInt(e.target.value, 10))}
              className="bg-transparent text-slate-900 dark:text-slate-100 font-semibold focus:outline-none cursor-pointer pr-0.5"
            >
              {kpis.filter(k => k.isActive).map(k => (
                <option key={k.id} value={k.id}>{k.name}</option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Cluster filter (for multi-cluster scopes) */}
      {scopedClusters.length > 1 && (
        <div className="flex justify-end">
          <select
            id="filter-cluster-select"
            value={selectedClusterFilter}
            onChange={(e) => setSelectedClusterFilter(e.target.value)}
            className="h-9 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-lg px-2.5 text-slate-700 dark:text-slate-300 text-xs font-semibold focus:outline-none focus:border-slate-300 dark:focus:border-slate-600 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            <option value="ALL">All Clusters</option>
            {scopedClusters.map(c => (
              <option key={c.id} value={c.id.toString()}>{c.name}</option>
            ))}
          </select>
        </div>
      )}

      {hasPlan ? (
        <>
          {/* Live promise analytics scoped to this supervisor's area / cluster */}
          <PromiseInsights />

          {/* Stat cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {statCards.map((card, idx) => {
              const Icon = card.icon;
              return (
                <div key={idx} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-lg border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                      </span>
                      <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-300 truncate">{card.label}</span>
                    </div>
                    {card.spark && card.spark.length > 1 && (
                      <MiniSparkline values={card.spark} positive={totalActual >= totalCommitment} />
                    )}
                  </div>

                  <div className="border-t border-dashed border-slate-200 dark:border-slate-700 mt-3.5 pt-3.5">
                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                      {card.value}
                    </div>
                    <div className="mt-1 text-[11px] font-semibold flex items-center gap-1.5">
                      {card.tone === 'up' && <span className="text-emerald-600 dark:text-emerald-400">▲</span>}
                      {card.tone === 'down' && <span className="text-rose-500">▼</span>}
                      <span className={card.tone === 'neutral' ? 'text-slate-400' : card.tone === 'up' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
                        {card.delta}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        /* Honest empty state — no plan for the selected window */
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card p-10 text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
            <CalendarOff className="w-6 h-6 text-slate-400" />
          </div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">No promise plan recorded</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            There are no submitted promises for <strong className="text-slate-700 dark:text-slate-200">{range.startDate} → {range.endDate}</strong>
            {' '}({promiseWindowType === 'WEEKLY' ? 'this week' : 'this month'}). Pick a <span className="text-emerald-600 dark:text-emerald-400 font-semibold">green-shaded date</span> above, or submit promises for this period to see the breakdown.
          </p>
        </div>
      )}

    </div>
  );
};
