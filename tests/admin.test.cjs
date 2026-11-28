'use strict';
/* Admin database integration test (ported from LifeQuest Admin Database V1.2 test-admin.mjs) against the real V114 server.
 * Uses a temporary local SQLite database (Node ≥ 22.13). It does NOT prove that a production PostgreSQL/Supabase
 * DATABASE_URL, Supabase Auth settings or the public.saves SQL are configured — check /health after deploying.
 * Run: node tests/admin.test.cjs */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { randomBytes } = require('node:crypto');
const assert = require('node:assert/strict');
const ROOT = path.resolve(__dirname, '..');

async function freePort() { const s = net.createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r)); const p = s.address().port; await new Promise((r) => s.close(r)); return p; }
function startServer(env) {
  const child = spawn(process.execPath, ['server_v114.cjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; child.stderr.on('data', (b) => { out += b; });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Startup timeout\n' + out)), 20000);
    child.stdout.on('data', (b) => { out += b; if (String(b).includes(' on http://')) { clearTimeout(t); resolve({ child, log: () => out }); } });
    child.once('exit', () => { clearTimeout(t); reject(new Error('Server exited\n' + out)); });
  });
}
const stop = async (s) => { if (s && s.child.exitCode === null) { s.child.kill(); await new Promise((r) => s.child.once('exit', r)); } };

