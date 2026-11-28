'use strict';
/* LifeQuest V114 entry point (Render: "node server_v114.cjs"; Windows: Run_V114_Windows.cmd).
 * server.cjs, Run_Windows.cmd, render.yaml are the original V113 files (Python relay, no /api/v114 routes).
 * Builds dist/index.html from the verified V113 parts if it is missing, then serves the game and the Claude relay. */
const fs = require('node:fs');
const path = require('node:path');
const { createApp, loadEnv, VERSION } = require('./v114/server/app.cjs');
loadEnv(path.join(__dirname, '.env'));
if (!fs.existsSync(path.join(__dirname, 'dist', 'index.html')) || process.argv.includes('--rebuild')) {
  const result = require('node:child_process').spawnSync(process.execPath, [path.join(__dirname, 'v114', 'build.cjs')], { stdio: 'inherit' });
  if (result.error || result.status !== 0) { console.error('Build failed:', result.error || result.signal || result.status); process.exit(1); }
}
const host = process.env.HOST || '0.0.0.0';
const port = +process.env.PORT || 10000;
(async () => {
  // Optional admin database (PostgreSQL via DATABASE_URL, or local SQLite). Never blocks the game if it cannot start.
  const admin = await require('./v114/server/admin.cjs').createAdmin({ env: process.env, root: __dirname, port });
  if (process.argv[2] === 'reset-owner') {
    try { await admin.resetOwner(process.env.LQ_NEW_OWNER_PASSWORD); console.log('Owner password reset; sessions revoked.'); } catch (e) { console.error(e.message); process.exitCode = 1; }
    await admin.close(); return;
  }
  const { server, status } = createApp({ admin });
  server.listen(port, host, () => {
    const s = status();
    console.log(`LifeQuest ${VERSION} on http://${host === '0.0.0.0' ? 'localhost' : host}:${port} · model ${s.model} · AI ready: ${s.ai_ready}${s.ai_ready ? '' : ' (game runs offline; set ANTHROPIC_API_KEY and ENABLE_PUBLIC_AI=1 to enable)'} · admin database: ${admin.mode} · cloud accounts: ${s.cloud_accounts_enabled ? 'on' : 'off'}`);
  });
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(async () => { await admin.close().catch(() => {}); process.exit(0); }); setTimeout(() => process.exit(0), 3000).unref(); });
})();
