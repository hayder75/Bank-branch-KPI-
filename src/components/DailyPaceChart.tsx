import React from 'react';
import { CalculatedBranchKpi, DayOfWeek } from '../types';
import { formatValue } from '../utils/calculations';
import { useApp } from '../context/AppContext';
import { TrendingUp } from 'lucide-react';

interface DailyPaceChartProps {
  branchKpi: CalculatedBranchKpi;
}

export const DailyPaceChart: React.FC<DailyPaceChartProps> = ({ branchKpi }) => {
  const { thresholds } = useApp();
  const { commitment, kpi, dailyEntries, cumulativeActual, achievementPct, expectedPacePct, gap } = branchKpi;

  const days: { name: DayOfWeek; short: string; pace: number }[] = [
    { name: 'Monday', short: 'Mon', pace: thresholds.expectedPaceMon },
    { name: 'Tuesday', short: 'Tue', pace: thresholds.expectedPaceTue },
    { name: 'Wednesday', short: 'Wed', pace: thresholds.expectedPaceWed },
    { name: 'Thursday', short: 'Thu', pace: thresholds.expectedPaceThu },
    { name: 'Friday', short: 'Fri', pace: thresholds.expectedPaceFri },
    { name: 'Saturday', short: 'Sat', pace: thresholds.expectedPaceSat },
  ];

  let runningTotal = 0;
  const dayStats = days.map((d) => {
    const entry = dailyEntries[d.name];
    const val = entry?.dailyValue || 0;
    runningTotal += val;
    const cumPct = commitment.committedValue > 0 ? (runningTotal / commitment.committedValue) * 100 : 0;
    const expectedCumVal = (commitment.committedValue * d.pace) / 100;
    return {
      day: d.name,
      short: d.short,
      expectedPace: d.pace,
      expectedCumVal,
      dailyVal: val,
      cumVal: runningTotal,
      cumPct,
      isEntered: !!entry && entry.dailyValue > 0,
    };
  });

  const maxPct = Math.max(120, ...dayStats.map(d => Math.max(d.cumPct, d.expectedPace)), 100);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4 text-slate-600 dark:text-slate-300" />
          </span>
          <div>
            <h4 className="text-[13px] font-bold text-slate-900 dark:text-white">
              Expected Pace vs. Actual Cumulative
            </h4>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Target pace: {expectedPacePct}% · Actual:{' '}
              <strong className={`font-bold ${achievementPct >= expectedPacePct ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {achievementPct.toFixed(1)}%
              </strong>
            </p>
          </div>
        </div>

        <div className="text-right">
          <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">Gap</span>
          <span className={`font-extrabold text-sm tabular-nums ${gap >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
            {gap >= 0 ? '+' : ''}{formatValue(gap, kpi)}
          </span>
        </div>
      </div>

      {/* Chart */}
      <div className="relative pt-6 pb-1">
        {/* 100% dashed target line */}
        <div
          className="absolute left-0 right-0 z-0 pointer-events-none"
          style={{ bottom: `${(100 / maxPct) * 100 + 34}px` }}
        >
          <div className="border-t border-dashed border-slate-300 dark:border-slate-600" />
          <span className="absolute right-0 -top-4 text-[9px] font-bold text-slate-400 bg-white dark:bg-slate-900 px-1">
            100% Target
          </span>
        </div>

        <div className="relative h-44 flex items-end justify-between gap-2 sm:gap-3 px-1 border-b border-slate-200 dark:border-slate-700">

          {dayStats.map((item) => {
            const isToday = item.day === new Date().toLocaleDateString('en-US', { weekday: 'long' });
            const expectedH = Math.max(3, (item.expectedPace / maxPct) * 100);
            const actualH = Math.max(item.isEntered ? 3 : 1.5, (item.cumPct / maxPct) * 100);
            const onTrack = item.cumPct >= item.expectedPace;

            return (
              <div key={item.day} className="flex-1 flex flex-col items-center h-full justify-end relative z-10 group">

                {/* Value tooltip on hover */}
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 -translate-y-full opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-30">
                  <div className="bg-slate-900 dark:bg-slate-700 text-white text-[10px] font-bold rounded-md px-2 py-1 whitespace-nowrap shadow-lg">
                    {item.short} · {item.cumPct.toFixed(0)}%
                  </div>
                  <div className="w-2 h-2 bg-slate-900 dark:bg-slate-700 rotate-45 mx-auto -mt-1" />
                </div>

                {/* Expected ghost bar (hatched) */}
                <div
                  className="absolute bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[34px] rounded-t-[6px] z-0"
                  style={{
                    height: `${expectedH}%`,
                    backgroundImage: 'repeating-linear-gradient(45deg, rgba(148,163,184,0.28) 0 4px, transparent 4px 8px)',
                    backgroundColor: 'rgba(148,163,184,0.12)',
                  }}
                  title={`Expected: ${item.expectedPace}% (${formatCompact(item.expectedCumVal)})`}
                />

                {/* Actual bar */}
                <div
                  className={`relative w-full max-w-[22px] rounded-t-[6px] transition-all duration-300 flex flex-col justify-end items-center z-10 ${
                    item.isEntered
                      ? onTrack
                        ? 'bg-emerald-500'
                        : 'bg-slate-900 dark:bg-blue-500'
                      : 'bg-slate-200 dark:bg-slate-700'
                  } ${isToday ? 'ring-2 ring-blue-500/60 ring-offset-2 ring-offset-white dark:ring-offset-slate-900' : ''}`}
                  style={{ height: `${actualH}%` }}
                >
                  {item.dailyVal > 0 && (
                    <span className="text-[8px] font-extrabold text-white mb-1 leading-none drop-shadow-sm">
                      +{formatCompact(item.dailyVal)}
                    </span>
                  )}
                </div>

                {/* Day label */}
                <div className="absolute -bottom-[34px] text-center w-full">
                  <span className={`block text-[11px] font-bold ${isToday ? 'text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-300'}`}>
                    {item.short}
                  </span>
                  <span className="block text-[9px] text-slate-400 font-medium tabular-nums">
                    {item.cumPct.toFixed(0)}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 pt-9 px-1">
          <div className="flex items-center gap-3.5">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-slate-900 dark:bg-blue-500 inline-block"></span>
              <span>Actual cumulative</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-sm inline-block border border-slate-300 dark:border-slate-600"
                style={{ backgroundImage: 'repeating-linear-gradient(45deg, rgba(148,163,184,0.5) 0 2px, transparent 2px 5px)' }}
              ></span>
              <span>Expected pace</span>
            </span>
          </div>
          <span>Friday cycle target: 100%</span>
        </div>
      </div>
    </div>
  );
};

function formatCompact(val: number): string {
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(0)}K`;
  return val.toString();
}
