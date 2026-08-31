const express = require('express');
const { pool } = require('./db.cjs');
const {
  todayISO, resolvePeriodRange, workingDaysBetween, derivePlanStatus, roundMoney,
  toISODate, fromISODate, addDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth,
} = require('./util.cjs');
const { hashPassword, verifyPassword, issueToken, authRequired, roleRequired } = require('./auth.cjs');
const { uploadAvatar, uploadBranchPhoto, uploadAreaPhoto, uploadClusterPhoto } = require('./upload.cjs');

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
  profilePicture: u.profile_picture || '',
});
const mapArea = a => ({ id: a.id, code: a.code, name: a.name, managerUserId: a.manager_user_id, description: a.description || '', branchCount: a.branch_count, isActive: a.is_active !== false, managerPhoto: a.manager_photo || '' });
const mapCluster = c => ({ id: c.id, areaId: c.area_id, code: c.code, name: c.name, officerUserId: c.officer_user_id, branchCount: c.branch_count, isActive: c.is_active !== false, officerPhoto: c.officer_photo || '' });
const mapBranch = b => ({ id: b.id, code: b.code || '', name: b.name, areaId: b.area_id, clusterId: b.cluster_id, tier: b.tier, city: b.city || '', managerUserId: b.manager_user_id, managerName: b.manager_name || '', managerPhone: b.manager_phone || '', isActive: b.is_active, managerPhoto: b.manager_photo || '' });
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

