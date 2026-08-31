const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.PGHOST || '127.0.0.1',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'branch_kpi',
  password: process.env.PGPASSWORD || '',
  database: process.env.PGDATABASE || 'branch_kpi',
  max: 10,
});

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL,
  assigned_area_id INT,
  assigned_cluster_id INT,
  assigned_branch_id INT,
  phone TEXT DEFAULT '',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS areas (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  manager_user_id INT,
  description TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS clusters (
  id SERIAL PRIMARY KEY,
  area_id INT NOT NULL REFERENCES areas(id),
  code TEXT,
  name TEXT NOT NULL,
  officer_user_id INT
);
CREATE TABLE IF NOT EXISTS branches (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  area_id INT NOT NULL REFERENCES areas(id),
  cluster_id INT NOT NULL REFERENCES clusters(id),
  tier TEXT DEFAULT 'Grade 3',
  city TEXT DEFAULT '',
  manager_user_id INT,
  manager_name TEXT DEFAULT '',
  manager_phone TEXT DEFAULT '',
  is_active BOOLEAN DEFAULT TRUE
);
CREATE TABLE IF NOT EXISTS kpis (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT DEFAULT 'Deposit',
  unit TEXT DEFAULT 'ETB',
  calculation_type TEXT DEFAULT 'SUM_DAILY',
  requires_daily_entry BOOLEAN DEFAULT TRUE,
  display_order INT DEFAULT 99,
  is_active BOOLEAN DEFAULT TRUE,
  description TEXT DEFAULT '',
  is_currency BOOLEAN DEFAULT TRUE
);
CREATE TABLE IF NOT EXISTS promise_plans (
  id SERIAL PRIMARY KEY,
  branch_id INT NOT NULL REFERENCES branches(id),
  kpi_id INT NOT NULL REFERENCES kpis(id),
  period_type TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_promised NUMERIC NOT NULL,
  working_day_count INT NOT NULL,
  daily_target NUMERIC NOT NULL,
  submitted_by_user_id INT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(branch_id, kpi_id, period_type, start_date, end_date)
);
CREATE TABLE IF NOT EXISTS cbs_uploads (
  id SERIAL PRIMARY KEY,
  file_name TEXT DEFAULT '',
  business_date DATE,
  uploaded_by_user_id INT,
  uploaded_at TIMESTAMPTZ DEFAULT NOW(),
  rows_total INT DEFAULT 0,
  rows_accepted INT DEFAULT 0,
  rows_rejected INT DEFAULT 0
);
CREATE TABLE IF NOT EXISTS cbs_actuals (
  id SERIAL PRIMARY KEY,
  date DATE NOT NULL,
  branch_id INT NOT NULL REFERENCES branches(id),
  kpi_id INT NOT NULL REFERENCES kpis(id),
  amount NUMERIC NOT NULL,
  upload_id INT REFERENCES cbs_uploads(id),
  UNIQUE(date, branch_id, kpi_id)
);
CREATE TABLE IF NOT EXISTS branch_june_baseline (
  id SERIAL PRIMARY KEY,
  branch_id INT NOT NULL REFERENCES branches(id),
  kpi_id INT REFERENCES kpis(id),
  balance NUMERIC NOT NULL,
  as_of DATE NOT NULL DEFAULT '2026-06-30',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(branch_id, kpi_id, as_of)
);

CREATE TABLE IF NOT EXISTS progress_notes (
  id SERIAL PRIMARY KEY,
  plan_id INT NOT NULL REFERENCES promise_plans(id) ON DELETE CASCADE,
  author_user_id INT,
  author_name TEXT DEFAULT '',
  author_role TEXT DEFAULT '',
  note_type TEXT DEFAULT 'SUPERVISOR_FOLLOW_UP',
  entry_date DATE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS commitment_history (
  id SERIAL PRIMARY KEY,
  plan_id INT NOT NULL REFERENCES promise_plans(id) ON DELETE CASCADE,
  old_value NUMERIC,
  new_value NUMERIC,
  changed_by_user_id INT,
  changed_by_name TEXT DEFAULT '',
  reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  user_id INT,
  user_name TEXT DEFAULT '',
  user_role TEXT DEFAULT '',
  action TEXT,
  entity_type TEXT DEFAULT '',
  entity_id TEXT DEFAULT '',
  details TEXT DEFAULT '',
  old_state TEXT,
  new_state TEXT,
  ip_address TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS regional_plan_allocations (
  id SERIAL PRIMARY KEY,
  from_user_id INT REFERENCES users(id),
  to_area_id INT NOT NULL REFERENCES areas(id),
  period_type TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_allocated NUMERIC NOT NULL,
  kpi_id INT REFERENCES kpis(id),
  status TEXT DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(to_area_id, period_type, start_date, end_date, kpi_id)
);

CREATE TABLE IF NOT EXISTS area_plan_allocations (
  id SERIAL PRIMARY KEY,
  from_user_id INT REFERENCES users(id),
  from_area_id INT NOT NULL,
  to_cluster_id INT NOT NULL REFERENCES clusters(id),
  period_type TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_allocated NUMERIC NOT NULL,
  kpi_id INT REFERENCES kpis(id),
  status TEXT DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(to_cluster_id, period_type, start_date, end_date, kpi_id)
);

CREATE TABLE IF NOT EXISTS cluster_plan_allocations (
  id SERIAL PRIMARY KEY,
  from_user_id INT REFERENCES users(id),
  from_cluster_id INT NOT NULL,
  to_branch_id INT NOT NULL REFERENCES branches(id),
  period_type TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_allocated NUMERIC NOT NULL,
  kpi_id INT REFERENCES kpis(id),
  status TEXT DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(to_branch_id, period_type, start_date, end_date, kpi_id)
);
`;

async function initSchema() {
  const client = await pool.connect();
  try {
    await client.query(SCHEMA);
    await runMigrations(client);
  } finally {
    client.release();
  }
}

// Add new columns without dropping existing data.
async function runMigrations(client) {
  const alters = [
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_picture TEXT DEFAULT ''`,
    `ALTER TABLE branches ADD COLUMN IF NOT EXISTS manager_photo TEXT DEFAULT ''`,
    `ALTER TABLE areas ADD COLUMN IF NOT EXISTS manager_photo TEXT DEFAULT ''`,
    `ALTER TABLE areas ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE`,
    `ALTER TABLE clusters ADD COLUMN IF NOT EXISTS officer_photo TEXT DEFAULT ''`,
    `ALTER TABLE clusters ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE`,
  ];
  for (const sql of alters) {
    try { await client.query(sql); } catch (e) { console.error('migration error', sql, e.message); }
  }
}

module.exports = { pool, initSchema };
