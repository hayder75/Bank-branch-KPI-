import React, { useState, useEffect, useMemo } from 'react';
import { Layers, Target, Save, CheckCircle2, Loader2, CircleDashed } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCompactNumber } from '../utils/calculations';
import { WindowPickerCalendar } from './WindowPickerCalendar';

interface KpiDto { id: number; code: string; name: string; unit: string; isCurrency: boolean; }
interface BranchDto {
  branchId: number; branchName: string; areaName: string; clusterName: string;
  plans: Record<number, number>; actuals: Record<number, number>; locked: boolean;
}
interface ClusterDto { id: number; name: string; areaId: number; areaName: string; officerName: string; }
interface DashPeriod { label: string; start: string; end: string; }
interface ClusterData {
  cluster: ClusterDto;
  branches: BranchDto[];
  kpis: KpiDto[];
  range: string;
  periods: { a: DashPeriod; b: DashPeriod };
  periodType: string;
  filledMonths: string[];
  filledWeeks: string[];
}

const shortName = (n: string) => n.replace(' Interest-Free Banking (IFB)', ' IFB');
const token = () => { try { return localStorage.getItem('kpi_token'); } catch { return null; } };

export const ClusterManagerView: React.FC = () => {
  const { currentUser } = useApp();
  const [anchorDate, setAnchorDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [windowType, setWindowType] = useState<'WEEKLY' | 'MONTHLY'>('WEEKLY');
  const [data, setData] = useState<ClusterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [planInputs, setPlanInputs] = useState<Record<number, Record<number, string>>>({});
  const [planSaving, setPlanSaving] = useState<number | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<Set<number>>(new Set());

  useEffect(() => {
    setLoading(true); setError(null); setSavedMsg(null);
    const range = windowType === 'WEEKLY' ? 'week' : 'month';
    const t = token();
    fetch(`/api/cluster/data?range=${range}&date=${anchorDate}`, { headers: t ? { Authorization: `Bearer ${t}` } : {} })
      .then(async (r) => { if (!r.ok) throw new Error(`Request failed (${r.status})`); return (await r.json()) as ClusterData; })
      .then((d) => {
        setData(d);
        // Prefill: if a promise exists for this window, show its money; otherwise empty so they can fill.
        const pi: Record<number, Record<number, string>> = {};
        d.branches.forEach((b) => {
          pi[b.branchId] = {};
          d.kpis.forEach((k) => { const v = b.plans[k.id]; pi[b.branchId][k.id] = v ? String(Math.round(v)) : ''; });
        });
        setPlanInputs(pi);
        setSubmitted(new Set());
      })
      .catch((e) => setError(e.message || 'Failed to load'))
      .finally(() => setLoading(false));
  }, [anchorDate, windowType, tick]);

  const savePlans = async (branchId: number) => {
    if (!data) return;
    setPlanSaving(branchId); setSavedMsg(null);
    try {
      const branch = data.branches.find((b) => b.branchId === branchId)!;
      for (const k of data.kpis) {
        const val = parseFloat(planInputs[branchId]?.[k.id] ?? '0');
        const orig = branch.plans[k.id] || 0;
        if (!Number.isFinite(val) || val <= 0) continue;
        if (Math.abs(val - orig) < 0.01) continue;
        const r = await fetch('/api/cluster/plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token() || ''}` },
          body: JSON.stringify({ branchId, kpiId: k.id, anchorDate, periodType: windowType, totalPromised: val }),
        });
        if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'Save failed'); }
      }
      setSavedMsg('Promise plans submitted.');
      setSubmitted((s) => new Set(s).add(branchId));
      setTick((x) => x + 1);
    } catch (e: any) {
      setError(e.message || 'Failed to save plans');
    } finally { setPlanSaving(null); }
  };

  const totals = useMemo(() => {
    if (!data) return null;
    let promised = 0, collected = 0, withPromise = 0;
    data.branches.forEach((b) => {
      let has = false;
      data.kpis.forEach((k) => {
        promised += b.plans[k.id] || 0;
        collected += b.actuals[k.id] || 0;
        if ((b.plans[k.id] || 0) > 0) has = true;
      });
      if (has) withPromise++;
    });
    const ach = promised > 0 ? (collected / promised) * 100 : 0;
    return { promised, collected, ach, withPromise, total: data.branches.length };
  }, [data]);

  const today = new Date().toISOString().slice(0, 10);
  const periodEnd = data?.periods.b.end;
  const isClosed = periodEnd ? periodEnd < today : false;
  const officerName = data?.cluster.officerName || currentUser?.fullName || '';
  const hasPromise = (b: BranchDto) => data!.kpis.some((k) => (b.plans[k.id] || 0) > 0);

  return (
    <div className="space-y-5 w-full pb-16 lg:pb-8">
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white truncate flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-600" /> My Cluster
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5 truncate">
            {data ? `${data.cluster.name} · ${data.cluster.areaName}` : 'loading…'} · Officer: {officerName}
          </p>
        </div>
      </div>

      {loading && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-8 text-center text-xs font-medium text-slate-400">
          Loading cluster data…
        </div>
      )}
      {error && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl p-4 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {savedMsg && !error && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {savedMsg}
        </div>
      )}

      {data && !loading && (
        <>
          <WindowPickerCalendar
            anchorDate={anchorDate}
            windowType={windowType}
            onPick={setAnchorDate}
            onToggleWindow={setWindowType}
            filledMonths={data?.filledMonths || []}
            filledWeeks={data?.filledWeeks || []}
          />

          {/* Promise summary for the selected window (mirrors the branch portal) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Promised ({data.periods.b.label})</p>
              <p className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">{formatCompactNumber(totals!.promised)}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Collected (CBS)</p>
              <p className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">{formatCompactNumber(totals!.collected)}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Achievement</p>
              <p className={`text-lg font-extrabold mt-0.5 tabular-nums ${totals!.ach >= 100 ? 'text-emerald-600 dark:text-emerald-400' : totals!.ach >= 80 ? 'text-slate-900 dark:text-white' : 'text-rose-500'}`}>
                {totals!.ach.toFixed(1)}%
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 flex flex-col justify-center">
              <span className={`self-start px-2 py-0.5 rounded-md text-[11px] font-bold border ${isClosed ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700' : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'}`}>
                {isClosed ? 'Closed' : 'Open'}
              </span>
              <p className="text-[11px] text-slate-400 mt-1">{totals!.withPromise} of {totals!.total} branches promised</p>
            </div>
          </div>

          {/* Promise Plans grid — branches × KPIs (no separate picker needed) */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-cyan-600" /> Promise Plans — {data.periods.b.label}
            </h3>
            <p className="text-[11px] text-slate-400">
              The cluster officer promises on behalf of all branches. Fill a target per branch &amp; KPI, then Save. Branches without a promise show <CircleDashed className="w-3 h-3 inline text-amber-500" /> — fill those to complete the cluster's commitments.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px] min-w-[640px]">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/60 text-[10px] uppercase tracking-wider font-bold text-slate-400">
                    <th className="py-2 px-2 first:rounded-l-md">Branch</th>
                    <th className="py-2 px-2">Area</th>
                    {data.kpis.map((k) => (
                      <th key={k.id} className="py-2 px-2 text-right">{shortName(k.name)}</th>
                    ))}
                    <th className="py-2 px-2 last:rounded-r-md"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.branches.map((b) => {
                    const noPromise = !b.locked;
                    const locked = b.locked || submitted.has(b.branchId);
                    return (
                      <tr key={b.branchId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-2 px-2 font-bold text-slate-900 dark:text-white truncate max-w-[140px] flex items-center gap-1.5">
                          {noPromise && <CircleDashed className="w-3.5 h-3.5 text-amber-500 shrink-0" title="No promise yet" />}
                          {b.branchName}
                        </td>
                        <td className="py-2 px-2 text-slate-500 dark:text-slate-400">{b.areaName}</td>
                        {data.kpis.map((k) => (
                          <td key={k.id} className="py-2 px-2 text-right">
                            <input
                              type="text"
                              inputMode="numeric"
                              min="0"
                              disabled={locked}
                              value={planInputs[b.branchId]?.[k.id] ? Number(planInputs[b.branchId][k.id]).toLocaleString('en-US') : ''}
                              onChange={(e) => {
                                const raw = e.target.value.replace(/[^\d]/g, '');
                                setPlanInputs((s) => ({ ...s, [b.branchId]: { ...s[b.branchId], [k.id]: raw } }));
                              }}
                              className="w-32 text-right px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-cyan-400 disabled:bg-slate-100 dark:disabled:bg-slate-900 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed"
                            />
                          </td>
                        ))}
                        <td className="py-2 px-2 text-right">
                          {locked ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold border border-emerald-200 dark:border-emerald-800">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Submitted
                            </span>
                          ) : (
                            <button
                              onClick={() => savePlans(b.branchId)}
                              disabled={planSaving === b.branchId}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                            >
                              {planSaving === b.branchId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Submit
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
