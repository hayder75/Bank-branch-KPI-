import React, { useState, useMemo } from 'react';
import {
  Edit3,
  MessageSquare,
  CalendarDays,
} from 'lucide-react';
import { WindowPickerCalendar } from './WindowPickerCalendar';
import { useApp } from '../context/AppContext';
import { DayOfWeek } from '../types';
import { formatValue } from '../utils/calculations';
import {
  resolvePeriodRange, workingDaysBetween, todayISO, fromISODate, derivePlanStatus,
  startOfWeek, endOfWeek,
} from '../utils/promiseEngine';
import { RevisionModal } from './RevisionModal';

export const BranchManagerView: React.FC = () => {
  const {
    currentUser,
    promiseKpiRecords,
    promisePlans,
    branches,
    selectedDrillDownBranchId,
    setSelectedDrillDownBranchId,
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

  // Promises of this branch inside the selected window
  const records = useMemo(
    () => promiseKpiRecords.filter(r => r.branch.id === currentBranch.id && r.kpi.isActive),
    [promiseKpiRecords, currentBranch.id]
  );

  const [revisionRecord, setRevisionRecord] = useState<any | null>(null);

  const today = todayISO();
  const winRange = useMemo(() => resolvePeriodRange(promiseAnchorDate, promiseWindowType), [promiseAnchorDate, promiseWindowType]);
  const wdays = useMemo(() => workingDaysBetween(winRange.startDate, winRange.endDate), [winRange]);
  const elapsedWdays = wdays.filter(d => d <= today);
  const daysLeft = wdays.length - elapsedWdays.length;

  // Week strip: inside a MONTHLY window show the week around today; weekly shows the whole window
  const visibleDays = useMemo(() => {
    if (!wdays.length) return [] as string[];
    if (promiseWindowType === 'WEEKLY') return wdays;
    const ws = startOfWeek(promiseAnchorDate), we = endOfWeek(promiseAnchorDate);
    const inWeek = wdays.filter(d => d >= ws && d <= we);
    return inWeek.length ? inWeek : wdays.slice(0, 6);
  }, [wdays, promiseWindowType, promiseAnchorDate]);

  const dayDateMap = useMemo(() => {
    const m: Record<string, string> = {};
    visibleDays.forEach(d => {
      const name = fromISODate(d).toLocaleDateString('en-US', { weekday: 'long' }) as DayOfWeek;
      m[name] = d;
    });
    return m;
  }, [visibleDays]);
  const planIsClosed = derivePlanStatus({ startDate: winRange.startDate, endDate: winRange.endDate }) === 'Closed';

  // Submitted windows (for calendar green-fill)
  const filledMonths = useMemo(
    () => promisePlans.filter(p => p.branchId === currentBranch.id && p.periodType === 'MONTHLY').map(p => p.startDate),
    [promisePlans, currentBranch.id]
  );
  const filledWeeks = useMemo(
    () => promisePlans.filter(p => p.branchId === currentBranch.id && p.periodType === 'WEEKLY').map(p => p.startDate),
    [promisePlans, currentBranch.id]
  );

  // Precise totals for the strip
  const totals = useMemo(() => ({
    promised: records.reduce((s, r) => s + r.commitment.committedValue, 0),
    collected: records.reduce((s, r) => s + r.cumulativeActual, 0),
    expected: records.reduce((s, r) => s + (r.commitment.committedValue * r.expectedPacePct) / 100, 0),
  }), [records]);
  const achievement = totals.promised > 0 ? (totals.collected / totals.promised) * 100 : 0;
  const pacePct = totals.promised > 0 ? (totals.expected / totals.promised) * 100 : 0;

  const branchNotes = useMemo(
    () => notes
      .filter(n => records.some(r => r.commitment.id === n.commitmentId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [notes, records]
  );

  return (
    <div className="space-y-4 w-full pb-16 lg:pb-8">

      {/* Compact header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
            {currentBranch.name}
            <span className="ml-2 text-[11px] font-mono text-slate-400">{currentBranch.code || 'no code'}</span>
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5 truncate">
            Your promises vs CBS collections · {winRange.startDate} → {winRange.endDate}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {/* Branch picker — superiors can inspect any branch; BM sees their own */}
          {currentUser.role !== 'BRANCH_MANAGER' && (
            <select
              value={currentBranch.id}
              onChange={(e) => setSelectedDrillDownBranchId(parseInt(e.target.value, 10))}
              className="max-w-[150px] sm:max-w-[220px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-lg px-2 py-1.5 text-[12px] font-semibold focus:outline-none cursor-pointer truncate"
            >
              {branches.map(b => (
                <option key={b.id} value={b.id}>{b.name}{b.code ? ` (${b.code})` : ''}</option>
              ))}
            </select>
          )}
          <span className={`shrink-0 px-2 py-1 rounded-lg text-[11px] font-bold border ${
            planIsClosed
              ? 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
          }`}>
            {planIsClosed ? 'Closed' : 'Open'} · {daysLeft > 0 ? `${daysLeft}d left` : 'ended'}
          </span>
        </div>
      </div>

      {/* Window picker — click a date to change what you see */}
      <WindowPickerCalendar
        anchorDate={promiseAnchorDate}
        windowType={promiseWindowType}
        onPick={setPromiseAnchorDate}
        onToggleWindow={setPromiseWindowType}
        filledMonths={filledMonths}
        filledWeeks={filledWeeks}
      />

      {/* Empty state */}
      {records.length === 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center">
          <CalendarDays className="w-7 h-7 mx-auto text-slate-300" />
          <h3 className="mt-2 text-sm font-bold text-slate-700 dark:text-slate-200">No promises in this window</h3>
          <p className="text-xs text-slate-400 mt-1">Create one from the <strong>Promise Plan</strong> page, or pick another date above.</p>
        </div>
      )}

      {/* The precise numbers */}
      {records.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Promised</p>
              <p className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">{formatValue(totals.promised, records[0].kpi)}</p>
              <p className="text-[10px] text-slate-400">{records.length} KPI{records.length !== 1 ? 's' : ''} · {wdays.length} working days</p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Collected (CBS)</p>
              <p className={`text-lg sm:text-xl font-extrabold mt-0.5 tabular-nums ${
                achievement - pacePct >= -5 ? 'text-emerald-600 dark:text-emerald-400' : achievement - pacePct >= -15 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-500'
              }`}>{formatValue(totals.collected, records[0].kpi)}</p>
              <p className={`text-[10px] font-semibold ${
                achievement - pacePct >= -5 ? 'text-emerald-600 dark:text-emerald-400' : achievement - pacePct >= -15 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-500'
              }`}>{achievement.toFixed(0)}% vs {pacePct.toFixed(0)}% pace</p>
            </div>
          </div>

          {/* One card per promise — everything precise about it */}
          <div className="space-y-2.5">
            {records.map(r => {
              const pct = r.achievementPct;
              const variance = r.paceVariance;
              const barColor = variance >= -5 ? 'bg-emerald-500' : variance >= -15 ? 'bg-amber-500' : 'bg-rose-500';
              const textColor = variance >= -5 ? 'text-emerald-600 dark:text-emerald-400' : variance >= -15 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-500';

              return (
                <div key={r.commitment.id} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{r.kpi.name}</h4>
                    <button
                      onClick={() => setRevisionRecord(r)}
                      disabled={records.length > 0}
                      className="shrink-0 h-7 px-2 text-[11px] font-bold rounded-md bg-slate-50 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 border border-slate-200/80 dark:border-slate-700 transition inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Edit3 className="w-3 h-3" />Revise
                    </button>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                      {formatValue(r.cumulativeActual, r.kpi)}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      of {formatValue(r.commitment.committedValue, r.kpi)}
                    </span>
                    <span className={`text-sm font-extrabold tabular-nums ${textColor}`}>{pct.toFixed(0)}%</span>
                  </div>

                  {/* Progress vs pace marker */}
                  <div className="relative h-2 bg-slate-100 dark:bg-slate-800 rounded-full">
                    <div className={`absolute left-0 top-0 h-full rounded-full ${barColor}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    <div className="absolute top-[-3px] h-[14px] w-[2px] bg-slate-400 rounded" style={{ left: `${Math.min(100, r.expectedPacePct)}%` }} title={`Expected pace ${r.expectedPacePct.toFixed(0)}%`} />
                  </div>

                  {/* Daily split + actuals per working day */}
                  <div className={`grid gap-1 pt-0.5 grid-cols-${Math.min(6, visibleDays.length)}`} style={{ gridTemplateColumns: `repeat(${Math.min(6, visibleDays.length)}, minmax(0, 1fr))` }}>
                    {visibleDays.map(dIso => {
                      const dayName = fromISODate(dIso).toLocaleDateString('en-US', { weekday: 'short' });
                      const entry = r.dailyEntries[dayName as DayOfWeek];
                      const val = entry?.dailyValue || 0;
                      const targetDay = r.commitment.committedValue / wdays.length;
                      const hit = val >= targetDay * 0.999;
                      const partial = val > 0 && !hit;
                      const future = dIso > today;
                      return (
                        <div key={dIso} className="text-center">
                          <div className={`h-8 rounded-md flex items-center justify-center text-[10px] font-bold ${
                            future ? 'bg-slate-50 dark:bg-slate-950 text-slate-300 dark:text-slate-700 border border-dashed border-slate-200 dark:border-slate-800'
                            : hit ? 'bg-emerald-500 text-white'
                            : partial ? 'bg-amber-400/90 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          }`} title={`${dayName}: ${val.toLocaleString()} collected · target ${Math.round(targetDay).toLocaleString()}`}>
                            {future ? '·' : val > 0 ? `${Math.round((val / targetDay) * 100)}%` : '0%'}
                          </div>
                          <span className="block text-[10px] text-slate-400 mt-0.5">{fromISODate(dIso).getDate()}</span>
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-[10px] text-slate-400">
                    Daily target {formatValue(r.commitment.committedValue / wdays.length, r.kpi)} × {wdays.length} working days · Sundays excluded · figures from Admin CBS uploads
                  </p>
                </div>
              );
            })}
          </div>

          {/* Notes & follow-ups */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                Notes & Follow-ups
              </h4>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-slate-500">
                {branchNotes.length}
              </span>
            </div>

            {branchNotes.length === 0 ? (
              <div className="text-center py-4 text-[12px] text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                No notes yet — your Area Manager and Regional Director post follow-ups here.
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {branchNotes.map(note => {
                  const isSupervisor = note.noteType === 'SUPERVISOR_FOLLOW_UP' || note.noteType === 'EXECUTIVE_FLAG';
                  return (
                    <div key={note.id} className={`p-2.5 rounded-lg border text-[12px] space-y-1 ${
                      isSupervisor
                        ? 'bg-amber-50/70 dark:bg-amber-900/10 border-amber-200/70 dark:border-amber-800/60'
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-700'
                    }`}>
                      <div className="flex items-center justify-between">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                          isSupervisor ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300' : 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                        }`}>
                          {isSupervisor ? 'Follow-up' : 'Branch'}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(note.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })} · {note.authorName}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">"{note.content}"</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Revision Modal */}
      {revisionRecord && (
        <RevisionModal branchKpi={revisionRecord} onClose={() => setRevisionRecord(null)} />
      )}
    </div>
  );
};
