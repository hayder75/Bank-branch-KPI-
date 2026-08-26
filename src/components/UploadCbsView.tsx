import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  UploadCloud, FileDown, CheckCircle2, XCircle, AlertTriangle,
  FileSpreadsheet, Trash2, Loader2, Info
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ORG_BRANCHES } from '../data/orgData';
import { CbsParseResult, CbsRowError } from '../types';

interface ParsedRow {
  rowIndex: number;
  date: string;
  codeRaw: string;
  nameRaw: string;
  values: Record<number, number>; // kpiId -> amount
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Match a header cell to a KPI by name or code, ignoring case/punctuation. */
function matchKpiHeader(header: string, kpis: { id: number; code: string; name: string }[]): number | null {
  const h = normalize(header).replace(/[^a-z0-9]/g, '');
  if (!h) return null;
  for (const k of kpis) {
    if (h === normalize(k.code).replace(/[^a-z0-9]/g, '')) return k.id;
  }
  for (const k of kpis) {
    if (h === normalize(k.name).replace(/[^a-z0-9]/g, '')) return k.id;
  }
  return null;
}

function excelDateToISO(v: any): string | null {
  if (v == null || v === '') return null;
  if (typeof v === 'string') {
    const m = v.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    // e.g. 22/08/2026 or 08/22/2026
    const dmy = v.trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    if (dmy) {
      const a = parseInt(dmy[1], 10), b = parseInt(dmy[2], 10);
      const day = a > 12 ? a : b > 12 ? b : b; // prefer D/M/Y (bank convention)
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

export const UploadCbsView: React.FC = () => {
  const { currentUser, kpis, branches, uploadCbsBatch, deleteCbsBatch, cbsUploads, showToast } = useApp();

  const isSystemAdmin = currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';
  const [parsedRows, setParsedRows] = useState<ParsedRow[] | null>(null);
  const [parseErrors, setParseErrors] = useState<CbsRowError[]>([]);
  const [unrecognized, setUnrecognized] = useState<string[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [lastResult, setLastResult] = useState<{ fileName: string; accepted: number; rejected: number; errors: CbsRowError[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeKpis = useMemo(() => kpis.filter(k => k.isActive), [kpis]);
  const branchByCode = useMemo(() => new Map(branches.filter(b => b.code).map(b => [b.code, b])), [branches]);
  const branchByName = useMemo(() => new Map(branches.map(b => [normalize(b.name), b])), [branches]);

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
    const header = ['Date', 'Branch Code', 'Branch Name', ...activeKpis.map(k => k.name)];
    const example = ['2026-08-25', ORG_BRANCHES.find(b => b.code)?.code || '', ORG_BRANCHES.find(b => b.code)?.name || '', ...activeKpis.map(() => '1500000')];
    const csv = '\uFEFF' + [header, example].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerDownload(blob, 'CBS_Daily_Upload_Template.csv');
  };

  const downloadXlsxTemplate = () => {
    const wb = XLSX.utils.book_new();
    const header = ['Date', 'Branch Code', 'Branch Name', ...activeKpis.map(k => k.name)];
    const sample = ORG_BRANCHES.slice(0, 5).map(b => [
      '2026-08-25', b.code || '', b.name,
      ...activeKpis.map((_, i) => 1000000 + i * 250000)
    ]);
    const ws = XLSX.utils.aoa_to_sheet([header, ...sample]);
    ws['!cols'] = [{ wch: 12 }, { wch: 14 }, { wch: 32 }, ...activeKpis.map(() => ({ wch: 20 }))];
    XLSX.utils.book_append_sheet(wb, ws, 'Daily Upload');

    const refData = [['Branch Code', 'Branch Name', 'Area', 'Cluster'], ...ORG_BRANCHES.map(b => {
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

  // ---------- Parsing ----------
  const handleFile = async (file: File) => {
    setBusy(true);
    setParsedRows(null);
    setParseErrors([]);
    setUnrecognized([]);
    setLastResult(null);
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { cellDates: false });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const grid: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '' });

      // Locate the header row: first row containing both a code-ish and name-ish column
      let headerIdx = -1;
      for (let i = 0; i < Math.min(grid.length, 15); i++) {
        const cells = grid[i].map((c: any) => String(c ?? '').toLowerCase());
        if (cells.some(c => c.includes('branch')) && cells.some(c => c.includes('name'))) { headerIdx = i; break; }
      }
      if (headerIdx === -1) {
        showToast('Could not find a header row containing "Branch" columns.', 'warning');
        setBusy(false);
        return;
      }

      const headers: string[] = grid[headerIdx].map((c: any) => String(c ?? '').trim());
      const dateCol = headers.findIndex(h => /date/i.test(h));
      const codeCol = headers.findIndex(h => /code/i.test(h));
      const nameCol = headers.findIndex(h => /name/i.test(h));

      const kpiCols: { idx: number; kpiId: number }[] = [];
      const unknownCols: string[] = [];
      headers.forEach((h, idx) => {
        if (idx === dateCol || idx === codeCol || idx === nameCol || !h) return;
        const kid = matchKpiHeader(h, activeKpis);
        if (kid) kpiCols.push({ idx, kpiId: kid });
        else unknownCols.push(h);
      });

      if (kpiCols.length === 0) {
        showToast('No KPI columns recognized. Download the template to see expected column names.', 'warning');
        setUnrecognized(unknownCols);
        setBusy(false);
        return;
      }

      const rows: ParsedRow[] = [];
      const errors: CbsRowError[] = [];

      for (let i = headerIdx + 1; i < grid.length; i++) {
        const row = grid[i];
        if (!row || row.every((c: any) => c === '')) continue;

        const dateStr = dateCol >= 0 ? excelDateToISO(row[dateCol]) : null;
        const codeRaw = String(codeCol >= 0 ? row[codeCol] ?? '' : '').trim().replace(/\.0$/, '');
        const nameRaw = String(nameCol >= 0 ? row[nameCol] ?? '' : '').trim();
        const identifier = `${nameRaw || '?'}${codeRaw ? ` (${codeRaw})` : ''}`;

        if (!dateStr) { errors.push({ rowIndex: i + 1, identifier, reason: 'Missing or unreadable date' }); continue; }

        // Branch validation against the master list
        let branch = null as typeof branches[number] | null;
        if (codeRaw && codeRaw !== '0') {
          const byCode = branchByCode.get(codeRaw);
          if (!byCode) {
            errors.push({ rowIndex: i + 1, identifier, reason: `Unknown branch code "${codeRaw}"` });
            continue;
          }
          if (normalize(byCode.name) !== normalize(nameRaw)) {
            errors.push({ rowIndex: i + 1, identifier, reason: `Name does not match code ${codeRaw} (expected "${byCode.name}")` });
            continue;
          }
          branch = byCode;
        } else {
          const byName = branchByName.get(normalize(nameRaw));
          if (!byName) {
            errors.push({ rowIndex: i + 1, identifier, reason: 'Branch not found in master list (no code given and name unrecognized)' });
            continue;
          }
          branch = byName;
        }

        const values: Record<number, number> = {};
        let hasAny = false;
        for (const kc of kpiCols) {
          const raw = row[kc.idx];
          const num = typeof raw === 'number' ? raw : parseFloat(String(raw ?? '').replace(/[,\sETBetb]/g, ''));
          if (Number.isFinite(num)) { values[kc.kpiId] = num; hasAny = true; }
        }
        if (!hasAny) { errors.push({ rowIndex: i + 1, identifier, reason: 'No numeric KPI values found in row' }); continue; }

        rows.push({ rowIndex: i + 1, date: dateStr, codeRaw, nameRaw, values });
      }

      setParsedRows(rows);
      setParseErrors(errors);
      setUnrecognized(unknownCols.filter(c => c));
      showToast(`Parsed ${rows.length} valid rows, ${errors.length} rejected. Review then confirm import.`, rows.length ? 'success' : 'warning');
    } catch (err) {
      console.error(err);
      showToast('Failed to read that file. Use the CSV/XLSX template format.', 'warning');
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async () => {
    if (!parsedRows || parsedRows.length === 0) return;
    setCommitting(true);
    try {
      // Send the RAW rows — the server re-validates every code/name/KPI against the master data
      const rows = parsedRows.map(r => ({
        rowIndex: r.rowIndex,
        date: r.date,
        code: r.codeRaw,
        name: r.nameRaw,
        values: Object.fromEntries(
          Object.entries(r.values).map(([kid, amount]) => {
            const kpi = activeKpis.find(k => k.id === Number(kid));
            return [kpi ? kpi.code : String(kid), amount];
          })
        ),
      }));
      const result = await uploadCbsBatch({ fileName, rows });
      const totalRejected = parseErrors.length + result.rejected.length;
      setLastResult({
        fileName,
        accepted: result.acceptedCount,
        rejected: totalRejected,
        errors: [...parseErrors, ...result.rejected],
      });
      setParsedRows(null);
      setParseErrors([]);
      setFileName('');
      if (fileRef.current) fileRef.current.value = '';
      showToast(`Imported ${result.acceptedCount} daily figures from CBS file.`, 'success');
    } catch (e: any) {
      showToast(e?.message || 'Import failed', 'warning');
    } finally {
      setCommitting(false);
    }
  };

  const resetSelection = () => {
    setParsedRows(null); setParseErrors([]); setUnrecognized([]); setFileName('');
    if (fileRef.current) fileRef.current.value = '';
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
          Upload the daily CBS export with every branch's figures. Each row is validated against the official branch master list
          ({ORG_BRANCHES.length} branches — code first, then exact name). Accepted figures instantly feed every promise comparison.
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
        onDragOver={e => e.preventDefault()}
        onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) handleFile(f); }}
        className="flex flex-col items-center justify-center gap-2 bg-white dark:bg-slate-900 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-purple-400 rounded-2xl p-8 sm:p-10 cursor-pointer transition"
      >
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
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

      {/* Unrecognized columns notice */}
      {unrecognized.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl p-3 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Ignored unrecognized column{unrecognized.length > 1 ? 's' : ''}: <strong>{unrecognized.join(', ')}</strong>. Rename them to match KPI names in the template.
          </p>
        </div>
      )}

      {/* Preview & confirm */}
      {parsedRows && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3 text-xs">
              <strong className="text-slate-900 dark:text-white">{fileName}</strong>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 font-bold">
                <CheckCircle2 className="w-3 h-3" />{parsedRows.length} valid
              </span>
              {parseErrors.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800 font-bold">
                  <XCircle className="w-3 h-3" />{parseErrors.length} rejected
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <button onClick={resetSelection} className="px-3 py-1.5 rounded-lg text-[12px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer">Discard</button>
              <button
                onClick={confirmImport}
                disabled={committing || parsedRows.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[12px] font-bold cursor-pointer"
              >
                {committing && <Loader2 className="w-3 h-3 animate-spin" />}
                Confirm Import — Goes Live Immediately
              </button>
            </div>
          </div>

          <div className="max-h-72 overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950">
                <tr className="text-left text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="p-2.5 font-bold">Date</th>
                  <th className="p-2.5 font-bold">Branch</th>
                  <th className="p-2.5 font-bold">Code</th>
                  {activeKpis.map(k => <th key={k.id} className="p-2.5 font-bold text-right">{k.code}</th>)}
                </tr>
              </thead>
              <tbody>
                {parsedRows.slice(0, 200).map(r => (
                  <tr key={r.rowIndex} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="p-2.5 text-slate-500">{r.date}</td>
                    <td className="p-2.5 font-semibold text-slate-700 dark:text-slate-200">{r.nameRaw}</td>
                    <td className="p-2.5 font-mono text-[12px] text-slate-400">{r.codeRaw || '—'}</td>
                    {activeKpis.map(k => (
                      <td key={k.id} className="p-2.5 text-right text-slate-600 dark:text-slate-300">{r.values[k.id]?.toLocaleString() ?? '—'}</td>
                    ))}
                  </tr>
                ))}
                {parsedRows.length > 200 && (
                  <tr><td colSpan={3 + activeKpis.length} className="p-3 text-center text-slate-400">+ {parsedRows.length - 200} more rows…</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Rejected rows */}
          {parseErrors.length > 0 && (
            <div className="border-t border-slate-100 dark:border-slate-800 max-h-56 overflow-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-rose-50 dark:bg-rose-950/30">
                  <tr className="text-left text-[11px] uppercase tracking-wide text-rose-500">
                    <th className="p-2.5 font-bold">Sheet Row</th>
                    <th className="p-2.5 font-bold">Branch Given</th>
                    <th className="p-2.5 font-bold">Reason Rejected</th>
                  </tr>
                </thead>
                <tbody>
                  {parseErrors.map(e => (
                    <tr key={e.rowIndex} className="border-t border-rose-100 dark:border-rose-900/50">
                      <td className="p-2.5 font-mono text-slate-400">{e.rowIndex}</td>
                      <td className="p-2.5 font-semibold text-slate-700 dark:text-slate-200">{e.identifier}</td>
                      <td className="p-2.5 text-rose-600 dark:text-rose-400">{e.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Last import banner */}
      {lastResult && (
        <div className={`rounded-xl border p-3.5 flex items-start gap-2.5 ${lastResult.rejected ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900' : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900'}`}>
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-current" />
          <p className="text-xs text-slate-700 dark:text-slate-300">
            Imported <strong>{lastResult.accepted}</strong> figures from <strong>{lastResult.fileName}</strong>
            {lastResult.rejected ? <> · <strong>{lastResult.rejected}</strong> rows were rejected (see upload history rules below).</> : ' · all rows passed branch validation.'}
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
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {cbsUploads.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-slate-400">No uploads yet.</td></tr>}
            {cbsUploads.slice(0, 12).map(b => (
              <tr key={b.id} className="border-t border-slate-100 dark:border-slate-800">
                <td className="p-3 font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[240px]">{b.fileName}</td>
                <td className="p-3 text-slate-500">{b.businessDate}</td>
                <td className="p-3 text-slate-500">{b.uploadedByName}</td>
                <td className="p-3 text-right font-bold text-emerald-600">{b.rowsAccepted.toLocaleString()}</td>
                <td className="p-3 text-right font-bold text-rose-500">{b.rowsRejected ? b.rowsRejected.toLocaleString() : '—'}</td>
                <td className="p-3 text-right">
                  <button onClick={() => deleteCbsBatch(b.id)} className="p-1.5 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer" title="Remove this batch and its figures">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
