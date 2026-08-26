const express = require('express');
const { pool } = require('./db.cjs');
const {
  todayISO, resolvePeriodRange, workingDaysBetween, derivePlanStatus, roundMoney,
} = require('./util.cjs');
const { hashPassword, verifyPassword, issueToken, authRequired, roleRequired } = require('./auth.cjs');

const router = express.Router();

// ---------- row mappers (snake_case DB -> camelCase app) ----------
// pg returns DATE cols as Date objects serialized with T00:00:00.000Z — strip to YYYY-MM-DD
const iso10 = (v) => {
  if (!v) return v;
  const s = typeof v === 'string' ? v : new Date(v).toISOString();
  return s.slice(0, 10);
};


const mapUser = u => ({
  id: u.id, username: u.username, fullName: u.full_name, email: u.email, role: u.role,
  assignedAreaId: u.assigned_area_id, assignedClusterId: u.assigned_cluster_id,
  assignedBranchId: u.assigned_branch_id, phone: u.phone || '', isActive: u.is_active,
});
const mapArea = a => ({ id: a.id, code: a.code, name: a.name, managerUserId: a.manager_user_id, description: a.description || '', branchCount: a.branch_count });
const mapCluster = c => ({ id: c.id, areaId: c.area_id, code: c.code, name: c.name, officerUserId: c.officer_user_id, branchCount: c.branch_count });
const mapBranch = b => ({ id: b.id, code: b.code || '', name: b.name, areaId: b.area_id, clusterId: b.cluster_id, tier: b.tier, city: b.city || '', managerUserId: b.manager_user_id, managerName: b.manager_name || '', managerPhone: b.manager_phone || '', isActive: b.is_active });
const mapKpi = k => ({ id: k.id, code: k.code, name: k.name, category: k.category, unit: k.unit, calculationType: k.calculation_type, requiresDailyEntry: k.requires_daily_entry, displayOrder: k.display_order, isActive: k.is_active, description: k.description || '', isCurrency: k.is_currency });
const mapPlan = p => ({
  id: p.id, branchId: p.branch_id, kpiId: p.kpi_id, periodType: p.period_type,
  startDate: iso10(p.start_date), endDate: iso10(p.end_date),
  totalPromised: Number(p.total_promised), workingDayCount: p.working_day_count,
  dailyTarget: Number(p.daily_target), status: derivePlanStatus(p),
  submittedByUserId: p.submitted_by_user_id, submittedByName: p.submitted_by_name || '',
  createdAt: p.created_at,
});
const mapActual = a => ({ id: a.id, date: iso10(a.date), branchId: a.branch_id, kpiId: a.kpi_id, amount: Number(a.amount), uploadId: a.upload_id });
const mapUpload = u => ({ id: u.id, fileName: u.file_name, uploadedByUserId: u.uploaded_by_user_id, uploadedByName: u.uploaded_by_name || '', businessDate: iso10(u.business_date), uploadedAt: u.uploaded_at, rowsTotal: u.rows_total, rowsAccepted: u.rows_accepted, rowsRejected: u.rows_rejected });
const mapNote = n => ({ id: n.id, commitmentId: n.plan_id, authorUserId: n.author_user_id, authorName: n.author_name || '', authorRole: n.author_role || '', noteType: n.note_type, entryDate: iso10(n.entry_date), content: n.content, createdAt: n.created_at });
const mapHistory = h => ({ id: h.id, commitmentId: h.plan_id, oldValue: Number(h.old_value), newValue: Number(h.new_value), changedByUserId: h.changed_by_user_id, changedByName: h.changed_by_name || '', reason: h.reason || '', createdAt: h.created_at });
const mapAudit = l => ({ id: l.id, userId: l.user_id, userName: l.user_name || '', userRole: l.user_role || '', action: l.action, entityType: l.entity_type, entityId: l.entity_id, details: l.details || '', oldState: l.old_state, newState: l.new_state, ipAddress: l.ip_address || '', createdAt: l.created_at });

