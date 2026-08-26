import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  Download,
  Printer,
  Search
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { exportToCsv, formatValue, getStatusBadgeInfo } from '../utils/calculations';
import { resolvePeriodRange, workingDaysBetween } from '../utils/promiseEngine';

export const ReportsView: React.FC = () => {
  const { promiseKpiRecords, branches, kpis, areas, currentUser, promiseAnchorDate, promiseWindowType } = useApp();

  // Reporting window label derived from the live promise window
  const activePeriodLabel = useMemo(() => {
    const range = resolvePeriodRange(promiseAnchorDate, promiseWindowType);
    const wd = workingDaysBetween(range.startDate, range.endDate).length;
    return `${promiseWindowType === 'WEEKLY' ? 'Week' : 'Month'} ${range.startDate} → ${range.endDate} (${wd} working days, Sundays excluded)`;
  }, [promiseAnchorDate, promiseWindowType]);

  const [selectedKpiId, setSelectedKpiId] = useState<number>(1);
  const [selectedAreaId, setSelectedAreaId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const activeKpi = useMemo(() => {
    return kpis.find(k => k.id === selectedKpiId && k.isActive)
        || kpis.find(k => k.isActive)
        || kpis[0];
  }, [kpis, selectedKpiId]);

  // Determine user's authorized scope
  const isBranchPersonnel = currentUser.role === 'BRANCH_MANAGER';
  const isClusterOfficer = currentUser.role === 'AREA_CLUSTER' || currentUser.role === 'CLUSTER_OFFICER';
  const isAreaManager = currentUser.role === 'AREA_MANAGER';

  const reportRecords = useMemo(() => {
    return promiseKpiRecords.filter(r => {
      if (r.kpi.id !== activeKpi.id) return false;

      // 1. Role-Based Scope Isolation
      if (isBranchPersonnel) {
        if (r.branch.id !== (currentUser.assignedBranchId || 1)) return false;
      } else if (isClusterOfficer) {
        if (r.branch.clusterId !== (currentUser.assignedClusterId || 1)) return false;
      } else if (isAreaManager) {
        if (r.branch.areaId !== (currentUser.assignedAreaId || 1)) return false;
      } else {
        // Executive / Admin scope with optional Area filter
        if (selectedAreaId !== 'ALL' && r.branch.areaId.toString() !== selectedAreaId) return false;
      }

      // 2. Text Search Filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          r.branch.name.toLowerCase().includes(q) ||
          r.branch.code.toLowerCase().includes(q) ||
          r.branch.managerName.toLowerCase().includes(q)
        );
      }
      return true;
    }).sort((a, b) => b.achievementPct - a.achievementPct);
  }, [promiseKpiRecords, activeKpi.id, selectedAreaId, searchQuery, currentUser, isBranchPersonnel, isClusterOfficer, isAreaManager]);

  const assignedBranch = useMemo(() => {
    return branches.find(b => b.id === currentUser.assignedBranchId) || branches[0];
  }, [branches, currentUser.assignedBranchId]);

  const handleExportCsv = () => {
    const exportData = reportRecords.map((r, idx) => ({
      Rank: idx + 1,
      Branch_Code: r.branch.code,
      Branch_Name: r.branch.name,
      Area: `Area ${r.branch.areaId}`,
      Cluster: `Cluster ${r.branch.clusterId}`,
      Branch_Manager: r.branch.managerName,
      KPI_Name: r.kpi.name,
      Weekly_Commitment: r.commitment.committedValue,
      Monday: r.dailyEntries.Monday?.dailyValue || 0,
      Tuesday: r.dailyEntries.Tuesday?.dailyValue || 0,
      Wednesday: r.dailyEntries.Wednesday?.dailyValue || 0,
      Thursday: r.dailyEntries.Thursday?.dailyValue || 0,
      Friday: r.dailyEntries.Friday?.dailyValue || 0,
      Saturday: r.dailyEntries.Saturday?.dailyValue || 0,
      Cumulative_Actual: r.cumulativeActual,
      Achievement_Percentage: `${r.achievementPct.toFixed(2)}%`,
      Target_Gap: r.gap,
      Status: r.status,
      Notes_Count: r.notes.length,
      Period: activePeriodLabel,
    }));

    const scopePrefix = isBranchPersonnel
      ? `Branch_${assignedBranch.code}`
      : isClusterOfficer
      ? `Cluster_${currentUser.assignedClusterId}`
      : isAreaManager
      ? `Area_${currentUser.assignedAreaId}`
      : 'Regional';

    exportToCsv(exportData, `${scopePrefix}_KPI_Report_${activeKpi.code}_${promiseAnchorDate}`);
  };

  const handlePrint = () => {
    window.print();
  };

  const scopeLabel = isBranchPersonnel
    ? `Authorized branch report for ${assignedBranch.name} (${assignedBranch.code}) · ${activePeriodLabel}`
    : isClusterOfficer
    ? `Cluster ${currentUser.assignedClusterId} report (${reportRecords.length} assigned branches) · ${activePeriodLabel}`
    : isAreaManager
    ? `Area ${currentUser.assignedAreaId} report (${reportRecords.length} assigned branches) · ${activePeriodLabel}`
    : `Full consolidated performance table for ${activePeriodLabel}.`;

  return (
    <div className="space-y-5 w-full pb-12">

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-blue-600 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-[18px] h-[18px] text-white" />
            </span>
            Performance Matrix
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5">
            {scopeLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handlePrint}
            className="h-10 px-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition inline-flex items-center gap-2 cursor-pointer shadow-card"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
          <button
            id="export-csv-btn"
            onClick={handleExportCsv}
            className="h-10 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-bold transition inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl p-3.5 border border-slate-200/80 dark:border-slate-800 shadow-card flex flex-wrap gap-2.5 items-center justify-between">
        <div className="flex flex-wrap items-center gap-2.5">

          {/* KPI Selector */}
          <label className="flex items-center gap-2 h-9 pl-3 pr-1.5 bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-xs cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition">
            <span className="text-slate-400 font-medium">KPI</span>
            <select
              value={selectedKpiId}
              onChange={(e) => setSelectedKpiId(parseInt(e.target.value, 10))}
              className="bg-transparent font-semibold text-xs text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer pr-0.5"
            >
              {kpis.filter(k => k.isActive).map(k => (
                <option key={k.id} value={k.id}>{k.name}</option>
              ))}
            </select>
          </label>

          {/* Area Selector */}
          {!isBranchPersonnel && !isClusterOfficer && !isAreaManager ? (
            <label className="flex items-center gap-2 h-9 pl-3 pr-1.5 bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-xs cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition">
              <span className="text-slate-400 font-medium">Area</span>
              <select
                value={selectedAreaId}
                onChange={(e) => setSelectedAreaId(e.target.value)}
                className="bg-transparent font-semibold text-xs text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer pr-0.5"
              >
                <option value="ALL">All 3 Areas (100 Branches)</option>
                {areas.map(a => (
                  <option key={a.id} value={a.id.toString()}>{a.name}</option>
                ))}
              </select>
            </label>
          ) : (
            <span className="inline-flex items-center h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {isAreaManager
                ? `Scoped to Area ${currentUser.assignedAreaId}`
                : isClusterOfficer
                ? `Scoped to Cluster ${currentUser.assignedClusterId}`
                : `Scoped to ${assignedBranch.name}`}
            </span>
          )}
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search branch, code, or manager..."
            className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition"
          />
        </div>
      </div>

      {/* Data grid */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 text-[10px] uppercase tracking-wider font-bold text-slate-400">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-3">Branch</th>
                <th className="py-3 px-3 text-right">Commitment</th>
                <th className="py-3 px-2.5 text-right">Mon</th>
                <th className="py-3 px-2.5 text-right">Tue</th>
                <th className="py-3 px-2.5 text-right">Wed</th>
                <th className="py-3 px-2.5 text-right">Thu</th>
                <th className="py-3 px-2.5 text-right">Fri</th>
                <th className="py-3 px-3 text-right">Cumulative</th>
                <th className="py-3 px-3 text-right">Achieved</th>
                <th className="py-3 px-3 text-right">Gap</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reportRecords.map((r, idx) => {
                const statusBadge = getStatusBadgeInfo(r.status);
                return (
                  <tr key={r.branch.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-bold text-slate-300 dark:text-slate-600 tabular-nums">
                      {idx + 1}
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {r.branch.name}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {r.branch.code} · Area {r.branch.areaId} · {r.branch.managerName}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                      {formatValue(r.commitment.committedValue, r.kpi)}
                    </td>

                    <td className="py-2.5 px-2.5 text-right text-slate-400 dark:text-slate-500 tabular-nums">
                      {formatValue(r.dailyEntries.Monday?.dailyValue || 0, r.kpi)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-400 dark:text-slate-500 tabular-nums">
                      {formatValue(r.dailyEntries.Tuesday?.dailyValue || 0, r.kpi)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-400 dark:text-slate-500 tabular-nums">
                      {formatValue(r.dailyEntries.Wednesday?.dailyValue || 0, r.kpi)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-400 dark:text-slate-500 tabular-nums">
                      {formatValue(r.dailyEntries.Thursday?.dailyValue || 0, r.kpi)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                      {formatValue(r.dailyEntries.Friday?.dailyValue || 0, r.kpi)}
                    </td>

                    <td className="py-2.5 px-3 text-right font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatValue(r.cumulativeActual, r.kpi)}
                    </td>

                    <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                      <span className={r.achievementPct >= 80 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                        {r.achievementPct.toFixed(1)}%
                      </span>
                    </td>

                    <td className={`py-2.5 px-3 text-right font-bold tabular-nums ${r.gap >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                      {r.gap >= 0 ? '+' : ''}{formatValue(r.gap, r.kpi)}
                    </td>

                    <td className="py-2.5 px-4 text-right">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border inline-block whitespace-nowrap ${statusBadge.badgeClass}`}>
                        {statusBadge.iconSymbol} {statusBadge.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};
