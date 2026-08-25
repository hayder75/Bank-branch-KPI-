import React, { useState, useMemo } from 'react';
import {
  Users,
  Building2,
  Search,
  MessageSquare,
  Phone
} from 'lucide-react';
import { PromiseInsights } from './PromiseInsights';
import { WindowPickerCalendar } from './WindowPickerCalendar';
import { useApp } from '../context/AppContext';
import { formatValue, getStatusBadgeInfo } from '../utils/calculations';
import { DailyPaceChart } from './DailyPaceChart';
import { MiniSparkline } from './MiniSparkline';

export const SupervisorView: React.FC = () => {
  const {
    currentUser,
    areas,
    clusters,
    branches,
    kpis,
    promiseKpiRecords,
    promiseAnchorDate,
    setPromiseAnchorDate,
    promiseWindowType,
    setPromiseWindowType,
    selectedDrillDownBranchId,
    setSelectedDrillDownBranchId,
    addSupervisorNote,
    showToast
  } = useApp();

  const [selectedKpiId, setSelectedKpiId] = useState<number>(1);
  const [selectedAreaId, setSelectedAreaId] = useState<number>(currentUser.assignedAreaId || 1);
  const [selectedClusterFilter, setSelectedClusterFilter] = useState<string>('ALL');
  const [supervisorNoteText, setSupervisorNoteText] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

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
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return r.branch.name.toLowerCase().includes(q) || r.branch.code.toLowerCase().includes(q);
      }
      return true;
    });
  }, [promiseKpiRecords, activeKpi.id, currentUser, scopedArea, selectedClusterFilter, isClusterOfficer, searchQuery]);

  const selectedRecord = useMemo(() => {
    if (selectedDrillDownBranchId) {
      const found = scopedBranchRecords.find(r => r.branch.id === selectedDrillDownBranchId);
      if (found) return found;
    }
    return scopedBranchRecords[0] || null;
  }, [scopedBranchRecords, selectedDrillDownBranchId]);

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

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord || !supervisorNoteText.trim()) return;

    addSupervisorNote(
      selectedRecord.commitment.id,
      supervisorNoteText.trim(),
      'SUPERVISOR_FOLLOW_UP'
    );
    setSupervisorNoteText('');
    showToast('Supervisory note posted to branch log.', 'success');
  };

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
      />

      {/* Live promise analytics scoped to this supervisor's area / cluster */}
      <PromiseInsights />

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

      {/* Branch table & focus */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">

        {/* Left: table */}
        <div className="lg:col-span-7">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3.5">

            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Branch Oversight</h3>
              <span className="text-[11px] text-slate-400 font-medium">{scopedBranchRecords.length} branches</span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search branch name or code..."
                  className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition"
                />
              </div>

              {scopedClusters.length > 1 && (
                <select
                  id="filter-cluster-select"
                  value={selectedClusterFilter}
                  onChange={(e) => setSelectedClusterFilter(e.target.value)}
                  className="h-9 bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg px-2.5 text-slate-700 dark:text-slate-300 text-xs font-semibold focus:outline-none focus:border-slate-300 dark:focus:border-slate-600 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                >
                  <option value="ALL">All Clusters</option>
                  {scopedClusters.map(c => (
                    <option key={c.id} value={c.id.toString()}>{c.name}</option>
                  ))}
                </select>
              )}
            </div>

            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/60 text-[10px] uppercase tracking-wider font-bold text-slate-400">
                    <th className="py-2.5 px-3 first:rounded-l-md">Branch</th>
                    <th className="py-2.5 px-3 text-right">Target</th>
                    <th className="py-2.5 px-3 text-right">Actual</th>
                    <th className="py-2.5 px-3 text-right">%</th>
                    <th className="py-2.5 px-3 text-right last:rounded-r-md">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {scopedBranchRecords.map((record) => {
                    const isSelected = selectedRecord?.branch.id === record.branch.id;
                    const statusBadge = getStatusBadgeInfo(record.status);

                    return (
                      <tr
                        key={record.branch.id}
                        onClick={() => setSelectedDrillDownBranchId(record.branch.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-slate-50 dark:bg-slate-800/70'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {record.branch.name}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {record.branch.code} · {record.branch.managerName}
                          </div>
                        </td>

                        <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatValue(record.commitment.committedValue, record.kpi)}
                        </td>

                        <td className="py-2.5 px-3 text-right font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatValue(record.cumulativeActual, record.kpi)}
                        </td>

                        <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                          <span className={record.achievementPct >= 100 ? 'text-emerald-600 dark:text-emerald-400' : record.achievementPct >= 80 ? 'text-slate-900 dark:text-white' : 'text-amber-600 dark:text-amber-400'}>
                            {record.achievementPct.toFixed(0)}%
                          </span>
                        </td>

                        <td className="py-2.5 px-3 text-right">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border inline-block ${statusBadge.badgeClass}`}>
                            {statusBadge.label}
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

        {/* Right: focus branch */}
        <div className="lg:col-span-5 space-y-4">
          {selectedRecord ? (
            <>
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-blue-600 flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4 text-white" />
                    </span>
                    <div className="min-w-0 leading-tight">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {selectedRecord.branch.name}
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">Focus branch · {selectedRecord.branch.code}</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${getStatusBadgeInfo(selectedRecord.status).badgeClass}`}>
                    {getStatusBadgeInfo(selectedRecord.status).label}
                  </span>
                </div>

                <div className="mt-3.5 pt-3.5 border-t border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    BM: <strong className="text-slate-800 dark:text-slate-200">{selectedRecord.branch.managerName}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-400 tabular-nums">
                    <Phone className="w-3 h-3" />
                    {selectedRecord.branch.managerPhone}
                  </span>
                </div>
              </div>

              <DailyPaceChart branchKpi={selectedRecord} />

              {/* Feedback */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3">
                <h4 className="text-[13px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-slate-400" />
                  <span>Send Supervisory Feedback</span>
                </h4>

                <form onSubmit={handleNoteSubmit} className="space-y-2.5">
                  <textarea
                    id="supervisor-followup-textarea"
                    rows={3}
                    value={supervisorNoteText}
                    onChange={(e) => setSupervisorNoteText(e.target.value)}
                    placeholder="Enter actionable coaching notes for the Branch Manager..."
                    className="w-full px-3 py-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition resize-none"
                    required
                  />
                  <div className="flex justify-end">
                    <button
                      id="save-supervisor-followup-btn"
                      type="submit"
                      className="h-9 px-4 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-bold text-xs rounded-lg transition cursor-pointer"
                    >
                      Post Feedback
                    </button>
                  </div>
                </form>
              </div>
            </>
          ) : null}
        </div>

      </div>

    </div>
  );
};
