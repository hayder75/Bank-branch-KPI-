import React, { useState, useMemo, useEffect } from 'react';
import {
  Edit3,
  MessageSquare,
  FileCheck,
  CloudUpload,
  CalendarDays
} from 'lucide-react';
import { PromiseInsights } from './PromiseInsights';
import { WindowPickerCalendar } from './WindowPickerCalendar';
import { useApp } from '../context/AppContext';
import { DayOfWeek } from '../types';
import { formatValue, getStatusBadgeInfo } from '../utils/calculations';
import {
  resolvePeriodRange, workingDaysBetween, todayISO, fromISODate, derivePlanStatus,
} from '../utils/promiseEngine';
import { DailyPaceChart } from './DailyPaceChart';
import { RevisionModal } from './RevisionModal';

const DAY_ORDER: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const BranchManagerView: React.FC = () => {
  const {
    currentUser,
    promiseKpiRecords,
    branches,
    kpis,
    selectedDrillDownBranchId,
    setSelectedDrillDownBranchId,
    showToast,
    // promise window state (shared with calendar picker)
    promiseAnchorDate,
    setPromiseAnchorDate,
    promiseWindowType,
    setPromiseWindowType,
    notes,
  } = useApp();

  const currentBranchId = (currentUser.role === 'BRANCH_MANAGER')
    ? (currentUser.assignedBranchId || 1)
    : (selectedDrillDownBranchId || 1);

  const currentBranch = useMemo(() => {
    return branches.find(b => b.id === currentBranchId) || branches[0];
  }, [branches, currentBranchId]);

  // All promises for this branch in the selected window
  const branchKpiRecords = useMemo(() => {
    return promiseKpiRecords.filter(r => r.branch.id === currentBranch.id && r.kpi.isActive);
  }, [promiseKpiRecords, currentBranch.id]);

  const [selectedKpiId, setSelectedKpiId] = useState<number>(0);
  const activeKpiId = branchKpiRecords.some(r => r.kpi.id === selectedKpiId)
    ? selectedKpiId
    : (branchKpiRecords[0]?.kpi.id || 1);

  const today = todayISO();

  // Selected window details
  const winRange = useMemo(() => resolvePeriodRange(promiseAnchorDate, promiseWindowType), [promiseAnchorDate, promiseWindowType]);
  const wdays = useMemo(() => workingDaysBetween(winRange.startDate, winRange.endDate), [winRange]);

  const daysList: { day: DayOfWeek; label: string; dateStr: string }[] = useMemo(() => {
    return wdays.map(d => ({
      day: fromISODate(d).toLocaleDateString('en-US', { weekday: 'long' }) as DayOfWeek,
      label: fromISODate(d).toLocaleDateString('en-US', { weekday: 'short' }),
      dateStr: fromISODate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    }));
  }, [wdays]);

  const todayDayName = fromISODate(today).toLocaleDateString('en-US', { weekday: 'long' }) as DayOfWeek;
  const [preferredDay, setPreferredDay] = useState<DayOfWeek>(todayDayName);
  // Keep a valid day inside the selected window; default to "today" when possible
  const activeDay: DayOfWeek = daysList.some(d => d.day === preferredDay)
    ? preferredDay
    : (daysList.find(d => d.day === todayDayName)?.day || daysList[0]?.day || 'Monday');

  const activeBranchKpi = useMemo(() => {
    return branchKpiRecords.find(r => r.kpi.id === activeKpiId) || branchKpiRecords[0];
  }, [branchKpiRecords, activeKpiId]);

  useEffect(() => {
    if (activeBranchKpi) {
      // reset KPI selection if it no longer exists in this window
      if (!branchKpiRecords.some(r => r.kpi.id === selectedKpiId)) {
        setSelectedKpiId(branchKpiRecords[0]?.kpi.id || 0);
      }
    }
  }, [activeBranchKpi, branchKpiRecords, selectedKpiId]);

  const [revisionKpiRecord, setRevisionKpiRecord] = useState<any | null>(null);

  // Notes across all of this branch's promises in the window (BM view shows its own notes too)
  const branchNotes = useMemo(
    () => notes.filter(n => branchKpiRecords.some(r => r.commitment.id === n.commitmentId)),
    [notes, branchKpiRecords]
  );

  const windowLabel = `${promiseWindowType === 'WEEKLY' ? 'Week' : 'Month'} · ${formatDayShort(winRange.startDate)} → ${formatDayShort(winRange.endDate)}`;
  const planIsClosed = activeBranchKpi ? derivePlanStatus({
    startDate: winRange.startDate,
    endDate: winRange.endDate,
  }) === 'Closed' : false;

  return (
    <div className="space-y-5 w-full pb-16 lg:pb-8">

      {/* Welcome / branch header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {currentBranch.name}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">{currentBranch.code || 'no code'}</span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span>{currentBranch.tier} tier</span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span>Area {currentBranch.areaId} / Cluster {currentBranch.clusterId}</span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span>BM: <strong className="font-semibold text-slate-700 dark:text-slate-300">{currentBranch.managerName}</strong></span>
          </p>
        </div>

        {/* Branch selector for superiors */}
        {currentUser.role !== 'BRANCH_MANAGER' ? (
          <label className="flex items-center gap-2 h-10 pl-3 pr-1.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-lg text-xs shadow-card cursor-pointer hover:border-slate-300 dark:hover:border-slate-600 transition w-fit max-w-full">
            <span className="text-slate-400 font-medium">Branch</span>
            <select
              id="switch-bm-branch-select"
              value={currentBranch.id}
              onChange={(e) => setSelectedDrillDownBranchId(parseInt(e.target.value, 10))}
              className="bg-transparent text-slate-900 dark:text-slate-100 font-semibold focus:outline-none cursor-pointer pr-0.5"
            >
              {branches.map(b => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code || 'no code'})
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {/* Clickable calendar — changes every chart below to that week/month */}
      <WindowPickerCalendar
        anchorDate={promiseAnchorDate}
        windowType={promiseWindowType}
        onPick={setPromiseAnchorDate}
        onToggleWindow={setPromiseWindowType}
      />

      {/* Promise performance overview (region-grade charts, scoped to this branch) */}
      <PromiseInsights fixedBranchId={currentBranch.id} />

      {/* KPI selector cards — one per promise in the selected window */}
      <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 snap-x snap-proximity [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {branchKpiRecords.map((item) => {
          const isSelected = item.kpi.id === activeKpiId;
          const statusInfo = getStatusBadgeInfo(item.status);

          return (
            <button
              key={item.kpi.id}
              onClick={() => setSelectedKpiId(item.kpi.id)}
              className={`flex-shrink-0 snap-start text-left p-3.5 rounded-xl border transition-all min-w-[190px] cursor-pointer ${
                isSelected
                  ? 'bg-slate-900 dark:bg-blue-600 border-slate-900 dark:border-blue-600 text-white shadow-card'
                  : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200/80 dark:border-slate-800 shadow-card hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider opacity-70 mb-1">
                <span className="truncate">{item.kpi.category}</span>
                <span className="tabular-nums">{item.achievementPct.toFixed(0)}%</span>
              </div>
              <div className={`text-xs font-bold truncate ${isSelected ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                {item.kpi.name}
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className={`text-sm font-extrabold tabular-nums ${isSelected ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                  {formatValue(item.cumulativeActual, item.kpi)}
                </span>
                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md whitespace-nowrap ${
                  isSelected
                    ? 'bg-white/20 text-white'
                    : statusInfo.badgeClass
                }`}>
                  {statusInfo.label}
                </span>
              </div>
            </button>
          );
        })}
        {branchKpiRecords.length === 0 && (
          <div className="w-full text-center py-6 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-400">
            No promises for this {windowLabel.toLowerCase()} — create one from the <strong>Promise Plan</strong> page or pick another date above.
          </div>
        )}
      </div>

      {activeBranchKpi && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

          {/* Main console */}
          <div className="lg:col-span-2 space-y-4">

            {/* Promise tracking card */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-4">

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5" />
                    {promiseWindowType === 'WEEKLY' ? 'Weekly' : 'Monthly'} promise · {activeBranchKpi.kpi.name}
                  </p>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight tabular-nums">
                      {formatValue(activeBranchKpi.cumulativeActual, activeBranchKpi.kpi)}
                    </span>
                    <span className="text-xs text-slate-400 font-medium tabular-nums">
                      of {formatValue(activeBranchKpi.commitment.committedValue, activeBranchKpi.kpi)}
                    </span>
                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-slate-600 dark:text-slate-300 tabular-nums">
                      {activeBranchKpi.achievementPct.toFixed(0)}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`px-2 py-1 rounded-md text-[10px] font-bold border ${getStatusBadgeInfo(activeBranchKpi.status).badgeClass}`}>
                    {getStatusBadgeInfo(activeBranchKpi.status).label}
                  </span>

                  {!planIsClosed && (
                    <button
                      onClick={() => setRevisionKpiRecord(activeBranchKpi)}
                      className="h-8 px-2.5 text-xs font-semibold rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 transition inline-flex items-center gap-1.5 cursor-pointer"
                      title="Revise the promised amount (audited)"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Revise</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Metric tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200/80 dark:border-slate-700">
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Promised</span>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {formatValue(activeBranchKpi.commitment.committedValue, activeBranchKpi.kpi)}
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-100 dark:border-slate-700">
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">{activeDay} Collected</span>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {formatValue(activeBranchKpi.dailyEntries[activeDay]?.dailyValue || 0, activeBranchKpi.kpi)}
                  </div>
                </div>

                <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200/80 dark:border-slate-700">
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Cumulative</span>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {formatValue(activeBranchKpi.cumulativeActual, activeBranchKpi.kpi)}
                  </div>
                </div>

                <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200/80 dark:border-slate-700">
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Progress Gap</span>
                  <div className={`text-sm font-extrabold mt-1 tabular-nums ${activeBranchKpi.gap >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                    {activeBranchKpi.gap >= 0 ? '+' : ''}{formatValue(activeBranchKpi.gap, activeBranchKpi.kpi)}
                  </div>
                </div>
              </div>

              {/* Day selector — CBS figures per day */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">CBS Daily Figures</label>
                  <span className="text-[11px] text-slate-400 font-medium">{windowLabel}</span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {daysList.map((d) => {
                    const isCurrent = d.day === activeDay;
                    const hasData = (activeBranchKpi.dailyEntries[d.day]?.dailyValue || 0) > 0;
                    return (
                      <button
                        key={d.day}
                        type="button"
                        onClick={() => setPreferredDay(d.day)}
                        className={`p-2 rounded-lg border text-center transition cursor-pointer ${
                          isCurrent
                            ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                            : hasData
                            ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 font-semibold'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200/80 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="text-xs font-bold block">{d.label}</span>
                        <span className={`text-[10px] block mt-0.5 ${isCurrent ? 'text-white/70' : 'text-slate-400'}`}>
                          {d.dateStr}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* CBS source note replaces manual entry — actuals come from Admin uploads */}
                <div className="bg-slate-50/80 dark:bg-slate-800/50 p-3.5 rounded-lg border border-slate-100 dark:border-slate-700 flex items-start gap-2.5">
                  <CloudUpload className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Daily actuals are loaded by the Admin via <strong className="text-slate-700 dark:text-slate-200">Upload CBS</strong> and cannot be typed manually.
                    Green days have CBS figures; empty days are awaiting the daily file.
                  </div>
                </div>
              </div>
            </div>

            {/* Pace chart */}
            <DailyPaceChart branchKpi={activeBranchKpi} />
          </div>

          {/* Side column */}
          <div className="space-y-4">

            {/* Promise status */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-[13px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-slate-400" />
                  <span>Promise Status</span>
                </h4>
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                  planIsClosed
                    ? 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800'
                    : 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                }`}>
                  {planIsClosed ? 'Closed' : 'Open'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Promised by <strong className="text-slate-700 dark:text-slate-300">{activeBranchKpi.commitment.submittedByUserId ? currentBranch.managerName : '—'}</strong> for the {windowLabel}.
                Expected pace by now: <strong className="text-slate-700 dark:text-slate-300">{activeBranchKpi.expectedPacePct.toFixed(0)}%</strong>.
              </p>
            </div>

            {/* Notes */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-[13px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-slate-400" />
                  <span>Notes & Follow-ups</span>
                </h4>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                  {branchNotes.length}
                </span>
              </div>

              {branchNotes.length === 0 ? (
                <div className="text-center py-5 text-xs text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                  No notes recorded yet. Supervisors and the Regional Director can post follow-ups on your promises.
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {branchNotes.map((note) => {
                    const isSupervisor = note.noteType === 'SUPERVISOR_FOLLOW_UP' || note.noteType === 'EXECUTIVE_FLAG';
                    const kpiOfNote = branchKpiRecords.find(r => r.commitment.id === note.commitmentId)?.kpi;
                    return (
                      <div
                        key={note.id}
                        className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                          isSupervisor
                            ? 'bg-amber-50/70 dark:bg-amber-900/10 border-amber-200/70 dark:border-amber-800/60'
                            : 'bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wide ${
                            isSupervisor
                              ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300'
                              : 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                          }`}>
                            {isSupervisor ? 'Supervisor' : 'Branch Note'}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(note.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                          "{note.content}"
                        </p>
                        <div className="text-[10px] text-slate-400">
                          {note.authorName}{kpiOfNote ? ` · ${kpiOfNote.code}` : ''}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>
        </div>
      )}

      {/* Revision Modal */}
      {revisionKpiRecord && (
        <RevisionModal
          branchKpi={revisionKpiRecord}
          onClose={() => setRevisionKpiRecord(null)}
        />
      )}

    </div>
  );
};

function formatDayShort(iso: string): string {
  return fromISODate(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