(async () => {
  let passed = 0; const pass = (m) => { passed++; console.log('PASS ' + m); };
  const port = await freePort(); const origin = 'http://127.0.0.1:' + port;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lq-admin-'));
  const ownerPw = randomBytes(24).toString('hex'), adminPw = randomBytes(24).toString('hex');
  const base = { ...process.env, RENDER: 'false', PORT: String(port), HOST: '127.0.0.1', ENABLE_PUBLIC_AI: '0', ANTHROPIC_API_KEY: '', DATABASE_URL: '' };
  const env = { ...base, PUBLIC_ORIGIN: origin, DB_PATH: path.join(dir, 'test.sqlite'), LQ_OWNER_USERNAME: 'vinh', LQ_OWNER_PASSWORD: ownerPw, SUPABASE_URL: 'https://testproject.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_public_key' };
  async function req(p, status, { method = 'GET', body, cookie, originOverride = origin } = {}) {
    const r = await fetch(origin + p, { method, redirect: 'manual', headers: { ...(body ? { 'Content-Type': 'application/json', Origin: originOverride } : {}), ...(cookie ? { Cookie: cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    assert.equal(r.status, status, `${method} ${p}`); return r;
  }
  const cookieOf = (r) => r.headers.get('set-cookie').split(';')[0];
  let s;
  try {
    // 1 · no database configured: game + AI routes still work, admin answers 503, cloud accounts off
    s = await startServer({ ...base, PUBLIC_ORIGIN: origin, SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '', SUPABASE_ANON_KEY: '', LQ_OWNER_PASSWORD: '', DB_PATH: '', LQ_ADMIN: '' });
    let h = await (await req('/health', 200)).json(); assert.equal(h.database, 'off'); assert.equal(h.cloud_accounts_enabled, false);
    await req('/api/admin/me', 503); await req('/', 200, { method: 'HEAD' });
    assert.equal((await (await req('/api/config', 200)).json()).cloudAccountsEnabled, false);
    pass('Without a database the game still runs; admin API answers 503; cloud accounts off');
    await stop(s);

    // 2 · a secret key is never exposed
    s = await startServer({ ...base, PUBLIC_ORIGIN: origin, SUPABASE_URL: 'https://testproject.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_secret_should_never_reach_browser', LQ_OWNER_PASSWORD: '', DB_PATH: '' });
    const leaked = await (await req('/api/config.js', 200)).text(); assert.equal(leaked.includes('sb_secret'), false); assert.equal((await (await req('/api/config', 200)).json()).cloudAccountsEnabled, false);
    pass('Secret/service-role Supabase keys are refused (fail closed)');
    await stop(s);

    // 3 · SQLite admin database
    s = await startServer(env);
    h = await (await req('/health', 200)).json(); assert.equal(h.database, 'sqlite'); assert.equal(h.cloud_accounts_enabled, true);
    const cfg = await (await req('/api/config', 200)).json();
    assert.deepEqual(cfg, { supabaseUrl: 'https://testproject.supabase.co', supabasePublishableKey: 'sb_publishable_test_public_key', cloudAccountsEnabled: true });
    const js = await (await req('/api/config.js', 200)).text(); assert.ok(js.startsWith('window.__LQ_PUBLIC_CONFIG=')); assert.equal(/DATABASE_URL|test\.sqlite|password/i.test(js + JSON.stringify(cfg)), false);
    assert.equal(s.log().includes(ownerPw), false);
    pass('/api/config and /api/config.js expose only the public Supabase URL + publishable key');
    await req('/', 200, { method: 'HEAD' }); await req('/admin', 200, { method: 'HEAD' }); await req('/api/admin/accounts', 401);
    pass('Game and admin page public; admin API rejected without login');
    await req('/api/admin/login', 403, { method: 'POST', body: { username: 'vinh', password: ownerPw }, originOverride: 'https://example.com' });
    await req('/api/admin/login', 401, { method: 'POST', body: { username: 'vinh', password: 'wrong-password-123' } });
    pass('Cross-origin request and wrong password rejected');
    const o = cookieOf(await req('/api/admin/login', 200, { method: 'POST', body: { username: 'vinh', password: ownerPw } }));
    await req('/api/admin/accounts', 200, { cookie: o });
    await req('/api/admin/accounts', 201, { method: 'POST', body: { username: 'testadmin@example.test', password: adminPw }, cookie: o });
    pass('Owner login and administrator creation');
    const a = cookieOf(await req('/api/admin/login', 200, { method: 'POST', body: { username: 'testadmin@example.test', password: adminPw } }));
    await req('/api/admin/me', 200, { cookie: a }); await req('/api/admin/accounts', 403, { cookie: a });
    await req('/api/admin/accounts', 403, { method: 'POST', body: { username: 'fake', password: adminPw }, cookie: a });
    pass('Admin has no Owner permissions');
    await stop(s); s = await startServer({ ...env, LQ_OWNER_PASSWORD: '' });
    await req('/api/admin/me', 200, { cookie: a }); await req('/api/admin/accounts', 200, { cookie: o });
    pass('Accounts and sessions persist across a restart (Owner password no longer needed)');
    await req('/api/admin/accounts/status', 200, { method: 'POST', body: { username: 'testadmin@example.test', active: false }, cookie: o });
    await req('/api/admin/me', 401, { cookie: a });
    await req('/api/admin/login', 401, { method: 'POST', body: { username: 'testadmin@example.test', password: adminPw } });
    pass('Disabling an admin revokes the session and blocks login');
    const audit = await (await req('/api/admin/audit', 200, { cookie: o })).json(); assert.ok(audit.events.some((e) => e.event === 'admin_disabled'));
    await req('/api/admin/email', 401, { method: 'POST', body: { email: 'owner@example.test', password: 'wrong-password-123' }, cookie: o });
    await req('/api/admin/email', 200, { method: 'POST', body: { email: 'owner@example.test', password: ownerPw }, cookie: o });
    await req('/api/admin/me', 401, { cookie: o });
    await req('/api/admin/login', 401, { method: 'POST', body: { username: 'vinh', password: ownerPw } });
    const migrated = cookieOf(await req('/api/admin/login', 200, { method: 'POST', body: { email: 'owner@example.test', password: ownerPw } }));
    await req('/api/admin/logout', 200, { method: 'POST', body: {}, cookie: migrated }); await req('/api/admin/me', 401, { cookie: migrated });
    pass('Audit log and logout');
    console.log(`${passed}/10 admin database checks passed`);
  } catch (e) { console.error('FAIL', e.message); process.exitCode = 1; }
  finally { await stop(s); fs.rmSync(dir, { recursive: true, force: true }); }
})();
