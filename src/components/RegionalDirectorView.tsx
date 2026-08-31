import React, { useState, useEffect, useMemo } from 'react';
import {
  Building2,
  Target,
  TrendingUp,
  AlertTriangle,
  Users,
  CalendarRange,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCompactNumber, getStatusBadgeInfo } from '../utils/calculations';

interface DashPeriod { label: string; start: string; end: string; }
interface KpiCardDto {
  id: number; code: string; name: string; unit: string; isCurrency: boolean;
  a: { promised: number; actual: number; achievementPct: number };
  b: { promised: number; actual: number; achievementPct: number };
  deltaPct: number; status: string;
}
interface ClusterPerf {
  clusterId: number; clusterName: string; code: string; areaId: number; areaName: string;
  officerUserId: number | null; officerName: string;
  kpis: Record<number, { promised: number; actual: number; achievementPct: number; prevAchievementPct: number; prevPromised: number; status: string }>;
  juneBalance: number; currentTotal: number; growthVsJunePct: number;
}
interface RegionPerf {
  areaId: number; areaName: string; totalBranches: number;
  kpis: Record<number, { promised: number; actual: number; achievementPct: number; belowTargetCount: number; prevBelowTargetCount: number }>;
}
interface TopCandidate {
  branchId: number; branchName: string; areaName: string; clusterName: string;
  kpiId: number; kpiName: string; promised: number; actual: number; achievementPct: number;
}
interface BelowJuneItem {
  branchId: number; branchName: string; areaName: string; clusterName: string;
  juneBalance: number; currentTotal: number; growthVsJunePct: number;
}
interface DashBucket { bucket: string; count: number; }
interface BranchPerf {
  branchId: number; branchName: string; areaId: number; areaName: string; clusterId: number; clusterName: string;
  kpis: Record<number, {
    current: { promised: number; actual: number; achievementPct: number; status: string };
    previous: { promised: number; actual: number; achievementPct: number; status: string };
  }>;
  juneBalance: number; currentTotal: number; growthVsJunePct: number;
}
interface DashResponse {
  range: string;
  periods: { a: DashPeriod; b: DashPeriod };
  hasJune: boolean;
  kpis: KpiCardDto[];
  areaManagerPerformance: ClusterPerf[];
  underperformanceByRegion: RegionPerf[];
  branchPerformance: BranchPerf[];
  top5BelowTarget: TopCandidate[];
  top5BelowJune: BelowJuneItem[];
  distributions: Record<number, DashBucket[]>;
  distributionsPrev: Record<number, DashBucket[]>;
}

const mapStatus = (s: string): any => (s === 'BEHIND' ? 'BEHIND_TARGET' : s);
const DONUT_COLORS = ['#f43f5e', '#f59e0b', '#3b82f6', '#10b981'];
const shortName = (n: string) => n.replace(' Interest-Free Banking (IFB)', ' IFB');
const hasData = (x: { promised: number }) => !!x && x.promised > 0;
const achColor = (v: number) =>
  v >= 100 ? 'text-emerald-600 dark:text-emerald-400'
  : v >= 80 ? 'text-slate-900 dark:text-white'
  : v >= 50 ? 'text-amber-600 dark:text-amber-400'
  : 'text-rose-500';

