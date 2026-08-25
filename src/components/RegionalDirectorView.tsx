import React, { useState, useMemo } from 'react';
import {
  Building2,
  Target,
  TrendingUp,
  AlertTriangle,
  Search,
  ChevronDown,
  MessageSquare,
  Users,
  Phone,
  CalendarRange
} from 'lucide-react';
import { PromiseInsights } from './PromiseInsights';
import { WindowPickerCalendar } from './WindowPickerCalendar';
import { useApp } from '../context/AppContext';
import { formatValue, formatCompactNumber, getStatusBadgeInfo } from '../utils/calculations';
import { DailyPaceChart } from './DailyPaceChart';
import { MiniSparkline } from './MiniSparkline';

export const RegionalDirectorView: React.FC = () => {
  const {
    areas,
    branches,
    kpis,
    promiseKpiRecords,
    promiseAnchorDate,
    setPromiseAnchorDate,
    promiseWindowType,
    setPromiseWindowType,
    selectedDrillDownBranchId,
    setSelectedDrillDownBranchId,
    selectedDrillDownAreaId,
    setSelectedDrillDownAreaId,
    setSelectedDrillDownClusterId,
    addSupervisorNote,
    currentUser,
    showToast
  } = useApp();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [kpiFilterId, setKpiFilterId] = useState<number>(1);
  const [newSupervisorNoteText, setNewSupervisorNoteText] = useState<string>('');
  const [pickerOpen, setPickerOpen] = useState(false);

  const activeKpiDef = useMemo(() => {
    return kpis.find(k => k.id === kpiFilterId && k.isActive)
        || kpis.find(k => k.isActive)
        || kpis[0];
  }, [kpis, kpiFilterId]);

  const regionalStats = useMemo(() => {
    const kpiRecords = promiseKpiRecords.filter(r => r.kpi.id === activeKpiDef.id);
    const totalBranches = branches.length;
    const totalCommitment = kpiRecords.reduce((sum, r) => sum + r.commitment.committedValue, 0);
    const totalActual = kpiRecords.reduce((sum, r) => sum + r.cumulativeActual, 0);
    const overallAchievement = totalCommitment > 0 ? (totalActual / totalCommitment) * 100 : 0;
    const totalGap = totalActual - totalCommitment;

    const countExceeded = kpiRecords.filter(r => r.status === 'EXCEEDED').length;
    const countOnTrack = kpiRecords.filter(r => r.status === 'ON_TRACK').length;
    const countAtRisk = kpiRecords.filter(r => r.status === 'AT_RISK').length;
    const countBehind = kpiRecords.filter(r => r.status === 'BEHIND_TARGET').length;

    return {
      totalBranches,
      totalCommitment,
      totalActual,
      overallAchievement,
      totalGap,
      countExceeded,
      countOnTrack,
      countAtRisk,
      countBehind,
    };
  }, [promiseKpiRecords, branches.length, activeKpiDef.id]);

  // Weekly cumulative curve for the sparkline (region-wide, active KPI)
  const regionalSparkValues = useMemo(() => {
    const kpiRecords = promiseKpiRecords.filter(r => r.kpi.id === activeKpiDef.id);
    const days: ('Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday')[] =
      ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    let running = 0;
    return days.map(d => {
      running += kpiRecords.reduce((s, r) => s + (r.dailyEntries[d]?.dailyValue || 0), 0);
      return running;
    });
  }, [promiseKpiRecords, activeKpiDef.id]);

  const areaStats = useMemo(() => {
    return areas.map(area => {
      const areaBranches = branches.filter(b => b.areaId === area.id);
      const areaRecords = promiseKpiRecords.filter(
        r => r.branch.areaId === area.id && r.kpi.id === activeKpiDef.id
      );
      const totalCommitment = areaRecords.reduce((sum, r) => sum + r.commitment.committedValue, 0);
      const totalActual = areaRecords.reduce((sum, r) => sum + r.cumulativeActual, 0);
      const achievement = totalCommitment > 0 ? (totalActual / totalCommitment) * 100 : 0;
      const atRiskCount = areaRecords.filter(r => r.status === 'AT_RISK' || r.status === 'BEHIND_TARGET').length;

      return {
        area,
        branchCount: areaBranches.length,
        totalCommitment,
        totalActual,
        achievement,
        atRiskCount,
      };
    });
  }, [areas, branches, promiseKpiRecords, activeKpiDef.id]);

  const filteredBranchRecords = useMemo(() => {
    return promiseKpiRecords.filter(r => {
      if (r.kpi.id !== activeKpiDef.id) return false;
      if (selectedDrillDownAreaId && r.branch.areaId !== selectedDrillDownAreaId) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        return (
          r.branch.name.toLowerCase().includes(query) ||
          r.branch.code.toLowerCase().includes(query) ||
          r.branch.managerName.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [promiseKpiRecords, activeKpiDef.id, selectedDrillDownAreaId, statusFilter, searchQuery]);

  const selectedBranchRecord = useMemo(() => {
    if (!selectedDrillDownBranchId) return null;
    return promiseKpiRecords.find(
      r => r.branch.id === selectedDrillDownBranchId && r.kpi.id === activeKpiDef.id
    ) || null;
  }, [promiseKpiRecords, selectedDrillDownBranchId, activeKpiDef.id]);

  const handleAddSupervisorNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBranchRecord || !newSupervisorNoteText.trim()) return;

    addSupervisorNote(
      selectedBranchRecord.commitment.id,
      newSupervisorNoteText.trim(),
      currentUser.role === 'REGIONAL_DIRECTOR' ? 'EXECUTIVE_FLAG' : 'SUPERVISOR_FOLLOW_UP'
    );
    setNewSupervisorNoteText('');
    showToast('Executive note added to branch record.', 'success');
  };

  const firstName = currentUser.fullName.replace(/^(Dr\.|Mr\.|Mrs\.|Ms\.)\s*/i, '').split(' ')[0];

  const kpiCards = [
    {
      icon: Target,
      label: 'Total Commitment',
      value: formatValue(regionalStats.totalCommitment, activeKpiDef),
      delta: `${regionalStats.totalBranches} branches`,
      deltaTone: 'neutral' as const,
      spark: null as number[] | null,
      sparkPositive: true,
    },
    {
      icon: TrendingUp,
      label: 'Cumulative Actual',
      value: formatValue(regionalStats.totalActual, activeKpiDef),
      delta: `${regionalStats.overallAchievement.toFixed(1)}% of plan`,
      deltaTone: (regionalStats.totalGap >= 0 ? 'up' : 'down') as 'up' | 'down',
      spark: regionalSparkValues,
      sparkPositive: regionalStats.totalGap >= 0,
    },
    {
      icon: Building2,
      label: 'On Track / Exceeded',
      value: `${regionalStats.countOnTrack + regionalStats.countExceeded}`,
      delta: 'branches performing',
      deltaTone: 'up' as const,
      spark: null as number[] | null,
      sparkPositive: true,
    },
    {
      icon: AlertTriangle,
      label: 'Behind / At Risk',
      value: `${regionalStats.countBehind + regionalStats.countAtRisk}`,
      delta: 'branches need attention',
      deltaTone: 'down' as const,
      spark: null as number[] | null,
      sparkPositive: false,
    },
  ];

  return (
    <div className="space-y-5 w-full pb-16 lg:pb-8">

      {/* Compact welcome */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
            Welcome, {firstName}
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5 truncate">
            Southern Region · all branches' promises vs CBS collections
          </p>
        </div>
        <button
          onClick={() => setPickerOpen(v => !v)}
          className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-bold border transition cursor-pointer ${
            pickerOpen ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 border-slate-200/80 dark:border-slate-700'
          }`}
        >
          <CalendarRange className="w-3.5 h-3.5" />
          {promiseAnchorDate}
        </button>
      </div>

      {pickerOpen && (
        <WindowPickerCalendar
          anchorDate={promiseAnchorDate}
          windowType={promiseWindowType}
          onPick={(d) => { setPromiseAnchorDate(d); setPickerOpen(false); }}
          onToggleWindow={setPromiseWindowType}
        />
      )}

      {/* Live promise analytics for the region */}
      <PromiseInsights />

      {/* KPI selector as buttons (only admin-activated KPIs) */}
      <div className="flex flex-wrap items-center gap-1.5">
        {kpis.filter(k => k.isActive).map(k => (
          <button
            key={k.id}
            onClick={() => setKpiFilterId(k.id)}
            className={`px-3 py-1.5 rounded-lg text-[12px] font-bold border transition cursor-pointer ${
              activeKpiDef.id === k.id
                ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600 shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 border-slate-200/80 dark:border-slate-700'
            }`}
          >
            {k.name.replace(' Interest-Free Banking (IFB)', 'IFB')}
          </button>
        ))}
      </div>

      {/* KPI stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-lg border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  </span>
                  <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-300 truncate">{card.label}</span>
                </div>
                {card.spark && card.spark.length > 1 && (
                  <MiniSparkline values={card.spark} positive={card.sparkPositive} />
                )}
              </div>

              <div className="border-t border-dashed border-slate-200 dark:border-slate-700 mt-3.5 pt-3.5">
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {card.value}
                </div>
                <div className="mt-1 text-[12px] font-semibold flex items-center gap-1.5">
                  {card.deltaTone === 'up' && <span className="text-emerald-600 dark:text-emerald-400">▲</span>}
                  {card.deltaTone === 'down' && <span className="text-rose-500">▼</span>}
                  <span className={card.deltaTone === 'neutral' ? 'text-slate-400' : card.deltaTone === 'up' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
                    {card.delta}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3 Area cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {areaStats.map((item) => {
          const isSelected = selectedDrillDownAreaId === item.area.id;
          return (
            <div
              key={item.area.id}
              onClick={() => {
                setSelectedDrillDownAreaId(isSelected ? null : item.area.id);
                setSelectedDrillDownClusterId(null);
              }}
              className={`cursor-pointer rounded-xl p-4 sm:p-5 border transition ${
                isSelected
                  ? 'bg-white dark:bg-slate-900 border-slate-900 dark:border-slate-300 shadow-card'
                  : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 shadow-card hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  </span>
                  <div className="min-w-0 leading-tight">
                    <div className="text-[13px] font-bold text-slate-900 dark:text-white truncate">{item.area.name}</div>
                    <div className="text-[12px] text-slate-400 truncate">{item.area.managerName}</div>
                  </div>
                </div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-100 dark:border-slate-700 shrink-0">
                  {item.branchCount} Branches
                </span>
              </div>

              <div className="border-t border-dashed border-slate-200 dark:border-slate-700 mt-3.5 pt-3 flex items-baseline justify-between">
                <span className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {item.achievement.toFixed(1)}%
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatValue(item.totalActual, activeKpiDef)}
                </span>
              </div>

              <div className="mt-2 flex items-center justify-between text-[12px]">
                <span className="text-slate-400">vs {formatValue(item.totalCommitment, activeKpiDef)} plan</span>
                {item.atRiskCount > 0 ? (
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">{item.atRiskCount} at risk</span>
                ) : (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">All healthy</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Branch list & drill-down */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">

        {/* Left: branch table */}
        <div className="lg:col-span-7">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3.5">

            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Branch Performance</h3>
              <span className="text-[12px] text-slate-400 font-medium">{filteredBranchRecords.length} branches</span>
            </div>

            {/* Search & filters */}
            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="branch-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search branch or manager..."
                  className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition"
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-xs">
                {['ALL', 'BEHIND_TARGET', 'AT_RISK', 'ON_TRACK', 'EXCEEDED'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1.5 rounded-md font-semibold text-[12px] whitespace-nowrap transition cursor-pointer ${
                      statusFilter === st
                        ? 'bg-slate-900 dark:bg-blue-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {st === 'ALL' ? 'All' : st === 'BEHIND_TARGET' ? 'Behind' : st === 'AT_RISK' ? 'At Risk' : st === 'ON_TRACK' ? 'On Track' : 'Exceeded'}
                  </button>
                ))}
              </div>
            </div>

            {/* Table — fits phone screens, no side-scroll */}
            <table className="w-full text-left text-[12px]">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-800/60 text-[10px] uppercase tracking-wider font-bold text-slate-400 rounded-lg">
                  <th className="py-2 px-2 first:rounded-l-md">Branch</th>
                  <th className="py-2 px-2 text-right">Target</th>
                  <th className="py-2 px-2 text-right">Actual</th>
                  <th className="py-2 px-1.5 text-right">%</th>
                  <th className="py-2 px-1.5 text-right last:rounded-r-md">Status</th>
                </tr>
              </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredBranchRecords.slice(0, 30).map((record) => {
                    const isSelected = selectedDrillDownBranchId === record.branch.id;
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
                        <td className="py-2 px-2 min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate max-w-[110px] sm:max-w-none">
                            {record.branch.name}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[110px] sm:max-w-none">
                            {record.branch.code || 'no code'}<span className="hidden sm:inline"> · {record.branch.managerName}</span>
                          </div>
                        </td>

                        <td className="py-2 px-2 text-right text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {formatCompactNumber(record.commitment.committedValue)}
                        </td>

                        <td className="py-2 px-2 text-right font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                          {formatCompactNumber(record.cumulativeActual)}
                        </td>

                        <td className="py-2 px-1.5 text-right font-bold tabular-nums">
                          <span className={record.achievementPct >= 100 ? 'text-emerald-600 dark:text-emerald-400' : record.achievementPct >= 80 ? 'text-slate-900 dark:text-white' : 'text-amber-600 dark:text-amber-400'}>
                            {record.achievementPct.toFixed(0)}%
                          </span>
                        </td>

                        <td className="py-2 px-1.5 text-right">
                          <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border inline-block whitespace-nowrap ${statusBadge.badgeClass}`}>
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

        {/* Right: drill-down */}
        <div className="lg:col-span-5 space-y-4">
          {selectedBranchRecord ? (
            <>
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-blue-600 flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4 text-white" />
                    </span>
                    <div className="min-w-0 leading-tight">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {selectedBranchRecord.branch.name}
                      </h3>
                      <p className="text-[12px] text-slate-400 mt-0.5">Focus branch · {selectedBranchRecord.branch.code}</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border shrink-0 ${getStatusBadgeInfo(selectedBranchRecord.status).badgeClass}`}>
                    {getStatusBadgeInfo(selectedBranchRecord.status).label}
                  </span>
                </div>

                <div className="mt-3.5 pt-3.5 border-t border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    BM: <strong className="text-slate-800 dark:text-slate-200">{selectedBranchRecord.branch.managerName}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-400 tabular-nums">
                    <Phone className="w-3 h-3" />
                    {selectedBranchRecord.branch.managerPhone}
                  </span>
                </div>
              </div>

              {/* Pace chart */}
              <DailyPaceChart branchKpi={selectedBranchRecord} />

              {/* Executive note */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3">
                <h4 className="text-[13px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-slate-400" />
                  <span>Executive Note / Flag</span>
                </h4>

                <form onSubmit={handleAddSupervisorNoteSubmit} className="space-y-2.5">
                  <textarea
                    id="supervisor-note-input"
                    rows={3}
                    value={newSupervisorNoteText}
                    onChange={(e) => setNewSupervisorNoteText(e.target.value)}
                    placeholder="Enter instructions or commendation for this branch..."
                    className="w-full px-3 py-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition resize-none"
                    required
                  />
                  <div className="flex justify-end">
                    <button
                      id="submit-supervisor-note-btn"
                      type="submit"
                      className="h-9 px-4 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-bold text-xs rounded-lg transition cursor-pointer inline-flex items-center gap-1.5"
                    >
                      Post Note
                      <ChevronDown className="w-3.5 h-3.5 -rotate-90" />
                    </button>
                  </div>
                </form>
              </div>
            </>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center space-y-2">
              <Building2 className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500 max-w-[240px] mx-auto">
                Select any branch from the table to inspect daily curves, pacing, and logs.
              </p>
            </div>
          )}
        </div>

      </div>

    </div>
  );
};