// Public, minimal directory for the login screen (no auth required).
// Exposes only id / fullName / username / role — identical to what the login tiles already show.
router.get('/directory', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM users ORDER BY id');
    res.json({
      users: r.rows.map(mapUser).map(u => ({
        id: u.id,
        fullName: u.fullName,
        username: u.username,
        role: u.role,
        isActive: u.isActive,
      })),
    });
  } catch (e) {
    res.status(500).json({ error: 'Failed to load directory' });
  }
});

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

    const [usersR, areasR, clustersR, branchesR, kpisR, plansR, actualsR, uploadsR, notesR, histR, auditR, juneR, thresholds] = await Promise.all([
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
      pool.query(`SELECT branch_id, balance FROM branch_june_baseline WHERE kpi_id IS NULL AND as_of = '2026-06-30'`),
      Promise.resolve(getThresholds(pool)),
    ]);

    const juneBaseline = {};
    juneR.rows.forEach(r => { juneBaseline[r.branch_id] = Number(r.balance); });

    res.json({
      user: mapUser(meR.rows[0]),
      users: usersR.rows.map(mapUser),
      areas: areasR.rows.map(mapArea),
      clusters: clustersR.rows.map(mapCluster),
      branches: branchesR.rows.map(mapBranch),
      kpis: kpisR.rows.map(mapKpi),
      promisePlans: plansR.rows.map(mapPlan),
      cbsActuals: actualsR.rows.map(mapActual),
      juneBaseline,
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

// ================= SELF PROFILE (text fields) =================
router.patch('/profile', authRequired, async (req, res) => {
  const { fullName, email, phone } = req.body || {};
  const client = await pool.connect();
  try {
    const cur = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'User not found' });
    const before = cur.rows[0];
    if (email && String(email).trim().toLowerCase() !== before.email.toLowerCase()) {
      const dup = await client.query(`SELECT id FROM users WHERE LOWER(email)=LOWER($1) AND id<>$2`, [String(email).trim(), req.userId]);
      if (dup.rows.length) return res.status(409).json({ error: 'Email already in use' });
    }
    const upd = await client.query(
      `UPDATE users SET full_name=COALESCE($1, full_name), email=COALESCE($2, email), phone=COALESCE($3, phone) WHERE id=$4 RETURNING *`,
      [fullName ? String(fullName).trim() : null, email ? String(email).trim() : null, phone !== undefined ? String(phone).trim() : null, req.userId]
    );
    const after = upd.rows[0];
    // keep branch manager name in sync
    if (after.role === 'BRANCH_MANAGER' && before.full_name !== after.full_name) {
      await client.query(`UPDATE branches SET manager_name=$1 WHERE manager_user_id=$2`, [after.full_name, after.id]);
    }
    await audit(client, req, 'PROFILE_UPDATED', 'users', after.id, `Updated own profile (name/email/phone)`);
    res.json({ user: mapUser(after) });
  } catch (e) {
    console.error('profile/update', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// ================= IMAGE UPLOADS =================
router.post('/profile/avatar', authRequired, uploadAvatar.single('file'), async (req, res) => {
  const client = await pool.connect();
  try {
    if (!req.file) return res.status(400).json({ error: 'No image file provided' });
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    let targetId = req.userId;
    if (req.body.userId && (me.role === 'ADMIN' || me.role === 'SUPER_ADMIN')) targetId = parseInt(req.body.userId, 10);
    const url = `/uploads/avatars/${req.file.filename}`;
    await client.query(`UPDATE users SET profile_picture=$1 WHERE id=$2`, [url, targetId]);
    await audit(client, req, 'PROFILE_PHOTO_UPDATED', 'users', targetId, `Updated profile photo`);
    const u = (await client.query(`SELECT * FROM users WHERE id=$1`, [targetId])).rows[0];
    res.json({ url, user: mapUser(u) });
  } catch (e) {
    console.error('profile/avatar', e);
    res.status(500).json({ error: e.message || 'Server error' });
  } finally {
    client.release();
  }
});

router.delete('/profile/avatar', authRequired, async (req, res) => {
  const client = await pool.connect();
  try {
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    let targetId = req.userId;
    if (req.query.userId && (me.role === 'ADMIN' || me.role === 'SUPER_ADMIN')) targetId = parseInt(req.query.userId, 10);
    await client.query(`UPDATE users SET profile_picture='' WHERE id=$1`, [targetId]);
    const u = (await client.query(`SELECT * FROM users WHERE id=$1`, [targetId])).rows[0];
    await audit(client, req, 'PROFILE_PHOTO_REMOVED', 'users', targetId, `Removed profile photo`);
    res.json({ user: mapUser(u) });
  } catch (e) {
    console.error('profile/avatar/delete', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// Branch manager photo (cluster officers for their cluster, admins for all)
router.post('/branches/:id/photo', authRequired, uploadBranchPhoto.single('file'), async (req, res) => {
  const client = await pool.connect();
  try {
    if (!req.file) return res.status(400).json({ error: 'No image file provided' });
    const branchId = parseInt(req.params.id, 10);
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    const br = await client.query(`SELECT * FROM branches WHERE id=$1`, [branchId]);
    if (!br.rows[0]) return res.status(404).json({ error: 'Branch not found' });
    const b = br.rows[0];
    const allowed = me.role === 'ADMIN' || me.role === 'SUPER_ADMIN'
      || ((me.role === 'CLUSTER_OFFICER' || me.role === 'AREA_CLUSTER') && b.cluster_id === me.assigned_cluster_id)
      || (me.role === 'AREA_MANAGER' && b.area_id === me.assigned_area_id);
    if (!allowed) return res.status(403).json({ error: 'You can only manage branches in your scope' });
    const url = `/uploads/branches/${req.file.filename}`;
    await client.query(`UPDATE branches SET manager_photo=$1 WHERE id=$2`, [url, branchId]);
    await audit(client, req, 'BRANCH_PHOTO_UPDATED', 'branches', branchId, `Updated branch manager photo`);
    res.json({ url });
  } catch (e) {
    console.error('branches/photo', e);
    res.status(500).json({ error: e.message || 'Server error' });
  } finally {
    client.release();
  }
});

router.delete('/branches/:id/photo', authRequired, async (req, res) => {
  const client = await pool.connect();
  try {
    const branchId = parseInt(req.params.id, 10);
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    const br = await client.query(`SELECT * FROM branches WHERE id=$1`, [branchId]);
    if (!br.rows[0]) return res.status(404).json({ error: 'Branch not found' });
    const b = br.rows[0];
    const allowed = me.role === 'ADMIN' || me.role === 'SUPER_ADMIN'
      || ((me.role === 'CLUSTER_OFFICER' || me.role === 'AREA_CLUSTER') && b.cluster_id === me.assigned_cluster_id)
      || (me.role === 'AREA_MANAGER' && b.area_id === me.assigned_area_id);
    if (!allowed) return res.status(403).json({ error: 'You can only manage branches in your scope' });
    await client.query(`UPDATE branches SET manager_photo='' WHERE id=$1`, [branchId]);
    await audit(client, req, 'BRANCH_PHOTO_REMOVED', 'branches', branchId, `Removed branch manager photo`);
    res.json({ ok: true });
  } catch (e) {
    console.error('branches/photo/delete', e);
    res.status(500).json({ error: e.message || 'Server error' });
  } finally {
    client.release();
  }
});

// ================= AREAS CRUD (Admin) =================
router.post('/areas', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { name, code, description, managerUserId } = req.body || {};
  if (!name || !name.trim()) return res.status(400).json({ error: 'Area name is required' });
  const client = await pool.connect();
  try {
    const ins = await client.query(
      `INSERT INTO areas (code, name, manager_user_id, description, is_active) VALUES ($1,$2,$3,$4,TRUE) RETURNING *`,
      [code ? String(code).trim() : null, String(name).trim(), managerUserId ? parseInt(managerUserId, 10) : null, description || '']
    );
    const a = ins.rows[0];
    if (managerUserId) await client.query(`UPDATE users SET assigned_area_id=$1 WHERE id=$2 AND role='AREA_MANAGER'`, [a.id, parseInt(managerUserId, 10)]);
    await audit(client, req, 'AREA_CREATED', 'areas', a.id, `Created area "${a.name}"`);
    res.json({ area: mapArea({ ...a, branch_count: 0 }) });
  } catch (e) { console.error('areas/create', e); res.status(500).json({ error: 'Server error' }); }
  finally { client.release(); }
});

router.patch('/areas/:id', roleRequired('ADMIN', 'SUPER_ADMIN', 'AREA_MANAGER'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { name, code, description, managerUserId, isActive } = req.body || {};
  const client = await pool.connect();
  try {
    const cur = await client.query(`SELECT * FROM areas WHERE id=$1`, [id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'Area not found' });
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    if (me.role === 'AREA_MANAGER' && cur.rows[0].id !== me.assigned_area_id) return res.status(403).json({ error: 'You can only manage your own area' });
    const upd = await client.query(
      `UPDATE areas SET name=COALESCE($1,name), code=COALESCE($2,code), description=COALESCE($3,description), manager_user_id=COALESCE($4,manager_user_id), is_active=COALESCE($5,is_active) WHERE id=$6 RETURNING *`,
      [name ? String(name).trim() : null, code !== undefined ? (code ? String(code).trim() : null) : null, description !== undefined ? String(description) : null, managerUserId !== undefined ? (managerUserId ? parseInt(managerUserId, 10) : null) : null, typeof isActive === 'boolean' ? isActive : null, id]
    );
    const a = upd.rows[0];
    if (managerUserId !== undefined) {
      await client.query(`UPDATE users SET assigned_area_id=$1 WHERE id=$2 AND role='AREA_MANAGER'`, [a.id, parseInt(managerUserId, 10)]);
    }
    await audit(client, req, 'AREA_UPDATED', 'areas', id, `Updated area "${a.name}"`);
    res.json({ area: mapArea({ ...a, branch_count: cur.rows[0].branch_count }) });
  } catch (e) { console.error('areas/update', e); res.status(500).json({ error: 'Server error' }); }
  finally { client.release(); }
});

router.delete('/areas/:id', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const client = await pool.connect();
  try {
    const kids = await client.query(`SELECT COUNT(*)::INT AS n FROM clusters WHERE area_id=$1 AND is_active`, [id]);
    if (kids.rows[0].n > 0) return res.status(400).json({ error: 'Cannot delete area with active clusters. Reassign or deactivate them first.' });
    await client.query(`UPDATE areas SET is_active=FALSE WHERE id=$1`, [id]);
    await audit(client, req, 'AREA_DELETED', 'areas', id, `Soft-deleted area #${id}`);
    res.json({ ok: true });
  } catch (e) { console.error('areas/delete', e); res.status(500).json({ error: 'Server error' }); }
  finally { client.release(); }
});

// ================= CLUSTERS CRUD (Admin) =================
router.post('/clusters', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { areaId, name, code, officerUserId } = req.body || {};
  if (!areaId || !name || !name.trim()) return res.status(400).json({ error: 'Area and cluster name are required' });
  const client = await pool.connect();
  try {
    const area = await client.query(`SELECT * FROM areas WHERE id=$1`, [parseInt(areaId, 10)]);
    if (!area.rows[0]) return res.status(400).json({ error: 'Area not found' });
    const ins = await client.query(
      `INSERT INTO clusters (area_id, code, name, officer_user_id, is_active) VALUES ($1,$2,$3,$4,TRUE) RETURNING *`,
      [parseInt(areaId, 10), code ? String(code).trim() : null, String(name).trim(), officerUserId ? parseInt(officerUserId, 10) : null]
    );
    const c = ins.rows[0];
    if (officerUserId) await client.query(`UPDATE users SET assigned_area_id=$1, assigned_cluster_id=$2 WHERE id=$3 AND role IN ('AREA_CLUSTER','CLUSTER_OFFICER')`, [area.rows[0].id, c.id, parseInt(officerUserId, 10)]);
    await audit(client, req, 'CLUSTER_CREATED', 'clusters', c.id, `Created cluster "${c.name}"`);
    res.json({ cluster: mapCluster({ ...c, branch_count: 0 }) });
  } catch (e) { console.error('clusters/create', e); res.status(500).json({ error: 'Server error' }); }
  finally { client.release(); }
});

router.patch('/clusters/:id', roleRequired('ADMIN', 'SUPER_ADMIN', 'AREA_MANAGER'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { areaId, name, code, officerUserId, isActive } = req.body || {};
  const client = await pool.connect();
  try {
    const cur = await client.query(`SELECT * FROM clusters WHERE id=$1`, [id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'Cluster not found' });
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    if (me.role === 'AREA_MANAGER' && cur.rows[0].area_id !== me.assigned_area_id) return res.status(403).json({ error: 'You can only manage clusters in your area' });
    const upd = await client.query(
      `UPDATE clusters SET area_id=COALESCE($1,area_id), name=COALESCE($2,name), code=COALESCE($3,code), officer_user_id=COALESCE($4,officer_user_id), is_active=COALESCE($5,is_active) WHERE id=$6 RETURNING *`,
      [areaId ? parseInt(areaId, 10) : null, name ? String(name).trim() : null, code !== undefined ? (code ? String(code).trim() : null) : null, officerUserId !== undefined ? (officerUserId ? parseInt(officerUserId, 10) : null) : null, typeof isActive === 'boolean' ? isActive : null, id]
    );
    const c = upd.rows[0];
    if (officerUserId !== undefined && c.area_id) {
      await client.query(`UPDATE users SET assigned_area_id=(SELECT area_id FROM clusters WHERE id=$1), assigned_cluster_id=$1 WHERE id=$2 AND role IN ('AREA_CLUSTER','CLUSTER_OFFICER')`, [c.id, parseInt(officerUserId, 10)]);
    }
    await audit(client, req, 'CLUSTER_UPDATED', 'clusters', id, `Updated cluster "${c.name}"`);
    res.json({ cluster: mapCluster({ ...c, branch_count: cur.rows[0].branch_count }) });
  } catch (e) { console.error('clusters/update', e); res.status(500).json({ error: 'Server error' }); }
  finally { client.release(); }
});

router.delete('/clusters/:id', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const client = await pool.connect();
  try {
    const kids = await client.query(`SELECT COUNT(*)::INT AS n FROM branches WHERE cluster_id=$1 AND is_active`, [id]);
    if (kids.rows[0].n > 0) return res.status(400).json({ error: 'Cannot delete cluster with active branches. Reassign or deactivate them first.' });
    await client.query(`UPDATE clusters SET is_active=FALSE WHERE id=$1`, [id]);
    await audit(client, req, 'CLUSTER_DELETED', 'clusters', id, `Soft-deleted cluster #${id}`);
    res.json({ ok: true });
  } catch (e) { console.error('clusters/delete', e); res.status(500).json({ error: 'Server error' }); }
  finally { client.release(); }
});

// ================= AREA / CLUSTER PHOTO ROUTES =================
function scopeCheckArea(me, area) {
  return me.role === 'ADMIN' || me.role === 'SUPER_ADMIN' || (me.role === 'AREA_MANAGER' && area.id === me.assigned_area_id);
}
function scopeCheckCluster(me, cluster) {
  return me.role === 'ADMIN' || me.role === 'SUPER_ADMIN' || (me.role === 'AREA_MANAGER' && cluster.area_id === me.assigned_area_id);
}

router.post('/areas/:id/photo', authRequired, uploadAreaPhoto.single('file'), async (req, res) => {
  const client = await pool.connect();
  try {
    if (!req.file) return res.status(400).json({ error: 'No image file provided' });
    const id = parseInt(req.params.id, 10);
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    const a = await client.query(`SELECT * FROM areas WHERE id=$1`, [id]);
    if (!a.rows[0]) return res.status(404).json({ error: 'Area not found' });
    if (!scopeCheckArea(me, a.rows[0])) return res.status(403).json({ error: 'You can only manage your own area' });
    const url = `/uploads/areas/${req.file.filename}`;
    await client.query(`UPDATE areas SET manager_photo=$1 WHERE id=$2`, [url, id]);
    await audit(client, req, 'AREA_PHOTO_UPDATED', 'areas', id, `Updated area photo`);
    res.json({ url });
  } catch (e) { console.error('areas/photo', e); res.status(500).json({ error: e.message || 'Server error' }); }
  finally { client.release(); }
});

router.delete('/areas/:id/photo', authRequired, async (req, res) => {
  const client = await pool.connect();
  try {
    const id = parseInt(req.params.id, 10);
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    const a = await client.query(`SELECT * FROM areas WHERE id=$1`, [id]);
    if (!a.rows[0]) return res.status(404).json({ error: 'Area not found' });
    if (!scopeCheckArea(me, a.rows[0])) return res.status(403).json({ error: 'You can only manage your own area' });
    await client.query(`UPDATE areas SET manager_photo='' WHERE id=$1`, [id]);
    await audit(client, req, 'AREA_PHOTO_REMOVED', 'areas', id, `Removed area photo`);
    res.json({ ok: true });
  } catch (e) { console.error('areas/photo/delete', e); res.status(500).json({ error: e.message || 'Server error' }); }
  finally { client.release(); }
});

router.post('/clusters/:id/photo', authRequired, uploadClusterPhoto.single('file'), async (req, res) => {
  const client = await pool.connect();
  try {
    if (!req.file) return res.status(400).json({ error: 'No image file provided' });
    const id = parseInt(req.params.id, 10);
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    const c = await client.query(`SELECT * FROM clusters WHERE id=$1`, [id]);
    if (!c.rows[0]) return res.status(404).json({ error: 'Cluster not found' });
    if (!scopeCheckCluster(me, c.rows[0])) return res.status(403).json({ error: 'You can only manage clusters in your area' });
    const url = `/uploads/clusters/${req.file.filename}`;
    await client.query(`UPDATE clusters SET officer_photo=$1 WHERE id=$2`, [url, id]);
    await audit(client, req, 'CLUSTER_PHOTO_UPDATED', 'clusters', id, `Updated cluster photo`);
    res.json({ url });
  } catch (e) { console.error('clusters/photo', e); res.status(500).json({ error: e.message || 'Server error' }); }
  finally { client.release(); }
});

router.delete('/clusters/:id/photo', authRequired, async (req, res) => {
  const client = await pool.connect();
  try {
    const id = parseInt(req.params.id, 10);
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    const c = await client.query(`SELECT * FROM clusters WHERE id=$1`, [id]);
    if (!c.rows[0]) return res.status(404).json({ error: 'Cluster not found' });
    if (!scopeCheckCluster(me, c.rows[0])) return res.status(403).json({ error: 'You can only manage clusters in your area' });
    await client.query(`UPDATE clusters SET officer_photo='' WHERE id=$1`, [id]);
    await audit(client, req, 'CLUSTER_PHOTO_REMOVED', 'clusters', id, `Removed cluster photo`);
    res.json({ ok: true });
  } catch (e) { console.error('clusters/photo/delete', e); res.status(500).json({ error: e.message || 'Server error' }); }
  finally { client.release(); }
});

// ================= BRANCHES CRUD (Admin) =================
router.post('/branches', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { code, name, areaId, clusterId, tier, city, managerName, managerPhone } = req.body || {};
  if (!name || !name.trim() || !areaId || !clusterId) return res.status(400).json({ error: 'Name, area and cluster are required' });
  const client = await pool.connect();
  try {
    const ins = await client.query(
      `INSERT INTO branches (code, name, area_id, cluster_id, tier, city, manager_name, manager_phone, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE) RETURNING *`,
      [code ? String(code).trim() : null, String(name).trim(), parseInt(areaId, 10), parseInt(clusterId, 10), tier || 'Grade 3', city || '', managerName || '', managerPhone || '']
    );
    await audit(client, req, 'BRANCH_CREATED', 'branches', ins.rows[0].id, `Created branch "${ins.rows[0].name}"`);
    res.json({ branch: mapBranch(ins.rows[0]) });
  } catch (e) { console.error('branches/create', e); res.status(500).json({ error: 'Server error' }); }
  finally { client.release(); }
});

router.patch('/branches/:id', roleRequired('ADMIN', 'SUPER_ADMIN', 'CLUSTER_OFFICER', 'AREA_CLUSTER', 'AREA_MANAGER'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { code, name, areaId, clusterId, tier, city, managerName, managerPhone, isActive } = req.body || {};
  const client = await pool.connect();
  try {
    const cur = await client.query(`SELECT * FROM branches WHERE id=$1`, [id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'Branch not found' });
    const meR = await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId]);
    const me = meR.rows[0];
    const b = cur.rows[0];
    const owns = (me.role === 'CLUSTER_OFFICER' || me.role === 'AREA_CLUSTER') ? b.cluster_id === me.assigned_cluster_id
      : (me.role === 'AREA_MANAGER') ? b.area_id === me.assigned_area_id : true;
    if (me.role !== 'ADMIN' && me.role !== 'SUPER_ADMIN' && !owns) return res.status(403).json({ error: 'You can only manage branches in your scope' });
    // Non-admins (cluster/area managers) may only edit manager_name / manager_phone; everything else stays unchanged.
    const isAdmin = me.role === 'ADMIN' || me.role === 'SUPER_ADMIN';
    const upd = await client.query(
      `UPDATE branches SET
         code = CASE WHEN $11 THEN COALESCE($1,code) ELSE code END,
         name = CASE WHEN $11 THEN COALESCE($2,name) ELSE name END,
         area_id = CASE WHEN $11 THEN COALESCE($3,area_id) ELSE area_id END,
         cluster_id = CASE WHEN $11 THEN COALESCE($4,cluster_id) ELSE cluster_id END,
         tier = CASE WHEN $11 THEN COALESCE($5,tier) ELSE tier END,
         city = CASE WHEN $11 THEN COALESCE($6,city) ELSE city END,
         manager_name = COALESCE($7,manager_name),
         manager_phone = COALESCE($8,manager_phone),
         is_active = CASE WHEN $11 THEN COALESCE($9,is_active) ELSE is_active END
       WHERE id=$10 RETURNING *`,
      [code !== undefined ? (code ? String(code).trim() : null) : null,
       name ? String(name).trim() : null,
       areaId ? parseInt(areaId, 10) : null,
       clusterId ? parseInt(clusterId, 10) : null,
       tier || null,
       city !== undefined ? String(city) : null,
       managerName !== undefined ? String(managerName) : null,
       managerPhone !== undefined ? String(managerPhone) : null,
       typeof isActive === 'boolean' ? isActive : null,
       id,
       isAdmin]
    );
    await audit(client, req, 'BRANCH_UPDATED', 'branches', id, `Updated branch "${upd.rows[0].name}"`);
    res.json({ branch: mapBranch(upd.rows[0]) });
  } catch (e) { console.error('branches/update', e); res.status(500).json({ error: 'Server error' }); }
  finally { client.release(); }
});

router.delete('/branches/:id', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const client = await pool.connect();
  try {
    await client.query(`UPDATE branches SET is_active=FALSE WHERE id=$1`, [id]);
    await audit(client, req, 'BRANCH_DELETED', 'branches', id, `Soft-deleted branch #${id}`);
    res.json({ ok: true });
  } catch (e) { console.error('branches/delete', e); res.status(500).json({ error: 'Server error' }); }
  finally { client.release(); }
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

    // No override: a promise already submitted for this exact window cannot be changed
    const existing = await client.query(
      `SELECT p.* FROM promise_plans p
       WHERE p.branch_id=$1 AND p.kpi_id=$2 AND p.period_type=$3 AND p.start_date=$4 AND p.end_date=$5`,
      [targetBranchId, kpiId, periodType, range.startDate, range.endDate]
    );
    if (existing.rows.length) {
      return res.status(409).json({ error: 'Already submitted for this window — promises cannot be overridden.' });
    }

    // No mixing: a weekly is blocked if a monthly already covers this month (weeks are derived)
    const monthStart = startOfMonth(range.startDate), monthEnd = endOfMonth(range.startDate);
    if (periodType === 'WEEKLY') {
      const mR = await client.query(
        `SELECT p.* FROM promise_plans p WHERE p.branch_id=$1 AND p.kpi_id=$2 AND p.period_type='MONTHLY' AND p.start_date=$3 AND p.end_date=$4`,
        [targetBranchId, kpiId, monthStart, monthEnd]
      );
      if (mR.rows.length) {
        return res.status(409).json({ error: 'This month already has a monthly promise — weeks are derived from it.' });
      }
    } else {
      // A monthly supersedes any standalone weekly promises in the same month
      const wkR = await client.query(
        `SELECT p.* FROM promise_plans p WHERE p.branch_id=$1 AND p.kpi_id=$2 AND p.period_type='WEEKLY' AND p.start_date >= $3 AND p.start_date <= $4`,
        [targetBranchId, kpiId, monthStart, monthEnd]
      );
      for (const w of wkR.rows) {
        await client.query(`DELETE FROM promise_plans WHERE id=$1`, [w.id]);
        await audit(client, req, 'PROMISE_PLAN_DELETED', 'promise_plans', w.id,
          `Removed standalone weekly promise (superseded by monthly)`,
          JSON.stringify({ total: Number(w.total_promised) }), null);
      }
    }

    const ins = await client.query(
      `INSERT INTO promise_plans (branch_id, kpi_id, period_type, start_date, end_date, total_promised, working_day_count, daily_target, submitted_by_user_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [targetBranchId, kpiId, periodType, range.startDate, range.endDate, amount, wdays.length, dailyTarget, req.userId]
    );
    const saved = ins.rows[0];
    await audit(client, req, 'PROMISE_PLAN_CREATED', 'promise_plans', saved.id,
      `New ${periodType.toLowerCase()} promise: ${amount.toLocaleString()} split into ${wdays.length} daily targets of ${dailyTarget.toLocaleString()} (Sundays excluded)`);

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
router.get('/cbs/actuals', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { from, to } = req.query;
  const params = [];
  let sql = `SELECT date, branch_id, kpi_id, amount FROM cbs_actuals WHERE 1=1`;
  if (from) { params.push(String(from)); sql += ` AND date >= $${params.length}`; }
  if (to) { params.push(String(to)); sql += ` AND date <= $${params.length}`; }
  try {
    const r = await pool.query(sql, params);
    res.json(r.rows.map((a) => ({ date: iso10(a.date), branchId: a.branch_id, kpiId: a.kpi_id, amount: Number(a.amount) })));
  } catch (e) {
    console.error('cbs/actuals', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/cbs/upload', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { fileName, rows } = req.body || {};
  if (!Array.isArray(rows) || rows.length === 0) return res.status(400).json({ error: 'No rows provided' });
  const client = await pool.connect();
  try {
    // Server-side re-validation against the master data (never trust the browser)
    const branchesR = await client.query(`SELECT * FROM branches`);
    const kpisR = await client.query(`SELECT * FROM kpis WHERE is_active=TRUE`);
    const norm = s => String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();
    const coreName = s => norm(s).replace(/\s*branch\b|\s*br\b/g, '').replace(/\s+/g, ' ').trim();
    const byCode = new Map(branchesR.rows.filter(b => b.code && b.code !== '0').map(b => [String(b.code), b]));
    const byExact = new Map(branchesR.rows.map(b => [norm(b.name), b]));
    const byCore = new Map();
    branchesR.rows.forEach(b => { const c = coreName(b.name); if (c) byCore.set(c, b); });

    const resolveBranch = (nameRaw, codeRaw) => {
      const n = norm(nameRaw);
      if (n) {
        const exact = byExact.get(n);
        if (exact) return exact;
        const core = coreName(nameRaw);
        if (core && byCore.has(core)) return byCore.get(core);
      }
      const code = String(codeRaw || '').trim().replace(/\.0$/, '');
      if (code && code !== '0' && byCode.has(code)) return byCode.get(code);
      return null;
    };

    const accepted = [];
    const rejected = [];
    rows.forEach((row, idx) => {
      const identifier = `${row.name || '?'}${row.code ? ` (${row.code})` : ''}`;
      if (!row.date || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
        rejected.push({ rowIndex: row.rowIndex || idx + 1, identifier, reason: 'Missing or invalid date' });
        return;
      }
      const branch = resolveBranch(row.name, row.code);
      if (!branch) {
        rejected.push({ rowIndex: row.rowIndex || idx + 1, identifier, reason: 'Branch not found in master list' });
        return;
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

// ================= CLUSTER OFFICER PORTAL =================
async function assertBranchInOfficerCluster(client, me, branchId) {
  if (me.role === 'CLUSTER_OFFICER' || me.role === 'AREA_CLUSTER') {
    if (!me.assigned_cluster_id) { const e = new Error('Not assigned to a cluster'); e.status = 403; throw e; }
    const b = await client.query(`SELECT cluster_id FROM branches WHERE id=$1`, [branchId]);
    if (!b.rows[0] || b.rows[0].cluster_id !== me.assigned_cluster_id) {
      const e = new Error('Branch is not in your cluster'); e.status = 403; throw e;
    }
  }
}

router.get('/cluster/data', roleRequired('CLUSTER_OFFICER', 'AREA_CLUSTER', 'ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const range = req.query.range === 'week' ? 'week' : 'month';
  const dateParam = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : null;
  const client = await pool.connect();
  try {
    const me = (await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId])).rows[0];
    let clusterId = parseInt(req.query.clusterId, 10);
    if (me.role === 'CLUSTER_OFFICER' || me.role === 'AREA_CLUSTER') {
      if (!me.assigned_cluster_id) return res.status(403).json({ error: 'You are not assigned to a cluster' });
      clusterId = me.assigned_cluster_id;
    }
    if (!clusterId) return res.status(400).json({ error: 'clusterId is required' });
    const clusterR = await client.query(
      `SELECT c.*, a.name AS area_name, u.full_name AS officer_name
       FROM clusters c LEFT JOIN areas a ON a.id=c.area_id LEFT JOIN users u ON u.id=c.officer_user_id WHERE c.id=$1`,
      [clusterId]
    );
    const cluster = clusterR.rows[0];
    if (!cluster) return res.status(404).json({ error: 'Cluster not found' });

    const [branchesR, kpisR] = await Promise.all([
      client.query(`SELECT b.*, a.name AS area_name FROM branches b LEFT JOIN areas a ON a.id=b.area_id WHERE b.cluster_id=$1 AND b.is_active ORDER BY b.name`, [clusterId]),
      client.query(`SELECT * FROM kpis WHERE is_active=TRUE ORDER BY display_order, id`),
    ]);
    const branchIds = branchesR.rows.map(b => b.id);

    const today = todayISO();
    const baseDate = dateParam || today;
    const periods = computePeriods(range, baseDate);
    const periodType = range === 'week' ? 'WEEKLY' : 'MONTHLY';

    const monthStart = startOfMonth(baseDate), monthEnd = endOfMonth(baseDate);
    const weekStart = periods.b.start, weekEnd = periods.b.end;
    const monthWD = workingDaysBetween(monthStart, monthEnd).length;
    const weekWD = workingDaysBetween(weekStart, weekEnd).length;

    // All promises for this cluster's branches
    const promR = await client.query(
      `SELECT branch_id, kpi_id, period_type, start_date, end_date, total_promised::FLOAT AS total_promised
       FROM promise_plans WHERE branch_id = ANY($1::int[])`, [branchIds]);
    const weeklyExact = new Map(), monthlyExact = new Map(), weeklyInMonth = new Map();
    const filledMonths = new Set(), filledWeeks = new Set();
    const key = (b, k) => `${b}|${k}`;
    promR.rows.forEach(r => {
      const sd = typeof r.start_date === 'string' ? r.start_date : r.start_date.toISOString().slice(0, 10);
      const ed = typeof r.end_date === 'string' ? r.end_date : r.end_date.toISOString().slice(0, 10);
      if (r.period_type === 'MONTHLY') {
        filledMonths.add(sd);
        // Only the monthly that belongs to the viewed month can drive its weeks
        if (sd === monthStart && ed === monthEnd) {
          monthlyExact.set(key(r.branch_id, r.kpi_id), Number(r.total_promised));
        }
      } else {
        filledWeeks.add(sd);
        if (sd === weekStart && ed === weekEnd) {
          weeklyExact.set(key(r.branch_id, r.kpi_id), Number(r.total_promised));
        }
        if (range === 'month' && sd >= monthStart && sd <= monthEnd) {
          const kk = key(r.branch_id, r.kpi_id);
          weeklyInMonth.set(kk, (weeklyInMonth.get(kk) || 0) + Number(r.total_promised));
        }
      }
    });

    // CBS actuals for the visible window
    const actR = await client.query(
      `SELECT branch_id, kpi_id, COALESCE(SUM(amount),0)::FLOAT AS amount FROM cbs_actuals
       WHERE branch_id = ANY($1::int[]) AND date >= $2 AND date <= $3 GROUP BY branch_id, kpi_id`,
      [branchIds, periods.b.start, periods.b.end]);
    const actualsMap = new Map();
    actR.rows.forEach(r => { actualsMap.set(key(r.branch_id, r.kpi_id), Number(r.amount)); });

    let actualsByDate = null;
    if (dateParam) {
      const dR = await client.query(`SELECT branch_id, kpi_id, COALESCE(SUM(amount),0)::FLOAT AS amount FROM cbs_actuals WHERE date=$1 GROUP BY branch_id, kpi_id`, [dateParam]);
      actualsByDate = {};
      dR.rows.forEach(r => {
        actualsByDate[r.branch_id] = actualsByDate[r.branch_id] || {};
        actualsByDate[r.branch_id][r.kpi_id] = Number(r.amount);
      });
    }

    const branches = branchesR.rows.map(b => {
      const plans = {}, actuals = {};
      let locked = false;
      kpisR.rows.forEach(k => {
        const kk = key(b.id, k.id);
        let val = 0;
        if (range === 'week') {
          if (weeklyExact.has(kk)) { val = weeklyExact.get(kk); }
          else if (monthlyExact.has(kk)) { val = monthWD ? (monthlyExact.get(kk) * weekWD) / monthWD : 0; }
          if (weeklyExact.has(kk) || monthlyExact.has(kk)) locked = true;
        } else {
          if (monthlyExact.has(kk)) { val = monthlyExact.get(kk); locked = true; }
          else if (weeklyInMonth.has(kk)) { val = weeklyInMonth.get(kk); if (val > 0) locked = true; }
        }
        plans[k.id] = val;
        actuals[k.id] = actualsMap.get(kk) || 0;
      });
      return {
        branchId: b.id, branchName: b.name, areaName: b.area_name, clusterName: cluster.name,
        plans, actuals, locked,
      };
    });

    res.json({
      cluster: { id: cluster.id, name: cluster.name, areaId: cluster.area_id, areaName: cluster.area_name, officerName: cluster.officer_name },
      branches,
      kpis: kpisR.rows.map(k => ({ id: k.id, code: k.code, name: k.name, unit: k.unit, isCurrency: k.is_currency })),
      range, periods, periodType, date: dateParam,
      filledMonths: [...filledMonths], filledWeeks: [...filledWeeks],
      actualsByDate,
    });
  } catch (e) {
    console.error('cluster/data', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

router.post('/cluster/plan', roleRequired('CLUSTER_OFFICER', 'AREA_CLUSTER', 'ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { branchId, kpiId, anchorDate, periodType, totalPromised } = req.body || {};
  const client = await pool.connect();
  try {
    const me = (await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId])).rows[0];
    const targetBranchId = parseInt(branchId, 10);
    await assertBranchInOfficerCluster(client, me, targetBranchId);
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

    const existing = await client.query(
      `SELECT p.* FROM promise_plans p WHERE p.branch_id=$1 AND p.kpi_id=$2 AND p.period_type=$3 AND p.start_date=$4 AND p.end_date=$5`,
      [targetBranchId, kpiId, periodType, range.startDate, range.endDate]
    );
    if (existing.rows.length) {
      return res.status(409).json({ error: 'Already submitted for this window — promises cannot be overridden.' });
    }

    const monthStart = startOfMonth(range.startDate), monthEnd = endOfMonth(range.startDate);
    let updated = false;
    if (periodType === 'WEEKLY') {
      const mR = await client.query(
        `SELECT p.* FROM promise_plans p WHERE p.branch_id=$1 AND p.kpi_id=$2 AND p.period_type='MONTHLY' AND p.start_date=$3 AND p.end_date=$4`,
        [targetBranchId, kpiId, monthStart, monthEnd]
      );
      if (mR.rows.length) {
        return res.status(409).json({ error: 'This month already has a monthly promise — weeks are derived from it.' });
      }
    } else {
      const wkR = await client.query(
        `SELECT p.* FROM promise_plans p WHERE p.branch_id=$1 AND p.kpi_id=$2 AND p.period_type='WEEKLY' AND p.start_date >= $3 AND p.start_date <= $4`,
        [targetBranchId, kpiId, monthStart, monthEnd]
      );
      for (const w of wkR.rows) {
        await client.query(`DELETE FROM promise_plans WHERE id=$1`, [w.id]);
        await audit(client, req, 'PROMISE_PLAN_DELETED', 'promise_plans', w.id,
          `Removed standalone weekly promise (superseded by monthly)`,
          JSON.stringify({ total: Number(w.total_promised) }), null);
      }
    }

    const ins = await client.query(
      `INSERT INTO promise_plans (branch_id, kpi_id, period_type, start_date, end_date, total_promised, working_day_count, daily_target, submitted_by_user_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [targetBranchId, kpiId, periodType, range.startDate, range.endDate, amount, wdays.length, dailyTarget, req.userId]
    );
    const saved = ins.rows[0];
    await audit(client, req, 'PROMISE_PLAN_CREATED', 'promise_plans', saved.id,
      `New ${periodType.toLowerCase()} promise: ${amount.toLocaleString()} split into ${wdays.length} daily targets of ${dailyTarget.toLocaleString()} (Sundays excluded)`);

    const full = await client.query(
      `SELECT p.*, u.full_name AS submitted_by_name FROM promise_plans p LEFT JOIN users u ON u.id=p.submitted_by_user_id WHERE p.id=$1`,
      [saved.id]
    );
    res.json({ plan: mapPlan(full.rows[0]), updated });
  } catch (e) {
    console.error('cluster/plan', e);
    res.status(e.status || 500).json({ error: e.message || 'Server error' });
  } finally {
    client.release();
  }
});

