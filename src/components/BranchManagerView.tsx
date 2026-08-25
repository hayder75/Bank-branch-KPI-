import React, { useState, useMemo } from 'react';
import {
  Edit3,
  MessageSquare,
  CheckCircle2,
  ChevronDown,
  FileCheck,
  Wallet
} from 'lucide-react';
import { PromiseInsights } from './PromiseInsights';
import { useApp } from '../context/AppContext';
import { DayOfWeek } from '../types';
import { formatValue, getStatusBadgeInfo } from '../utils/calculations';
import { DailyPaceChart } from './DailyPaceChart';
import { RevisionModal } from './RevisionModal';

export const BranchManagerView: React.FC = () => {
  const {
    currentUser,
    calculatedBranchKpis,
    branches,
    kpis,
    saveDailyProgress,
    submitWeeklyCommitment,
    selectedDrillDownBranchId,
    setSelectedDrillDownBranchId,
    showToast
  } = useApp();

  const currentBranchId = (currentUser.role === 'BRANCH_MANAGER')
    ? (currentUser.assignedBranchId || 1)
    : (selectedDrillDownBranchId || 1);

  const currentBranch = useMemo(() => {
    return branches.find(b => b.id === currentBranchId) || branches[0];
  }, [branches, currentBranchId]);

  const branchKpiRecords = useMemo(() => {
    return calculatedBranchKpis.filter(r => r.branch.id === currentBranch.id && r.kpi.isActive);
  }, [calculatedBranchKpis, currentBranch.id]);

  const [selectedKpiId, setSelectedKpiId] = useState<number>(branchKpiRecords[0]?.kpi.id || 1);
  const [activeDay, setActiveDay] = useState<DayOfWeek>('Friday');
  const [dailyInputVal, setDailyInputVal] = useState<string>('');
  const [dailyNoteText, setDailyNoteText] = useState<string>('');
  const [revisionKpiRecord, setRevisionKpiRecord] = useState<any | null>(null);
  const [isDraftingCommitment, setIsDraftingCommitment] = useState<boolean>(false);
  const [batchCommitmentDraft, setBatchCommitmentDraft] = useState<Record<number, string>>({});

  const activeBranchKpi = useMemo(() => {
    return branchKpiRecords.find(r => r.kpi.id === selectedKpiId && r.kpi.isActive) || branchKpiRecords[0];
  }, [branchKpiRecords, selectedKpiId]);

  React.useEffect(() => {
    if (activeBranchKpi) {
      const currentDayEntry = activeBranchKpi.dailyEntries[activeDay];
      setDailyInputVal(currentDayEntry ? currentDayEntry.dailyValue.toString() : '');

      const dayNote = activeBranchKpi.notes.find(
        n => n.entryDate.endsWith(getDayDateSuffix(activeDay)) && n.noteType === 'BRANCH_MANAGER_NOTE'
      );
      setDailyNoteText(dayNote ? dayNote.content : '');
    }
  }, [activeBranchKpi, activeDay]);

  const handleSaveDaily = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBranchKpi) return;

    const num = parseFloat(dailyInputVal);
    if (isNaN(num) || num < 0) {
      showToast('Please enter a valid non-negative progress value.', 'warning');
      return;
    }

    const dateStr = `2026-08-${getDayDateSuffix(activeDay)}`;
    saveDailyProgress(activeBranchKpi.commitment.id, activeDay, dateStr, num, dailyNoteText);
  };

  const handleBatchCommitmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = kpis.filter(k => k.isActive).map(k => ({
      kpiId: k.id,
      value: parseFloat(batchCommitmentDraft[k.id] || '0') || 0
    }));

    submitWeeklyCommitment(currentBranch.id, payload);
    setIsDraftingCommitment(false);
  };

  const daysList: { day: DayOfWeek; label: string; dateStr: string }[] = [
    { day: 'Monday', label: 'Mon', dateStr: 'Aug 18' },
    { day: 'Tuesday', label: 'Tue', dateStr: 'Aug 19' },
    { day: 'Wednesday', label: 'Wed', dateStr: 'Aug 20' },
    { day: 'Thursday', label: 'Thu', dateStr: 'Aug 21' },
    { day: 'Friday', label: 'Fri', dateStr: 'Aug 22' },
    { day: 'Saturday', label: 'Sat', dateStr: 'Aug 23' },
  ];

  return (
    <div className="space-y-5 w-full pb-16 lg:pb-8">

      {/* Promise performance dashboard (live: promises + CBS actuals) */}
      <PromiseInsights fixedBranchId={currentBranch.id} />

      {/* Welcome / branch header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {currentBranch.name}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">{currentBranch.code}</span>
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
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {/* KPI selector cards */}
      <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 snap-x snap-proximity [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {branchKpiRecords.map((item) => {
          const isSelected = item.kpi.id === selectedKpiId;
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
      </div>

      {activeBranchKpi && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

          {/* Main console */}
          <div className="lg:col-span-2 space-y-4">

            {/* KPI tracking card */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-4">

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Weekly promise · {activeBranchKpi.kpi.name}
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

                  {(
                    <button
                      onClick={() => setRevisionKpiRecord(activeBranchKpi)}
                      className="h-8 px-2.5 text-xs font-semibold rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 transition inline-flex items-center gap-1.5 cursor-pointer"
                      title="Request audited target revision"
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
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">Weekly Target</span>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {formatValue(activeBranchKpi.commitment.committedValue, activeBranchKpi.kpi)}
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-100 dark:border-slate-700">
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">{activeDay} Entry</span>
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

              {/* Day selector */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Reporting Day</label>
                  <span className="text-[11px] text-slate-400 font-medium">Week 34</span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {daysList.map((d) => {
                    const isCurrent = d.day === activeDay;
                    const hasData = (activeBranchKpi.dailyEntries[d.day]?.dailyValue || 0) > 0;
                    return (
                      <button
                        key={d.day}
                        type="button"
                        onClick={() => setActiveDay(d.day)}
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

                {/* Entry form */}
                <form onSubmit={handleSaveDaily} className="space-y-2.5 bg-slate-50/80 dark:bg-slate-800/50 p-3.5 rounded-lg border border-slate-100 dark:border-slate-700">
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      {activeDay} actual value ({activeBranchKpi.kpi.unit})
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="daily-progress-input"
                        type="number"
                        step="any"
                        value={dailyInputVal}
                        onChange={(e) => setDailyInputVal(e.target.value)}
                        placeholder={`Enter ${activeDay} value`}
                        className="flex-1 min-w-0 h-9 px-3 text-sm font-bold bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 transition"
                      />
                      <button
                        id="save-daily-progress-btn"
                        type="submit"
                        className="h-9 px-3 sm:px-4 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-bold text-xs rounded-lg transition inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Save Entry</span>
                      </button>
                    </div>
                  </div>

                  <input
                    id="bm-daily-note-input"
                    type="text"
                    value={dailyNoteText}
                    onChange={(e) => setDailyNoteText(e.target.value)}
                    placeholder="Optional daily note / progress context..."
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 transition"
                  />
                </form>
              </div>
            </div>

            {/* Pace chart */}
            <DailyPaceChart branchKpi={activeBranchKpi} />
          </div>

          {/* Side column */}
          <div className="space-y-4">

            {/* Commitment status */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-[13px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-slate-400" />
                  <span>Commitment Status</span>
                </h4>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Approved
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Submitted by <strong className="text-slate-700 dark:text-slate-300">{currentBranch.managerName}</strong> for the Week 34 cycle.
              </p>

              {(
                <button
                  onClick={() => {
                    const initialDraft: Record<number, string> = {};
                    kpis.forEach(k => {
                      const rec = branchKpiRecords.find(r => r.kpi.id === k.id);
                      initialDraft[k.id] = rec ? rec.commitment.committedValue.toString() : '0';
                    });
                    setBatchCommitmentDraft(initialDraft);
                    setIsDraftingCommitment(!isDraftingCommitment);
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200/80 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  {isDraftingCommitment ? 'Close Commitment Editor' : 'Edit Commitments'}
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isDraftingCommitment ? 'rotate-180' : ''}`} />
                </button>
              )}
            </div>

            {/* Batch commitment editor */}
            {isDraftingCommitment && (
              <form onSubmit={handleBatchCommitmentSubmit} className="bg-white dark:bg-slate-900 rounded-xl p-4 sm:p-5 border border-slate-900 dark:border-blue-600 shadow-card space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[13px] font-bold text-slate-900 dark:text-white">Week 34 Commitments</h4>
                  <span className="text-[10px] text-slate-400 font-semibold">{kpis.length} KPIs</span>
                </div>
                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                  {kpis.filter(k => k.isActive).map(k => (
                    <div key={k.id}>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                        {k.name} ({k.unit})
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={batchCommitmentDraft[k.id] || ''}
                        onChange={(e) => setBatchCommitmentDraft(prev => ({ ...prev, [k.id]: e.target.value }))}
                        placeholder="Target value"
                        className="w-full h-8 px-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-md text-slate-900 dark:text-white focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition"
                        required
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="submit"
                  className="w-full h-9 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-bold text-xs rounded-lg transition cursor-pointer"
                >
                  Save Commitments
                </button>
              </form>
            )}

            {/* Notes */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-[13px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-slate-400" />
                  <span>Notes & Follow-ups</span>
                </h4>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                  {activeBranchKpi.notes.length}
                </span>
              </div>

              {activeBranchKpi.notes.length === 0 ? (
                <div className="text-center py-5 text-xs text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                  No notes recorded yet.
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {activeBranchKpi.notes.map((note) => {
                    const isSupervisor = note.noteType === 'SUPERVISOR_FOLLOW_UP' || note.noteType === 'EXECUTIVE_FLAG';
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
                          {note.authorName}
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

function getDayDateSuffix(day: DayOfWeek): string {
  switch (day) {
    case 'Monday': return '18';
    case 'Tuesday': return '19';
    case 'Wednesday': return '20';
    case 'Thursday': return '21';
    case 'Friday': return '22';
    case 'Saturday': return '23';
  }
}
