/**
 * Database seeder — idempotent.
 *   npx tsx server/seed.ts          -> fills org data/users/KPIs/thresholds if empty
 *   npx tsx server/seed.ts --demo   -> also inserts the 6-branch demo promise/CBS dataset
 */
import { Pool } from 'pg';
import bcrypt from 'bcryptjs';
import { ORG_AREAS, ORG_CLUSTERS, ORG_BRANCHES } from '../src/data/orgData';

const pool = new Pool({
  host: process.env.PGHOST || '127.0.0.1',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'branch_kpi',
  password: process.env.PGPASSWORD || '',
  database: process.env.PGDATABASE || 'branch_kpi',
});

const DEMO_PASSWORD = 'bank123';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

// ---------- date helpers (mirror promiseEngine) ----------
const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromISO = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const addDays = (iso: string, n: number) => { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
const startOfWeek = (iso: string) => { const dow = fromISO(iso).getDay(); return addDays(iso, dow === 0 ? -6 : 1 - dow); };
const endOfWeek = (iso: string) => addDays(startOfWeek(iso), 5);
const workingDays = (a: string, b: string) => {
  const out: string[] = []; let cur = a;
  while (cur <= b && out.length < 500) { if (fromISO(cur).getDay() !== 0) out.push(cur); cur = addDays(cur, 1); }
  return out;
};
const todayISO = () => toISO(new Date());
const roundMoney = (v: number) => Math.round(v / 1000) * 1000;

async function main() {
  const withDemo = process.argv.includes('--demo');

  // ---- Areas / clusters / branches ----
  const areaCount = await pool.query(`SELECT COUNT(*)::INT AS c FROM areas`);
  if (areaCount.rows[0].c === 0) {
    for (const a of ORG_AREAS) {
      await pool.query(
        `INSERT INTO areas (id, code, name, description) VALUES ($1,$2,$3,$4)
         ON CONFLICT (id) DO NOTHING`,
        [a.id, a.code, a.name, a.description || '']
      );
    }
    await pool.query(`SELECT setval('areas_id_seq', (SELECT MAX(id) FROM areas))`);
    console.log(`seeded ${ORG_AREAS.length} areas`);
  }

  const clusterCount = await pool.query(`SELECT COUNT(*)::INT AS c FROM clusters`);
  if (clusterCount.rows[0].c === 0) {
    for (const c of ORG_CLUSTERS) {
      await pool.query(
        `INSERT INTO clusters (id, area_id, code, name) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
        [c.id, c.areaId, c.code, c.name]
      );
    }
    await pool.query(`SELECT setval('clusters_id_seq', (SELECT MAX(id) FROM clusters))`);
    console.log(`seeded ${ORG_CLUSTERS.length} clusters`);
  }

  const branchCount = await pool.query(`SELECT COUNT(*)::INT AS c FROM branches`);
  if (branchCount.rows[0].c === 0) {
    for (const b of ORG_BRANCHES) {
      await pool.query(
        `INSERT INTO branches (id, code, name, area_id, cluster_id, tier, manager_name)
         VALUES ($1,NULLIF($2,''),$3,$4,$5,$6,'') ON CONFLICT (id) DO NOTHING`,
        [b.id, b.code || '', b.name, b.areaId, b.clusterId, b.tier]
      );
    }
    await pool.query(`SELECT setval('branches_id_seq', (SELECT MAX(id) FROM branches))`);
    console.log(`seeded ${ORG_BRANCHES.length} branches`);
  }

  // ---- KPIs ----
  const kpiCount = await pool.query(`SELECT COUNT(*)::INT AS c FROM kpis`);
  if (kpiCount.rows[0].c === 0) {
    const kpis = [
      ['CONV_DEP', 'Conventional Deposit', 'Deposit', 'ETB', 1, true, 'Incremental growth in conventional savings, current, and time deposit balances.'],
      ['IFB_DEP', 'Interest-Free Banking (IFB) Deposit', 'Deposit', 'ETB', 2, true, 'Incremental growth in Sharia-compliant Wadiah, Amanah and Mudarabah accounts.'],
      ['LOAN_REC', 'Loan Recovery & Collection', 'Credit & Loans', 'ETB', 3, true, 'Recovery of non-performing loans and scheduled collections.'],
      ['LOAN_DISB', 'New Loan Disbursement', 'Credit & Loans', 'ETB', 4, true, 'Disbursed retail, SME, and commercial credit facility volumes.'],
      ['NEW_CUST', 'New Customer Acquisition', 'Customer & Growth', 'Count', 5, false, 'Total newly onboarded KYC-verified personal and business accounts.'],
      ['DIGITAL_TXN', 'Digital Banking Onboarding', 'Digital Banking', 'Count', 6, false, 'New mobile banking activations, USSD registrations, and cards issued.'],
    ] as const;
    for (const [code, name, category, unit, order, isCurrency, desc] of kpis) {
      await pool.query(
        `INSERT INTO kpis (code, name, category, unit, display_order, is_currency, is_active, description)
         VALUES ($1,$2,$3,$4,$5,$6,TRUE,$7) ON CONFLICT (code) DO NOTHING`,
        [code, name, category, unit, order, isCurrency, desc]
      );
    }
    console.log('seeded KPIs');
  }

  // ---- Thresholds ----
  await pool.query(
    `INSERT INTO settings (key, value) VALUES ('thresholds', $1)
     ON CONFLICT (key) DO NOTHING`,
    [JSON.stringify({
      exceededMinPct: 100, onTrackMinVariance: -5, atRiskMinVariance: -15,
      expectedPaceMon: 20, expectedPaceTue: 40, expectedPaceWed: 60,
      expectedPaceThu: 80, expectedPaceFri: 100, expectedPaceSat: 100,
    })]
  );

  // ---- Users ----
  const userCount = await pool.query(`SELECT COUNT(*)::INT AS c FROM users`);
  if (userCount.rows[0].c === 0) {
    const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);
    const adminHash = bcrypt.hashSync(ADMIN_PASSWORD, 10);
    const ins = async (username: string, fullName: string, email: string, role: string, areaId: number | null, clusterId: number | null, branchId: number | null, pw: string, phone: string) => {
      const r = await pool.query(
        `INSERT INTO users (username, password_hash, full_name, email, role, assigned_area_id, assigned_cluster_id, assigned_branch_id, phone)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [username, pw, fullName, email, role, areaId, clusterId, branchId, phone]
      );
      return r.rows[0].id;
    };

    await ins('admin', 'Solomon Bekele', 'admin.solomon@bank.et', 'ADMIN', null, null, null, adminHash, '+251 911 234 567');
    await ins('rd.dagnachew', 'Dr. Dagnachew Assefa', 'rd.dagnachew@bank.et', 'REGIONAL_DIRECTOR', null, null, null, hash, '+251 911 345 678');

    for (const a of ORG_AREAS) {
      const id = await ins(`am.${a.managerName.toLowerCase()}`, a.managerName, `${a.managerName.toLowerCase()}.a@bank.et`, 'AREA_MANAGER', a.id, null, null, hash, '');
      await pool.query(`UPDATE areas SET manager_user_id=$1 WHERE id=$2`, [id, a.id]);
    }
    for (const c of ORG_CLUSTERS) {
      const uname = `co.${c.officerName.toLowerCase().replace(/\s+/g, '.')}`;
      const id = await ins(uname, c.officerName, `${uname}@bank.et`, 'CLUSTER_OFFICER', c.areaId, c.id, null, hash, '');
      await pool.query(`UPDATE clusters SET officer_user_id=$1 WHERE id=$2`, [id, c.id]);
    }

    // Four demo Branch Managers on real branches
    const bmSpecs: [string, string, number][] = [
      ['bm.ahmed', 'Ahmed Mohammed', 52],     // Hawassa (191932)
      ['bm.senait', 'Senait Desta', 32],      // Dilla Branch
      ['bm.mulugeta', 'Mulugeta Kebede', 83], // Shashemene Branch
      ['bm.chala', 'Chala Gemechu', 54],      // Hawassa Menaharia
    ];
    for (const [username, fullName, branchId] of bmSpecs) {
      const br = await pool.query(`SELECT * FROM branches WHERE id=$1`, [branchId]);
      const b = br.rows[0];
      const id = await ins(username, fullName, `${username.replace('.', '.')}@bank.et`.replace('bm.', 'bm.'), 'BRANCH_MANAGER', b.area_id, b.cluster_id, b.id, hash, '');
      await pool.query(`UPDATE branches SET manager_user_id=$1, manager_name=$2 WHERE id=$3 AND manager_user_id IS NULL`, [id, fullName, b.id]);
    }
    console.log('seeded users (demo password: bank123, admin password: ' + ADMIN_PASSWORD + ')');
  }

  // ---- Optional demo promises + CBS actuals ----
  if (withDemo) {
    const existing = await pool.query(`SELECT COUNT(*)::INT AS c FROM promise_plans`);
    if (existing.rows[0].c > 0) {
      console.log('demo data already present — skipping (clear promise_plans first to reseed)');
    } else {
      const today = todayISO();
      const ws = startOfWeek(today), we = endOfWeek(today);
      const wdays = workingDays(ws, we);
      if (wdays.length >= 3) {
        const weeklyByTier: Record<string, { conv: number; ifb: number }> = {
          'Grade 1': { conv: 20_000_000, ifb: 1_000_000 },
          'Grade 2': { conv: 12_000_000, ifb: 700_000 },
          'Grade 3': { conv: 7_000_000, ifb: 400_000 },
          'Special': { conv: 24_000_000, ifb: 1_400_000 },
        };
        const specs = [
          { name: 'Hawassa', convFills: [1.05, 0.63, null], ifbFills: [1.02, null, 0.9] },
          { name: 'Dilla', convFills: [1.18, 1.22, 1.15], ifbFills: [1.1, 1.25, 1.2] },
          { name: 'Shashemene', convFills: [0.98, 1.02, 0.95], ifbFills: [0.95, 1.0, 0.98] },
          { name: 'Abaro', convFills: [0.45, null, null], ifbFills: [null, null, 0.3] },
          { name: 'Abosto', convFills: [0.9, 0.75, null], ifbFills: [0.8, null, 0.7] },
          { name: 'Agarfa', convFills: [1.25, 1.18, 1.3], ifbFills: [1.2, 1.28, 1.15] },
        ];
        let batchId: number | null = null;
        for (const spec of specs) {
          const br = await pool.query(`SELECT * FROM branches WHERE name ILIKE $1 LIMIT 1`, [`%${spec.name}%`]);
          const b = br.rows[0];
          if (!b) continue;
          const base = weeklyByTier[b.tier] || weeklyByTier['Grade 3'];
          const planIds: Record<number, { id: number; dailyTarget: number }> = {};
          for (const [kpiCode, total] of [['CONV_DEP', base.conv], ['IFB_DEP', base.ifb]] as const) {
            const kpi = await pool.query(`SELECT id FROM kpis WHERE code=$1`, [kpiCode]);
            const dailyTarget = roundMoney(total / wdays.length);
            const pr = await pool.query(
              `INSERT INTO promise_plans (branch_id, kpi_id, period_type, start_date, end_date, total_promised, working_day_count, daily_target, submitted_by_user_id)
               VALUES ($1,$2,'WEEKLY',$3,$4,$5,$6,$7,$8) RETURNING id`,
              [b.id, kpi.rows[0].id, ws, we, total, wdays.length, dailyTarget, b.manager_user_id]
            );
            planIds[kpiCode === 'CONV_DEP' ? 1 : 2] = { id: pr.rows[0].id, dailyTarget };
          }
          const fills: Record<number, (number | null)[]> = { 1: spec.convFills, 2: spec.ifbFills };
          for (let di = 0; di < 3; di++) {
            const day = wdays[di];
            if (!day || day > today) continue;
            for (const kid of [1, 2]) {
              const mult = fills[kid][di];
              const p = planIds[kid];
              if (mult === null || mult <= 0 || !p) continue;
              await pool.query(
                `INSERT INTO cbs_actuals (date, branch_id, kpi_id, amount, upload_id)
                 VALUES ($1,$2,(SELECT id FROM kpis WHERE code=$3),$4,$5)
                 ON CONFLICT (date, branch_id, kpi_id) DO UPDATE SET amount=EXCLUDED.amount`,
                [day, b.id, kid === 1 ? 'CONV_DEP' : 'IFB_DEP', roundMoney(p.dailyTarget * mult), batchId || 1]
              );
            }
            if (batchId === null) {
              const up = await pool.query(
                `INSERT INTO cbs_uploads (file_name, business_date, uploaded_by_user_id, rows_total, rows_accepted, rows_rejected)
                 VALUES ($1,$2,(SELECT id FROM users WHERE username='admin'),0,0,0) RETURNING id`, [`CBS_Deposit_Export_${ws}.xlsx`, day]);
              batchId = up.rows[0].id;
            }
          }
        }
        // fix per-day counts into batches
        await pool.query(`
          UPDATE cbs_uploads up SET rows_accepted=(
            SELECT COUNT(*)::INT FROM cbs_actuals a WHERE a.upload_id=up.id
          ), rows_total=(SELECT COUNT(DISTINCT branch_id)::INT FROM cbs_actuals a WHERE a.upload_id=up.id)`);
        console.log('seeded 6-branch demo promises + CBS actuals for this week');
      } else {
        console.log('week too short for demo seed — skipped');
      }
    }
  }

  await pool.end();
  console.log('done.');
}

main().catch(e => { console.error(e); process.exit(1); });
