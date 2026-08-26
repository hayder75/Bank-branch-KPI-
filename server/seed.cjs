/**
 * Database seeder — plain JS (no build step).
 *   node server/seed.js          -> org data, users, KPIs, thresholds (if empty)
 *   node server/seed.js --demo   -> also inserts the 6-branch demo promise/CBS dataset
 */
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const org = require('./org.json');

const pool = new Pool({
  host: process.env.PGHOST || '127.0.0.1',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'branch_kpi',
  password: process.env.PGPASSWORD || '',
  database: process.env.PGDATABASE || 'branch_kpi',
});

const DEMO_PASSWORD = 'bank123';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

// date helpers
const toISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromISO = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const addDays = (iso, n) => { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
const startOfWeek = iso => { const dow = fromISO(iso).getDay(); return addDays(iso, dow === 0 ? -6 : 1 - dow); };
const endOfWeek = iso => addDays(startOfWeek(iso), 5);
const workingDays = (a, b) => { const out = []; let c = a; while (c <= b && out.length < 500) { if (fromISO(c).getDay() !== 0) out.push(c); c = addDays(c, 1); } return out; };
const roundMoney = v => Math.round(v / 1000) * 1000;

async function main() {
  const withDemo = process.argv.includes('--demo');

  if ((await pool.query('SELECT COUNT(*)::INT AS c FROM areas')).rows[0].c === 0) {
    for (const a of org.areas) {
      await pool.query(`INSERT INTO areas (id, code, name, description) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
        [a.id, a.code, a.name, a.description || '']);
    }
    await pool.query(`SELECT setval('areas_id_seq', (SELECT MAX(id) FROM areas))`);
    console.log(`seeded ${org.areas.length} areas`);
  }

  if ((await pool.query('SELECT COUNT(*)::INT AS c FROM clusters')).rows[0].c === 0) {
    for (const c of org.clusters) {
      await pool.query(`INSERT INTO clusters (id, area_id, code, name) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
        [c.id, c.areaId, c.code, c.name]);
    }
    await pool.query(`SELECT setval('clusters_id_seq', (SELECT MAX(id) FROM clusters))`);
    console.log(`seeded ${org.clusters.length} clusters`);
  }

  if ((await pool.query('SELECT COUNT(*)::INT AS c FROM branches')).rows[0].c === 0) {
    for (const b of org.branches) {
      await pool.query(
        `INSERT INTO branches (id, code, name, area_id, cluster_id, tier) VALUES ($1,NULLIF($2,''),$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
        [b.id, b.code || '', b.name, b.areaId, b.clusterId, b.tier]);
    }
    await pool.query(`SELECT setval('branches_id_seq', (SELECT MAX(id) FROM branches))`);
    console.log(`seeded ${org.branches.length} branches`);
  }

  if ((await pool.query('SELECT COUNT(*)::INT AS c FROM kpis')).rows[0].c === 0) {
    const kpis = [
      ['CONV_DEP', 'Conventional Deposit', 'Deposit', 'ETB', 1, true],
      ['IFB_DEP', 'Interest-Free Banking (IFB) Deposit', 'Deposit', 'ETB', 2, true],
      ['LOAN_REC', 'Loan Recovery & Collection', 'Credit & Loans', 'ETB', 3, true],
      ['LOAN_DISB', 'New Loan Disbursement', 'Credit & Loans', 'ETB', 4, true],
      ['NEW_CUST', 'New Customer Acquisition', 'Customer & Growth', 'Count', 5, false],
      ['DIGITAL_TXN', 'Digital Banking Onboarding', 'Digital Banking', 'Count', 6, false],
    ];
    for (const [code, name, category, unit, order, isCurrency] of kpis) {
      await pool.query(
        `INSERT INTO kpis (code, name, category, unit, display_order, is_currency, is_active)
         VALUES ($1,$2,$3,$4,$5,$6,TRUE) ON CONFLICT (code) DO NOTHING`,
        [code, name, category, unit, order, isCurrency]);
    }
    console.log('seeded KPIs');
  }

  await pool.query(
    `INSERT INTO settings (key, value) VALUES ('thresholds', $1) ON CONFLICT (key) DO NOTHING`,
    [JSON.stringify({
      exceededMinPct: 100, onTrackMinVariance: -5, atRiskMinVariance: -15,
      expectedPaceMon: 20, expectedPaceTue: 40, expectedPaceWed: 60,
      expectedPaceThu: 80, expectedPaceFri: 100, expectedPaceSat: 100,
    })]
  );

  const wantUserReseed = process.argv.includes('--users');
  if ((await pool.query('SELECT COUNT(*)::INT AS c FROM users')).rows[0].c === 0 || wantUserReseed) {
    // Wipe existing accounts + links (idempotent full reset of identities)
    await pool.query(`DELETE FROM progress_notes`);
    await pool.query(`DELETE FROM commitment_history`);
    await pool.query(`DELETE FROM cbs_actuals`);
    await pool.query(`DELETE FROM cbs_uploads`);
    await pool.query(`DELETE FROM promise_plans`);
    await pool.query(`DELETE FROM users`);
    await pool.query(`ALTER SEQUENCE users_id_seq RESTART WITH 1`);
    await pool.query(`UPDATE areas SET manager_user_id=NULL`);
    await pool.query(`UPDATE clusters SET officer_user_id=NULL`);
    await pool.query(`UPDATE branches SET manager_user_id=NULL, manager_name=''`);

    const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);
    const adminHash = bcrypt.hashSync(ADMIN_PASSWORD, 10);
    const ins = async (username, fullName, email, role, areaId, clusterId, branchId, pw) => {
      const r = await pool.query(
        `INSERT INTO users (username, password_hash, full_name, email, role, assigned_area_id, assigned_cluster_id, assigned_branch_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [username, pw, fullName, email, role, areaId, clusterId, branchId]);
      return r.rows[0].id;
    };

    // 1. Admin
    await ins('admin', 'Solomon Bekele', 'admin@bank.et', 'ADMIN', null, null, null, adminHash);
    // 2. Regional Director
    await ins('rd.dagnachew', 'Dr. Dagnachew Assefa', 'rd.dagnachew@bank.et', 'REGIONAL_DIRECTOR', null, null, null, hash);

    // 3. Area Managers — login = area code (AREA-01 …)
    for (const a of org.areas) {
      const id = await ins(a.code.toLowerCase(), a.managerName, `${a.code.toLowerCase()}@bank.et`, 'AREA_MANAGER', a.id, null, null, hash);
      await pool.query(`UPDATE areas SET manager_user_id=$1 WHERE id=$2`, [id, a.id]);
    }

    // 4. Cluster Officers — login = cluster code (CL-01 …)
    for (const c of org.clusters) {
      const id = await ins(c.code.toLowerCase(), c.officerName, `${c.code.toLowerCase()}@bank.et`, 'CLUSTER_OFFICER', c.areaId, c.id, null, hash);
      await pool.query(`UPDATE clusters SET officer_user_id=$1 WHERE id=$2`, [id, c.id]);
    }

    // 5. Branch Manager for EVERY branch — login = branch code (e.g. 191932)
    let created = 0;
    for (const b of org.branches) {
      const uname = b.code ? b.code : b.name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
      if (!uname) continue;
      const fullName = `Manager of ${b.name}`;
      const id = await ins(uname, fullName, `bm.${uname}@bank.et`, 'BRANCH_MANAGER', b.areaId, b.clusterId, b.id, hash);
      await pool.query(`UPDATE branches SET manager_user_id=$1, manager_name=$2 WHERE id=$3`, [id, fullName, b.id]);
      created++;
    }
    console.log(`seeded admin + RD + ${org.areas.length} area mgrs + ${org.clusters.length} cluster officers + ${created} branch managers`);
    console.log(`passwords: everyone '${DEMO_PASSWORD}', admin '${ADMIN_PASSWORD}'`);
  }

  if (withDemo) {
    if ((await pool.query('SELECT COUNT(*)::INT AS c FROM promise_plans')).rows[0].c > 0) {
      console.log('demo data already present — skipping');
    } else {
      const today = toISO(new Date());
      const ws = startOfWeek(today), we = endOfWeek(today);
      const wdays = workingDays(ws, we);
      if (wdays.length >= 3) {
        const weeklyByTier = {
          'Grade 1': { conv: 20000000, ifb: 1000000 },
          'Grade 2': { conv: 12000000, ifb: 700000 },
          'Grade 3': { conv: 7000000, ifb: 400000 },
          'Special': { conv: 24000000, ifb: 1400000 },
        };
        const specs = [
          { name: 'Hawassa', convFills: [1.05, 0.63, null], ifbFills: [1.02, null, 0.9] },
          { name: 'Dilla', convFills: [1.18, 1.22, 1.15], ifbFills: [1.1, 1.25, 1.2] },
          { name: 'Shashemene', convFills: [0.98, 1.02, 0.95], ifbFills: [0.95, 1.0, 0.98] },
          { name: 'Abaro', convFills: [0.45, null, null], ifbFills: [null, null, 0.3] },
          { name: 'Abosto', convFills: [0.9, 0.75, null], ifbFills: [0.8, null, 0.7] },
          { name: 'Agarfa', convFills: [1.25, 1.18, 1.3], ifbFills: [1.2, 1.28, 1.15] },
        ];
        // One admin upload batch per business day, created up front
        const dayBatchIds = [];
        for (let di = 0; di < 3 && wdays[di] <= today; di++) {
          const up = await pool.query(
            `INSERT INTO cbs_uploads (file_name, business_date, uploaded_by_user_id, rows_total, rows_accepted, rows_rejected)
             VALUES ($1,$2,(SELECT id FROM users WHERE username='admin'),0,0,0) RETURNING id`,
            [`CBS_Deposit_Export_${wdays[di]}.xlsx`, wdays[di]]);
          dayBatchIds[di] = up.rows[0].id;
        }
        for (const spec of specs) {
          const br = await pool.query(`SELECT * FROM branches WHERE name ILIKE $1 LIMIT 1`, [`%${spec.name}%`]);
          const b = br.rows[0];
          if (!b) continue;
          const base = weeklyByTier[b.tier] || weeklyByTier['Grade 3'];
          const planIds = {};
          for (const [kpiCode, total] of [['CONV_DEP', base.conv], ['IFB_DEP', base.ifb]]) {
            const kpi = await pool.query(`SELECT id FROM kpis WHERE code=$1`, [kpiCode]);
            const dailyTarget = roundMoney(total / wdays.length);
            const pr = await pool.query(
              `INSERT INTO promise_plans (branch_id, kpi_id, period_type, start_date, end_date, total_promised, working_day_count, daily_target, submitted_by_user_id)
               VALUES ($1,$2,'WEEKLY',$3,$4,$5,$6,$7,$8) RETURNING id`,
              [b.id, kpi.rows[0].id, ws, we, total, wdays.length, dailyTarget, b.manager_user_id]);
            planIds[kpiCode] = { id: pr.rows[0].id, dailyTarget };
          }
          const fills = { CONV_DEP: spec.convFills, IFB_DEP: spec.ifbFills };
          for (let di = 0; di < 3; di++) {
            const day = wdays[di];
            if (!day || day > today || !dayBatchIds[di]) continue;
            for (const kpiCode of ['CONV_DEP', 'IFB_DEP']) {
              const mult = fills[kpiCode][di];
              const p = planIds[kpiCode];
              if (mult === null || mult <= 0 || !p) continue;
              await pool.query(
                `INSERT INTO cbs_actuals (date, branch_id, kpi_id, amount, upload_id)
                 VALUES ($1,$2,(SELECT id FROM kpis WHERE code=$3),$4,$5)
                 ON CONFLICT (date, branch_id, kpi_id) DO UPDATE SET amount=EXCLUDED.amount`,
                [day, b.id, kpiCode, roundMoney(p.dailyTarget * mult), dayBatchIds[di]]);
            }
          }
        }
        await pool.query(`
          UPDATE cbs_uploads up SET rows_accepted=(
            SELECT COUNT(*)::INT FROM cbs_actuals a WHERE a.upload_id=up.id
          ), rows_total=(SELECT COUNT(DISTINCT branch_id)::INT FROM cbs_actuals a WHERE a.upload_id=up.id)`);
        console.log('seeded 6-branch demo promises + CBS actuals');
      } else {
        console.log('week too short for demo seed — skipped');
      }
    }
  }

  await pool.end();
  console.log('done.');
}

main().catch(e => { console.error(e); process.exit(1); });
