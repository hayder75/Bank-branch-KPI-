import React, { useState, useEffect, useCallback } from 'react';
import {
  ChevronDown, ChevronRight, TrendingUp, TrendingDown,
  Target, CheckCircle2, AlertCircle, XCircle, Minus,
  RefreshCw, BarChart3, Download, ArrowDown, ArrowUp,
  CalendarDays, DollarSign, Layers, Building2, Users,
  Lock, Unlock, Eye, EyeOff, HelpCircle
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  CascadePeriodType, CascadePlanRow, CascadePlanSummary
} from '../types';

const PERIOD_OPTIONS: { value: CascadePeriodType; label: string }[] = [
  { value: 'ANNUAL', label: 'Annual (Full Year)' },
  { value: 'H1', label: 'H1 (Jan – Jun)' },
  { value: 'H2', label: 'H2 (Jul – Dec)' },
  { value: 'Q1', label: 'Q1 (Jan – Mar)' },
  { value: 'Q2', label: 'Q2 (Apr – Jun)' },
  { value: 'Q3', label: 'Q3 (Jul – Sep)' },
  { value: 'Q4', label: 'Q4 (Oct – Dec)' },
  { value: 'CUSTOM', label: 'Custom Range…' },
];

function fmt(n: number, decimals = 0): string {
  if (Math.abs(n) >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toFixed(decimals);
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    EXCEEDED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
    ON_TRACK: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
    AT_RISK: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
    BEHIND_TARGET: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
    NO_DATA: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
    PENDING: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
    ACTIVE: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
    NONE: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  };
  const icons: Record<string, React.ReactNode> = {
    EXCEEDED: <CheckCircle2 className="w-3 h-3" />,
    ON_TRACK: <Target className="w-3 h-3" />,
    AT_RISK: <AlertCircle className="w-3 h-3" />,
    BEHIND_TARGET: <XCircle className="w-3 h-3" />,
    NO_DATA: <Minus className="w-3 h-3" />,
    PENDING: <AlertCircle className="w-3 h-3" />,
    ACTIVE: <CheckCircle2 className="w-3 h-3" />,
    NONE: <Minus className="w-3 h-3" />,
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${styles[status] || styles.NO_DATA}`}>
      {icons[status] || icons.NO_DATA}
      {status.replace(/_/g, ' ')}
    </span>
  );
}

function CascadeStatusBadge({ status }: { status: string }) {
  if (status === 'PENDING') return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"><AlertCircle className="w-3 h-3" /> Pending Cascade</span>;
  if (status === 'ACTIVE') return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"><CheckCircle2 className="w-3 h-3" /> Cascaded</span>;
  if (status === 'NONE') return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"><Minus className="w-3 h-3" /> Not Set</span>;
  return null;
}

function SummaryCard({ label, value, sub, icon: Icon, color }: {
  label: string; value: string; sub?: string; icon: React.ElementType; color: string;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 shadow-sm">
      <div className="flex items-center gap-2 mb-2">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${color}`}>
          <Icon className="w-4 h-4 text-white" />
        </div>
        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">{label}</span>
      </div>
      <div className="text-2xl font-extrabold text-slate-900 dark:text-white">{value}</div>
      {sub && <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>}
    </div>
  );
}