export const RegionalDirectorView: React.FC = () => {
  const { currentUser } = useApp();
  const [range, setRange] = useState<'month' | 'week'>('week');
  const [data, setData] = useState<DashResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(10);

  useEffect(() => { setVisibleCount(10); }, [range]);

  useEffect(() => {
    let active = true;
    const token = (() => { try { return localStorage.getItem('kpi_token'); } catch { return null; } })();
    setLoading(true);
    setError(null);
    fetch(`/api/dashboard/regional?range=${range}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(`Request failed (${r.status})`);
        return (await r.json()) as DashResponse;
      })
      .then((d) => { if (active) setData(d); })
      .catch((e) => { if (active) setError(e.message || 'Failed to load dashboard'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [range]);

  const firstName = currentUser?.fullName?.replace(/^(Dr\.|Mr\.|Mrs\.|Ms\.)\s*/i, '').split(' ')[0] || 'Director';
  const kpiDefs = data?.kpis || [];

  const totals = useMemo(() => {
    if (!data) return null;
    let pP = 0, pA = 0, cP = 0, cA = 0;
    data.kpis.forEach((k) => { pP += k.a.promised; pA += k.a.actual; cP += k.b.promised; cA += k.b.actual; });
    const pAch = pP > 0 ? (pA / pP) * 100 : 0;
    const cAch = cP > 0 ? (cA / cP) * 100 : 0;
    return { pP, pA, cP, cA, pAch, cAch };
  }, [data]);

  const Donut: React.FC<{ buckets: DashBucket[]; accent: 'blue' | 'orange' }> = ({ buckets, accent }) => {
    const total = buckets.reduce((s, b) => s + b.count, 0);
    const stops: string[] = [];
    let acc = 0;
    buckets.forEach((b, i) => {
      const frac = total ? b.count / total : 0;
      stops.push(`${DONUT_COLORS[i]} ${(acc * 100).toFixed(2)}% ${((acc + frac) * 100).toFixed(2)}%`);
      acc += frac;
    });
    const ring = accent === 'blue' ? 'border-blue-400' : 'border-orange-400';
    return (
      <div className="flex items-center gap-3">
        <div
          className={`w-14 h-14 rounded-full shrink-0 border-4 ${ring}`}
          style={{ background: total ? `conic-gradient(${stops.join(',')})` : '#e2e8f0' }}
        />
        <div className="space-y-0.5 text-[11px]">
          {buckets.map((b, i) => (
            <div key={b.bucket} className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: DONUT_COLORS[i] }} />
              <span className="text-slate-500 dark:text-slate-400 w-12">{b.bucket}</span>
              <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">{b.count}</span>
            </div>
          ))}
          {total === 0 && <span className="text-slate-400">No data</span>}
        </div>
      </div>
    );
  };

  const TotalsStat: React.FC<{ label: string; prev?: number; cur?: number; prevPct?: number; curPct?: number; isPct?: boolean }> =
    ({ label, prev, cur, prevPct, curPct, isPct }) => {
      const noData = isPct ? (prevPct === 0 && curPct === 0) : (prev === 0 && cur === 0);
      return (
        <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 p-3">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</div>
          {noData ? (
            <div className="text-sm font-semibold text-slate-400 mt-1">No data</div>
          ) : (
            <div className="mt-1 space-y-0.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-blue-600 dark:text-blue-300 font-semibold">{data!.periods.a.label}</span>
                <span className="text-slate-700 dark:text-slate-200 font-bold tabular-nums">
                  {isPct ? `${prevPct!.toFixed(1)}%` : formatCompactNumber(prev!)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-orange-600 dark:text-orange-300 font-semibold">{data!.periods.b.label}</span>
                <span className="text-slate-900 dark:text-white font-extrabold tabular-nums">
                  {isPct ? `${curPct!.toFixed(1)}%` : formatCompactNumber(cur!)}
                </span>
              </div>
            </div>
          )}
        </div>
      );
    };

  return (
    <div className="space-y-5 w-full pb-16 lg:pb-8">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
            Welcome, {firstName}
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5 truncate">
            Regional Director Dashboard · {data ? `${data.periods.a.label} vs ${data.periods.b.label}` : 'loading…'}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {(['month', 'week'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-bold border transition cursor-pointer ${
                range === r
                  ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                  : 'bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 border-slate-200/80 dark:border-slate-700'
              }`}
            >
              {r === 'month' ? 'Month' : 'Week'}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-8 text-center text-xs font-medium text-slate-400">
          Loading regional dashboard…
        </div>
      )}

      {error && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl p-4 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {data && !loading && (
        <>
          {/* Regional Totals */}
          {totals && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <TotalsStat label="Total Promised" prev={totals.pP} cur={totals.cP} />
              <TotalsStat label="Total Collected" prev={totals.pA} cur={totals.cA} />
              <TotalsStat label="Overall Achievement" prevPct={totals.pAch} curPct={totals.cAch} isPct />
            </div>
          )}

          {/* KPI cards — one per active KPI, Previous vs Current */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {kpiDefs.map((k) => {
              const st = getStatusBadgeInfo(mapStatus(k.status));
              return (
                <div key={k.id} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0">
                      <Target className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                    </span>
                    <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-300 truncate">{shortName(k.name)}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 mt-3.5">
                    <div className="rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900 p-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-blue-600 dark:text-blue-300">{data!.periods.a.label}</div>
                      {hasData(k.a) ? (
                        <>
                          <div className="text-lg font-extrabold text-slate-900 dark:text-white">{k.a.achievementPct.toFixed(1)}%</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">Prom {formatCompactNumber(k.a.promised)}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">Coll {formatCompactNumber(k.a.actual)}</div>
                        </>
                      ) : <div className="text-[12px] font-semibold text-slate-400 mt-1">No data</div>}
                    </div>
                    <div className="rounded-lg bg-orange-50/70 dark:bg-orange-950/30 border border-orange-100 dark:border-orange-900 p-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-orange-600 dark:text-orange-300">{data!.periods.b.label}</div>
                      {hasData(k.b) ? (
                        <>
                          <div className="text-lg font-extrabold text-slate-900 dark:text-white">{k.b.achievementPct.toFixed(1)}%</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">Prom {formatCompactNumber(k.b.promised)}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">Coll {formatCompactNumber(k.b.actual)}</div>
                        </>
                      ) : <div className="text-[12px] font-semibold text-slate-400 mt-1">No data</div>}
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-between text-[12px]">
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${st.badgeClass}`}>{st.label}</span>
                    <span className={k.deltaPct >= 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-rose-500 font-semibold'}>
                      {k.deltaPct >= 0 ? '▲' : '▼'} {Math.abs(k.deltaPct).toFixed(1)} pt vs {data!.periods.a.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Branch Performance — all branches, Previous vs Current per KPI */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Branch Performance — {data!.periods.a.label} vs {data!.periods.b.label}
            </h3>
            <div className="overflow-x-auto">
                <table className="w-full text-left text-[12px] min-w-[960px]">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/60 text-[10px] uppercase tracking-wider font-bold text-slate-400">
                    <th className="py-2 px-2 first:rounded-l-md">Branch</th>
                    <th className="py-2 px-2">Area</th>
                    <th className="py-2 px-2">Cluster</th>
                    {kpiDefs.map((k) => (
                      <th key={k.id} className="py-2 px-2 text-right">{shortName(k.name)}</th>
                    ))}
                    {data!.hasJune && (
                      <>
                        <th className="py-2 px-2 text-right">June Bal</th>
                        <th className="py-2 px-2 text-right">Current</th>
                        <th className="py-2 px-2 text-right">Diff</th>
                        <th className="py-2 px-2 text-right">Vs June</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data!.branchPerformance.slice(0, visibleCount).map((b) => (
                    <tr key={b.branchId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-2 font-bold text-slate-900 dark:text-white truncate max-w-[140px]">{b.branchName}</td>
                      <td className="py-2 px-2 text-slate-500 dark:text-slate-400">{b.areaName}</td>
                      <td className="py-2 px-2 text-slate-500 dark:text-slate-400">{b.clusterName}</td>
                      {kpiDefs.map((k) => {
                        const cell = b.kpis[k.id];
                        const cur = cell.current, prev = cell.previous;
                        const curOk = cur.promised > 0, prevOk = prev.promised > 0;
                        return (
                          <td key={k.id} className="py-2 px-2 text-right whitespace-nowrap">
                            <span className={`text-[15px] font-extrabold tabular-nums ${curOk ? achColor(cur.achievementPct) : 'text-slate-400'}`}>
                              {curOk ? `${cur.achievementPct.toFixed(0)}%` : '—'}
                            </span>
                            <span className="text-[15px] font-bold text-blue-500 ml-1.5">
                              {prevOk ? `${prev.achievementPct.toFixed(0)}%` : '—'}
                            </span>
                          </td>
                        );
                      })}
                      {data!.hasJune && (
                        <>
                          <td className="py-2 px-2 text-right text-slate-500 dark:text-slate-400 tabular-nums">
                            {b.juneBalance > 0 ? formatCompactNumber(b.juneBalance) : '—'}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-800 dark:text-slate-100 tabular-nums font-semibold">
                            {formatCompactNumber(b.currentTotal)}
                          </td>
                          <td className={`py-2 px-2 text-right tabular-nums font-bold ${b.juneBalance > 0 ? (b.currentTotal >= b.juneBalance ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500') : 'text-slate-400'}`}>
                            {b.juneBalance > 0
                              ? `${b.currentTotal - b.juneBalance >= 0 ? '+' : ''}${formatCompactNumber(b.currentTotal - b.juneBalance)}`
                              : '—'}
                          </td>
                          <td className="py-2 px-2 text-right whitespace-nowrap">
                            <span className={`text-[13px] font-bold tabular-nums ${b.growthVsJunePct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                              {b.juneBalance > 0
                                ? `${b.growthVsJunePct >= 0 ? '▲' : '▼'} ${Math.abs(b.growthVsJunePct).toFixed(0)}%`
                                : '—'}
                            </span>
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-center gap-2">
              {visibleCount < data!.branchPerformance.length && (
                <button
                  onClick={() => setVisibleCount((c) => Math.min(c + 10, data!.branchPerformance.length))}
                  className="px-3 py-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white text-[12px] font-bold cursor-pointer"
                >
                  See more
                </button>
              )}
              {visibleCount > 10 && (
                <button
                  onClick={() => setVisibleCount((c) => Math.max(10, c - 10))}
                  className="px-3 py-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[12px] font-bold cursor-pointer"
                >
                  See less
                </button>
              )}
              <span className="text-[12px] text-slate-400">Showing {Math.min(visibleCount, data!.branchPerformance.length)} of {data!.branchPerformance.length}</span>
            </div>
          </div>

          {/* Underperformance by Region — current vs previous below counts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {data!.underperformanceByRegion.map((reg) => (
              <div key={reg.areaId} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  </span>
                  <div className="min-w-0 leading-tight">
                    <div className="text-[13px] font-bold text-slate-900 dark:text-white truncate">{reg.areaName}</div>
                    <div className="text-[12px] text-slate-400">{reg.totalBranches} Branches</div>
                  </div>
                </div>
                <div className="border-t border-dashed border-slate-200 dark:border-slate-700 mt-3.5 pt-3 space-y-1.5">
                  {kpiDefs.map((k) => {
                    const cell = reg.kpis[k.id];
                    return (
                      <div key={k.id} className="flex items-center justify-between text-[12px]">
                        <span className="text-slate-500 dark:text-slate-400 truncate">{shortName(k.name)}</span>
                        <span className="text-rose-600 dark:text-rose-400 font-semibold whitespace-nowrap">
                          {cell?.belowTargetCount || 0}↓{' '}
                          <span className="text-blue-500 font-medium">({cell?.prevBelowTargetCount || 0})</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Two columns: Top 5 below target + Distributions (prev vs cur) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500" /> Top 5 Below Target
              </h3>
              <table className="w-full text-left text-[12px]">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/60 text-[10px] uppercase tracking-wider font-bold text-slate-400">
                    <th className="py-2 px-2 first:rounded-l-md">Branch</th>
                    <th className="py-2 px-2">Area / Cluster</th>
                    <th className="py-2 px-2">KPI</th>
                    <th className="py-2 px-1.5 text-right last:rounded-r-md">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data!.top5BelowTarget.map((t) => (
                    <tr key={`${t.branchId}-${t.kpiId}`}>
                      <td className="py-2 px-2 font-bold text-slate-900 dark:text-white">{t.branchName}</td>
                      <td className="py-2 px-2 text-slate-500 dark:text-slate-400">{t.areaName} · {t.clusterName}</td>
                      <td className="py-2 px-2 text-slate-500 dark:text-slate-400">{shortName(t.kpiName)}</td>
                      <td className="py-2 px-1.5 text-right font-bold text-rose-500 tabular-nums">{t.achievementPct.toFixed(0)}%</td>
                    </tr>
                  ))}
                  {data!.top5BelowTarget.length === 0 && (
                    <tr><td colSpan={4} className="py-4 text-center text-slate-400">No underperforming branches for this period.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Achievement Distribution</h3>
              {kpiDefs.map((k) => (
                <div key={k.id} className="space-y-2">
                  <div className="text-[12px] font-semibold text-slate-600 dark:text-slate-300">{shortName(k.name)}</div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wide text-blue-600 dark:text-blue-300 mb-1">{data!.periods.a.label}</div>
                      <Donut buckets={data!.distributionsPrev[k.id] || []} accent="blue" />
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wide text-orange-600 dark:text-orange-300 mb-1">{data!.periods.b.label}</div>
                      <Donut buckets={data!.distributions[k.id] || []} accent="orange" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        {data!.hasJune && (() => {
          const belowJuneMgrs = data!.areaManagerPerformance
            .filter((c) => c.juneBalance > 0 && c.growthVsJunePct < 0)
            .sort((x, y) => x.growthVsJunePct - y.growthVsJunePct)
            .slice(0, 5);
          return (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500" /> Top 5 Area Managers — Below June
              </h3>
              <table className="w-full text-left text-[12px]">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/60 text-[10px] uppercase tracking-wider font-bold text-slate-400">
                    <th className="py-2 px-2 first:rounded-l-md">Area Manager</th>
                    <th className="py-2 px-2">Area</th>
                    <th className="py-2 px-2 text-right">June Bal</th>
                    <th className="py-2 px-2 text-right">Current</th>
                    <th className="py-2 px-2 text-right">Diff</th>
                    <th className="py-2 px-1.5 text-right last:rounded-r-md">Vs June</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {belowJuneMgrs.map((c) => (
                    <tr key={c.clusterId}>
                      <td className="py-2 px-2 font-bold text-slate-900 dark:text-white">{c.officerName || c.clusterName}</td>
                      <td className="py-2 px-2 text-slate-500 dark:text-slate-400">{c.areaName}</td>
                      <td className="py-2 px-2 text-right text-slate-500 dark:text-slate-400 tabular-nums">{formatCompactNumber(c.juneBalance)}</td>
                      <td className="py-2 px-2 text-right text-slate-800 dark:text-slate-100 tabular-nums font-semibold">{formatCompactNumber(c.currentTotal)}</td>
                      <td className={`py-2 px-2 text-right font-bold tabular-nums ${c.currentTotal >= c.juneBalance ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                        {`${c.currentTotal - c.juneBalance >= 0 ? '+' : ''}${formatCompactNumber(c.currentTotal - c.juneBalance)}`}
                      </td>
                      <td className="py-2 px-1.5 text-right font-bold text-rose-500 tabular-nums">▼ {Math.abs(c.growthVsJunePct).toFixed(0)}%</td>
                    </tr>
                  ))}
                  {belowJuneMgrs.length === 0 && (
                    <tr><td colSpan={4} className="py-4 text-center text-slate-400">No area managers below June for this period.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          );
        })()}

        </>
      )}
    </div>
  );
};