router.post('/cluster/actual', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { branchId, kpiId, date, amount } = req.body || {};
  const client = await pool.connect();
  try {
    const me = (await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId])).rows[0];
    const tBid = parseInt(branchId, 10);
    const kId = parseInt(kpiId, 10);
    await assertBranchInOfficerCluster(client, me, tBid);
    const kpiR = await client.query(`SELECT * FROM kpis WHERE id=$1 AND is_active=TRUE`, [kId]);
    if (!kpiR.rows[0]) return res.status(400).json({ error: 'Unknown or inactive KPI' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return res.status(400).json({ error: 'Invalid date' });
    const amt = Number(amount);
    if (!Number.isFinite(amt)) return res.status(400).json({ error: 'Invalid amount' });

    const upd = await client.query(
      `INSERT INTO cbs_actuals (date, branch_id, kpi_id, amount, upload_id)
       VALUES ($1,$2,$3,$4,NULL)
       ON CONFLICT (date, branch_id, kpi_id) DO UPDATE SET amount=EXCLUDED.amount, upload_id=NULL
       RETURNING *`,
      [date, tBid, kId, amt]
    );
    await audit(client, req, 'CBS_MANUAL_ENTRY', 'cbs_actuals', upd.rows[0].id,
      `Manual actual ${amt.toLocaleString()} for branch ${tBid} kpi ${kId} on ${date}`);
    res.json({ actual: { date, branchId: tBid, kpiId: kId, amount: amt } });
  } catch (e) {
    console.error('cluster/actual', e);
    res.status(e.status || 500).json({ error: e.message || 'Server error' });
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

// ================= DEMO SEED (Admin) =================
// Generates realistic promise_plans + cbs_actuals for the CURRENT month (MONTHLY)
// and CURRENT week (WEEKLY). Each CBS row stores a CUMULATIVE BALANCE (like the real
// DEPOSITTT.xlsx). The promise is the INCREMENT promised for the period.
// June baseline is NOT touched — it stays as-is.
router.post('/demo/seed', roleRequired('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query(`DELETE FROM progress_notes`);
    await client.query(`DELETE FROM commitment_history`);
    await client.query(`DELETE FROM cbs_actuals`);
    await client.query(`DELETE FROM cbs_uploads`);
    await client.query(`DELETE FROM promise_plans`);

    const kpisR = await client.query(`SELECT * FROM kpis WHERE is_active=TRUE ORDER BY id`);
    const branchesR = await client.query(`SELECT * FROM branches WHERE is_active ORDER BY id`);
    const kpis = kpisR.rows;
    const branches = branchesR.rows;
    const today = todayISO();

    // Stable per-branch performance profile: green (>100%), red (<60%), or mid.
    const profile = (b, k) => {
      const s = (b * 31 + k * 17) % 100;
      if (s < 25) return 1.02 + (s % 10) / 100;   // 1.02 - 1.11 (green)
      if (s < 50) return 0.45 + (s % 10) / 100;   // 0.45 - 0.54 (red)
      return 0.82 + (s % 18) / 100;               // 0.82 - 0.99 (mid)
    };

    // Realistic opening balances per KPI type (ETB)
    const openingBalance = (b, k) => {
      const base = 30_000_000 + ((b * 7 + k * 13) % 47) * 10_000_000;
      if (kpis[k - 1] && /ifb|interest\s*free/i.test(kpis[k - 1].name)) {
        return 8_000_000 + ((b * 3 + k * 5) % 12) * 4_000_000; // IFB: 8M - 52M
      }
      return base; // Conventional: 30M - 500M
    };

    // Monthly growth rate per branch/kpi (0.004 - 0.025 = 0.4% - 2.5% per month)
    const monthlyGrowthRate = (b, k) => {
      return 0.004 + ((b * 11 + k * 7) % 21) * 0.001;
    };

    const actualsMap = {};

    // Seed monthly balances + promise
    const seedMonth = async (start, end, type) => {
      const wdays = workingDaysBetween(start, end);
      // Only seed up to today; anything after is not yet known
      const days = end > today ? wdays.filter(d => d <= today) : wdays;
      const monthWD = wdays.length;

      for (const b of branches) {
        for (let k = 0; k < kpis.length; k++) {
          const kpi = kpis[k];
          const f = profile(b.id, kpi.id);
          const open = openingBalance(b.id, kpi.id);
          const monthlyTarget = open * monthlyGrowthRate(b.id, kpi.id); // target increment for the full month

          // Build daily balance series: open → open + monthlyTarget (with daily wiggle)
          let bal = open;
          const dailyTarget = monthlyTarget / monthWD;
          for (let i = 0; i < days.length; i++) {
            const d = days[i];
            // Daily step with some randomness: mostly positive, occasionally a dip
            const rng = (b.id * 31 + kpi.id * 17 + i * 7) % 100;
            const dipChance = rng < 6; // ~6% chance of withdrawal/dip
            let step = dailyTarget * (0.5 + (rng % 50) / 50); // 50%-100% of target step
            if (dipChance) step = -(dailyTarget * (0.1 + (rng % 20) / 100)); // small withdrawal
            bal = Math.max(0, bal + step);
            actualsMap[`${b.id}-${kpi.id}-${d}`] = bal;
            await client.query(
              `INSERT INTO cbs_actuals (date, branch_id, kpi_id, amount, upload_id)
               VALUES ($1,$2,$3,$4,NULL)
               ON CONFLICT (date, branch_id, kpi_id) DO UPDATE SET amount=EXCLUDED.amount`,
              [d, b.id, kpi.id, Math.round(bal)]);
          }

          // Actual increment for this period = closing balance - opening balance
          const closingBal = actualsMap[`${b.id}-${kpi.id}-${days[days.length - 1]}`] || bal;
          const actualInc = closingBal - open;
          // Promised increment adjusted by performance factor
          const promised = Math.round(actualInc / f);
          await client.query(
            `INSERT INTO promise_plans (branch_id, kpi_id, period_type, start_date, end_date, total_promised, working_day_count, daily_target, submitted_by_user_id)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [b.id, kpi.id, type, start, end, promised, days.length, Math.round(promised / days.length), 1]);
        }
      }
    };

    // Seed weekly promise only (balances already in actualsMap from monthly seed)
    const seedWeek = async (start, end, type) => {
      const wdays = workingDaysBetween(start, end);
      const days = end > today ? wdays.filter(d => d <= today) : wdays;

      for (const b of branches) {
        for (let k = 0; k < kpis.length; k++) {
          const kpi = kpis[k];
          const f = profile(b.id, kpi.id) * (0.88 + ((b.id + kpi.id) % 10) / 50); // weekly variation

          // Opening balance for this week = balance on the day before the week started
          let openBal = 0;
          for (const d of wdays) {
            if (d < start) openBal = actualsMap[`${b.id}-${kpi.id}-${d}`] || openBal;
          }

          const closingBal = actualsMap[`${b.id}-${kpi.id}-${days[days.length - 1]}`] || openBal;
          const actualInc = closingBal - openBal;
          const promised = Math.round(actualInc / f);
          await client.query(
            `INSERT INTO promise_plans (branch_id, kpi_id, period_type, start_date, end_date, total_promised, working_day_count, daily_target, submitted_by_user_id)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [b.id, kpi.id, type, start, end, promised, days.length, Math.round(promised / days.length), 1]);
        }
      }
    };

    await seedMonth(startOfMonth(today), endOfMonth(today), 'MONTHLY');
    await seedWeek(startOfWeek(today), endOfWeek(today), 'WEEKLY');

    await audit(client, req, 'DEMO_SEED', 'system_settings', 'GLOBAL', 'Seeded demo promise/CBS data (balance model) for current month & week');
    res.json({ ok: true, branches: branches.length, kpis: kpis.length });
  } catch (e) {
    console.error('demo/seed', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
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

// ================= REGIONAL DIRECTOR DASHBOARD =================
function addMonths(iso, n) {
  const d = fromISODate(iso);
  d.setMonth(d.getMonth() + n);
  return toISODate(d);
}
function computePeriods(range, today) {
  if (range === 'week') {
    const curStart = startOfWeek(today), curEnd = endOfWeek(today);
    return {
      a: { label: 'Last Week', start: addDays(curStart, -7), end: addDays(curEnd, -7) },
      b: { label: 'This Week', start: curStart, end: curEnd },
    };
  }
  const curStart = startOfMonth(today), curEnd = endOfMonth(today);
  const prev = addMonths(today, -1);
  return {
    a: { label: 'Last Month', start: startOfMonth(prev), end: endOfMonth(prev) },
    b: { label: 'This Month', start: curStart, end: curEnd },
  };
}
const r1 = (v) => Math.round(v * 10) / 10;
function statusFor(pct) {
  if (pct >= 100) return 'EXCEEDED';
  if (pct >= 95) return 'ON_TRACK';
  if (pct >= 80) return 'AT_RISK';
  return 'BEHIND';
}
async function loadPeriodMatrix(client, start, end, periodType) {
  const pR = await client.query(
    `SELECT branch_id, kpi_id, COALESCE(SUM(total_promised),0)::FLOAT AS promised
     FROM promise_plans WHERE period_type = $3 AND start_date >= $1 AND start_date <= $2
     GROUP BY branch_id, kpi_id`, [start, end, periodType]);
  const aR = await client.query(
    `SELECT branch_id, kpi_id, COALESCE(SUM(amount),0)::FLOAT AS actual
     FROM cbs_actuals WHERE date >= $1 AND date <= $2
     GROUP BY branch_id, kpi_id`, [start, end]);
  const map = new Map();
  const key = (b, k) => `${b}|${k}`;
  pR.rows.forEach(r => {
    const k = key(r.branch_id, r.kpi_id);
    if (!map.has(k)) map.set(k, { branchId: r.branch_id, kpiId: r.kpi_id, promised: 0, actual: 0 });
    map.get(k).promised = Number(r.promised);
  });
  aR.rows.forEach(r => {
    const k = key(r.branch_id, r.kpi_id);
    if (!map.has(k)) map.set(k, { branchId: r.branch_id, kpiId: r.kpi_id, promised: 0, actual: 0 });
    map.get(k).actual = Number(r.actual);
  });
  return map;
}

router.get('/dashboard/regional', roleRequired('REGIONAL_DIRECTOR', 'ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const range = req.query.range === 'week' ? 'week' : 'month';
    const today = todayISO();
    const periods = computePeriods(range, today);
    const client = await pool.connect();
    try {
      const [areasR, clustersR, branchesR, kpisR] = await Promise.all([
        client.query(`SELECT * FROM areas ORDER BY id`),
        client.query(`SELECT c.*, u.full_name AS officer_name FROM clusters c LEFT JOIN users u ON u.id=c.officer_user_id ORDER BY c.id`),
        client.query(`SELECT * FROM branches WHERE is_active ORDER BY id`),
        client.query(`SELECT * FROM kpis WHERE is_active=TRUE ORDER BY display_order, id`),
      ]);
      const areas = areasR.rows;
      const clusters = clustersR.rows;
      const branches = branchesR.rows;
      const kpis = kpisR.rows;

      const juneR = await client.query(`SELECT branch_id, balance FROM branch_june_baseline WHERE kpi_id IS NULL AND as_of = '2026-06-30'`);
      const juneMap = new Map(juneR.rows.map(r => [r.branch_id, Number(r.balance)]));
      const hasJune = juneMap.size > 0;

      const periodType = range === 'week' ? 'WEEKLY' : 'MONTHLY';
      const matA = await loadPeriodMatrix(client, periods.a.start, periods.a.end, periodType);
      const matB = await loadPeriodMatrix(client, periods.b.start, periods.b.end, periodType);

      // Current value = the LATEST uploaded CBS figure per branch/kpi (a snapshot, not a period sum)
      const latestR = await client.query(`
        SELECT a.branch_id, a.kpi_id, a.amount FROM cbs_actuals a
        INNER JOIN (SELECT branch_id, kpi_id, MAX(date) AS md FROM cbs_actuals GROUP BY branch_id, kpi_id) m
        ON m.branch_id = a.branch_id AND m.kpi_id = a.kpi_id AND m.md = a.date`);
      const latestMap = new Map();
      latestR.rows.forEach(r => latestMap.set(`${r.branch_id}|${r.kpi_id}`, Number(r.amount)));
      const latestCell = (branchId, kpiId) => latestMap.get(`${branchId}|${kpiId}`) || 0;

      const areaById = new Map(areas.map(a => [a.id, a]));
      const cell = (mat, branchId, kpiId) => mat.get(`${branchId}|${kpiId}`) || { promised: 0, actual: 0 };

      // KPI cards — totals across all branches, per active KPI
      const kpiCards = kpis.map(k => {
        let pa = 0, aa = 0, pb = 0, ab = 0;
        matA.forEach(v => { if (v.kpiId === k.id) { pa += v.promised; aa += v.actual; } });
        matB.forEach(v => { if (v.kpiId === k.id) { pb += v.promised; ab += v.actual; } });
        const achA = pa > 0 ? (aa / pa) * 100 : 0;
        const achB = pb > 0 ? (ab / pb) * 100 : 0;
        return {
          id: k.id, code: k.code, name: k.name, unit: k.unit, isCurrency: k.is_currency,
          a: { promised: pa, actual: aa, achievementPct: r1(achA) },
          b: { promised: pb, actual: ab, achievementPct: r1(achB) },
          deltaPct: r1(achB - achA),
          status: statusFor(achB),
        };
      });

      // Area Manager (Cluster Officer) performance — per active KPI
      const areaManagerPerformance = clusters.map(cl => {
        const clBranches = branches.filter(b => b.cluster_id === cl.id);
        const kpisObj = {};
        let juneBal = 0, curTotal = 0;
        kpis.forEach(k => {
          let pa = 0, aa = 0, pb = 0, ab = 0;
          clBranches.forEach(b => {
            const ca = cell(matA, b.id, k.id), cb = cell(matB, b.id, k.id);
            pa += ca.promised; aa += ca.actual; pb += cb.promised; ab += cb.actual;
            curTotal += latestCell(b.id, k.id);
            juneBal += juneMap.get(b.id) || 0;
          });
          const achA = pa > 0 ? (aa / pa) * 100 : 0;
          const achB = pb > 0 ? (ab / pb) * 100 : 0;
          kpisObj[k.id] = { promised: pb, actual: ab, achievementPct: r1(achB), prevAchievementPct: r1(achA), prevPromised: pa, status: statusFor(achB) };
        });
        const growthVsJunePct = juneBal > 0 ? r1(((curTotal - juneBal) / juneBal) * 100) : 0;
        return {
          clusterId: cl.id, clusterName: cl.name, code: cl.code,
          areaId: cl.area_id, areaName: areaById.get(cl.area_id)?.name || '',
          officerUserId: cl.officer_user_id || null, officerName: cl.officer_name || '',
          kpis: kpisObj,
          juneBalance: juneBal, currentTotal: curTotal, growthVsJunePct,
        };
      });

      // Underperformance by Region (Area) — per active KPI
      const underperformanceByRegion = areas.map(ar => {
        const arBranches = branches.filter(b => b.area_id === ar.id);
        const kpisObj = {};
        kpis.forEach(k => {
          let pa = 0, aa = 0, below = 0, pb = 0;
          arBranches.forEach(b => {
            const c = cell(matB, b.id, k.id);
            pa += c.promised; aa += c.actual;
            if (c.promised > 0 && (c.actual / c.promised) * 100 < 100) below++;
            const cp = cell(matA, b.id, k.id);
            if (cp.promised > 0 && (cp.actual / cp.promised) * 100 < 100) pb++;
          });
          kpisObj[k.id] = { promised: pa, actual: aa, achievementPct: r1(pa > 0 ? (aa / pa) * 100 : 0), belowTargetCount: below, prevBelowTargetCount: pb };
        });
        return { areaId: ar.id, areaName: ar.name, totalBranches: arBranches.length, kpis: kpisObj };
      });

      // Top 5 below target (current period, per branch+KPI)
      const candidates = [];
      branches.forEach(b => {
        kpis.forEach(k => {
          const c = cell(matB, b.id, k.id);
          if (c.promised > 0) {
            const ach = (c.actual / c.promised) * 100;
            candidates.push({
              branchId: b.id, branchName: b.name,
              areaName: areaById.get(b.area_id)?.name || '',
              clusterName: clusters.find(c2 => c2.id === b.cluster_id)?.name || '',
              kpiId: k.id, kpiName: k.name,
              promised: c.promised, actual: c.actual, achievementPct: r1(ach),
            });
          }
        });
      });
      candidates.sort((x, y) => x.achievementPct - y.achievementPct);
      const top5BelowTarget = candidates.slice(0, 5);

      // Distributions (current + previous period) — per KPI achievement buckets
      const distributions = {};
      const distributionsPrev = {};
      kpis.forEach(k => {
        const buckets = [
          { bucket: '0-50%', count: 0 }, { bucket: '50-80%', count: 0 },
          { bucket: '80-100%', count: 0 }, { bucket: '100%+', count: 0 },
        ];
        const bucketsPrev = [
          { bucket: '0-50%', count: 0 }, { bucket: '50-80%', count: 0 },
          { bucket: '80-100%', count: 0 }, { bucket: '100%+', count: 0 },
        ];
        branches.forEach(b => {
          const c = cell(matB, b.id, k.id);
          if (c.promised > 0) {
            const ach = (c.actual / c.promised) * 100;
            if (ach < 50) buckets[0].count++;
            else if (ach < 80) buckets[1].count++;
            else if (ach < 100) buckets[2].count++;
            else buckets[3].count++;
          }
          const cp = cell(matA, b.id, k.id);
          if (cp.promised > 0) {
            const ach = (cp.actual / cp.promised) * 100;
            if (ach < 50) bucketsPrev[0].count++;
            else if (ach < 80) bucketsPrev[1].count++;
            else if (ach < 100) bucketsPrev[2].count++;
            else bucketsPrev[3].count++;
          }
        });
        distributions[k.id] = buckets;
        distributionsPrev[k.id] = bucketsPrev;
      });

      // Per-branch performance (current vs previous) for the detailed table
      const branchPerformance = branches.map(b => {
        const kpisObj = {};
        let curTotal = 0;
        kpis.forEach(k => {
          const ca = cell(matB, b.id, k.id);
          const cp = cell(matA, b.id, k.id);
          const curAch = ca.promised > 0 ? (ca.actual / ca.promised) * 100 : 0;
          const prevAch = cp.promised > 0 ? (cp.actual / cp.promised) * 100 : 0;
          curTotal += latestCell(b.id, k.id);
          kpisObj[k.id] = {
            current: { promised: ca.promised, actual: ca.actual, achievementPct: r1(curAch), status: statusFor(curAch) },
            previous: { promised: cp.promised, actual: cp.actual, achievementPct: r1(prevAch), status: statusFor(prevAch) },
          };
        });
        const juneBalance = juneMap.get(b.id) || 0;
        const growthVsJunePct = juneBalance > 0 ? r1(((curTotal - juneBalance) / juneBalance) * 100) : 0;
        return {
          branchId: b.id, branchName: b.name,
          areaId: b.area_id, areaName: areaById.get(b.area_id)?.name || '',
          clusterId: b.cluster_id, clusterName: clusters.find(c => c.id === b.cluster_id)?.name || '',
          kpis: kpisObj,
          juneBalance, currentTotal: curTotal, growthVsJunePct,
        };
      });

      const belowJune = branchPerformance
        .filter(b => b.juneBalance > 0 && b.growthVsJunePct < 0)
        .map(b => ({
          branchId: b.branchId, branchName: b.branchName,
          areaName: b.areaName, clusterName: b.clusterName,
          juneBalance: b.juneBalance, currentTotal: b.currentTotal, growthVsJunePct: b.growthVsJunePct,
        }))
        .sort((x, y) => x.growthVsJunePct - y.growthVsJunePct);
      const top5BelowJune = belowJune.slice(0, 5);

      res.json({
        range,
        periods,
        hasJune,
        kpis: kpiCards,
        areaManagerPerformance,
        underperformanceByRegion,
        branchPerformance,
        top5BelowTarget,
        top5BelowJune,
        distributions,
        distributionsPrev,
      });
    } finally {
      client.release();
    }
  } catch (e) {
    console.error('dashboard/regional', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// ================= PLAN CASCADE =================

function cascadePeriodLabel(pt, start, end) {
  const labels = {
    ANNUAL: `Annual ${new Date(start).getFullYear()}`,
    H1: `H1 ${new Date(start).getFullYear()} (Jan–Jun)`,
    H2: `H2 ${new Date(start).getFullYear()} (Jul–Dec)`,
    Q1: `Q1 ${new Date(start).getFullYear()} (Jan–Mar)`,
    Q2: `Q2 ${new Date(start).getFullYear()} (Apr–Jun)`,
    Q3: `Q3 ${new Date(start).getFullYear()} (Jul–Sep)`,
    Q4: `Q4 ${new Date(start).getFullYear()} (Oct–Dec)`,
    CUSTOM: `Custom (${start} – ${end})`,
  };
  return labels[pt] || `${pt} (${start} – ${end})`;
}

function cascadeStatus(pct) {
  if (!pct || pct <= 0) return 'NO_DATA';
  if (pct >= 100) return 'EXCEEDED';
  if (pct >= 90) return 'ON_TRACK';
  if (pct >= 70) return 'AT_RISK';
  return 'BEHIND_TARGET';
}

function getCascadeDates(periodType) {
  const year = new Date().getFullYear();
  const dates = {
    ANNUAL:   { start: `${year}-01-01`, end: `${year}-12-31` },
    H1:       { start: `${year}-01-01`, end: `${year}-06-30` },
    H2:       { start: `${year}-07-01`, end: `${year}-12-31` },
    Q1:       { start: `${year}-01-01`, end: `${year}-03-31` },
    Q2:       { start: `${year}-04-01`, end: `${year}-06-30` },
    Q3:       { start: `${year}-07-01`, end: `${year}-09-30` },
    Q4:       { start: `${year}-10-01`, end: `${year}-12-31` },
  };
  return dates[periodType] || dates.ANNUAL;
}

// Get CBS closing balance for a branch on or before a date (cumulative balance model)
async function getClosingBalance(client, branchId, kpiId, onOrBefore) {
  const r = await client.query(
    `SELECT amount FROM cbs_actuals WHERE branch_id=$1 AND kpi_id=$2 AND date <= $3 ORDER BY date DESC LIMIT 1`,
    [branchId, kpiId, onOrBefore]
  );
  return r.rows[0] ? Number(r.rows[0].amount) : 0;
}

// Get CBS balance on the day just before a date
async function getBalanceBefore(client, branchId, kpiId, beforeDate) {
  const r = await client.query(
    `SELECT amount FROM cbs_actuals WHERE branch_id=$1 AND kpi_id=$2 AND date < $3 ORDER BY date DESC LIMIT 1`,
    [branchId, kpiId, beforeDate]
  );
  return r.rows[0] ? Number(r.rows[0].amount) : 0;
}

// Get June 30 baseline for a branch
async function getJuneBaseline(client, branchId) {
  const r = await client.query(
    `SELECT balance FROM branch_june_baseline WHERE branch_id=$1 AND kpi_id IS NULL AND as_of='2026-06-30'`,
    [branchId]
  );
  return r.rows[0] ? Number(r.rows[0].balance) : 0;
}

const mapRegionalAlloc = a => ({
  id: a.id, fromUserId: a.from_user_id, toAreaId: a.to_area_id, areaName: a.area_name || '',
  periodType: a.period_type, startDate: iso10(a.start_date), endDate: iso10(a.end_date),
  totalAllocated: Number(a.total_allocated), kpiId: a.kpi_id, status: a.status,
  createdAt: a.created_at, updatedAt: a.updated_at,
});

const mapAreaAlloc = a => ({
  id: a.id, fromUserId: a.from_user_id, fromAreaId: a.from_area_id, toClusterId: a.to_cluster_id,
  clusterName: a.cluster_name || '', periodType: a.period_type,
  startDate: iso10(a.start_date), endDate: iso10(a.end_date),
  totalAllocated: Number(a.total_allocated), kpiId: a.kpi_id, status: a.status,
  createdAt: a.created_at, updatedAt: a.updated_at,
});

const mapClusterAlloc = a => ({
  id: a.id, fromUserId: a.from_user_id, fromClusterId: a.from_cluster_id, toBranchId: a.to_branch_id,
  branchName: a.branch_name || '', periodType: a.period_type,
  startDate: iso10(a.start_date), endDate: iso10(a.end_date),
  totalAllocated: Number(a.total_allocated), kpiId: a.kpi_id, status: a.status,
  createdAt: a.created_at, updatedAt: a.updated_at,
});

// GET /cascade/regional — all area allocations set by this regional director
router.get('/cascade/regional', roleRequired('REGIONAL_DIRECTOR', 'ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const client = await pool.connect();
  try {
    const periodType = req.query.periodType || 'ANNUAL';
    const { start: startDate, end: endDate } = getCascadeDates(periodType);
    const kpiId = parseInt(req.query.kpiId) || null;

    const allocsR = await client.query(`
      SELECT r.*, a.name AS area_name
      FROM regional_plan_allocations r
      JOIN areas a ON a.id=r.to_area_id
      WHERE r.period_type=$1 AND r.start_date=$2 AND r.end_date=$3
      ORDER BY r.id DESC`, [periodType, startDate, endDate]);
    const allocs = allocsR.rows.map(mapRegionalAlloc);

    const areasR = await client.query(`SELECT * FROM areas ORDER BY id`);
    const clustersR = await client.query(`SELECT c.*, a.name AS area_name FROM clusters c JOIN areas a ON a.id=c.area_id ORDER BY c.id`);
    const branchesR = await client.query(`SELECT * FROM branches WHERE is_active ORDER BY id`);
    const kpisR = await client.query(`SELECT * FROM kpis WHERE is_active=TRUE ORDER BY display_order, id`);

    const kpis = kpisR.rows;
    const selectedKpi = kpiId ? kpis.find(k => k.id === kpiId) : kpis[0];
    const kpi = selectedKpi || kpis[0];

    // Batch: get latest CBS balance per branch within the period
    const closingR = await client.query(`
      SELECT a.branch_id, a.kpi_id, a.amount, a.date FROM cbs_actuals a
      INNER JOIN (SELECT branch_id, kpi_id, MAX(date) AS md FROM cbs_actuals WHERE date <= $1 GROUP BY branch_id, kpi_id) m
      ON m.branch_id = a.branch_id AND m.kpi_id = a.kpi_id AND m.md = a.date`,
      [endDate]);

    // Batch: get opening balance (last CBS before startDate)
    const openingR = await client.query(`
      SELECT a.branch_id, a.kpi_id, a.amount FROM cbs_actuals a
      INNER JOIN (SELECT branch_id, kpi_id, MAX(date) AS md FROM cbs_actuals WHERE date < $1 GROUP BY branch_id, kpi_id) m
      ON m.branch_id = a.branch_id AND m.kpi_id = a.kpi_id AND m.md = a.date`,
      [startDate]);

    // Batch: get June baseline
    const juneR = await client.query(`SELECT branch_id, balance FROM branch_june_baseline WHERE kpi_id IS NULL AND as_of='2026-06-30'`);

    const closingMap = new Map();
    closingR.rows.forEach(r => { closingMap.set(`${r.branch_id}|${r.kpi_id}`, Number(r.amount)); });
    const openingMap = new Map();
    openingR.rows.forEach(r => { openingMap.set(`${r.branch_id}|${r.kpi_id}`, Number(r.amount)); });
    const juneMap = new Map();
    juneR.rows.forEach(r => { juneMap.set(r.branch_id, Number(r.balance)); });

    const branchMap = new Map(branchesR.rows.map(b => [b.id, b]));

    const getClosing = (bId) => closingMap.get(`${bId}|${kpi?.id}`) || 0;
    const getOpening = (bId) => openingMap.get(`${bId}|${kpi?.id}`) || 0;
    const getJune = (bId) => juneMap.get(bId) || 0;

    // Build area rows
    const areaRows = areasR.rows.map(area => {
      const alloc = allocs.find(a => a.toAreaId === area.id && (!kpiId || a.kpiId === kpiId || a.kpiId == null));
      const totalAlloc = alloc ? alloc.totalAllocated : 0;

      const areaBranches = branchesR.rows.filter(b => b.area_id === area.id);
      let totalCbs = 0, totalJune = 0;
      for (const b of areaBranches) {
        const closing = getClosing(b.id);
        totalCbs += closing;
        totalJune += getJune(b.id);
      }

      const vsJune = totalCbs - totalJune;
      const achPct = totalAlloc > 0 ? (totalCbs / totalAlloc) * 100 : 0;
      const gap = totalAlloc - totalCbs;

      // Build cluster rows within this area
      const clusters = clustersR.rows.filter(c => c.area_id === area.id);
      const clusterRows = clusters.map(cluster => {
        const clAlloc = clusters.length > 0 ? totalAlloc / clusters.length : 0;
        const clBranches = branchesR.rows.filter(b => b.cluster_id === cluster.id);
        let clCbs = 0, clJune = 0;
        for (const b of clBranches) {
          const closing = getClosing(b.id);
          clCbs += closing;
          clJune += getJune(b.id);
        }
        const clVsJune = clCbs - clJune;
        const clAch = clAlloc > 0 ? (clCbs / clAlloc) * 100 : 0;
        const clGap = clAlloc - clCbs;

        const branchRows = clBranches.map(b => {
          const closing = getClosing(b.id);
          const june = getJune(b.id);
          const brAlloc = clBranches.length > 0 ? clAlloc / clBranches.length : 0;
          const vsJuneb = closing - june;
          const achb = brAlloc > 0 ? (closing / brAlloc) * 100 : 0;
          return {
            entityId: b.id, entityName: b.name, branchCode: b.code,
            allocated: brAlloc,
            currentCbs: closing, juneBaseline: june, vsJune: vsJuneb,
            gap: brAlloc - closing,
            achievementPct: Math.round(achb * 10) / 10,
            status: cascadeStatus(achb),
          };
        });

        return {
          entityId: cluster.id, entityName: cluster.name,
          allocated: clAlloc, currentCbs: clCbs, juneBaseline: clJune, vsJune: clVsJune,
          gap: clGap, achievementPct: Math.round(clAch * 10) / 10,
          status: cascadeStatus(clAch),
          children: branchRows,
        };
      });

      return {
        entityId: area.id, entityName: area.name,
        allocated: totalAlloc, currentCbs: totalCbs, juneBaseline: totalJune, vsJune,
        gap, achievementPct: Math.round(achPct * 10) / 10,
        status: cascadeStatus(achPct),
        children: clusterRows,
      };
    });

    const totalAllocated = areaRows.reduce((s, r) => s + r.allocated, 0);
    const totalCbsAll = areaRows.reduce((s, r) => s + r.currentCbs, 0);
    const totalJuneAll = areaRows.reduce((s, r) => s + r.juneBaseline, 0);
    const totalVsJuneAll = totalCbsAll - totalJuneAll;
    const overallAch = totalAllocated > 0 ? (totalCbsAll / totalAllocated) * 100 : 0;

    res.json({
      periodType, startDate, endDate,
      periodLabel: cascadePeriodLabel(periodType, startDate, endDate),
      kpis: kpis.map(k => ({ id: k.id, code: k.code, name: k.name, unit: k.unit, isCurrency: k.is_currency })),
      selectedKpiId: kpi?.id || null,
      allocations: allocs,
      summary: {
        totalAllocated, totalCbs: totalCbsAll, totalJuneBaseline: totalJuneAll, totalVsJune: totalVsJuneAll,
        overallAchievementPct: Math.round(overallAch * 10) / 10,
        overallStatus: cascadeStatus(overallAch),
        periodLabel: cascadePeriodLabel(periodType, startDate, endDate),
      },
      rows: areaRows,
    });
  } catch (e) {
    console.error('cascade/regional', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// POST /cascade/regional — Regional sets allocation per area
router.post('/cascade/regional', roleRequired('REGIONAL_DIRECTOR', 'ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { areaAllocations, periodType, startDate, endDate, kpiId } = req.body || {};
  if (!Array.isArray(areaAllocations) || !periodType) return res.status(400).json({ error: 'areaAllocations array and periodType required' });
  const client = await pool.connect();
  try {
    const start = startDate || getCascadeDates(periodType).start;
    const end = endDate || getCascadeDates(periodType).end;

    for (const alloc of areaAllocations) {
      if (!alloc.areaId || !alloc.amount) continue;
      await client.query(`
        INSERT INTO regional_plan_allocations (from_user_id, to_area_id, period_type, start_date, end_date, total_allocated, kpi_id, status)
        VALUES ($1,$2,$3,$4,$5,$6,$7,'ACTIVE')
        ON CONFLICT (to_area_id, period_type, start_date, end_date, kpi_id)
        DO UPDATE SET total_allocated=EXCLUDED.total_allocated, updated_at=NOW()`,
        [req.userId, parseInt(alloc.areaId), periodType, start, end, Number(alloc.amount), kpiId ? parseInt(kpiId) : null]
      );
    }

    await audit(client, req, 'REGIONAL_PLAN_SET', 'regional_plan_allocations', 'multi',
      `Regional set cascade plan for ${areaAllocations.length} areas (${periodType})`);

    const allocsR = await client.query(`
      SELECT r.*, a.name AS area_name FROM regional_plan_allocations r
      JOIN areas a ON a.id=r.to_area_id
      WHERE r.period_type=$1 AND r.start_date=$2 AND r.end_date=$3
      ORDER BY r.id DESC`, [periodType, start, end]);

    res.json({ ok: true, allocations: allocsR.rows.map(mapRegionalAlloc) });
  } catch (e) {
    console.error('cascade/regional/post', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// GET /cascade/area — Area Manager sees what Regional gave them, can cascade to clusters
router.get('/cascade/area', roleRequired('AREA_MANAGER', 'ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const client = await pool.connect();
  try {
    const me = (await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId])).rows[0];
    if (!me.assigned_area_id) return res.status(403).json({ error: 'Not assigned to an area' });

    const periodType = req.query.periodType || 'ANNUAL';
    const { start: startDate, end: endDate } = getCascadeDates(periodType);
    const kpiId = parseInt(req.query.kpiId) || null;

    const kpisR = await client.query(`SELECT * FROM kpis WHERE is_active=TRUE ORDER BY display_order, id`);
    const kpis = kpisR.rows;
    const selectedKpi = kpiId ? kpis.find(k => k.id === kpiId) : kpis[0];
    const kpi = selectedKpi || kpis[0];

    const regAllocR = await client.query(`
      SELECT * FROM regional_plan_allocations
      WHERE to_area_id=$1 AND period_type=$2 AND start_date=$3 AND end_date=$4
      LIMIT 1`,
      [me.assigned_area_id, periodType, startDate, endDate]
    );
    const regAlloc = regAllocR.rows[0] ? mapRegionalAlloc(regAllocR.rows[0]) : null;

    const clusterAllocsR = await client.query(`
      SELECT a.*, c.name AS cluster_name FROM area_plan_allocations a
      JOIN clusters c ON c.id=a.to_cluster_id
      WHERE a.from_area_id=$1 AND a.period_type=$2 AND a.start_date=$3 AND a.end_date=$4
      ORDER BY a.id`,
      [me.assigned_area_id, periodType, startDate, endDate]
    );
    const clusterAllocs = clusterAllocsR.rows.map(mapAreaAlloc);

    const clustersR = await client.query(`SELECT * FROM clusters WHERE area_id=$1 AND is_active=TRUE ORDER BY id`, [me.assigned_area_id]);
    const branchesR = await client.query(`SELECT * FROM branches WHERE is_active ORDER BY id`);

    const closingR = await client.query(`
      SELECT a.branch_id, a.kpi_id, a.amount FROM cbs_actuals a
      INNER JOIN (SELECT branch_id, kpi_id, MAX(date) AS md FROM cbs_actuals WHERE date <= $1 GROUP BY branch_id, kpi_id) m
      ON m.branch_id = a.branch_id AND m.kpi_id = a.kpi_id AND m.md = a.date`,
      [endDate]);
    const juneR = await client.query(`SELECT branch_id, balance FROM branch_june_baseline WHERE kpi_id IS NULL AND as_of='2026-06-30'`);

    const closingMap = new Map();
    closingR.rows.forEach(r => { closingMap.set(`${r.branch_id}|${r.kpi_id}`, Number(r.amount)); });
    const juneMap = new Map();
    juneR.rows.forEach(r => { juneMap.set(r.branch_id, Number(r.balance)); });

    const getClosing = (bId) => closingMap.get(`${bId}|${kpi?.id}`) || 0;
    const getJune = (bId) => juneMap.get(bId) || 0;

    const clusterRows = clustersR.rows.map(cluster => {
      const alloc = clusterAllocs.find(a => a.toClusterId === cluster.id);
      const totalAlloc = alloc ? alloc.totalAllocated : 0;

      const clBranches = branchesR.rows.filter(b => b.cluster_id === cluster.id);
      let clCbs = 0, clJune = 0;
      for (const b of clBranches) {
        const closing = getClosing(b.id);
        clCbs += closing;
        clJune += getJune(b.id);
      }

      const vsJune = clCbs - clJune;
      const ach = totalAlloc > 0 ? (clCbs / totalAlloc) * 100 : 0;
      const gap = totalAlloc - clCbs;

      const branchRows = clBranches.map(b => {
        const closing = getClosing(b.id);
        const june = getJune(b.id);
        const brAlloc = clBranches.length > 0 ? totalAlloc / clBranches.length : 0;
        const achb = brAlloc > 0 ? (closing / brAlloc) * 100 : 0;
        return {
          entityId: b.id, entityName: b.name, branchCode: b.code,
          allocated: brAlloc, currentCbs: closing, juneBaseline: june, vsJune: closing - june,
          gap: brAlloc - closing,
          achievementPct: Math.round(achb * 10) / 10,
          status: cascadeStatus(achb),
        };
      });

      return {
        entityId: cluster.id, entityName: cluster.name,
        allocated: totalAlloc, currentCbs: clCbs, juneBaseline: clJune, vsJune,
        gap, achievementPct: Math.round(ach * 10) / 10,
        status: cascadeStatus(ach),
        children: branchRows,
      };
    });

    const totalRegAlloc = regAlloc ? regAlloc.totalAllocated : 0;
    const totalClusterAlloc = clusterRows.reduce((s, r) => s + r.allocated, 0);
    const totalCbs = clusterRows.reduce((s, r) => s + r.currentCbs, 0);
    const totalJune = clusterRows.reduce((s, r) => s + r.juneBaseline, 0);
    const totalVsJune = totalCbs - totalJune;
    const overallAch = totalRegAlloc > 0 ? (totalCbs / totalRegAlloc) * 100 : 0;
    const cascadeStatus_ = totalClusterAlloc > 0 ? 'ACTIVE' : totalRegAlloc > 0 ? 'PENDING' : 'NONE';

    res.json({
      periodType, startDate, endDate,
      periodLabel: cascadePeriodLabel(periodType, startDate, endDate),
      kpis: kpis.map(k => ({ id: k.id, code: k.code, name: k.name, unit: k.unit, isCurrency: k.is_currency })),
      selectedKpiId: kpi?.id || null,
      regionalAllocation: regAlloc,
      clusterAllocations: clusterAllocs,
      summary: {
        totalAllocated: totalRegAlloc,
        totalCascaded: totalClusterAlloc,
        totalCbs, totalJuneBaseline: totalJune, totalVsJune,
        overallAchievementPct: Math.round(overallAch * 10) / 10,
        overallStatus: cascadeStatus(overallAch),
        cascadeStatus: cascadeStatus_,
        periodLabel: cascadePeriodLabel(periodType, startDate, endDate),
      },
      rows: clusterRows,
    });
  } catch (e) {
    console.error('cascade/area', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// POST /cascade/area — Area Manager cascades to clusters
router.post('/cascade/area', roleRequired('AREA_MANAGER', 'ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { clusterAllocations, periodType, startDate, endDate, kpiId } = req.body || {};
  if (!Array.isArray(clusterAllocations) || !periodType) return res.status(400).json({ error: 'clusterAllocations array and periodType required' });
  const client = await pool.connect();
  try {
    const me = (await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId])).rows[0];
    if (!me.assigned_area_id) return res.status(403).json({ error: 'Not assigned to an area' });

    const start = startDate || getCascadeDates(periodType).start;
    const end = endDate || getCascadeDates(periodType).end;

    for (const alloc of clusterAllocations) {
      if (!alloc.clusterId || !alloc.amount) continue;
      await client.query(`
        INSERT INTO area_plan_allocations (from_user_id, from_area_id, to_cluster_id, period_type, start_date, end_date, total_allocated, kpi_id, status)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'ACTIVE')
        ON CONFLICT (to_cluster_id, period_type, start_date, end_date, kpi_id)
        DO UPDATE SET total_allocated=EXCLUDED.total_allocated, updated_at=NOW()`,
        [req.userId, me.assigned_area_id, parseInt(alloc.clusterId), periodType, start, end, Number(alloc.amount), kpiId ? parseInt(kpiId) : null]
      );
    }

    await audit(client, req, 'AREA_PLAN_CASCADE', 'area_plan_allocations', 'multi',
      `Area ${me.assigned_area_id} cascaded plan to ${clusterAllocations.length} clusters (${periodType})`);

    const allocsR = await client.query(`
      SELECT a.*, c.name AS cluster_name FROM area_plan_allocations a
      JOIN clusters c ON c.id=a.to_cluster_id
      WHERE a.from_area_id=$1 AND a.period_type=$2 AND a.start_date=$3 AND a.end_date=$4
      ORDER BY a.id`, [me.assigned_area_id, periodType, start, end]);

    res.json({ ok: true, allocations: allocsR.rows.map(mapAreaAlloc) });
  } catch (e) {
    console.error('cascade/area/post', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// GET /cascade/cluster — Cluster Officer sees what Area gave them, can cascade to branches
router.get('/cascade/cluster', roleRequired('CLUSTER_OFFICER', 'AREA_CLUSTER', 'ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const client = await pool.connect();
  try {
    const me = (await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId])).rows[0];
    if (!me.assigned_cluster_id) return res.status(403).json({ error: 'Not assigned to a cluster' });

    const periodType = req.query.periodType || 'ANNUAL';
    const { start: startDate, end: endDate } = getCascadeDates(periodType);
    const kpiId = parseInt(req.query.kpiId) || null;

    const kpisR = await client.query(`SELECT * FROM kpis WHERE is_active=TRUE ORDER BY display_order, id`);
    const kpis = kpisR.rows;
    const selectedKpi = kpiId ? kpis.find(k => k.id === kpiId) : kpis[0];
    const kpi = selectedKpi || kpis[0];

    const areaAllocR = await client.query(`
      SELECT * FROM area_plan_allocations
      WHERE to_cluster_id=$1 AND period_type=$2 AND start_date=$3 AND end_date=$4
      LIMIT 1`,
      [me.assigned_cluster_id, periodType, startDate, endDate]
    );
    const areaAlloc = areaAllocR.rows[0] ? mapAreaAlloc(areaAllocR.rows[0]) : null;

    const branchAllocsR = await client.query(`
      SELECT c.*, b.name AS branch_name FROM cluster_plan_allocations c
      JOIN branches b ON b.id=c.to_branch_id
      WHERE c.from_cluster_id=$1 AND c.period_type=$2 AND c.start_date=$3 AND c.end_date=$4
      ORDER BY c.id`,
      [me.assigned_cluster_id, periodType, startDate, endDate]
    );
    const branchAllocs = branchAllocsR.rows.map(mapClusterAlloc);

    const branchesR = await client.query(`SELECT * FROM branches WHERE cluster_id=$1 AND is_active=TRUE ORDER BY id`, [me.assigned_cluster_id]);

    const closingR = await client.query(`
      SELECT a.branch_id, a.kpi_id, a.amount FROM cbs_actuals a
      INNER JOIN (SELECT branch_id, kpi_id, MAX(date) AS md FROM cbs_actuals WHERE date <= $1 GROUP BY branch_id, kpi_id) m
      ON m.branch_id = a.branch_id AND m.kpi_id = a.kpi_id AND m.md = a.date`,
      [endDate]);
    const juneR = await client.query(`SELECT branch_id, balance FROM branch_june_baseline WHERE kpi_id IS NULL AND as_of='2026-06-30'`);

    const closingMap = new Map();
    closingR.rows.forEach(r => { closingMap.set(`${r.branch_id}|${r.kpi_id}`, Number(r.amount)); });
    const juneMap = new Map();
    juneR.rows.forEach(r => { juneMap.set(r.branch_id, Number(r.balance)); });

    const getClosing = (bId) => closingMap.get(`${bId}|${kpi?.id}`) || 0;
    const getJune = (bId) => juneMap.get(bId) || 0;

    const totalAreaAlloc = areaAlloc ? areaAlloc.totalAllocated : 0;

    const branchRows = branchesR.rows.map(branch => {
      const alloc = branchAllocs.find(a => a.toBranchId === branch.id);
      const brAlloc = alloc ? alloc.totalAllocated : 0;
      const closing = getClosing(branch.id);
      const june = getJune(branch.id);
      const ach = brAlloc > 0 ? (closing / brAlloc) * 100 : 0;
      const gap = brAlloc - closing;

      return {
        entityId: branch.id, entityName: branch.name, branchCode: branch.code,
        allocated: brAlloc, currentCbs: closing, juneBaseline: june, vsJune: closing - june,
        gap, achievementPct: Math.round(ach * 10) / 10,
        status: cascadeStatus(ach),
      };
    });

    const totalBranchAlloc = branchRows.reduce((s, r) => s + r.allocated, 0);
    const totalCbs = branchRows.reduce((s, r) => s + r.currentCbs, 0);
    const totalJune = branchRows.reduce((s, r) => s + r.juneBaseline, 0);
    const totalVsJune = totalCbs - totalJune;
    const overallAch = totalAreaAlloc > 0 ? (totalCbs / totalAreaAlloc) * 100 : 0;
    const cascadeStatus_ = totalBranchAlloc > 0 ? 'ACTIVE' : totalAreaAlloc > 0 ? 'PENDING' : 'NONE';

    res.json({
      periodType, startDate, endDate,
      periodLabel: cascadePeriodLabel(periodType, startDate, endDate),
      kpis: kpis.map(k => ({ id: k.id, code: k.code, name: k.name, unit: k.unit, isCurrency: k.is_currency })),
      selectedKpiId: kpi?.id || null,
      areaAllocation: areaAlloc,
      branchAllocations: branchAllocs,
      summary: {
        totalAllocated: totalAreaAlloc,
        totalCascaded: totalBranchAlloc,
        totalCbs, totalJuneBaseline: totalJune, totalVsJune,
        overallAchievementPct: Math.round(overallAch * 10) / 10,
        overallStatus: cascadeStatus(overallAch),
        cascadeStatus: cascadeStatus_,
        periodLabel: cascadePeriodLabel(periodType, startDate, endDate),
      },
      rows: branchRows,
    });
  } catch (e) {
    console.error('cascade/cluster', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// POST /cascade/cluster — Cluster Officer cascades to branches
router.post('/cascade/cluster', roleRequired('CLUSTER_OFFICER', 'AREA_CLUSTER', 'ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { branchAllocations, periodType, startDate, endDate, kpiId } = req.body || {};
  if (!Array.isArray(branchAllocations) || !periodType) return res.status(400).json({ error: 'branchAllocations array and periodType required' });
  const client = await pool.connect();
  try {
    const me = (await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId])).rows[0];
    if (!me.assigned_cluster_id) return res.status(403).json({ error: 'Not assigned to a cluster' });

    const start = startDate || getCascadeDates(periodType).start;
    const end = endDate || getCascadeDates(periodType).end;

    for (const alloc of branchAllocations) {
      if (!alloc.branchId || !alloc.amount) continue;
      await client.query(`
        INSERT INTO cluster_plan_allocations (from_user_id, from_cluster_id, to_branch_id, period_type, start_date, end_date, total_allocated, kpi_id, status)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'ACTIVE')
        ON CONFLICT (to_branch_id, period_type, start_date, end_date, kpi_id)
        DO UPDATE SET total_allocated=EXCLUDED.total_allocated, updated_at=NOW()`,
        [req.userId, me.assigned_cluster_id, parseInt(alloc.branchId), periodType, start, end, Number(alloc.amount), kpiId ? parseInt(kpiId) : null]
      );
    }

    await audit(client, req, 'CLUSTER_PLAN_CASCADE', 'cluster_plan_allocations', 'multi',
      `Cluster ${me.assigned_cluster_id} cascaded plan to ${branchAllocations.length} branches (${periodType})`);

    const allocsR = await client.query(`
      SELECT c.*, b.name AS branch_name FROM cluster_plan_allocations c
      JOIN branches b ON b.id=c.to_branch_id
      WHERE c.from_cluster_id=$1 AND c.period_type=$2 AND c.start_date=$3 AND c.end_date=$4
      ORDER BY c.id`, [me.assigned_cluster_id, periodType, start, end]);

    res.json({ ok: true, allocations: allocsR.rows.map(mapClusterAlloc) });
  } catch (e) {
    console.error('cascade/cluster/post', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// GET /cascade/branch — Branch Manager sees what Cluster gave them
router.get('/cascade/branch', roleRequired('BRANCH_MANAGER', 'ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const client = await pool.connect();
  try {
    const me = (await client.query(`SELECT * FROM users WHERE id=$1`, [req.userId])).rows[0];
    if (!me.assigned_branch_id) return res.status(403).json({ error: 'Not assigned to a branch' });

    const periodType = req.query.periodType || 'ANNUAL';
    const { start: startDate, end: endDate } = getCascadeDates(periodType);
    const kpiId = parseInt(req.query.kpiId) || null;

    const kpisR = await client.query(`SELECT * FROM kpis WHERE is_active=TRUE ORDER BY display_order, id`);
    const kpis = kpisR.rows;
    const selectedKpi = kpiId ? kpis.find(k => k.id === kpiId) : kpis[0];
    const kpi = selectedKpi || kpis[0];

    const clusterAllocR = await client.query(`
      SELECT * FROM cluster_plan_allocations
      WHERE to_branch_id=$1 AND period_type=$2 AND start_date=$3 AND end_date=$4
      LIMIT 1`,
      [me.assigned_branch_id, periodType, startDate, endDate]
    );
    const clusterAlloc = clusterAllocR.rows[0] ? mapClusterAlloc(clusterAllocR.rows[0]) : null;

    const branch = (await client.query(`SELECT * FROM branches WHERE id=$1`, [me.assigned_branch_id])).rows[0];

    const closingR = await client.query(`
      SELECT amount FROM cbs_actuals WHERE branch_id=$1 AND kpi_id=$2 AND date <= $3 ORDER BY date DESC LIMIT 1`,
      [branch.id, kpi?.id, endDate]
    );
    const juneR = await client.query(`SELECT balance FROM branch_june_baseline WHERE branch_id=$1 AND kpi_id IS NULL AND as_of='2026-06-30'`, [branch.id]);

    const closing = closingR.rows[0] ? Number(closingR.rows[0].amount) : 0;
    const june = juneR.rows[0] ? Number(juneR.rows[0].balance) : 0;
    const vsJune = closing - june;
    const totalAlloc = clusterAlloc ? clusterAlloc.totalAllocated : 0;
    const ach = totalAlloc > 0 ? (closing / totalAlloc) * 100 : 0;
    const gap = totalAlloc - closing;

    res.json({
      periodType, startDate, endDate,
      periodLabel: cascadePeriodLabel(periodType, startDate, endDate),
      kpis: kpis.map(k => ({ id: k.id, code: k.code, name: k.name, unit: k.unit, isCurrency: k.is_currency })),
      selectedKpiId: kpi?.id || null,
      clusterAllocation: clusterAlloc,
      branch: { id: branch.id, name: branch.name, code: branch.code, managerName: branch.manager_name },
      summary: {
        totalAllocated: totalAlloc,
        totalCbs: closing, totalJuneBaseline: june, totalVsJune: vsJune,
        overallAchievementPct: Math.round(ach * 10) / 10,
        overallStatus: cascadeStatus(ach),
        periodLabel: cascadePeriodLabel(periodType, startDate, endDate),
      },
      currentCbs: closing,
      achievementPct: Math.round(ach * 10) / 10,
      gap,
      status: cascadeStatus(ach),
    });
  } catch (e) {
    console.error('cascade/branch', e);
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

module.exports = router;
