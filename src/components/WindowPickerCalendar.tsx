import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Sun } from 'lucide-react';
import {
  toISODate, fromISODate, todayISO, isSunday,
  resolvePeriodRange, workingDaysBetween, startOfMonth, startOfWeek,
} from '../utils/promiseEngine';
import { PromisePeriodType } from '../types';

interface WindowPickerCalendarProps {
  anchorDate: string;
  windowType: PromisePeriodType;
  /** Clicking a day re-anchors the dashboard window to that day's week/month. */
  onPick: (anchorDate: string) => void;
  onToggleWindow: (type: PromisePeriodType) => void;
  /** Dates that already have a submitted promise — shaded green. */
  filledMonths?: string[];
  filledWeeks?: string[];
}

/** Compact calendar used on dashboards: click a date and every chart below
 *  switches to that week's (or month's) promise data. Sundays excluded. */
export const WindowPickerCalendar: React.FC<WindowPickerCalendarProps> = ({
  anchorDate, windowType, onPick, onToggleWindow, filledMonths, filledWeeks,
}) => {
  const today = todayISO();
  const [viewYear, setViewYear] = useState(fromISODate(anchorDate).getFullYear());
  const [viewMonth, setViewMonth] = useState(fromISODate(anchorDate).getMonth());
  const fmSet = new Set(filledMonths || []);
  const fwSet = new Set(filledWeeks || []);

  const range = resolvePeriodRange(anchorDate, windowType);
  const wdays = new Set(workingDaysBetween(range.startDate, range.endDate));

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDow = new Date(viewYear, viewMonth, 1).getDay();
  const leadingBlanks = firstDow === 0 ? 6 : firstDow - 1;

  const shiftMonth = (delta: number) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    setViewMonth(m);
    setViewYear(y);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
      {/* Toggle + label */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="inline-flex bg-slate-100 dark:bg-slate-800 rounded-lg p-1 gap-1">
          {(['WEEKLY', 'MONTHLY'] as PromisePeriodType[]).map(w => (
            <button
              key={w}
              onClick={() => onToggleWindow(w)}
              className={`px-4 py-2 rounded-md text-[13px] font-bold transition cursor-pointer ${
                windowType === w ? 'bg-white dark:bg-slate-900 shadow-sm text-blue-600' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              {w === 'WEEKLY' ? 'Promise Weekly' : 'Promise Monthly'}
            </button>
          ))}
        </div>
        <div className="hidden md:flex flex-col gap-0.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white shadow-sm shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">Selected window</span>
          <span className="text-[15px] font-extrabold tabular-nums leading-tight">{range.startDate} → {range.endDate}</span>
          <span className="text-[11px] font-semibold opacity-90">{wdays.size} working days</span>
        </div>
      </div>

      {/* Mini month */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-1.5">
          <button onClick={() => shiftMonth(-1)} className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer" aria-label="Previous month">
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-[12px] font-bold text-slate-600 dark:text-slate-300">
            {fromISODate(`${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </span>
          <button onClick={() => shiftMonth(1)} className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer" aria-label="Next month">
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 mb-1">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <div key={i} className={`text-center text-[10px] font-bold ${i === 6 ? 'text-slate-300 dark:text-slate-700' : 'text-slate-400'}`}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: leadingBlanks }).map((_, i) => <div key={`b${i}`} />)}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const iso = toISODate(new Date(viewYear, viewMonth, i + 1));
            const sunday = isSunday(iso);
            const inWindow = wdays.has(iso);
            const isAnchorInWindow = anchorDate >= range.startDate && anchorDate <= range.endDate;
            const isToday = iso === today;
            const past = iso < today;
            const isFilled = fmSet.has(startOfMonth(iso)) || fwSet.has(startOfWeek(iso));

            return (
              <button
                key={iso}
                disabled={sunday}
                onClick={() => onPick(iso)}
                title={sunday ? 'Sunday — closed' : `${windowType === 'WEEKLY' ? 'Week' : 'Month'} of ${iso}`}
                className={`h-7 rounded-md text-[11px] font-bold transition relative cursor-pointer disabled:cursor-not-allowed ${
                  sunday
                    ? 'bg-slate-50 dark:bg-slate-950 text-slate-300 dark:text-slate-700'
                    : iso === anchorDate
                    ? 'bg-blue-600 text-white shadow-sm hover:bg-blue-700'
                    : isFilled
                    ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                    : inWindow && isAnchorInWindow
                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-500 dark:text-blue-300 border border-dashed border-blue-300 dark:border-blue-800'
                    : past
                    ? 'bg-slate-50 dark:bg-slate-900 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800'
                    : 'bg-white dark:bg-slate-900 text-slate-500 hover:bg-blue-50 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-800'
                } ${isToday && iso !== anchorDate && !isFilled ? 'ring-2 ring-blue-500 text-blue-700 dark:text-blue-300' : ''}`}
              >
                {i + 1}
                {sunday && <Sun className="w-2 h-2 absolute top-0.5 right-0.5 text-slate-300 dark:text-slate-700" />}
                {isToday && inWindow && <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-blue-500" />}
              </button>
            );
          })}
        </div>
      </div>

      <p className="hidden lg:block text-[11px] text-slate-400 max-w-[130px] leading-relaxed shrink-0">
        Click any date — the KPI cards and charts switch to that week's or month's promises.
      </p>
    </div>
  );
};
