require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const { initSchema, pool } = require('./db.cjs');
const routes = require('./routes.cjs');

const PORT = parseInt(process.env.PORT || '4500', 10);
const DIST = path.join(__dirname, '..', 'dist');

async function main() {
  await initSchema();

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // API
  app.use('/api', routes);

  // Static frontend + SPA fallback
  if (fs.existsSync(DIST)) {
    app.use(express.static(DIST, { maxAge: '1y', index: false }));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
      // Missing static assets must 404 — never fall back to HTML (prevents MIME-type blocks)
      if (req.path.startsWith('/assets/')) return res.status(404).end();
      res.setHeader('Cache-Control', 'no-store, must-revalidate');
      res.sendFile(path.join(DIST, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Branch KPI server (API + app) on http://0.0.0.0:${PORT}`);
  });

  process.on('unhandledRejection', err => console.error('unhandledRejection', err));
}

main().catch(err => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