async function audit(client, req, action, entityType, entityId, details, oldState, newState) {
  const me = req.authUser || {};
  await client.query(
    `INSERT INTO audit_logs (user_id, user_name, user_role, action, entity_type, entity_id, details, old_state, new_state, ip_address)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [me.id || null, `${me.full_name || ''} (${me.role || ''})`.trim(), me.role || null,
     action, entityType, String(entityId), details || '', oldState || null, newState || null, req.ip || '']
  );
}

const DEFAULT_THRESHOLDS = {
  exceededMinPct: 100, onTrackMinVariance: -5, atRiskMinVariance: -15,
  expectedPaceMon: 20, expectedPaceTue: 40, expectedPaceWed: 60,
  expectedPaceThu: 80, expectedPaceFri: 100, expectedPaceSat: 100,
};

async function getThresholds(client) {
  const r = await client.query(`SELECT value FROM settings WHERE key='thresholds'`);
  return r.rows[0] ? r.rows[0].value : DEFAULT_THRESHOLDS;
}

// ================= AUTH =================
router.post('/auth/login', async (req, res) => {
  const { usernameOrEmail, password } = req.body || {};
  if (!usernameOrEmail || !password) return res.status(400).json({ error: 'Username and password required' });
  try {
    const q = String(usernameOrEmail).trim().toLowerCase();
    const r = await pool.query(
      `SELECT * FROM users WHERE LOWER(username)=$1 OR LOWER(email)=$1 LIMIT 1`, [q]
    );
    const user = r.rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    if (!user.is_active) return res.status(403).json({ error: 'Account is deactivated' });
    const mapped = mapUser(user);
    res.json({ token: issueToken(user), user: mapped });
  } catch (e) {
    console.error('login', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ================= CHANGE OWN PASSWORD =================
router.post('/auth/change-password', authRequired, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const client = await pool.connect();
  try {
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    if (!me) return res.status(401).json({ error: 'Not authenticated' });
    if (!currentPassword || !verifyPassword(String(currentPassword), me.password_hash)) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }
    if (!newPassword || String(newPassword).length < 4) {
      return res.status(400).json({ error: 'New password must be at least 4 characters' });
    }
    await client.query(`UPDATE users SET password_hash=$1 WHERE id=$2`, [hashPassword(String(newPassword)), me.id]);
    await audit(client, req, 'PASSWORD_CHANGED', 'users', me.id, `User @${me.username} changed their own password`);
    res.json({ ok: true });
  } catch (e) {
    console.error('change-password', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// ================= BOOTSTRAP =================
router.get('/bootstrap', authRequired, async (req, res) => {
  try {
    const meR = await pool.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    if (!meR.rows[0]) return res.status(401).json({ error: 'Account no longer exists' });

    const [usersR, areasR, clustersR, branchesR, kpisR, plansR, actualsR, uploadsR, notesR, histR, auditR, thresholds] = await Promise.all([
      pool.query(`SELECT * FROM users ORDER BY id`),
      pool.query(`
        SELECT a.*, (SELECT COUNT(*)::INT FROM branches b WHERE b.area_id=a.id AND b.is_active) AS branch_count
        FROM areas a ORDER BY a.id`),
      pool.query(`
        SELECT c.*, (SELECT COUNT(*)::INT FROM branches b WHERE b.cluster_id=c.id AND b.is_active) AS branch_count
        FROM clusters c ORDER BY c.id`),
      pool.query(`SELECT * FROM branches ORDER BY id`),
      pool.query(`SELECT * FROM kpis ORDER BY display_order, id`),
      pool.query(`
        SELECT p.*, u.full_name AS submitted_by_name FROM promise_plans p
        LEFT JOIN users u ON u.id=p.submitted_by_user_id
        ORDER BY p.start_date DESC, p.id DESC`),
      pool.query(`SELECT * FROM cbs_actuals ORDER BY date DESC`),
      pool.query(`
        SELECT up.*, us.full_name AS uploaded_by_name FROM cbs_uploads up
        LEFT JOIN users us ON us.id=up.uploaded_by_user_id
        ORDER BY up.uploaded_at DESC`),
      pool.query(`SELECT * FROM progress_notes ORDER BY created_at DESC`),
      pool.query(`SELECT * FROM commitment_history ORDER BY created_at DESC`),
      pool.query(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 300`),
      Promise.resolve(getThresholds(pool)),
    ]);

    res.json({
      user: mapUser(meR.rows[0]),
      users: usersR.rows.map(mapUser),
      areas: areasR.rows.map(mapArea),
      clusters: clustersR.rows.map(mapCluster),
      branches: branchesR.rows.map(mapBranch),
      kpis: kpisR.rows.map(mapKpi),
      promisePlans: plansR.rows.map(mapPlan),
      cbsActuals: actualsR.rows.map(mapActual),
      cbsUploads: uploadsR.rows.map(mapUpload),
      notes: notesR.rows.map(mapNote),
      histories: histR.rows.map(mapHistory),
      auditLogs: auditR.rows.map(mapAudit),
      thresholds,
    });
  } catch (e) {
    console.error('bootstrap', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ================= PROMISE PLANS =================
router.post('/plans', roleRequired('BRANCH_MANAGER', 'ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { branchId, kpiId, anchorDate, periodType, totalPromised } = req.body || {};
  const client = await pool.connect();
  try {
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    let targetBranchId = parseInt(branchId, 10);
    // Branch Managers can only promise for their own branch
    if (me.role === 'BRANCH_MANAGER') {
      if (!me.assigned_branch_id || me.assigned_branch_id !== targetBranchId) {
        return res.status(403).json({ error: 'You can only submit promises for your own branch' });
      }
    }
    const kpiR = await client.query(`SELECT * FROM kpis WHERE id=$1 AND is_active=TRUE`, [kpiId]);
    if (!kpiR.rows[0]) return res.status(400).json({ error: 'Unknown or inactive KPI' });
    const amount = Number(totalPromised);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Promised amount must be greater than zero' });
    if (!['WEEKLY', 'MONTHLY'].includes(periodType)) return res.status(400).json({ error: 'Invalid period type' });

    const range = resolvePeriodRange(String(anchorDate || todayISO()), periodType);
    const wdays = workingDaysBetween(range.startDate, range.endDate);
    if (!wdays.length) return res.status(400).json({ error: 'The selected window has no working days' });

    const dailyTarget = kpiR.rows[0].is_currency === false
      ? Math.max(1, Math.round(amount / wdays.length))
      : roundMoney(amount / wdays.length);

    // Upsert open plan for same window
    const existing = await client.query(
      `SELECT p.* FROM promise_plans p
       WHERE p.branch_id=$1 AND p.kpi_id=$2 AND p.period_type=$3 AND p.start_date=$4 AND p.end_date=$5`,
      [targetBranchId, kpiId, periodType, range.startDate, range.endDate]
    );

    let saved;
    if (existing.rows.length && derivePlanStatus(existing.rows[0]) === 'Open') {
      const old = existing.rows[0];
      const upd = await client.query(
        `UPDATE promise_plans SET total_promised=$1, working_day_count=$2, daily_target=$3, submitted_by_user_id=$4, created_at=NOW()
         WHERE id=$5 RETURNING *`,
        [amount, wdays.length, dailyTarget, req.userId, old.id]
      );
      saved = upd.rows[0];
      await audit(client, req, 'PROMISE_PLAN_UPDATED', 'promise_plans', saved.id,
        `Updated ${periodType.toLowerCase()} promise to ${amount.toLocaleString()} over ${wdays.length} working days`,
        JSON.stringify({ total: Number(old.total_promised) }), JSON.stringify({ total: amount }));
    } else {
      const ins = await client.query(
        `INSERT INTO promise_plans (branch_id, kpi_id, period_type, start_date, end_date, total_promised, working_day_count, daily_target, submitted_by_user_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [targetBranchId, kpiId, periodType, range.startDate, range.endDate, amount, wdays.length, dailyTarget, req.userId]
      );
      saved = ins.rows[0];
      await audit(client, req, 'PROMISE_PLAN_CREATED', 'promise_plans', saved.id,
        `New ${periodType.toLowerCase()} promise: ${amount.toLocaleString()} split into ${wdays.length} daily targets of ${dailyTarget.toLocaleString()} (Sundays excluded)`);
    }

    const full = await client.query(
      `SELECT p.*, u.full_name AS submitted_by_name FROM promise_plans p LEFT JOIN users u ON u.id=p.submitted_by_user_id WHERE p.id=$1`,
      [saved.id]
    );
    res.json({ plan: mapPlan(full.rows[0]), updated: existing.rows.length > 0 });
  } catch (e) {
    console.error('plans', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

router.post('/plans/:id/revise', roleRequired('BRANCH_MANAGER', 'ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const planId = parseInt(req.params.id, 10);
  const newValue = Number(req.body?.newValue);
  const reason = String(req.body?.reason || '').trim();
  const client = await pool.connect();
  try {
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    const planR = await client.query(`SELECT * FROM promise_plans WHERE id=$1`, [planId]);
    const plan = planR.rows[0];
    if (!plan) return res.status(404).json({ error: 'Promise not found' });
    if (me.role === 'BRANCH_MANAGER' && me.assigned_branch_id !== plan.branch_id) {
      return res.status(403).json({ error: 'Not your branch' });
    }
    if (derivePlanStatus(plan) === 'Closed') return res.status(400).json({ error: 'Closed promises cannot be revised' });
    if (!Number.isFinite(newValue) || newValue <= 0) return res.status(400).json({ error: 'Invalid new amount' });
    if (reason.length < 8) return res.status(400).json({ error: 'A justification reason is required (min 8 characters)' });

    const kpiR = await client.query(`SELECT is_currency FROM kpis WHERE id=$1`, [plan.kpi_id]);
    const dailyTarget = kpiR.rows[0]?.is_currency === false
      ? Math.max(1, Math.round(newValue / plan.working_day_count))
      : roundMoney(newValue / plan.working_day_count);

    const upd = await client.query(
      `UPDATE promise_plans SET total_promised=$1, daily_target=$2 WHERE id=$3 RETURNING *`,
      [newValue, dailyTarget, planId]
    );
    const hist = await client.query(
      `INSERT INTO commitment_history (plan_id, old_value, new_value, changed_by_user_id, changed_by_name, reason)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [planId, plan.total_promised, newValue, req.userId, me.full_name, reason]
    );
    await audit(client, req, 'PROMISE_PLAN_REVISED', 'promise_plans', planId,
      `Revised from ${Number(plan.total_promised).toLocaleString()} to ${newValue.toLocaleString()}. Reason: ${reason}`,
      JSON.stringify({ total: Number(plan.total_promised) }), JSON.stringify({ total: newValue }));

    const full = await client.query(
      `SELECT p.*, u.full_name AS submitted_by_name FROM promise_plans p LEFT JOIN users u ON u.id=p.submitted_by_user_id WHERE p.id=$1`, [planId]);
    res.json({
      plan: mapPlan(full.rows[0]),
      history: mapHistory(hist.rows[0]),
    });
  } catch (e) {
    console.error('revise', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// ================= CBS UPLOADS =================
router.post('/cbs/upload', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { fileName, rows } = req.body || {};
  if (!Array.isArray(rows) || rows.length === 0) return res.status(400).json({ error: 'No rows provided' });
  const client = await pool.connect();
  try {
    // Server-side re-validation against the master data (never trust the browser)
    const branchesR = await client.query(`SELECT * FROM branches`);
    const kpisR = await client.query(`SELECT * FROM kpis WHERE is_active=TRUE`);
    const byCode = new Map(branchesR.rows.filter(b => b.code).map(b => [b.code, b]));
    const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const byName = new Map(branchesR.rows.map(b => [norm(b.name), b]));

    const accepted = [];
    const rejected = [];
    rows.forEach((row, idx) => {
      const identifier = `${row.name || '?'}${row.code ? ` (${row.code})` : ''}`;
      if (!row.date || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
        rejected.push({ rowIndex: row.rowIndex || idx + 1, identifier, reason: 'Missing or invalid date' });
        return;
      }
      let branch = null;
      if (row.code && row.code !== '0') {
        const byC = byCode.get(String(row.code));
        if (!byC) { rejected.push({ rowIndex: row.rowIndex || idx + 1, identifier, reason: `Unknown branch code "${row.code}"` }); return; }
        if (norm(byC.name) !== norm(row.name)) {
          rejected.push({ rowIndex: row.rowIndex || idx + 1, identifier, reason: `Name does not match code ${row.code} (expected "${byC.name}")` });
          return;
        }
        branch = byC;
      } else {
        const byN = byName.get(norm(row.name));
        if (!byN) { rejected.push({ rowIndex: row.rowIndex || idx + 1, identifier, reason: 'Branch not found in master list' }); return; }
        branch = byN;
      }
      const values = row.values || {};
      Object.keys(values).forEach(kpiCode => {
        const kpi = kpisR.rows.find(k => k.code === kpiCode);
        const amount = Number(values[kpiCode]);
        if (kpi && Number.isFinite(amount)) {
          accepted.push({ date: row.date, branchId: branch.id, kpiId: kpi.id, amount });
        }
      });
    });

    const batchR = await client.query(
      `INSERT INTO cbs_uploads (file_name, business_date, uploaded_by_user_id, rows_total, rows_accepted, rows_rejected)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [String(fileName || '').slice(0, 200), accepted[0]?.date || todayISO(), req.userId, rows.length, accepted.length, rejected.length]
    );
    const batch = batchR.rows[0];

    for (const a of accepted) {
      await client.query(
        `INSERT INTO cbs_actuals (date, branch_id, kpi_id, amount, upload_id)
         VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (date, branch_id, kpi_id)
         DO UPDATE SET amount=EXCLUDED.amount, upload_id=EXCLUDED.upload_id`,
        [a.date, a.branchId, a.kpiId, a.amount, batch.id]
      );
    }

    await audit(client, req, 'CBS_FILE_UPLOADED', 'cbs_uploads', batch.id,
      `Uploaded "${fileName}": ${accepted.length} figures accepted, ${rejected.length} rows rejected`);

    const fullBatch = await client.query(
      `SELECT up.*, us.full_name AS uploaded_by_name FROM cbs_uploads up LEFT JOIN users us ON us.id=up.uploaded_by_user_id WHERE up.id=$1`, [batch.id]);

    res.json({
      batch: mapUpload(fullBatch.rows[0]),
      acceptedCount: accepted.length,
      rejected: rejected,
    });
  } catch (e) {
    console.error('cbs/upload', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

router.delete('/cbs/upload/:id', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const client = await pool.connect();
  try {
    const b = await client.query(`SELECT * FROM cbs_uploads WHERE id=$1`, [id]);
    if (!b.rows[0]) return res.status(404).json({ error: 'Batch not found' });
    await client.query(`DELETE FROM cbs_actuals WHERE upload_id=$1`, [id]);
    await client.query(`DELETE FROM cbs_uploads WHERE id=$1`, [id]);
    await audit(client, req, 'CBS_UPLOAD_DELETED', 'cbs_uploads', id,
      `Removed upload "${b.rows[0].file_name}" and its figures`);
    res.json({ ok: true });
  } catch (e) {
    console.error('cbs/delete', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// ================= NOTES =================
router.post('/notes', authRequired, async (req, res) => {
  const { planId, content } = req.body || {};
  const client = await pool.connect();
  try {
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    const planR = await client.query(`SELECT * FROM promise_plans WHERE id=$1`, [parseInt(planId, 10)]);
    const plan = planR.rows[0];
    if (!plan) return res.status(404).json({ error: 'Promise not found' });
    if (!content || !String(content).trim()) return res.status(400).json({ error: 'Note content required' });

    let noteType;
    if (me.role === 'REGIONAL_DIRECTOR') noteType = 'EXECUTIVE_FLAG';
    else if (['AREA_MANAGER', 'AREA_CLUSTER', 'CLUSTER_OFFICER'].includes(me.role)) noteType = 'SUPERVISOR_FOLLOW_UP';
    else if (me.role === 'BRANCH_MANAGER') {
      if (me.assigned_branch_id !== plan.branch_id) return res.status(403).json({ error: 'Not your branch' });
      noteType = 'BRANCH_MANAGER_NOTE';
    } else noteType = 'SUPERVISOR_FOLLOW_UP'; // admins

    const ins = await client.query(
      `INSERT INTO progress_notes (plan_id, author_user_id, author_name, author_role, note_type, entry_date, content)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [plan.id, me.id, me.full_name, me.role, noteType, todayISO(), String(content).trim()]
    );
    await audit(client, req, 'NOTE_ADDED', 'progress_notes', plan.id,
      `${noteType}: "${String(content).trim().slice(0, 120)}"`);
    res.json({ note: mapNote(ins.rows[0]) });
  } catch (e) {
    console.error('notes', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// ================= USERS (Admin) =================
router.post('/users', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { username, fullName, email, password, role, phone, assignedAreaId, assignedClusterId, assignedBranchId } = req.body || {};
  const client = await pool.connect();
  try {
    if (!username || !fullName || !email || !password || !role) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    const ALLOWED = ['ADMIN', 'REGIONAL_DIRECTOR', 'AREA_MANAGER', 'AREA_CLUSTER', 'CLUSTER_OFFICER', 'BRANCH_MANAGER'];
    if (!ALLOWED.includes(role)) return res.status(400).json({ error: 'Invalid role' });
    if (String(password).length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters' });

    const dup = await client.query(`SELECT id FROM users WHERE LOWER(username)=LOWER($1) OR LOWER(email)=LOWER($2)`, [username, email]);
    if (dup.rows.length) return res.status(409).json({ error: 'Username or email already exists' });

    let areaId = assignedAreaId ? parseInt(assignedAreaId, 10) : null;
    let clusterId = assignedClusterId ? parseInt(assignedClusterId, 10) : null;
    let branchId = assignedBranchId ? parseInt(assignedBranchId, 10) : null;

    if (role === 'AREA_MANAGER') {
      if (!areaId) return res.status(400).json({ error: 'Select an Area for this Area Manager' });
      const taken = await client.query(
        `SELECT id, full_name FROM users WHERE role='AREA_MANAGER' AND assigned_area_id=$1 LIMIT 1`, [areaId]);
      if (taken.rows.length) return res.status(409).json({ error: `Area already has a manager (${taken.rows[0].full_name})` });
    }
    if (role === 'AREA_CLUSTER' || role === 'CLUSTER_OFFICER') {
      if (!clusterId) return res.status(400).json({ error: 'Select a Cluster for this officer' });
      const cl = await client.query(`SELECT * FROM clusters WHERE id=$1`, [clusterId]);
      if (!cl.rows.length) return res.status(400).json({ error: 'Cluster not found' });
      areaId = cl.rows[0].area_id;
      const taken = await client.query(
        `SELECT id, full_name FROM users WHERE role IN ('AREA_CLUSTER','CLUSTER_OFFICER') AND assigned_cluster_id=$1 LIMIT 1`, [clusterId]);
      if (taken.rows.length) return res.status(409).json({ error: `Cluster already has an officer (${taken.rows[0].full_name})` });
    }
    if (role === 'BRANCH_MANAGER') {
      if (!branchId) return res.status(400).json({ error: 'Select a Branch for this manager' });
      const br = await client.query(`SELECT * FROM branches WHERE id=$1`, [branchId]);
      if (!br.rows.length) return res.status(400).json({ error: 'Branch not found' });
      if (br.rows[0].manager_user_id) return res.status(409).json({ error: 'Branch already has a manager' });
      areaId = br.rows[0].area_id;
      clusterId = br.rows[0].cluster_id;
    }

    const ins = await client.query(
      `INSERT INTO users (username, password_hash, full_name, email, role, phone, assigned_area_id, assigned_cluster_id, assigned_branch_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [String(username).trim(), hashPassword(password), String(fullName).trim(), String(email).trim(), role, phone || '', areaId, clusterId, branchId]
    );
    const u = ins.rows[0];

    // Link back so the org tree stays consistent
    if (role === 'AREA_MANAGER') await client.query(`UPDATE areas SET manager_user_id=$1 WHERE id=$2`, [u.id, areaId]);
    if (role === 'AREA_CLUSTER' || role === 'CLUSTER_OFFICER') await client.query(`UPDATE clusters SET officer_user_id=$1 WHERE id=$2`, [u.id, clusterId]);
    if (role === 'BRANCH_MANAGER') await client.query(`UPDATE branches SET manager_user_id=$1, manager_name=$2 WHERE id=$3 AND manager_user_id IS NULL`, [u.id, u.full_name, branchId]);

    await audit(client, req, 'USER_CREATED', 'users', u.id, `Created ${role} "${fullName}" (@${username})`);
    res.json({ user: mapUser(u) });
  } catch (e) {
    console.error('users/create', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

router.patch('/users/:id', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { isActive, password, fullName, phone, username, email } = req.body || {};
  const client = await pool.connect();
  try {
    const cur = await client.query(`SELECT * FROM users WHERE id=$1`, [id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'User not found' });
    const before = cur.rows[0];
    if (before.role === 'SUPER_ADMIN' && isActive === false) {
      return res.status(400).json({ error: 'Cannot deactivate the super admin' });
    }

    // uniqueness checks for the mutable identity fields
    if (username && String(username).trim().toLowerCase() !== before.username.toLowerCase()) {
      const u = String(username).trim();
      if (!/^[\w.-]+$/.test(u)) return res.status(400).json({ error: 'Username can only contain letters, numbers, dots, dashes' });
      const dup = await client.query(`SELECT id FROM users WHERE LOWER(username)=LOWER($1) AND id<>$2`, [u, id]);
      if (dup.rows.length) return res.status(409).json({ error: 'Username already taken' });
    }
    if (email && String(email).trim().toLowerCase() !== before.email.toLowerCase()) {
      const e = String(email).trim();
      const dup = await client.query(`SELECT id FROM users WHERE LOWER(email)=LOWER($1) AND id<>$2`, [e, id]);
      if (dup.rows.length) return res.status(409).json({ error: 'Email already in use' });
    }

    const upd = await client.query(
      `UPDATE users SET
        is_active = COALESCE($1, is_active),
        password_hash = COALESCE($2, password_hash),
        full_name = COALESCE($3, full_name),
        phone = COALESCE($4, phone),
        username = COALESCE($5, username),
        email = COALESCE($6, email)
       WHERE id=$7 RETURNING *`,
      [typeof isActive === 'boolean' ? isActive : null,
       password ? hashPassword(String(password)) : null,
       fullName ? String(fullName).trim() : null,
       phone !== undefined ? String(phone).trim() : null,
       username ? String(username).trim() : null,
       email ? String(email).trim() : null,
       id]
    );
    const after = upd.rows[0];

    // keep the denormalized branch manager name in sync
    if (after.role === 'BRANCH_MANAGER' && before.full_name !== after.full_name) {
      await client.query(`UPDATE branches SET manager_name=$1 WHERE manager_user_id=$2`, [after.full_name, after.id]);
    }

    const changes = [];
    if (before.full_name !== after.full_name) changes.push(`name "${before.full_name}" → "${after.full_name}"`);
    if (before.username !== after.username) changes.push(`username @${before.username} → @${after.username}`);
    if (before.email !== after.email) changes.push(`email ${before.email} → ${after.email}`);
    if (typeof isActive === 'boolean' && before.is_active !== after.is_active) changes.push(`active=${after.is_active}`);
    if (password) changes.push('password reset');

    await audit(client, req, 'USER_UPDATED', 'users', id,
      `Updated account @${after.username}${changes.length ? ': ' + changes.join(', ') : ''}`);
    res.json({ user: mapUser(after) });
  } catch (e) {
    console.error('users/update', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// Delete a user account (Admin) — unlinks their area/cluster/branch assignment first
router.delete('/users/:id', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const client = await pool.connect();
  try {
    const cur = await client.query(`SELECT * FROM users WHERE id=$1`, [id]);
    const u = cur.rows[0];
    if (!u) return res.status(404).json({ error: 'User not found' });
    if (u.id === req.userId) return res.status(400).json({ error: 'You cannot delete your own account' });
    if (u.role === 'SUPER_ADMIN') return res.status(400).json({ error: 'Cannot delete the super admin' });

    await client.query(`UPDATE areas SET manager_user_id=NULL WHERE manager_user_id=$1`, [id]);
    await client.query(`UPDATE clusters SET officer_user_id=NULL WHERE officer_user_id=$1`, [id]);
    await client.query(`UPDATE branches SET manager_user_id=NULL, manager_name='' WHERE manager_user_id=$1`, [id]);

    await client.query(`DELETE FROM users WHERE id=$1`, [id]);
    await audit(client, req, 'USER_DELETED', 'users', id,
      `Deleted ${u.role} "${u.full_name}" (@${u.username}) — assignment freed for reassignment`);
    res.json({ ok: true });
  } catch (e) {
    console.error('users/delete', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// ================= KPIs (Admin) =================
router.post('/kpis', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { code, name, category, unit, description, displayOrder, isCurrency } = req.body || {};
  const client = await pool.connect();
  try {
    if (!code || !name) return res.status(400).json({ error: 'Code and name required' });
    const dup = await client.query(`SELECT id FROM kpis WHERE UPPER(code)=UPPER($1)`, [code]);
    if (dup.rows.length) return res.status(409).json({ error: 'KPI code already exists' });
    const ins = await client.query(
      `INSERT INTO kpis (code, name, category, unit, calculation_type, requires_daily_entry, display_order, is_active, description, is_currency)
       VALUES ($1,$2,$3,$4,'SUM_DAILY',TRUE,$5,TRUE,$6,$7) RETURNING *`,
      [code.trim(), name.trim(), category || 'Deposit', unit || 'ETB',
       Number.isFinite(displayOrder) ? displayOrder : 99, description || '', isCurrency !== false]
    );
    await audit(client, req, 'KPI_CREATED', 'kpis', ins.rows[0].id, `Created KPI ${name} (${code})`);
    res.json({ kpi: mapKpi(ins.rows[0]) });
  } catch (e) {
    console.error('kpis/create', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

router.patch('/kpis/:id', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { isActive, name, description } = req.body || {};
  const client = await pool.connect();
  try {
    const cur = await client.query(`SELECT * FROM kpis WHERE id=$1`, [id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'KPI not found' });
    if (isActive === false) {
      const activeCount = await client.query(`SELECT COUNT(*)::INT AS c FROM kpis WHERE is_active=TRUE`);
      if (activeCount.rows[0].c <= 1) return res.status(400).json({ error: 'Cannot deactivate the last active KPI' });
    }
    const upd = await client.query(
      `UPDATE kpis SET is_active=COALESCE($1, is_active), name=COALESCE($2, name), description=COALESCE($3, description) WHERE id=$4 RETURNING *`,
      [typeof isActive === 'boolean' ? isActive : null, name || null, description || null, id]
    );
    await audit(client, req, 'KPI_UPDATED', 'kpis', id,
      `Updated KPI ${upd.rows[0].name}${typeof isActive === 'boolean' ? ` (active=${isActive})` : ''}`);
    res.json({ kpi: mapKpi(upd.rows[0]) });
  } catch (e) {
    console.error('kpis/update', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// ================= THRESHOLDS (Admin) =================
router.put('/thresholds', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query(
      `INSERT INTO settings (key, value) VALUES ('thresholds', $1)
       ON CONFLICT (key) DO UPDATE SET value=$1`,
      [JSON.stringify(req.body)]
    );
    await audit(client, req, 'THRESHOLDS_UPDATED', 'system_settings', 'GLOBAL', 'Updated performance thresholds');
    res.json({ thresholds: req.body });
  } catch (e) {
    console.error('thresholds', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// ================= AUDIT =================
router.get('/audit', roleRequired('ADMIN', 'SUPER_ADMIN', 'REGIONAL_DIRECTOR'), async (req, res) => {
  const r = await pool.query(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 500`);
  res.json({ logs: r.rows.map(mapAudit) });
});

// ================= DEMO RESEED (Admin) =================
router.post('/demo/reseed', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query(`DELETE FROM progress_notes`);
    await client.query(`DELETE FROM commitment_history`);
    await client.query(`DELETE FROM cbs_actuals`);
    await client.query(`DELETE FROM cbs_uploads`);
    await client.query(`DELETE FROM promise_plans`);
    await audit(client, req, 'DEMO_RESEED', 'system_settings', 'GLOBAL', 'Cleared all promise/CBS demo data');
    res.json({ ok: true });
  } catch (e) {
    console.error('reseed', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

module.exports = router;