function ExpandableRow({ row, level = 0, defaultExpanded = false }: {
  row: CascadePlanRow & { children?: CascadePlanRow[] };
  level?: number;
  defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const hasChildren = row.children && row.children.length > 0;
  const indentClass = level === 0 ? '' : level === 1 ? 'ml-6' : 'ml-12';

  const gapColor = row.gap >= 0 ? 'text-emerald-600' : 'text-rose-600';
  const gapIcon = row.gap >= 0 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />;

  return (
    <>
      <tr className={`border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 ${indentClass}`}>
        <td className="px-3 py-2.5">
          {hasChildren ? (
            <button onClick={() => setExpanded(!expanded)} className="flex items-center gap-1.5 cursor-pointer">
              {expanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
              <span className="font-semibold text-slate-900 dark:text-white text-sm">{row.entityName}</span>
              {row.branchCode && <span className="text-[10px] bg-slate-100 dark:bg-slate-700 px-1.5 py-0.5 rounded text-slate-500">{row.branchCode}</span>}
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="w-4" />
              <span className="font-medium text-slate-800 dark:text-slate-200 text-sm">{row.entityName}</span>
              {row.branchCode && <span className="text-[10px] bg-slate-100 dark:bg-slate-700 px-1.5 py-0.5 rounded text-slate-500">{row.branchCode}</span>}
            </div>
          )}
        </td>
        <td className="px-3 py-2.5 text-right">
          <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{fmt(row.allocated)}</span>
        </td>
        <td className="px-3 py-2.5 text-right">
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{fmt(row.currentCbs)}</span>
        </td>
        <td className="px-3 py-2.5 text-right">
          <span className="text-sm text-slate-500 dark:text-slate-400">{fmt(row.juneBaseline)}</span>
        </td>
        <td className="px-3 py-2.5 text-right">
          <span className={`text-sm font-semibold ${row.vsJune >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {row.vsJune >= 0 ? '+' : ''}{fmt(row.vsJune)}
          </span>
        </td>
        <td className="px-3 py-2.5 text-right">
          <span className={`text-sm font-semibold flex items-center justify-end gap-0.5 ${gapColor}`}>
            {gapIcon} {fmt(Math.abs(row.gap))}
          </span>
        </td>
        <td className="px-3 py-2.5 text-center">
          <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{row.achievementPct.toFixed(0)}%</span>
        </td>
        <td className="px-3 py-2.5 text-center">
          <StatusBadge status={row.status} />
        </td>
      </tr>
      {expanded && hasChildren && row.children!.map(child => (
        <ExpandableRow key={child.entityId} row={child} level={level + 1} />
      ))}
    </>
  );
}

function AllocationRow({ entityId, entityName, currentAlloc, onChange }: {
  entityId: number; entityName: string; currentAlloc: number;
  onChange: (id: number, val: number) => void;
}) {
  const [val, setVal] = useState(currentAlloc > 0 ? currentAlloc : '');
  return (
    <div className="flex items-center gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
      <div className="flex-1 min-w-0">
        <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">{entityName}</span>
      </div>
      <div className="flex items-center gap-1">
        <span className="text-slate-400 text-sm">ETB</span>
        <input
          type="number"
          value={val}
          onChange={e => { const v = parseFloat(e.target.value); setVal(isNaN(v) ? '' : v); onChange(entityId, isNaN(v) ? 0 : v); }}
          placeholder="0"
          className="w-36 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
    </div>
  );
}

interface PlanCascadeData {
  periodType: CascadePeriodType;
  startDate: string;
  endDate: string;
  periodLabel: string;
  kpis: { id: number; code: string; name: string; unit: string; isCurrency: boolean }[];
  selectedKpiId: number | null;
  summary: CascadePlanSummary & { totalCascaded?: number; cascadeStatus?: string };
  rows: (CascadePlanRow & { children?: CascadePlanRow[] })[];
  // Regional
  allocations?: { id: number; toAreaId: number; areaName: string; totalAllocated: number }[];
  // Area
  regionalAllocation?: { totalAllocated: number; periodLabel: string } | null;
  clusterAllocations?: { id: number; toClusterId: number; clusterName: string; totalAllocated: number }[];
  // Cluster
  areaAllocation?: { totalAllocated: number; periodLabel: string } | null;
  branchAllocations?: { id: number; toBranchId: number; branchName: string; totalAllocated: number }[];
  // Branch
  clusterAllocation?: { totalAllocated: number; periodLabel: string } | null;
  branch?: { id: number; name: string; code: string; managerName: string };
  currentCbs?: number;
  achievementPct?: number;
  gap?: number;
  status?: string;
}

const token = () => { try { return localStorage.getItem('kpi_token'); } catch { return null; } };

export const PlanCascadeView: React.FC = () => {
  const { currentUser, toastMessage } = useApp();

  const [periodType, setPeriodType] = useState<CascadePeriodType>('ANNUAL');
  const [kpiId, setKpiId] = useState<number | null>(null);
  const [data, setData] = useState<PlanCascadeData | null>(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pendingAllocs, setPendingAllocs] = useState<Record<number, number>>({});
  const [showCustom, setShowCustom] = useState(false);
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      let endpoint = '';
      const params = new URLSearchParams({ periodType });
      if (kpiId) params.set('kpiId', String(kpiId));
      if (periodType === 'CUSTOM' && customStart && customEnd) {
        params.set('startDate', customStart);
        params.set('endDate', customEnd);
      }

      const role = currentUser.role;
      if (role === 'REGIONAL_DIRECTOR' || role === 'ADMIN' || role === 'SUPER_ADMIN') {
        endpoint = `/cascade/regional?${params}`;
      } else if (role === 'AREA_MANAGER') {
        endpoint = `/cascade/area?${params}`;
      } else if (role === 'CLUSTER_OFFICER' || role === 'AREA_CLUSTER') {
        endpoint = `/cascade/cluster?${params}`;
      } else {
        endpoint = `/cascade/branch?${params}`;
      }

      const res = await fetch(`/api${endpoint}`, {
        headers: { Authorization: `Bearer ${token()}` },
      }).then(async r => { if (!r.ok) throw new Error(`Request failed (${r.status})`); return r.json(); });
      setData(res);
      const initialAllocs: Record<number, number> = {};
      if (res.allocations) {
        res.allocations.forEach((a: { toAreaId: number; totalAllocated: number }) => { initialAllocs[a.toAreaId] = a.totalAllocated; });
        setPendingAllocs(initialAllocs);
      }
      if (res.clusterAllocations) {
        const init: Record<number, number> = {};
        res.clusterAllocations.forEach((a: { toClusterId: number; totalAllocated: number }) => { init[a.toClusterId] = a.totalAllocated; });
        setPendingAllocs(init);
      }
      if (res.branchAllocations) {
        const init: Record<number, number> = {};
        res.branchAllocations.forEach((a: { toBranchId: number; totalAllocated: number }) => { init[a.toBranchId] = a.totalAllocated; });
        setPendingAllocs(init);
      }
      setEditing(false);
    } catch (e: any) {
      toastMessage('error', e.message || 'Failed to load plan cascade data');
    } finally {
      setLoading(false);
    }
  }, [api, currentUser.role, periodType, kpiId, customStart, customEnd]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSave = async () => {
    if (!data) return;
    setLoading(true);
    try {
      const role = currentUser.role;
      let endpoint = '';
      let payload: any = { periodType };

      if (periodType === 'CUSTOM' && customStart && customEnd) {
        payload.startDate = customStart;
        payload.endDate = customEnd;
      }
      if (kpiId) payload.kpiId = kpiId;

      if (role === 'REGIONAL_DIRECTOR' || role === 'ADMIN' || role === 'SUPER_ADMIN') {
        endpoint = '/cascade/regional';
        payload.areaAllocations = data.rows?.map((r: any) => ({
          areaId: r.entityId,
          amount: pendingAllocs[r.entityId] || 0,
        })) || [];
      } else if (role === 'AREA_MANAGER') {
        endpoint = '/cascade/area';
        payload.clusterAllocations = data.rows?.map((r: any) => ({
          clusterId: r.entityId,
          amount: pendingAllocs[r.entityId] || 0,
        })) || [];
      } else if (role === 'CLUSTER_OFFICER' || role === 'AREA_CLUSTER') {
        endpoint = '/cascade/cluster';
        payload.branchAllocations = data.rows?.map((r: any) => ({
          branchId: r.entityId,
          amount: pendingAllocs[r.entityId] || 0,
        })) || [];
      }

      const res = await fetch(`/api${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
        body: JSON.stringify(payload),
      }).then(async r => { if (!r.ok) throw new Error(`Request failed (${r.status})`); return r.json(); });
      toastMessage('success', 'Plan cascade saved successfully');
      setEditing(false);
      await fetchData();
    } catch (e: any) {
      toastMessage('error', e.message || 'Failed to save');
    } finally {
      setLoading(false);
    }
  };

  const updateAlloc = (id: number, val: number) => {
    setPendingAllocs(prev => ({ ...prev, [id]: val }));
  };

  const totalAllocInput = data?.rows?.reduce((s: number, r: any) => s + (pendingAllocs[r.entityId] || 0), 0) || 0;
  const totalCbs = data?.summary?.totalCbs || 0;
  const totalJune = data?.summary?.totalJuneBaseline || 0;
  const totalVsJune = data?.summary?.totalVsJune || 0;
  const overallAch = data?.summary?.overallAchievementPct || 0;
  const overallStatus = data?.summary?.overallStatus || 'NO_DATA';
  const cascadeStatus = data?.summary?.cascadeStatus || 'NONE';

  const role = currentUser.role;

  const tableHeaders = (
    <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
      <th className="px-3 py-2 text-left text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">Entity</th>
      <th className="px-3 py-2 text-right text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">Allocated</th>
      <th className="px-3 py-2 text-right text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">CBS Balance</th>
      <th className="px-3 py-2 text-right text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">June Baseline</th>
      <th className="px-3 py-2 text-right text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">Vs June</th>
      <th className="px-3 py-2 text-right text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">Gap</th>
      <th className="px-3 py-2 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">Ach%</th>
      <th className="px-3 py-2 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">Status</th>
    </tr>
  );

  return (
    <div className="space-y-5 max-w-[1400px]">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-7 h-7 text-blue-600" />
            Plan Cascade
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {role === 'REGIONAL_DIRECTOR' ? 'Allocate annual targets to Areas, then track cascading progress down the hierarchy.' :
             role === 'AREA_MANAGER' ? 'Receive your allocation from Regional, then cascade to your Clusters.' :
             role === 'CLUSTER_OFFICER' || role === 'AREA_CLUSTER' ? 'Receive your allocation from Area, then cascade to your Branches.' :
             'View the performance target set by your Cluster Officer.'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Period selector */}
          <select
            value={periodType}
            onChange={e => { setPeriodType(e.target.value as CascadePeriodType); if (e.target.value === 'CUSTOM') setShowCustom(true); else setShowCustom(false); }}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {PERIOD_OPTIONS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>

          {/* KPI selector */}
          {data?.kpis && data.kpis.length > 0 && (
            <select
              value={kpiId || ''}
              onChange={e => setKpiId(e.target.value ? parseInt(e.target.value) : null)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All KPIs</option>
              {data.kpis.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
          )}

          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-sm font-semibold transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {showCustom && (
        <div className="flex items-center gap-3 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl">
          <HelpCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="text-sm text-amber-800 dark:text-amber-300 font-medium">Custom range:</span>
          <input type="date" value={customStart} onChange={e => setCustomStart(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500" />
          <span className="text-slate-500">→</span>
          <input type="date" value={customEnd} onChange={e => setCustomEnd(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500" />
        </div>
      )}

      {/* Period info banner */}
      {data?.periodLabel && (
        <div className="flex items-center gap-2 px-4 py-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-2xl">
          <CalendarDays className="w-4 h-4 text-blue-600" />
          <span className="text-sm font-semibold text-blue-800 dark:text-blue-300">
            Viewing: <span className="font-extrabold">{data.periodLabel}</span>
            {data.startDate && data.endDate && ` (${data.startDate} → ${data.endDate})`}
          </span>
          {cascadeStatus && <CascadeStatusBadge status={cascadeStatus} />}
        </div>
      )}

      {/* Received allocation callout (Area/Cluster/Branch only) */}
      {(role === 'AREA_MANAGER' || role === 'CLUSTER_OFFICER' || role === 'AREA_CLUSTER') && data?.regionalAllocation && (
        <div className="flex items-center gap-4 p-5 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/40 dark:to-indigo-950/40 border border-blue-200 dark:border-blue-800 rounded-2xl">
          <div className="w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center shrink-0">
            <Target className="w-6 h-6 text-white" />
          </div>
          <div className="flex-1">
            <div className="text-sm font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wide">
              {role === 'AREA_MANAGER' ? 'Regional allocated' : 'Area allocated'}
            </div>
            <div className="text-3xl font-extrabold text-slate-900 dark:text-white">
              ETB {fmt(data.regionalAllocation?.totalAllocated || data.areaAllocation?.totalAllocated || 0)}
            </div>
            <div className="text-sm text-slate-500 dark:text-slate-400">
              for {data.regionalAllocation?.periodLabel || data.areaAllocation?.periodLabel}
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold text-slate-500 dark:text-slate-400">CBS Balance</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white">{fmt(data.summary.totalCbs)}</div>
            <div className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">+{fmt(data.summary.totalVsJune)} vs June</div>
          </div>
        </div>
      )}

      {role === 'BRANCH_MANAGER' && data?.clusterAllocation && (
        <div className="flex items-center gap-4 p-5 bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 flex items-center justify-center shrink-0">
            <Target className="w-6 h-6 text-white" />
          </div>
          <div className="flex-1">
            <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wide">Cluster allocated</div>
            <div className="text-3xl font-extrabold text-slate-900 dark:text-white">
              ETB {fmt(data.clusterAllocation.totalAllocated)}
            </div>
            <div className="text-sm text-slate-500 dark:text-slate-400">
              for {data.clusterAllocation.periodLabel} · {data.branch?.name}
            </div>
          </div>
        </div>
      )}

      {/* Branch Manager Progress (single branch view) */}
      {role === 'BRANCH_MANAGER' && data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <SummaryCard label="Allocated" value={fmt(data.summary.totalAllocated)} sub="Cluster target" icon={Target} color="bg-blue-600" />
            <SummaryCard label="CBS Balance" value={fmt(data.currentCbs || 0)} sub="Closing balance" icon={DollarSign} color="bg-slate-600" />
            <SummaryCard label="Vs June" value={`${(data.summary.totalVsJune || 0) >= 0 ? '+' : ''}${fmt(data.summary.totalVsJune)}`} sub="Growth this period" icon={data.summary.totalVsJune >= 0 ? TrendingUp : TrendingDown} color={(data.summary.totalVsJune || 0) >= 0 ? 'bg-emerald-600' : 'bg-rose-600'} />
            <SummaryCard label="Achievement" value={`${(data.achievementPct || 0).toFixed(0)}%`} sub={`Gap: ${fmt(Math.abs(data.gap || 0))}`} icon={BarChart3} color={(data.achievementPct || 0) >= 100 ? 'bg-emerald-600' : (data.achievementPct || 0) >= 80 ? 'bg-amber-600' : 'bg-rose-600'} />
          </div>

          {/* Progress bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
            <div className="flex justify-between mb-2">
              <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">Progress vs Target</span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">{Math.min((data.achievementPct || 0), 150).toFixed(0)}%</span>
            </div>
            <div className="w-full h-4 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${(data.achievementPct || 0) >= 100 ? 'bg-emerald-500' : (data.achievementPct || 0) >= 80 ? 'bg-amber-500' : 'bg-rose-500'}`}
                style={{ width: `${Math.min((data.achievementPct || 0), 100)}%` }}
              />
            </div>
            <div className="flex justify-between mt-2">
              <div className="text-xs text-slate-500">0%</div>
              <div className="text-xs text-slate-500">Target: {fmt(data.summary.totalAllocated)}</div>
              <div className="text-xs text-slate-500">Actual: {fmt(data.currentCbs || 0)}</div>
            </div>
          </div>

          {/* June comparison */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-3">June Baseline Comparison</h3>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <div className="text-[11px] text-slate-500 font-semibold uppercase mb-1">June 30 Balance</div>
                <div className="text-xl font-extrabold text-slate-700 dark:text-slate-200">{fmt(data.summary.totalJuneBaseline)}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 font-semibold uppercase mb-1">Current Balance</div>
                <div className="text-xl font-extrabold text-slate-700 dark:text-slate-200">{fmt(data.currentCbs || 0)}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 font-semibold uppercase mb-1">Growth</div>
                <div className={`text-xl font-extrabold ${(data.summary.totalVsJune || 0) >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {(data.summary.totalVsJune || 0) >= 0 ? '+' : ''}{fmt(data.summary.totalVsJune)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Regional / Area / Cluster Manager: Summary Cards */}
      {(role === 'REGIONAL_DIRECTOR' || role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'AREA_MANAGER' || role === 'CLUSTER_OFFICER' || role === 'AREA_CLUSTER') && data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <SummaryCard
              label={role === 'REGIONAL_DIRECTOR' ? 'Total to Areas' : role === 'AREA_MANAGER' ? 'Received from Regional' : 'Received from Area'}
              value={fmt(data.summary.totalAllocated)}
              sub={data.summary.periodLabel}
              icon={Target}
              color="bg-blue-600"
            />
            <SummaryCard
              label="Total CBS Balance"
              value={fmt(data.summary.totalCbs)}
              sub="Closing balance this period"
              icon={DollarSign}
              color="bg-slate-600"
            />
            <SummaryCard
              label="Vs June Baseline"
              value={`${data.summary.totalVsJune >= 0 ? '+' : ''}${fmt(data.summary.totalVsJune)}`}
              sub="Total growth since June"
              icon={data.summary.totalVsJune >= 0 ? TrendingUp : TrendingDown}
              color={data.summary.totalVsJune >= 0 ? 'bg-emerald-600' : 'bg-rose-600'}
            />
            <SummaryCard
              label="Achievement"
              value={`${overallAch.toFixed(0)}%`}
              sub={`Status: ${overallStatus.replace(/_/g, ' ')}`}
              icon={BarChart3}
              color={overallAch >= 100 ? 'bg-emerald-600' : overallAch >= 80 ? 'bg-amber-600' : 'bg-rose-600'}
            />
          </div>

          {/* Cascade status for Area/Cluster */}
          {(role === 'AREA_MANAGER' || role === 'CLUSTER_OFFICER' || role === 'AREA_CLUSTER') && (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              <SummaryCard label="Total Cascaded" value={fmt(data.summary.totalCascaded || 0)} sub="Down to next level" icon={ArrowDown} color="bg-indigo-600" />
              <SummaryCard label="June Baseline" value={fmt(data.summary.totalJuneBaseline)} sub="Starting balance" icon={Building2} color="bg-slate-500" />
              <SummaryCard label="Overall Status" value={overallStatus.replace(/_/g, ' ')} sub={`Achievement ${overallAch.toFixed(0)}%`} icon={overallStatus === 'EXCEEDED' ? CheckCircle2 : overallStatus === 'ON_TRACK' ? Target : AlertCircle} color="bg-violet-600" />
            </div>
          )}

          {/* Data Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                  {role === 'REGIONAL_DIRECTOR' || role === 'ADMIN' || role === 'SUPER_ADMIN' ? 'Area Performance' :
                   role === 'AREA_MANAGER' ? 'Cluster Performance' :
                   'Branch Performance'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {data.rows?.length || 0} entities · Click to expand
                </p>
              </div>
              <div className="flex items-center gap-2">
                {editing && (
                  <button
                    onClick={() => { setEditing(false); fetchData(); }}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                {editing ? (
                  <button
                    onClick={handleSave}
                    disabled={loading}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Save Allocations
                  </button>
                ) : (
                  <button
                    onClick={() => setEditing(true)}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
                  >
                    {role === 'REGIONAL_DIRECTOR' || role === 'ADMIN' || role === 'SUPER_ADMIN' ? <><Lock className="w-4 h-4" /> Set Area Targets</> :
                     role === 'AREA_MANAGER' ? <><Lock className="w-4 h-4" /> Cascade to Clusters</> :
                     <><Lock className="w-4 h-4" /> Cascade to Branches</>}
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>{tableHeaders}</thead>
                <tbody>
                  {data.rows?.map((row: any) => (
                    <ExpandableRow key={row.entityId} row={row} defaultExpanded={role === 'REGIONAL_DIRECTOR' || role === 'ADMIN' || role === 'SUPER_ADMIN'} />
                  ))}
                  {!data.rows?.length && (
                    <tr>
                      <td colSpan={8} className="px-3 py-12 text-center text-sm text-slate-400">
                        No data for this period. Try selecting a different period or upload CBS data.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Allocation Editor Panel (shown when editing) */}
          {editing && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-blue-50 dark:bg-blue-950/20">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-blue-800 dark:text-blue-300">
                      {role === 'REGIONAL_DIRECTOR' || role === 'ADMIN' || role === 'SUPER_ADMIN' ? 'Set Area Allocations' :
                       role === 'AREA_MANAGER' ? 'Cascade to Clusters' :
                       'Cascade to Branches'}
                    </h3>
                    <p className="text-xs text-blue-600 dark:text-blue-400 mt-0.5">
                      Enter ETB amounts for each {role === 'REGIONAL_DIRECTOR' ? 'Area' : role === 'AREA_MANAGER' ? 'Cluster' : 'Branch'}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-blue-600 dark:text-blue-400 font-semibold">Total</div>
                    <div className="text-lg font-extrabold text-blue-800 dark:text-blue-200">{fmt(totalAllocInput)}</div>
                  </div>
                </div>
              </div>
              <div className="p-5 space-y-1">
                {data.rows?.map((row: any) => (
                  <AllocationRow
                    key={row.entityId}
                    entityId={row.entityId}
                    entityName={row.entityName}
                    currentAlloc={pendingAllocs[row.entityId] || 0}
                    onChange={updateAlloc}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {loading && !data && (
        <div className="flex items-center justify-center py-20">
          <span className="w-8 h-8 border-2 border-slate-300 border-t-blue-600 rounded-full animate-spin" />
        </div>
      )}

      {!loading && !data && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Layers className="w-12 h-12 text-slate-300 dark:text-slate-600 mb-3" />
          <h3 className="text-lg font-bold text-slate-500 dark:text-slate-400">No Cascade Plan Set</h3>
          <p className="text-sm text-slate-400 dark:text-slate-500 max-w-sm mt-1">
            {role === 'REGIONAL_DIRECTOR' || role === 'ADMIN' || role === 'SUPER_ADMIN'
              ? 'Start by clicking "Set Area Targets" above to allocate targets to each Area.'
              : 'Your manager has not yet cascaded a plan for this period.'}
          </p>
        </div>
      )}
    </div>
  );
};

export default PlanCascadeView;
