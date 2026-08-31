import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  UploadCloud, FileDown, CheckCircle2, XCircle, AlertTriangle,
  FileSpreadsheet, Loader2, Info
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ORG_BRANCHES } from '../data/orgData';
import { CbsRowError } from '../types';

interface ParsedRow {
  rowIndex: number;
  date: string;
  codeRaw: string;
  nameRaw: string;
  branchId: number;
  values: Record<number, number>; // kpiId -> amount
}

interface UnmatchedRow {
  rowIndex: number;
  date: string;
  nameRaw: string;
  codeRaw: string;
  values: Record<number, number>; // kpiId -> amount from the file
}

type RowStatus = 'new' | 'same' | 'different';
interface BranchStatus {
  date: string;
  status: RowStatus;
}
interface Comparison {
  perBranch: Map<number, BranchStatus>;
  datesCovered: string[];
  newCount: number;
  sameCount: number;
  diffCount: number;
  hasExisting: boolean;
  hasDiff: boolean;
}

interface ColumnMapping {
  headerIdx: number;
  date: number | null;
  code: number | null;
  name: number | null;
  kpis: Record<number, number>; // kpiId -> colIdx
}

interface ManualRow {
  date: string;
  values: Record<number, number | ''>;
}

function norm(s: string): string {
  return String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}
function stripPunct(s: string): string {
  return norm(s).replace(/[^a-z0-9]/g, '');
}
function coreName(s: string): string {
  return norm(s).replace(/\s*branch\b|\s*br\b/g, '').replace(/\s+/g, ' ').trim();
}
function isIfbKpi(k: { code: string; name: string }): boolean {
  return /ifb|interest\s*free|islamic/i.test(`${k.name} ${k.code}`);
}
function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Score how well a header cell describes a DATE column (0 = no match). */
function dateScore(header: string): number {
  const h = norm(header);
  if (!h) return 0;
  if (/^date$/.test(h)) return 100;
  if (/date/.test(h)) return 80;
  if (/asof|as of|report|period|day/.test(h)) return 45;
  return 0;
}

/** Score how well a header cell describes a BRANCH NAME column. */
function branchScore(header: string): number {
  const h = norm(header);
  if (!h) return 0;
  if (/branch\s*name/.test(h)) return 100;
  if (/^branch(es)?$/.test(h)) return 90;
  if (/branch/.test(h)) return 70;
  if (/\bname\b/.test(h)) return 40;
  return 0;
}

/** Score how well a header cell describes a BRANCH CODE column. */
function codeScore(header: string): number {
  const h = norm(header);
  if (!h) return 0;
  if (/^branch\s*code$/.test(h) || /^code$/.test(h)) return 100;
  if (/code/.test(h)) return 70;
  return 0;
}

/** Score how well a header cell maps to a specific KPI (0 = no match). */
function kpiScore(header: string, kpi: { id: number; code: string; name: string }): number {
  const h = stripPunct(header);
  if (!h) return 0;
  const kn = stripPunct(kpi.name);
  const kc = stripPunct(kpi.code);
  if (h === kn || h === kc) return 100;

  const hasDeposit = h.includes('deposit');
  const ifb = isIfbKpi(kpi);
  if (!ifb && /(conv|conventional)/.test(h) && hasDeposit && !h.includes('ifb')) return 85;
  if (!ifb && h.startsWith('convent') && hasDeposit && !h.includes('ifb')) return 80;
  if (ifb && h.includes('ifb') && hasDeposit) return 90;
  if (ifb && /interestfree|interest\s*free/.test(h) && hasDeposit) return 85;
  return 0;
}

/** Locate the header row + best column assignments using multiple heuristics. */
function detectMapping(
  grid: any[][],
  activeKpis: { id: number; code: string; name: string }[]
): { headers: string[]; mapping: ColumnMapping } | null {
  let bestIdx = -1;
  let bestScore = -1;
  for (let i = 0; i < grid.length; i++) {
    const cells = grid[i] || [];
    const hdrs = cells.map((c: any) => String(c ?? '').trim());
    const branchHits = hdrs.filter((h: string) => branchScore(h) > 0).length;
    const dateHits = hdrs.filter((h: string) => dateScore(h) > 0).length;
    const kpiHits = hdrs.filter((h: string) => activeKpis.some((k) => kpiScore(h, k) > 0)).length;
    let s = 0;
    if (branchHits > 0) s += 5;
    if (dateHits > 0) s += 3;
    s += kpiHits * 4;
    if (s > bestScore) {
      bestScore = s;
      bestIdx = i;
    }
  }
  if (bestIdx < 0 || bestScore < 8) return null;

  const headers = (grid[bestIdx] || []).map((c: any) => String(c ?? '').trim());

  const pickBest = (scoreFn: (h: string) => number, min = 1): number => {
    let idx = -1;
    let best = min - 1;
    headers.forEach((h, i) => {
      const sc = scoreFn(h);
      if (sc > best) {
        best = sc;
        idx = i;
      }
    });
    return idx;
  };

  const dateCol = pickBest(dateScore, 50);
  const nameCol = pickBest(branchScore, 40);
  const codeCol = pickBest(codeScore, 70);

  const kpis: Record<number, number> = {};
  activeKpis.forEach((k) => {
    let idx = -1;
    let best = 0;
    headers.forEach((h, i) => {
      const sc = kpiScore(h, k);
      if (sc > best) {
        best = sc;
        idx = i;
      }
    });
    if (idx >= 0) kpis[k.id] = idx;
  });

  return {
    headers,
    mapping: { headerIdx: bestIdx, date: dateCol, code: codeCol, name: nameCol, kpis },
  };
}

