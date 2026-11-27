'use strict';
// Compatibility entry point for Render services configured with "node server.cjs".
// Build verifies the original V113 SHA-256 before starting the Python backend.
const { spawnSync, spawn } = require('node:child_process');
const path = require('node:path');
const root = __dirname;
const python = process.env.PYTHON_EXECUTABLE || 'python3';
const build = spawnSync(python, [path.join(root, 'v113', 'build.py')], {
  cwd: root, stdio: 'inherit', env: process.env
});
if (build.error || build.status !== 0) {
  if (build.error) console.error('V113 build failed:', build.error.message);
  process.exit(build.status || 1);
}
const child = spawn(python, [path.join(root, 'v113', 'server.py')], {
  cwd: root, stdio: 'inherit', env: process.env
});
child.on('error', err => {
  console.error('V113 server failed:', err.message);
  process.exitCode = 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => { if (!child.killed) child.kill(signal); });
}
child.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal === 'SIGTERM' ? 0 : 1);
});
