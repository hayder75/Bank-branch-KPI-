import React, { useState } from 'react';
import {
  Sliders,
  Layers,
  Plus,
  CheckCircle2,
  Lock,
  RotateCcw,
  Info,
  Eye,
  EyeOff
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { KpiCategory, KpiUnit, KpiCalculationType } from '../types';
import { RoleInfoModal } from './RoleInfoModal';

export const AdminView: React.FC = () => {
  const {
    areas,
    clusters,
    branches,
    kpis,
    addKpi,
    toggleKpiStatus,
    periods,
    updatePeriodStatus,
    createPeriod,
    thresholds,
    updateThresholds,
    allUsers,
    currentUser,
    resetDemoData
  } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<'KPIS' | 'ORGANIZATION' | 'PERIODS' | 'THRESHOLDS' | 'ROLES_USERS'>('KPIS');
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);

  // Strict role check
  if (currentUser.role !== 'ADMIN' && currentUser.role !== 'SUPER_ADMIN') {
    return (
      <div className="max-w-md mx-auto my-12 p-7 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 text-center space-y-3 shadow-card">
        <div className="w-12 h-12 mx-auto rounded-lg bg-rose-50 dark:bg-rose-950 text-rose-600 dark:text-rose-400 flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <h3 className="text-base font-bold text-slate-900 dark:text-white">Admin System Access Restricted</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">Only authorized System Administrators can configure KPIs, system periods, and organization hierarchy.</p>
      </div>
    );
  }

  // KPI Creator modal/form
  const [isAddingKpi, setIsAddingKpi] = useState<boolean>(false);
  const [newKpiName, setNewKpiName] = useState<string>('');
  const [newKpiCode, setNewKpiCode] = useState<string>('');
  const [newKpiCategory, setNewKpiCategory] = useState<KpiCategory>('Deposit');
  const [newKpiUnit, setNewKpiUnit] = useState<KpiUnit>('ETB');
  const [newKpiCalcType, setNewKpiCalcType] = useState<KpiCalculationType>('SUM_DAILY');
  const [newKpiDesc, setNewKpiDesc] = useState<string>('');

  // Threshold form state
  const [thresholdDraft, setThresholdDraft] = useState(thresholds);

  // Period creator form
  const [isAddingPeriod, setIsAddingPeriod] = useState<boolean>(false);
  const [newPeriodWeek, setNewPeriodWeek] = useState<number>(36);
  const [newPeriodStart, setNewPeriodStart] = useState<string>('2026-09-01');
  const [newPeriodEnd, setNewPeriodEnd] = useState<string>('2026-09-06');

  const handleCreateKpi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKpiName.trim() || !newKpiCode.trim()) return;

    addKpi({
      code: newKpiCode.trim().toUpperCase(),
      name: newKpiName.trim(),
      category: newKpiCategory,
      unit: newKpiUnit,
      calculationType: newKpiCalcType,
      requiresDailyEntry: true,
      displayOrder: kpis.length + 1,
      isActive: true,
      description: newKpiDesc.trim() || 'Custom operational banking performance indicator.',
      isCurrency: newKpiUnit === 'ETB',
    });

    setNewKpiName('');
    setNewKpiCode('');
    setNewKpiDesc('');
    setIsAddingKpi(false);
  };

  const handleSaveThresholds = (e: React.FormEvent) => {
    e.preventDefault();
    updateThresholds(thresholdDraft);
  };

  const handleCreatePeriod = (e: React.FormEvent) => {
    e.preventDefault();
    createPeriod({
      year: 2026,
      weekNumber: newPeriodWeek,
      startDate: newPeriodStart,
      endDate: newPeriodEnd,
      commitmentDeadline: `${newPeriodStart}T10:00:00.000Z`,
      status: 'Draft',
      label: `Week ${newPeriodWeek} (${newPeriodStart} - ${newPeriodEnd}, 2026)`,
    });
    setIsAddingPeriod(false);
  };

  const subTabs: { id: typeof activeSubTab; label: string }[] = [
    { id: 'KPIS', label: `KPI Catalog (${kpis.length})` },
    { id: 'ORGANIZATION', label: 'Organization' },
    { id: 'PERIODS', label: 'Reporting Weeks' },
    { id: 'THRESHOLDS', label: 'Thresholds & Pace' },
    { id: 'ROLES_USERS', label: `Roles & Users (${allUsers.length})` },
  ];

  const inputCls = "w-full h-9 px-3 bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition";
  const labelCls = "text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1.5";
  const primaryBtnCls = "h-9 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer";

  return (
    <div className="space-y-5 w-full pb-12">

      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-1">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-blue-600 flex items-center justify-center shrink-0">
              <Sliders className="w-[18px] h-[18px] text-white" />
            </span>
            System Administration
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5">
            Configuration, hierarchy & governance for the whole region.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="admin-role-matrix-btn"
            type="button"
            onClick={() => setIsRoleModalOpen(true)}
            className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer shadow-card"
            title="Open Role-Based Access Control Matrix"
          >
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            <span>Role Matrix</span>
          </button>

          <button
            id="admin-reset-data-btn"
            type="button"
            onClick={resetDemoData}
            className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-slate-800 transition cursor-pointer shadow-card"
            title="Reset Sample Data to initial baseline"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Sample Data</span>
          </button>
        </div>
      </div>

      {/* Segmented sub-tab navigation */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-1.5 shadow-card flex flex-wrap gap-1">
        {subTabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveSubTab(tab.id)}
            className={`px-3.5 h-9 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeSubTab === tab.id
                ? 'bg-slate-900 dark:bg-blue-600 text-white shadow-card'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sub-Tab 1: Configurable KPIs */}
      {activeSubTab === 'KPIS' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Master KPI Catalog</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {kpis.filter(k => k.isActive).length} of {kpis.length} KPIs active across the entire system.
              </p>
            </div>
            <button
              onClick={() => setIsAddingKpi(!isAddingKpi)}
              className={`${primaryBtnCls} inline-flex items-center gap-1.5`}
            >
              <Plus className="w-4 h-4" />
              <span>{isAddingKpi ? 'Cancel' : 'Add New KPI'}</span>
            </button>
          </div>

          {/* Global behavior notice */}
          <div className="flex items-start gap-2.5 bg-blue-50/70 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800 rounded-lg p-3.5 text-xs text-blue-800 dark:text-blue-300">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Global control:</strong> toggling a KPI instantly reshapes the whole system — deactivated KPIs
              disappear from every dashboard, daily entry form, supervision view and report, for every role.
              Example: keep only Conventional Deposit and IFB active, and the region only tracks those two.
            </p>
          </div>

          {/* Add KPI Form */}
          {isAddingKpi && (
            <form onSubmit={handleCreateKpi} className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-900 dark:border-blue-600 shadow-card space-y-4">
              <h4 className="text-[13px] font-bold text-slate-900 dark:text-white">Create New Configurable KPI</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className={labelCls}>KPI Name</label>
                  <input type="text" value={newKpiName} onChange={(e) => setNewKpiName(e.target.value)} placeholder="e.g., POS & Merchant Volume" className={inputCls} required />
                </div>
                <div>
                  <label className={labelCls}>Unique Code</label>
                  <input type="text" value={newKpiCode} onChange={(e) => setNewKpiCode(e.target.value)} placeholder="e.g., POS_VOL" className={`${inputCls} uppercase`} required />
                </div>
                <div>
                  <label className={labelCls}>Category</label>
                  <select value={newKpiCategory} onChange={(e) => setNewKpiCategory(e.target.value as KpiCategory)} className={`${inputCls} cursor-pointer`}>
                    <option value="Deposit">Deposit</option>
                    <option value="Credit & Loans">Credit & Loans</option>
                    <option value="Customer & Growth">Customer & Growth</option>
                    <option value="Digital Banking">Digital Banking</option>
                    <option value="Operations">Operations</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Unit of Measure</label>
                  <select value={newKpiUnit} onChange={(e) => setNewKpiUnit(e.target.value as KpiUnit)} className={`${inputCls} cursor-pointer`}>
                    <option value="ETB">Ethiopian Birr (ETB)</option>
                    <option value="Count">Count / Volume</option>
                    <option value="Percentage">Percentage (%)</option>
                    <option value="Ratio">Ratio</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Calculation Type</label>
                  <select value={newKpiCalcType} onChange={(e) => setNewKpiCalcType(e.target.value as KpiCalculationType)} className={`${inputCls} cursor-pointer`}>
                    <option value="SUM_DAILY">Sum of Daily Entries (Flow)</option>
                    <option value="LATEST_SNAPSHOT">Latest Day Balance (Stock)</option>
                    <option value="AVERAGE">Average across Days</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Description</label>
                  <input type="text" value={newKpiDesc} onChange={(e) => setNewKpiDesc(e.target.value)} placeholder="Short description..." className={inputCls} />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setIsAddingKpi(false)} className="h-9 px-3 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className={primaryBtnCls}>Save KPI Definition</button>
              </div>
            </form>
          )}

          {/* KPI List Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {kpis.map((kpi) => (
              <div
                key={kpi.id}
                className={`rounded-xl p-5 border shadow-card space-y-3 transition ${
                  kpi.isActive
                    ? 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
                    : 'bg-slate-50/80 dark:bg-slate-900/60 border-dashed border-slate-300 dark:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700">
                    {kpi.code}
                  </span>

                  {/* Toggle switch */}
                  <button
                    role="switch"
                    aria-checked={kpi.isActive}
                    onClick={() => toggleKpiStatus(kpi.id)}
                    title={kpi.isActive ? 'Hide this KPI from the entire system' : 'Make this KPI visible across the entire system'}
                    className="group inline-flex items-center gap-2 cursor-pointer select-none"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 transition">
                      {kpi.isActive ? 'Active' : 'Inactive'}
                    </span>
                    <span
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 shrink-0 ${
                        kpi.isActive
                          ? 'bg-emerald-500 group-hover:bg-emerald-600'
                          : 'bg-slate-300 dark:bg-slate-600 group-hover:bg-slate-400 dark:group-hover:bg-slate-500'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${
                          kpi.isActive ? 'translate-x-[22px]' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                  </button>
                </div>

                <div>
                  <h4 className={`text-sm font-bold ${kpi.isActive ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
                    {kpi.name}
                  </h4>
                  <p className={`text-xs mt-1 leading-relaxed ${kpi.isActive ? 'text-slate-500 dark:text-slate-400' : 'text-slate-400 dark:text-slate-500'}`}>
                    {kpi.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-between text-[11px]">
                  <span className={`inline-flex items-center gap-1.5 font-semibold ${kpi.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`}>
                    {kpi.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    {kpi.isActive ? 'Shown on every dashboard' : 'Hidden system-wide'}
                  </span>
                  <span className="text-slate-400 dark:text-slate-500 tabular-nums">{kpi.unit}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Organization */}
      {activeSubTab === 'ORGANIZATION' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-card space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Hierarchy Overview</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">3 areas · 10 clusters · 100 branches</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {areas.map(a => {
              const areaBranchCount = branches.filter(b => b.areaId === a.id).length;
              const areaClusters = clusters.filter(c => c.areaId === a.id);
              return (
                <div key={a.id} className="p-4 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/50 space-y-2">
                  <div className="flex justify-between items-center">
                    <strong className="text-xs text-slate-900 dark:text-white font-extrabold">{a.code}</strong>
                    <span className="text-[11px] font-semibold text-slate-400">{areaBranchCount} Branches</span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">{a.name}</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Manager: {a.managerName}</p>
                  <div className="text-[11px] text-slate-400 pt-2 border-t border-dashed border-slate-200 dark:border-slate-700">
                    {areaClusters.length} clusters: {areaClusters.map(c => c.code).join(', ')}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Reporting Periods */}
      {activeSubTab === 'PERIODS' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Reporting Period Lifecycle</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Manage commitment lockout deadlines and reporting weeks.</p>
            </div>
            <button
              onClick={() => setIsAddingPeriod(!isAddingPeriod)}
              className={primaryBtnCls}
            >
              + Create Future Period
            </button>
          </div>

          {isAddingPeriod && (
            <form onSubmit={handleCreatePeriod} className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-900 dark:border-blue-600 shadow-card grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className={labelCls}>Week Number</label>
                <input type="number" value={newPeriodWeek} onChange={(e) => setNewPeriodWeek(parseInt(e.target.value, 10) || 1)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>Start Date</label>
                <input type="date" value={newPeriodStart} onChange={(e) => setNewPeriodStart(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>End Date</label>
                <input type="date" value={newPeriodEnd} onChange={(e) => setNewPeriodEnd(e.target.value)} className={inputCls} required />
              </div>
              <button type="submit" className={primaryBtnCls}>Create Period</button>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {periods.map(p => (
              <div key={p.id} className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-card space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">Week {p.weekNumber}</span>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    p.status === 'Open'
                      ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200/80 dark:border-slate-700'
                  }`}>
                    {p.status}
                  </span>
                </div>
                <div className="text-xs text-slate-400">
                  {p.startDate} to {p.endDate}
                </div>
                <div className="pt-3 border-t border-dashed border-slate-200 dark:border-slate-700">
                  {p.status === 'Open' ? (
                    <button
                      onClick={() => updatePeriodStatus(p.id, 'Locked')}
                      className="w-full h-8 text-xs font-bold rounded-md bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition cursor-pointer"
                    >
                      Lock Commitments
                    </button>
                  ) : (
                    <button
                      onClick={() => updatePeriodStatus(p.id, 'Open')}
                      className="w-full h-8 text-xs font-bold rounded-md bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition cursor-pointer"
                    >
                      Open Submissions
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-Tab 4: Thresholds */}
      {activeSubTab === 'THRESHOLDS' && (
        <form onSubmit={handleSaveThresholds} className="bg-white dark:bg-slate-900 rounded-xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-card space-y-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Status Engine & Day-Weighted Pace Benchmarks
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              These threshold rules determine whether a branch is classified as Exceeded, On Track, At Risk, or Behind Target.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-4 bg-blue-50/70 dark:bg-blue-900/10 rounded-lg border border-blue-100 dark:border-blue-800">
              <label className="font-bold text-blue-900 dark:text-blue-200 block mb-1.5">Exceeded Threshold (% achieved)</label>
              <input
                type="number"
                value={thresholdDraft.exceededMinPct}
                onChange={(e) => setThresholdDraft({ ...thresholdDraft, exceededMinPct: parseFloat(e.target.value) || 100 })}
                className="w-full h-9 px-3 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-lg font-bold text-slate-900 dark:text-white focus:outline-none transition"
              />
              <span className="text-[10px] text-blue-500 dark:text-blue-400 mt-1.5 block">Default: ≥100% or pace ≥ +15%</span>
            </div>

            <div className="p-4 bg-emerald-50/70 dark:bg-emerald-900/10 rounded-lg border border-emerald-100 dark:border-emerald-800">
              <label className="font-bold text-emerald-900 dark:text-emerald-200 block mb-1.5">On Track Min Variance (% vs pace)</label>
              <input
                type="number"
                value={thresholdDraft.onTrackMinVariance}
                onChange={(e) => setThresholdDraft({ ...thresholdDraft, onTrackMinVariance: parseFloat(e.target.value) || -5 })}
                className="w-full h-9 px-3 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-lg font-bold text-slate-900 dark:text-white focus:outline-none transition"
              />
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1.5 block">Default: ≥ -5% from expected</span>
            </div>

            <div className="p-4 bg-amber-50/70 dark:bg-amber-900/10 rounded-lg border border-amber-100 dark:border-amber-800">
              <label className="font-bold text-amber-900 dark:text-amber-200 block mb-1.5">At Risk Min Variance (% vs pace)</label>
              <input
                type="number"
                value={thresholdDraft.atRiskMinVariance}
                onChange={(e) => setThresholdDraft({ ...thresholdDraft, atRiskMinVariance: parseFloat(e.target.value) || -15 })}
                className="w-full h-9 px-3 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-lg font-bold text-slate-900 dark:text-white focus:outline-none transition"
              />
              <span className="text-[10px] text-amber-600 dark:text-amber-400 mt-1.5 block">&lt; -15% triggers Behind Target</span>
            </div>
          </div>

          {/* Pace benchmarks */}
          <div className="space-y-2.5 pt-4 border-t border-dashed border-slate-200 dark:border-slate-700">
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Daily Cumulative Pace Benchmarks (% of Target)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => {
                const key = `expectedPace${day}` as keyof typeof thresholdDraft;
                return (
                  <div key={day} className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-100 dark:border-slate-700 text-center">
                    <span className="font-bold block text-slate-500 dark:text-slate-400">{day}</span>
                    <input
                      type="number"
                      value={thresholdDraft[key]}
                      onChange={(e) => setThresholdDraft({ ...thresholdDraft, [key]: parseFloat(e.target.value) || 0 })}
                      className="w-full mt-1.5 text-center font-bold bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-md py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none transition"
                    />
                    <span className="text-[10px] text-slate-400">%</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button type="submit" className={`${primaryBtnCls} !h-10 px-5`}>Update Performance Rules</button>
          </div>
        </form>
      )}

      {/* Sub-Tab 5: RBAC & Users */}
      {activeSubTab === 'ROLES_USERS' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">User Accounts & Role-Based Access Control</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Personas, security scopes, and branch/area assignments across all organization roles.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsRoleModalOpen(true)}
                className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-slate-400" />
                <span>View Full Permissions Matrix</span>
              </button>
              <span className="h-9 px-3 inline-flex items-center rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300">
                {allUsers.length} Active Users
              </span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-800/60 text-[10px] uppercase tracking-wider font-bold text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  <th className="p-3">User</th>
                  <th className="p-3">Assigned Role</th>
                  <th className="p-3">Scope / Territory</th>
                  <th className="p-3">Key Capabilities</th>
                  <th className="p-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {allUsers.map((user) => {
                  const roleLabel = user.role.replace('_', ' ');
                  return (
                    <tr key={user.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="p-3">
                        <div className="font-bold text-slate-900 dark:text-slate-100">{user.fullName}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{user.email}</div>
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                          user.role === 'ADMIN' || user.role === 'SUPER_ADMIN' ? 'bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800' :
                          user.role === 'REGIONAL_DIRECTOR' ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800' :
                          user.role === 'AREA_MANAGER' ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' :
                          user.role === 'AREA_CLUSTER' || user.role === 'CLUSTER_OFFICER' ? 'bg-cyan-50 dark:bg-cyan-900/20 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800' :
                          user.role === 'BRANCH_MANAGER' ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800' :
                          'bg-teal-50 dark:bg-teal-900/20 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800'
                        }`}>
                          {roleLabel}
                        </span>
                      </td>
                      <td className="p-3 text-slate-600 dark:text-slate-300">
                        {user.assignedBranchId ? (
                          <span>Branch #{user.assignedBranchId} ({branches.find(b => b.id === user.assignedBranchId)?.name || 'Branch'})</span>
                        ) : user.assignedClusterId ? (
                          <span>Cluster #{user.assignedClusterId} (Area {user.assignedAreaId})</span>
                        ) : user.assignedAreaId ? (
                          <span>Area #{user.assignedAreaId} ({areas.find(a => a.id === user.assignedAreaId)?.name || 'Area'})</span>
                        ) : (
                          <span>Southern Region (100 Branches)</span>
                        )}
                      </td>
                      <td className="p-3 text-slate-500 dark:text-slate-400 text-[11px]">
                        {user.role === 'ADMIN' || user.role === 'SUPER_ADMIN' ? 'Full System Config, KPIs, Lockouts, RBAC' :
                         user.role === 'REGIONAL_DIRECTOR' ? 'Executive 100-Branch Cockpit, Reports, Audit' :
                         user.role === 'AREA_MANAGER' ? 'Supervise ~30-40 Branches, Review Gaps & Notes' :
                         user.role === 'AREA_CLUSTER' || user.role === 'CLUSTER_OFFICER' ? 'Cluster Oversight (~10-15 Branches), Coaching' :
                         user.role === 'BRANCH_MANAGER' ? 'Submit Commitments, Request Revisions, Daily Entry' :
                         'Daily Actual Entry (Maker), Operational Logging'}
                      </td>
                      <td className="p-3 text-right">
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Active
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <RoleInfoModal
        isOpen={isRoleModalOpen}
        onClose={() => setIsRoleModalOpen(false)}
      />
    </div>
  );
};
