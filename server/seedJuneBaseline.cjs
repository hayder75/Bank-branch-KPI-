const XLSX = require('xlsx');
const path = require('path');
const { pool } = require('./db.cjs');

const EXCEL_PATH = process.argv[2] || path.join(__dirname, '..', '08-22-2026(D..B).xlsx');
const SHEET_NAME = 'BRANCH DETAIL DATA ';
const AS_OF = '2026-06-30';

function parseNum(v) {
  if (v === null || v === undefined) return null;
  let s = String(v).trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/,/g, '').replace(/[^\d.\-]/g, '');
  if (s === '' || s === '-' || s === '.') return null;
  const n = Number(s);
  if (Number.isNaN(n)) return null;
  return neg ? -n : n;
}

function coreName(n) {
  return String(n).replace(/\s*branch$/i, '').trim().toLowerCase();
}

async function main() {
  const wb = XLSX.readFile(EXCEL_PATH);
  const ws = wb.Sheets[SHEET_NAME];
  if (!ws) throw new Error(`Sheet "${SHEET_NAME}" not found. Available: ${wb.SheetNames.join(' | ')}`);
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });

  // locate header row (col0 === 'Branch')
  let hdrIdx = -1;
  for (let r = 0; r < Math.min(rows.length, 12); r++) {
    if (/^\s*branch\s*$/i.test(String(rows[r][0] || ''))) { hdrIdx = r; break; }
  }
  if (hdrIdx < 0) throw new Error('Could not find header row (Branch)');
  const hdr = rows[hdrIdx];
  let juneCol = -1;
  for (let c = 0; c < hdr.length; c++) {
    const h = String(hdr[c] || '').replace(/\s+/g, ' ').toLowerCase();
    if (/june/.test(h) && /balance/.test(h)) { juneCol = c; break; }
  }
  if (juneCol < 0) throw new Error('Could not find "June Balance" column. Header: ' + JSON.stringify(hdr.slice(0, 12)));

  const branchesR = await pool.query(`SELECT id, name FROM branches WHERE is_active`);
  const byCore = new Map();
  branchesR.rows.forEach(b => byCore.set(coreName(b.name), b));

  const client = await pool.connect();
  let matched = 0, unmatched = 0;
  const unmatchedNames = [];
  try {
    await client.query(`DELETE FROM branch_june_baseline WHERE as_of = $1`, [AS_OF]);
    for (let r = hdrIdx + 1; r < rows.length; r++) {
      const name = String(rows[r][0] || '').trim();
      if (!name) continue;
      const bal = parseNum(rows[r][juneCol]);
      if (bal === null) continue;
      const br = byCore.get(coreName(name));
      if (!br) { unmatched++; unmatchedNames.push(name); continue; }
      const balanceEtb = Math.round(bal * 1000);
      await client.query(
        `INSERT INTO branch_june_baseline (branch_id, kpi_id, balance, as_of)
         VALUES ($1, NULL, $2, $3)
         ON CONFLICT (branch_id, kpi_id, as_of) DO UPDATE SET balance = EXCLUDED.balance`,
        [br.id, balanceEtb, AS_OF]
      );
      matched++;
    }
  } finally {
    client.release();
  }
  console.log(`June baseline seed complete. matched=${matched} unmatched=${unmatched}`);
  if (unmatchedNames.length) console.log('Unmatched branch names (skipped):', [...new Set(unmatchedNames)].join(', '));
}

main()
  .then(() => pool.end())
  .catch(e => { console.error(e); process.exit(1); });