function excelDateToISO(v: any): string | null {
  if (v == null || v === '') return null;
  if (typeof v === 'string') {
    const m = v.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    const dmy = v.trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    if (dmy) {
      const a = parseInt(dmy[1], 10), b = parseInt(dmy[2], 10);
      const day = a > 12 ? a : b > 12 ? b : b;
      const mon = a > 12 ? b : a > 12 ? a : a;
      return `${dmy[3]}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return null;
  }
  if (typeof v === 'number') {
    const parsed = XLSX.SSF.parse_date_code(v);
    if (!parsed) return null;
    return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
  }
  return null;
}

function buildBranchMaps(branches: { id: number; code: string; name: string }[]) {
  const byExact = new Map<string, (typeof branches)[number]>();
  const byCore = new Map<string, (typeof branches)[number]>();
  const byCode = new Map<string, (typeof branches)[number]>();
  for (const b of branches) {
    const n = norm(b.name);
    if (n) byExact.set(n, b);
    const c = coreName(b.name);
    if (c) byCore.set(c, b);
    const code = String(b.code || '').trim();
    if (code && code !== '0') byCode.set(code, b);
  }
  return { byExact, byCore, byCode };
}

function lookupBranch(
  nameRaw: string,
  codeRaw: string,
  maps: ReturnType<typeof buildBranchMaps>
): { id: number; name: string } | null {
  const n = norm(nameRaw);
  if (!n) return null;
  const exact = maps.byExact.get(n);
  if (exact) return exact;
  const core = coreName(nameRaw);
  if (core) {
    const c = maps.byCore.get(core);
    if (c) return c;
  }
  const code = String(codeRaw || '').trim().replace(/\.0$/, '');
  if (code && code !== '0') {
    const byCode = maps.byCode.get(code);
    if (byCode) return byCode;
  }
  return null;
}

export const UploadCbsView: React.FC = () => {
  const { currentUser, kpis, branches, uploadCbsBatch, cbsUploads, getCbsActuals, showToast } = useApp();

  const isSystemAdmin = currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';
  const [grid, setGrid] = useState<any[][] | null>(null);
  const [detected, setDetected] = useState<{ headers: string[]; mapping: ColumnMapping } | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [parseErrors, setParseErrors] = useState<CbsRowError[]>([]);
  const [parsedRows, setParsedRows] = useState<ParsedRow[] | null>(null);
  const [unmatchedRows, setUnmatchedRows] = useState<UnmatchedRow[]>([]);
  const [unmatchedMap, setUnmatchedMap] = useState<Record<number, number>>({}); // rowIndex -> system branchId
  const [fileName, setFileName] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [lastResult, setLastResult] = useState<{ fileName: string; accepted: number; rejected: number; errors: CbsRowError[] } | null>(null);
  const [dateOverride, setDateOverride] = useState<string>('');
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [manualRows, setManualRows] = useState<Record<number, ManualRow>>({});
  const [showOnlyMissing, setShowOnlyMissing] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeKpis = useMemo(() => kpis.filter((k) => k.isActive), [kpis]);
  const branchMaps = useMemo(() => buildBranchMaps(branches), [branches]);

  // refs so the data-fetch effect only depends on parsedRows
  const branchesRef = useRef(branches); branchesRef.current = branches;
  const kpisRef = useRef(activeKpis); kpisRef.current = activeKpis;

  if (!isSystemAdmin) {
    return (
      <div className="max-w-xl mx-auto my-12 bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl text-center">
        <XCircle className="w-10 h-10 mx-auto text-rose-500" />
        <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">Admin Only</h3>
        <p className="text-xs text-slate-500 mt-1">CBS daily uploads are restricted to System Administrators.</p>
      </div>
    );
  }

  // ---------- Template downloads ----------
  const downloadCsvTemplate = () => {
    const header = ['Date', 'Branch Code', 'Branch Name', ...activeKpis.map((k) => k.name)];
    const example = ['2026-08-25', ORG_BRANCHES.find((b) => b.code)?.code || '', ORG_BRANCHES.find((b) => b.code)?.name || '', ...activeKpis.map(() => '1500000')];
    const csv = '﻿' + [header, example].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerDownload(blob, 'CBS_Daily_Upload_Template.csv');
  };

  const downloadXlsxTemplate = () => {
    const wb = XLSX.utils.book_new();
    const header = ['Date', 'Branch Code', 'Branch Name', ...activeKpis.map((k) => k.name)];
    const sample = ORG_BRANCHES.slice(0, 5).map((b) => [
      '2026-08-25', b.code || '', b.name,
      ...activeKpis.map((_, i) => 1000000 + i * 250000),
    ]);
    const ws = XLSX.utils.aoa_to_sheet([header, ...sample]);
    ws['!cols'] = [{ wch: 12 }, { wch: 14 }, { wch: 32 }, ...activeKpis.map(() => ({ wch: 20 }))];
    XLSX.utils.book_append_sheet(wb, ws, 'Daily Upload');

    const refData = [['Branch Code', 'Branch Name', 'Area', 'Cluster'], ...ORG_BRANCHES.map((b) => {
      return [b.code || '(no code)', b.name, `Area ${b.areaId}`, `Cluster ${b.clusterId}`];
    })];
    const wsRef = XLSX.utils.aoa_to_sheet(refData);
    wsRef['!cols'] = [{ wch: 14 }, { wch: 36 }, { wch: 16 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, wsRef, 'Valid Branches');

    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    triggerDownload(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'CBS_Daily_Upload_Template.xlsx');
  };

  const triggerDownload = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Template downloaded: ${name}`, 'info');
  };

  // ---------- Parse the data using the current mapping ----------
  const reparse = useCallback(() => {
    if (!grid || !mapping) return;
    const headers = grid[mapping.headerIdx].map((c: any) => String(c ?? '').trim());
    const rows: ParsedRow[] = [];
    const errors: CbsRowError[] = [];
    const unmatched: UnmatchedRow[] = [];
    const seen = new Set<string>();
    const seenUnmatched = new Set<string>();
    let dupes = 0;

    for (let i = mapping.headerIdx + 1; i < grid.length; i++) {
      const row = grid[i];
      if (!row || row.every((c: any) => c === '' || c == null)) continue;

      const nameRaw = mapping.name != null ? String(row[mapping.name] ?? '').trim() : '';
      if (/^total$/i.test(nameRaw)) continue; // skip summary rows

      const dateStr = mapping.date != null ? excelDateToISO(row[mapping.date]) : (dateOverride || null);
      const codeRaw = mapping.code != null ? String(row[mapping.code] ?? '').trim().replace(/\.0$/, '') : '';
      const identifier = `${nameRaw || '?'}${codeRaw ? ` (${codeRaw})` : ''}`;

      if (!dateStr) {
        errors.push({ rowIndex: i + 1, identifier, reason: 'Missing or unreadable date' });
        continue;
      }

      const branch = lookupBranch(nameRaw, codeRaw, branchMaps);
      if (!branch) {
        const ukey = `${dateStr}|${nameRaw}`;
        if (seenUnmatched.has(ukey)) continue; // skip duplicate unmatched branch rows (e.g. repeated file blocks)
        seenUnmatched.add(ukey);
        const values: Record<number, number> = {};
        for (const [kpiIdStr, colIdx] of Object.entries(mapping.kpis)) {
          const raw = row[colIdx];
          const num = typeof raw === 'number' ? raw : parseFloat(String(raw ?? '').replace(/[,\sETBetb]/g, ''));
          if (Number.isFinite(num)) values[Number(kpiIdStr)] = num;
        }
        if (Object.keys(values).length > 0) {
          unmatched.push({ rowIndex: i + 1, date: dateStr!, nameRaw, codeRaw, values });
        }
        errors.push({ rowIndex: i + 1, identifier, reason: 'Branch not found in master list — map it below' });
        continue;
      }

      const values: Record<number, number> = {};
      let hasAny = false;
      for (const [kpiIdStr, colIdx] of Object.entries(mapping.kpis)) {
        const raw = row[colIdx];
        const num = typeof raw === 'number' ? raw : parseFloat(String(raw ?? '').replace(/[,\sETBetb]/g, ''));
        if (Number.isFinite(num)) {
          values[Number(kpiIdStr)] = num;
          hasAny = true;
        }
      }
      if (!hasAny) {
        errors.push({ rowIndex: i + 1, identifier, reason: 'No numeric KPI values found in row' });
        continue;
      }

      const key = `${dateStr}|${branch.id}`;
      if (seen.has(key)) { dupes++; continue; }
      seen.add(key);

      rows.push({ rowIndex: i + 1, date: dateStr, codeRaw, nameRaw, branchId: branch.id, values });
    }

    if (dupes > 0) showToast(`${dupes} duplicate branch row(s) ignored (kept first occurrence).`, 'info');
    setParsedRows(rows);
    setParseErrors(errors);
    setUnmatchedRows(unmatched);
    setUnmatchedMap({});
  }, [grid, mapping, branchMaps, dateOverride, showToast]);

  // ---------- Handle file: read + auto-detect header & columns ----------
  const handleFile = async (file: File) => {
    setBusy(true);
    setParsedRows(null);
    setParseErrors([]);
    setComparison(null);
    setManualRows({});
    setUnmatchedRows([]);
    setUnmatchedMap({});
    setShowModal(false);
    setLastResult(null);
    setFileName(file.name);
    setDateOverride('');
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { cellDates: false });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const g: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '' });
      setGrid(g);

      const det = detectMapping(g, activeKpis);
      if (!det) {
        showToast('Could not find a header row with Branch / Date / KPI columns. Use the template format.', 'warning');
        setDetected(null);
        setMapping(null);
        setBusy(false);
        return;
      }
      setDetected(det);
      setMapping(det.mapping);
      // reparse runs via effect when mapping is set
    } catch (err) {
      console.error(err);
      showToast('Failed to read that file. Use the CSV/XLSX template format.', 'warning');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (grid && mapping) reparse();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapping, grid, dateOverride]);

  // ---------- Compare parsed data against existing CBS actuals ----------
  useEffect(() => {
    if (!parsedRows || parsedRows.length === 0) {
      setComparison(null);
      return;
    }
    const dates = Array.from(new Set(parsedRows.map((r) => r.date))).sort();
    const from = dates[0];
    const to = dates[dates.length - 1];
    const brs = branchesRef.current;
    const kp = kpisRef.current;
    let cancelled = false;

    getCbsActuals(from, to)
      .then((existing) => {
        if (cancelled) return;
        const existMap = new Map<string, number>();
        existing.forEach((e) => existMap.set(`${e.date}|${e.branchId}|${e.kpiId}`, Number(e.amount)));

        const perBranch = new Map<number, BranchStatus>();
        let newCount = 0, sameCount = 0, diffCount = 0, hasExisting = false, hasDiff = false;
        const parsedBranchIds = new Set<number>();

        parsedRows.forEach((r) => {
          parsedBranchIds.add(r.branchId);
          let anyNew = false, anySame = false, anyDiff = false;
          kp.forEach((k) => {
            const v = r.values[k.id];
            if (v === undefined) return;
            const ex = existMap.get(`${r.date}|${r.branchId}|${k.id}`);
            if (ex === undefined) anyNew = true;
            else if (Math.abs(ex - v) < 0.01) anySame = true;
            else anyDiff = true;
          });
          let status: RowStatus;
          if (anyDiff) status = 'different';
          else if (anyNew) status = 'new';
          else status = 'same';
          if (status === 'new') newCount++;
          else if (status === 'same') sameCount++;
          else diffCount++;
          if (anyNew || anySame) hasExisting = true;
          if (anyDiff) hasDiff = true;
          perBranch.set(r.branchId, { date: r.date, status });
        });

        const primaryDate = dates[0];
        setManualRows((prev) => {
          const next = { ...prev };
          brs.filter((b) => b.isActive && !parsedBranchIds.has(b.id)).forEach((b) => {
            if (!next[b.id]) next[b.id] = { date: primaryDate, values: {} };
          });
          return next;
        });

        setComparison({ perBranch, datesCovered: dates, newCount, sameCount, diffCount, hasExisting, hasDiff });
      })
      .catch(() => showToast('Could not load existing figures for comparison.', 'warning'));

    return () => { cancelled = true; };
  }, [parsedRows, getCbsActuals]);

  const setRoleCol = (role: 'date' | 'code' | 'name', colIdx: number | null) =>
    setMapping((m) => (m ? { ...m, [role]: colIdx } : m));
  const setKpiCol = (kpiId: number, colIdx: number | null) =>
    setMapping((m) => {
      if (!m) return m;
      const kpisMap = { ...m.kpis };
      if (colIdx == null) delete kpisMap[kpiId];
      else kpisMap[kpiId] = colIdx;
      return { ...m, kpis: kpisMap };
    });

  const updateManual = (branchId: number, patch: Partial<ManualRow>) =>
    setManualRows((prev) => {
      const cur = prev[branchId] || { date: comparison?.datesCovered[0] || todayISO(), values: {} };
      return { ...prev, [branchId]: { ...cur, ...patch } };
    });
  const updateManualKpi = (branchId: number, kpiId: number, val: number | '') =>
    setManualRows((prev) => {
      const cur = prev[branchId] || { date: comparison?.datesCovered[0] || todayISO(), values: {} };
      return { ...prev, [branchId]: { ...cur, values: { ...cur.values, [kpiId]: val } } };
    });

  const setUnmatchedBranch = (rowIndex: number, branchId: number | '') =>
    setUnmatchedMap((prev) => {
      const next = { ...prev };
      if (branchId === '' || branchId == null) delete next[rowIndex];
      else next[rowIndex] = branchId;
      return next;
    });
  const updateUnmatchedKpi = (rowIndex: number, kpiId: number, val: number | '') =>
    setUnmatchedRows((prev) =>
      prev.map((u) => (u.rowIndex === rowIndex ? { ...u, values: { ...u.values, [kpiId]: val } } : u))
    );

  const buildApiRows = (rows: ParsedRow[]) => {
    return rows.map((r) => ({
      rowIndex: r.rowIndex,
      date: r.date,
      code: r.codeRaw,
      name: r.nameRaw,
      values: Object.fromEntries(
        Object.entries(r.values).map(([kid, amount]) => {
          const kpi = activeKpis.find((k) => k.id === Number(kid));
          return [kpi ? kpi.code : String(kid), amount];
        })
      ),
    }));
  };

  const doImport = async (mode: 'replace' | 'newonly' | 'diffonly') => {
    if (!parsedRows) return;
    setCommitting(true);
    try {
      const filtered = parsedRows.filter((r) => {
        const st = comparison?.perBranch.get(r.branchId)?.status;
        if (mode === 'newonly') return st === 'new';
        if (mode === 'diffonly') return st !== 'same';
        return true;
      });

      const manualApi = Object.entries(manualRows as Record<string, ManualRow>).map(([bidStr, m]) => {
        const bid = Number(bidStr);
        const vals: Record<number, number> = {};
        let has = false;
        activeKpis.forEach((k) => {
          const v = m.values[k.id];
          if (v !== '' && v != null && Number.isFinite(Number(v))) { vals[k.id] = Number(v); has = true; }
        });
        if (!has || !m.date) return null;
        const br = branches.find((b) => b.id === bid);
        if (!br) return null;
        return {
          rowIndex: 0,
          date: m.date,
          code: br.code || '',
          name: br.name,
          values: Object.fromEntries(
            Object.entries(vals).map(([kid, amount]) => {
              const kpi = activeKpis.find((k) => k.id === Number(kid));
              return [kpi ? kpi.code : String(kid), amount];
            })
          ),
        };
      }).filter(Boolean) as any[];

      const unmatchedApi = unmatchedRows
        .filter((u) => unmatchedMap[u.rowIndex])
        .map((u) => {
          const bid = unmatchedMap[u.rowIndex];
          const br = branches.find((b) => b.id === bid);
          if (!br) return null;
          return {
            rowIndex: u.rowIndex,
            date: u.date,
            code: br.code || '',
            name: br.name,
            values: Object.fromEntries(
              Object.entries(u.values).map(([kid, amount]) => {
                const kpi = activeKpis.find((k) => k.id === Number(kid));
                return [kpi ? kpi.code : String(kid), amount];
              })
            ),
          };
        })
        .filter(Boolean) as any[];

      const all = [...buildApiRows(filtered), ...manualApi, ...unmatchedApi];
      if (all.length === 0) {
        showToast('Nothing to import after applying the selected option.', 'warning');
        setCommitting(false);
        return;
      }

      const result = await uploadCbsBatch({ fileName, rows: all });
      const totalRejected = parseErrors.length + result.rejected.length;
      setLastResult({
        fileName,
        accepted: result.acceptedCount,
        rejected: totalRejected,
        errors: [...parseErrors, ...result.rejected],
      });
      resetSelection();
      showToast(`Imported ${result.acceptedCount} daily figures from CBS file.`, 'success');
    } catch (e: any) {
      showToast(e?.message || 'Import failed', 'warning');
    } finally {
      setCommitting(false);
      setShowModal(false);
    }
  };

  const onConfirmClick = () => {
    if (!parsedRows || parsedRows.length === 0) return;
    if (comparison?.hasDiff) setShowModal(true);
    else doImport('replace');
  };

  const resetSelection = () => {
    setParsedRows(null); setParseErrors([]); setDetected(null); setMapping(null); setGrid(null);
    setFileName(''); setComparison(null); setManualRows({}); setUnmatchedRows([]); setUnmatchedMap({});
    setShowModal(false); setDateOverride('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const colOptions = detected
    ? detected.headers.map((h, i) => ({ i, label: h ? `col ${i + 1}: "${h}"` : `col ${i + 1}: (empty)` }))
    : [];

  const colSelect = (
    value: number | null | undefined,
    onChange: (v: number | null) => void
  ) => (
    <select
      value={value == null ? '' : String(value)}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      className="text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-slate-700 dark:text-slate-200"
    >
      <option value="">— none —</option>
      {colOptions.map((o) => (
        <option key={o.i} value={o.i}>{o.label}</option>
      ))}
    </select>
  );

  // coverage table rows: parsed branches + missing branches
  const missingBranches = useMemo(
    () => branches.filter((b) => b.isActive && !(parsedRows || []).some((r) => r.branchId === b.id)),
    [branches, parsedRows]
  );
  const coverageRows = useMemo(() => {
    const fromParsed = (parsedRows || []).map((r) => ({
      branchId: r.branchId,
      name: r.nameRaw,
      date: r.date,
      status: comparison?.perBranch.get(r.branchId)?.status ?? ('new' as RowStatus),
      missing: false,
    }));
    const fromMissing = missingBranches.map((b) => ({
      branchId: b.id,
      name: b.name,
      date: manualRows[b.id]?.date || comparison?.datesCovered[0] || '',
      status: 'missing' as RowStatus,
      missing: true,
    }));
    return [...fromParsed, ...fromMissing];
  }, [parsedRows, missingBranches, manualRows, comparison]);

  const dateLabel = comparison && comparison.datesCovered.length
    ? comparison.datesCovered.length === 1 ? comparison.datesCovered[0] : `${comparison.datesCovered[0]} … ${comparison.datesCovered[comparison.datesCovered.length - 1]}`
    : '';

  const statusBadge = (status: RowStatus | 'missing') => {
    if (status === 'new') return <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 text-[11px] font-bold">New</span>;
    if (status === 'same') return <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800 text-[11px] font-bold">Same as existing</span>;
    if (status === 'different') return <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 text-[11px] font-bold">Differs</span>;
    return <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 text-[11px] font-bold">Missing — add below</span>;
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4 pb-8">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-card">
        <h1 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <UploadCloud className="w-5 h-5 text-purple-600" />
          Upload CBS
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Upload the daily CBS export (bank template or our template). Columns are auto-detected by header name — review and adjust the mapping below if needed. Existing figures are compared and you'll be asked before anything is overwritten. Each row is validated against the official branch master list ({ORG_BRANCHES.length} branches).
        </p>
      </div>

      {/* Templates */}
      <div className="grid sm:grid-cols-2 gap-3">
        <button onClick={downloadXlsxTemplate} className="flex items-start gap-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 hover:border-emerald-400 transition text-left cursor-pointer group">
          <FileSpreadsheet className="w-8 h-8 p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 shrink-0" />
          <span>
            <span className="block text-sm font-bold text-slate-900 dark:text-white">Download Excel Template</span>
            <span className="block text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">Same layout as the daily CBS export · includes a "Valid Branches" reference sheet</span>
          </span>
          <FileDown className="w-4 h-4 ml-auto text-slate-300 group-hover:text-emerald-600" />
        </button>
        <button onClick={downloadCsvTemplate} className="flex items-start gap-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 hover:border-blue-400 transition text-left cursor-pointer group">
          <FileSpreadsheet className="w-8 h-8 p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 shrink-0" />
          <span>
            <span className="block text-sm font-bold text-slate-900 dark:text-white">Download CSV Template</span>
            <span className="block text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">Lightweight format — opens in Excel, Google Sheets or any editor</span>
          </span>
          <FileDown className="w-4 h-4 ml-auto text-slate-300 group-hover:text-blue-600" />
        </button>
      </div>

      {/* Dropzone */}
      <label
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) handleFile(f); }}
        className="flex flex-col items-center justify-center gap-2 bg-white dark:bg-slate-900 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-purple-400 rounded-2xl p-8 sm:p-10 cursor-pointer transition"
      >
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
        {busy ? (
          <>
            <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
            <p className="text-xs font-semibold text-slate-500">Reading file…</p>
          </>
        ) : (
          <>
            <UploadCloud className="w-8 h-8 text-slate-300" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Drop the CBS file here or click to browse</p>
            <p className="text-[12px] text-slate-400">Accepts .xlsx, .xls and .csv — first worksheet is read automatically</p>
          </>
        )}
      </label>

      {/* No-date-column fallback */}
      {detected && mapping && mapping.date == null && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl p-3 flex items-center gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="text-xs text-amber-700 dark:text-amber-300">No date column detected. Choose the business date applied to every row:</span>
          <input
            type="date"
            value={dateOverride}
            onChange={(e) => setDateOverride(e.target.value)}
            className="text-xs rounded-lg border border-amber-300 bg-white px-2 py-1 text-slate-700"
          />
        </div>
      )}

      {/* Column mapping review */}
      {detected && mapping && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-card">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Confirm column mapping</h3>
            <span className="text-[11px] text-slate-400">header found on sheet row {mapping.headerIdx + 1}</span>
          </div>
          <div className="p-4 grid sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">Date column</span>
              {colSelect(mapping.date, (v) => setRoleCol('date', v))}
            </label>
            <label className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">Branch name column</span>
              {colSelect(mapping.name, (v) => setRoleCol('name', v))}
            </label>
            <label className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">Branch code (optional)</span>
              {colSelect(mapping.code, (v) => setRoleCol('code', v))}
            </label>
            {activeKpis.map((k) => (
              <label key={k.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">{k.name}</span>
                {colSelect(mapping.kpis[k.id], (v) => setKpiCol(k.id, v))}
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Comparison summary */}
      {parsedRows && comparison && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-card">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <strong className="text-slate-900 dark:text-white">{fileName}</strong>
            {dateLabel && <span className="text-slate-400">for {dateLabel}</span>}
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 font-bold">
              <CheckCircle2 className="w-3 h-3" />{parsedRows.length} from file
            </span>
            {comparison.newCount > 0 && <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 font-bold">{comparison.newCount} new</span>}
            {comparison.sameCount > 0 && <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800 font-bold">{comparison.sameCount} same</span>}
            {comparison.diffCount > 0 && <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 font-bold">{comparison.diffCount} differ</span>}
            {missingBranches.length > 0 && <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 font-bold">{missingBranches.length} missing from file</span>}
            {parseErrors.length > 0 && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800 font-bold"><XCircle className="w-3 h-3" />{parseErrors.length} rejected</span>}
          </div>
          {comparison.hasDiff && (
            <p className="mt-2 text-[12px] text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              Some branches already have CBS data for this date that differs from the upload. Confirming will overwrite — choose carefully below.
            </p>
          )}
        </div>
      )}

      {/* Coverage table + manual entry */}
      {parsedRows && comparison && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Branch coverage</h3>
            <label className="flex items-center gap-2 text-[12px] text-slate-500 cursor-pointer">
              <input type="checkbox" checked={showOnlyMissing} onChange={(e) => setShowOnlyMissing(e.target.checked)} className="rounded" />
              Show only branches missing from file
            </label>
          </div>
          <div className="max-h-[26rem] overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950">
                <tr className="text-left text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="p-2.5 font-bold">Branch</th>
                  <th className="p-2.5 font-bold">Date</th>
                  <th className="p-2.5 font-bold">Status</th>
                  {activeKpis.map((k) => <th key={k.id} className="p-2.5 font-bold text-right">{k.code}</th>)}
                </tr>
              </thead>
              <tbody>
                {coverageRows
                  .filter((r) => !showOnlyMissing || r.missing)
                  .map((r) => (
                    <tr key={r.branchId} className="border-t border-slate-100 dark:border-slate-800 align-top">
                      <td className="p-2.5 font-semibold text-slate-700 dark:text-slate-200">{r.name}</td>
                      <td className="p-2.5 text-slate-500">
                        {r.missing ? (
                          <input
                            type="date"
                            value={manualRows[r.branchId]?.date || ''}
                            onChange={(e) => updateManual(r.branchId, { date: e.target.value })}
                            className="text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 py-0.5"
                          />
                        ) : r.date}
                      </td>
                      <td className="p-2.5">{statusBadge(r.missing ? 'missing' : r.status)}</td>
                      {activeKpis.map((k) => (
                        <td key={k.id} className="p-2.5 text-right">
                          {r.missing ? (
                            <input
                              type="number"
                              value={manualRows[r.branchId]?.values[k.id] ?? ''}
                              onChange={(e) => updateManualKpi(r.branchId, k.id, e.target.value === '' ? '' : Number(e.target.value))}
                              className="w-28 ml-auto text-right text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 py-0.5 text-slate-700 dark:text-slate-200"
                            />
                          ) : (
                            <span className="text-slate-600 dark:text-slate-300">{parsedRows.find((p) => p.branchId === r.branchId)?.values[k.id]?.toLocaleString() ?? '—'}</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                {coverageRows.filter((r) => !showOnlyMissing || r.missing).length === 0 && (
                  <tr><td colSpan={3 + activeKpis.length} className="p-4 text-center text-slate-400">All branches present in the file.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Rejected rows */}
      {parsedRows && parseErrors.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-card">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-bold text-rose-600">Rejected rows ({parseErrors.length})</h3>
          </div>
          <div className="max-h-56 overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-rose-50 dark:bg-rose-950/30">
                <tr className="text-left text-[11px] uppercase tracking-wide text-rose-500">
                  <th className="p-2.5 font-bold">Sheet Row</th>
                  <th className="p-2.5 font-bold">Branch Given</th>
                  <th className="p-2.5 font-bold">Reason Rejected</th>
                </tr>
              </thead>
              <tbody>
                {parseErrors.slice(0, 100).map((e) => (
                  <tr key={e.rowIndex} className="border-t border-rose-100 dark:border-rose-900/50">
                    <td className="p-2.5 font-mono text-slate-400">{e.rowIndex}</td>
                    <td className="p-2.5 font-semibold text-slate-700 dark:text-slate-200">{e.identifier}</td>
                    <td className="p-2.5 text-rose-600 dark:text-rose-400">{e.reason}</td>
                  </tr>
                ))}
                {parseErrors.length > 100 && (
                  <tr><td colSpan={3} className="p-3 text-center text-slate-400">+ {parseErrors.length - 100} more rejected rows…</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Branches in file not matched to the system — map manually */}
      {unmatchedRows.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-card">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Branches in the file not matched to the system</h3>
            <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">
              These rows were rejected because the file's name doesn't match any branch. Choose the correct system branch — the file's values are carried over — and they'll be imported. Leave unmapped to skip.
            </p>
          </div>
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950">
                <tr className="text-left text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="p-2.5 font-bold">Name in file</th>
                  <th className="p-2.5 font-bold">Map to system branch</th>
                  <th className="p-2.5 font-bold">Date</th>
                  {activeKpis.map((k) => <th key={k.id} className="p-2.5 font-bold text-right">{k.code}</th>)}
                </tr>
              </thead>
              <tbody>
                {unmatchedRows.map((u) => (
                  <tr key={u.rowIndex} className="border-t border-slate-100 dark:border-slate-800 align-top">
                    <td className="p-2.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">{u.nameRaw}</span>
                      <span className="block text-[10px] text-slate-400">row {u.rowIndex}</span>
                    </td>
                    <td className="p-2.5">
                      <select
                        value={unmatchedMap[u.rowIndex] ?? ''}
                        onChange={(e) => setUnmatchedBranch(u.rowIndex, e.target.value === '' ? '' : Number(e.target.value))}
                        className="text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-slate-700 dark:text-slate-200 max-w-[12rem]"
                      >
                        <option value="">— choose branch —</option>
                        {branches.filter((b) => b.isActive).map((b) => (
                          <option key={b.id} value={b.id}>{b.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-2.5 text-slate-500">{u.date}</td>
                    {activeKpis.map((k) => (
                      <td key={k.id} className="p-2.5 text-right">
                        <input
                          type="number"
                          value={u.values[k.id] ?? ''}
                          onChange={(e) => updateUnmatchedKpi(u.rowIndex, k.id, e.target.value === '' ? '' : Number(e.target.value))}
                          className="w-28 ml-auto text-right text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 py-0.5 text-slate-700 dark:text-slate-200"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Confirm bar */}
      {parsedRows && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3 shadow-card">
          <p className="text-xs text-slate-500">
            {parsedRows.length} from file
            {Object.values(manualRows as Record<string, ManualRow>).some((m) => activeKpis.some((k) => m.values[k.id] !== '' && m.values[k.id] != null)) ? ' + manual entries' : ''}
            {unmatchedRows.filter((u) => unmatchedMap[u.rowIndex]).length > 0 ? ` + ${unmatchedRows.filter((u) => unmatchedMap[u.rowIndex]).length} mapped branch(es) from file` : ''} ready to import.
          </p>
          <div className="flex gap-2">
            <button onClick={resetSelection} className="px-3 py-1.5 rounded-lg text-[12px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer">Discard</button>
            <button
              onClick={onConfirmClick}
              disabled={committing || (parsedRows.length === 0)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[12px] font-bold cursor-pointer"
            >
              {committing && <Loader2 className="w-3 h-3 animate-spin" />}
              Confirm Import — Goes Live Immediately
            </button>
          </div>
        </div>
      )}

      {/* Replace-caution modal */}
      {showModal && comparison && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowModal(false)}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-300 dark:border-amber-800 shadow-2xl max-w-lg w-full p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 text-amber-600">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Existing data will be overwritten</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
              For {dateLabel}, <strong>{comparison.diffCount}</strong> branch(es) already have CBS figures that <strong>differ</strong> from this upload
              {comparison.sameCount > 0 ? ` and ${comparison.sameCount} match exactly` : ''}
              {comparison.newCount > 0 ? `; ${comparison.newCount} are new` : ''}. How would you like to proceed?
            </p>
            <div className="mt-4 space-y-2">
              <button onClick={() => doImport('replace')} className="w-full text-left px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition">
                <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">Replace all</span>
                <span className="block text-[11px] text-slate-500">Overwrite every existing figure with the uploaded values (identical ones stay the same).</span>
              </button>
              <button onClick={() => doImport('diffonly')} className="w-full text-left px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition">
                <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">Replace only what differs</span>
                <span className="block text-[11px] text-slate-500">Update branches whose figures changed; keep identical ones untouched. New branches are still added.</span>
              </button>
              <button onClick={() => doImport('newonly')} className="w-full text-left px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition">
                <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">Keep existing — add only new</span>
                <span className="block text-[11px] text-slate-500">Don't touch any branch that already has data; only add the {comparison.newCount} new branch(es).</span>
              </button>
              <button onClick={() => setShowModal(false)} className="w-full text-center px-3 py-2 rounded-xl text-[12px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Last import banner */}
      {lastResult && (
        <div className={`rounded-xl border p-3.5 flex items-start gap-2.5 ${lastResult.rejected ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900' : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900'}`}>
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-current" />
          <p className="text-xs text-slate-700 dark:text-slate-300">
            Imported <strong>{lastResult.accepted}</strong> figures from <strong>{lastResult.fileName}</strong>
            {lastResult.rejected ? <> · <strong>{lastResult.rejected}</strong> rows were rejected (see reasons above).</> : ' · all rows passed branch validation.'}
          </p>
        </div>
      )}

      {/* Upload history */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-card">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recent CBS Uploads</h3>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-950 text-left text-[11px] uppercase tracking-wide text-slate-400">
              <th className="p-3 font-bold">File</th>
              <th className="p-3 font-bold">Business Date</th>
              <th className="p-3 font-bold">Uploaded By</th>
              <th className="p-3 font-bold text-right">Accepted</th>
              <th className="p-3 font-bold text-right">Rejected</th>
            </tr>
          </thead>
          <tbody>
            {cbsUploads.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-400">No uploads yet.</td></tr>}
            {cbsUploads.slice(0, 12).map((b) => (
              <tr key={b.id} className="border-t border-slate-100 dark:border-slate-800">
                <td className="p-3 font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[240px]">{b.fileName}</td>
                <td className="p-3 text-slate-500">{b.businessDate}</td>
                <td className="p-3 text-slate-500">{b.uploadedByName}</td>
                <td className="p-3 text-right font-bold text-emerald-600">{b.rowsAccepted.toLocaleString()}</td>
                <td className="p-3 text-right font-bold text-rose-500">{b.rowsRejected ? b.rowsRejected.toLocaleString() : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
