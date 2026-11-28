'use strict';
// Compatibility for the existing Render start command: node server.cjs.
// Normal production builds install dependencies before starting.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
try { require.resolve('@anthropic-ai/sdk'); require.resolve('pg'); }
catch (_) {
  console.log('V114 dependencies missing; installing from package-lock.json');
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const r = spawnSync(npm, ['ci', '--omit=dev', '--no-audit', '--no-fund'], { cwd: __dirname, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.error || r.status !== 0) { console.error('Dependency installation failed; set Render build command to npm ci --omit=dev && npm run build'); process.exit(1); }
}
require(path.join(__dirname, 'server_v114.cjs'));
