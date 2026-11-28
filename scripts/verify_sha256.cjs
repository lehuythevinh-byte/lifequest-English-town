'use strict';
/* Verifies the 10 original V113 parts (SHA-256) and, if present, the built dist/index.html against dist/build-manifest.json.
 * Usage: node scripts/verify_sha256.cjs */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ROOT = path.resolve(__dirname, '..');
const { verifyParts } = require('../v114/build.cjs');
try { verifyParts(); } catch (e) { console.error('✗', e.message); process.exit(1); }
const man = path.join(ROOT, 'dist', 'build-manifest.json');
if (fs.existsSync(man)) {
  const m = JSON.parse(fs.readFileSync(man, 'utf8'));
  for (const f of [m.output, m.gzip]) {
    const p = path.join(ROOT, f.file); if (!fs.existsSync(p)) { console.log('–', f.file, 'missing (run npm run build)'); continue; }
    const h = crypto.createHash('sha256'); const fd = fs.openSync(p, 'r'); const buf = Buffer.alloc(1 << 20); let n; while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n)); fs.closeSync(fd);
    const ok = h.digest('hex') === f.sha256; console.log(ok ? '✓' : '✗', f.file, f.sha256); if (!ok) process.exitCode = 1;
  }
  for (const f of m.injected) { const p = path.join(ROOT, f.file); const ok = fs.existsSync(p) && crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') === f.sha256; if (!ok) { console.log('✗ changed since build:', f.file); process.exitCode = 1; } }
  if (!process.exitCode) console.log('✓ all injected sources match the build manifest');
}
