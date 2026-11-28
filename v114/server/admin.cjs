'use strict';
/* LifeQuest V114 · Admin accounts + public Supabase config (ported from LifeQuest Admin Database PostgreSQL/Supabase V1.2, server.mjs).
 * Routes: GET /api/config (browser-safe Supabase URL + publishable key only), GET /api/config.js (same, as a script the game
 * reads before its own config), GET /admin (admin page), /api/admin/* (Owner/Admin login, accounts, audit).
 * The admin database is optional: it starts only when DATABASE_URL, DB_PATH, LQ_OWNER_PASSWORD or LQ_ADMIN=1 is set.
 * If it cannot start (missing Owner password, bad URL, no driver…) the game and AI keep running and /api/admin answers 503.
 * DATABASE_URL, the Postgres password and any service-role key are never sent to the browser or written to the log. */
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, createHash, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { openDatabase } = require('./database.cjs');
const cloudDb = require('./cloud.cjs');
const scryptAsync = promisify(scrypt);
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const sha = (v) => createHash('sha256').update(v).digest('hex');
// Email is the new login identifier. Legacy names remain valid until the account owner converts them.
const email = (v) => {
  if (typeof v !== 'string') return null;
  const x = v.trim().toLowerCase();
  return x.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]{1,64}@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(x) && !x.includes('..') ? x : null;
};
const username = (v) => email(v) || (typeof v === 'string' && /^[a-z0-9][a-z0-9_.-]{2,31}$/.test(v) ? v : null);
const passwordOK = (v) => typeof v === 'string' && v.length >= 12 && v.length <= 128;
async function hash(password) { const salt = randomBytes(16).toString('hex'); const key = await scryptAsync(password, salt, 64, SCRYPT); return `scrypt$${salt}$${key.toString('hex')}`; }
async function verify(password, encoded) {
  if (typeof password !== 'string' || password.length > 128) return false;
  try { const [, salt, keyHex] = encoded.split('$'); const expected = Buffer.from(keyHex, 'hex'); const actual = await scryptAsync(password, salt, 64, SCRYPT); return expected.length === actual.length && timingSafeEqual(expected, actual); } catch { return false; }
}

// Browser-safe Supabase settings for player login + cloud saves. Fails closed on secret/service-role keys.
function publicSupabaseConfig(env) {
  let supabaseUrl = (env.SUPABASE_URL || '').trim();
  const key = (env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || '').trim();
  let privileged = key.startsWith('sb_secret_');
  if (!privileged && key.split('.').length === 3) { try { const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8')); privileged = ['service_role', 'supabase_admin'].includes(payload.role); } catch {} }
  if (privileged) return { config: { supabaseUrl: '', supabasePublishableKey: '', cloudAccountsEnabled: false }, error: 'A Supabase secret/service-role key cannot be sent to the browser. Use the publishable (sb_publishable_…) or anon key.' };
  if (!supabaseUrl && env.DATABASE_URL) { // Session Pooler user name postgres.<project-ref> → https://<project-ref>.supabase.co
    try { const m = decodeURIComponent(new URL(env.DATABASE_URL).username || '').match(/^postgres\.([a-z0-9]{16,30})$/i); if (m) supabaseUrl = `https://${m[1]}.supabase.co`; } catch {}
  }
  if (supabaseUrl) {
    let u; try { u = new URL(supabaseUrl); } catch { return { config: { supabaseUrl: '', supabasePublishableKey: '', cloudAccountsEnabled: false }, error: 'SUPABASE_URL is not a valid URL.' }; }
    const local = ['localhost', '127.0.0.1'].includes(u.hostname);
    if ((!local && u.protocol !== 'https:') || (local && !['http:', 'https:'].includes(u.protocol))) return { config: { supabaseUrl: '', supabasePublishableKey: '', cloudAccountsEnabled: false }, error: 'SUPABASE_URL must use HTTPS (except local development).' };
    supabaseUrl = u.origin;
  }
  return { config: { supabaseUrl, supabasePublishableKey: key, cloudAccountsEnabled: Boolean(supabaseUrl && key) }, error: null };
}

const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY' };
function json(res, status, value, extra = {}) { const b = Buffer.from(JSON.stringify(value)); res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length, ...extra }); res.end(b); }
const err = (res, status, message) => json(res, status, { ok: false, error: message });
async function body(req, max = 16384) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) throw Object.assign(new Error('JSON required'), { status: 415 });
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > max) throw Object.assign(new Error('Request too large'), { status: 413 }); chunks.push(c); }
  try { const v = JSON.parse(Buffer.concat(chunks).toString()); if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(); return v; } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}

async function createAdmin({ env = process.env, root, port = 10000, log = console.log } = {}) {
  const sb = publicSupabaseConfig(env);
  if (sb.error) log('Supabase config:', sb.error, '→ cloud accounts disabled');
  const configJs = `window.__LQ_PUBLIC_CONFIG=Object.freeze(${JSON.stringify(sb.config).replace(/</g, '\\u003c')});\n`;
  const adminPage = path.join(root, 'v114', 'admin', 'admin.html');
  const wanted = !!((env.DATABASE_URL || '').trim() || env.DB_PATH || env.LQ_OWNER_PASSWORD || env.LQ_ADMIN === '1');
  const state = { mode: 'off', error: wanted ? null : 'Admin database is not configured (set DATABASE_URL, or LQ_OWNER_PASSWORD for a local SQLite database).' };
  let db = null, T = null, origin = null, secure = false, dummy = null;

  if (wanted) {
    try {
      origin = new URL(env.PUBLIC_ORIGIN || env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).origin;
      secure = origin.startsWith('https:');
      if (env.RENDER === 'true' && !secure) throw new Error('Set PUBLIC_ORIGIN to the HTTPS URL of this Render service.');
      db = await openDatabase({ env, root }); T = db.tables;
      dummy = await hash(randomBytes(32).toString('hex'));
      const owner = await db.one(`SELECT * FROM ${T.accounts} WHERE role='owner'`);
      if (!owner) {
        const name = env.LQ_OWNER_EMAIL ? email(env.LQ_OWNER_EMAIL) : username(env.LQ_OWNER_USERNAME || 'vinh'); const pw = env.LQ_OWNER_PASSWORD;
        if (!name || !passwordOK(pw)) throw new Error('First start: set LQ_OWNER_USERNAME and LQ_OWNER_PASSWORD (12–128 characters).');
        await db.mutate(`INSERT INTO ${T.accounts}(username,password_hash,role,active,created_at,updated_at) VALUES(?,?, 'owner', TRUE, ?,?)`, [name, await hash(pw), Date.now(), Date.now()]);
        await db.mutate(`INSERT INTO ${T.audit}(actor_id,event,target,created_at) VALUES(?,?,?,?)`, [null, 'owner_created', name, Date.now()]);
        log('Admin: Owner account initialized');
      } else if (env.LQ_OWNER_EMAIL && !email(owner.username)) {
        // Explicit server configuration migrates the existing legacy owner, not a new player account.
        // An already migrated email is never overwritten by a stale environment variable.
        const target = email(env.LQ_OWNER_EMAIL);
        if (!target) log('Owner email migration skipped: invalid LQ_OWNER_EMAIL');
        else if (await db.one(`SELECT id FROM ${T.accounts} WHERE username=?`, [target])) log('Owner email migration skipped: identifier already exists');
        else {
          await db.transaction(async c => {
            await db.mutate(`UPDATE ${T.accounts} SET username=?,updated_at=? WHERE id=? AND username=?`, [target, Date.now(), owner.id, owner.username], c);
            await db.mutate(`DELETE FROM ${T.sessions} WHERE user_id=?`, [owner.id], c);
            await db.mutate(`INSERT INTO ${T.audit}(actor_id,event,target,created_at) VALUES(?,?,?,?)`, [owner.id, 'email_changed', null, Date.now()], c);
          });
          log('Admin: Owner login migrated to email');
        }
      }
      state.mode = db.mode;
    } catch (e) {
      state.error = e.message; state.mode = 'off';
      log('Admin database disabled:', e.message);
      if (db) { try { await db.close(); } catch {} db = null; }
    }
  }
  let cloud = { ready: false, reason: 'not_configured' };
  try {
    cloud = await cloudDb.prepareCloud(db, env, sb.config, root);
    if (cloud.ready) log('Cloud save schema ready (Supabase RLS enabled)');
  } catch (e) {
    cloud = { ready: false, reason: 'migration_failed' };
    log('Cloud save migration failed:', e.code || e.name || 'unknown');
  }
  delete env.LQ_OWNER_PASSWORD; // not kept in memory after start-up

  const now = () => Date.now();
  const getUser = (name, c = null) => db.one(`SELECT * FROM ${T.accounts} WHERE username=?`, [name], c);
  const safeUser = (u) => ({ id: u.id, username: u.username, role: u.role, active: !!u.active, created_at: u.created_at });
  const audit = (actor, event, target = null, c = null) => db.mutate(`INSERT INTO ${T.audit}(actor_id,event,target,created_at) VALUES(?,?,?,?)`, [actor, event, target, now()], c);
  const cookieName = () => (secure ? '__Host-lq_admin' : 'lq_admin');
  const cookie = (value, age) => `${cookieName()}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
  const token = (req) => { const v = (req.headers.cookie || '').split(';').map((s) => s.trim()).find((s) => s.startsWith(cookieName() + '='))?.slice(cookieName().length + 1); return /^[a-f0-9]{64}$/.test(v || '') ? v : null; };
  const session = async (req) => { const v = token(req); if (!v) return null; return db.one(`SELECT a.* FROM ${T.sessions} s JOIN ${T.accounts} a ON a.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND a.active=TRUE`, [sha(v), now()]); };
  const revoke = async (req, c = null) => { const v = token(req); if (v) await db.mutate(`DELETE FROM ${T.sessions} WHERE token_hash=?`, [sha(v)], c); };
  const attempts = new Map(); let busy = 0;
  const rate = (req, name) => { const t = now(); for (const [k, v] of attempts) if (v.until < t) attempts.delete(k); let blocked = false; for (const k of ['ip:' + req.socket.remoteAddress, 'name:' + name]) { const v = attempts.get(k) || { n: 0, until: t + 300000 }; v.n++; attempts.set(k, v); if (v.n > 10) blocked = true; } return !blocked && attempts.size < 10000; };

  async function api(req, res, p, method) {
    if (!db) return err(res, 503, 'Cơ sở dữ liệu quản trị chưa bật trên máy chủ.');
    if (method !== 'GET' && req.headers.origin !== origin) return err(res, 403, 'Invalid origin');
    if (p === '/api/admin/login' && method === 'POST') {
      const data = await body(req); const name = username(data.email || data.username) || '';
      if (!rate(req, name) || busy >= 3) return err(res, 429, 'Quá nhiều lần thử. Hãy thử lại sau.');
      busy++;
      try {
        const user = await getUser(name);
        const valid = await verify(data.password, user?.password_hash || dummy);
        if (!valid || !user?.active) return err(res, 401, 'Tên đăng nhập hoặc mật khẩu không đúng.');
        const current = await getUser(name);
        if (!current?.active || current.password_hash !== user.password_hash) return err(res, 401, 'Tài khoản đã thay đổi.');
        const t = randomBytes(32).toString('hex'); const ttl = 8 * 3600;
        await db.transaction(async (c) => {
          await revoke(req, c);
          await db.mutate(`DELETE FROM ${T.sessions} WHERE expires_at<=?`, [now()], c);
          await db.mutate(`INSERT INTO ${T.sessions}(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)`, [sha(t), user.id, now() + ttl * 1000, now()], c);
          await audit(user.id, 'login', user.username, c);
        });
        return json(res, 200, { ok: true, user: safeUser(current) }, { 'Set-Cookie': cookie(t, ttl) });
      } finally { busy--; }
    }
    const user = await session(req);
    if (!user) return err(res, 401, 'Cần đăng nhập quản trị.');
    if (p === '/api/admin/me' && method === 'GET') return json(res, 200, { ok: true, user: safeUser(user), database: db.mode });
    if (p === '/api/admin/logout' && method === 'POST') { await db.transaction(async (c) => { await revoke(req, c); await audit(user.id, 'logout', user.username, c); }); return json(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) }); }
    if (p === '/api/admin/password' && method === 'POST') {
      const data = await body(req);
      if (!passwordOK(data.newPassword)) return err(res, 400, 'Mật khẩu mới phải có 12–128 ký tự.');
      if (!rate(req, user.username) || busy >= 3) return err(res, 429, 'Thử lại sau.');
      busy++;
      try {
        if (!(await verify(data.oldPassword, user.password_hash))) return err(res, 401, 'Mật khẩu hiện tại không đúng.');
        const newHash = await hash(data.newPassword);
        const current = await session(req);
        if (!current || current.password_hash !== user.password_hash) return err(res, 401, 'Phiên đã thay đổi.');
        await db.transaction(async (c) => { await db.mutate(`UPDATE ${T.accounts} SET password_hash=?,updated_at=? WHERE id=?`, [newHash, now(), user.id], c); await db.mutate(`DELETE FROM ${T.sessions} WHERE user_id=?`, [user.id], c); await audit(user.id, 'password_changed', user.username, c); });
        return json(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
      } finally { busy--; }
    }
    if (p === '/api/admin/email' && method === 'POST') {
      const data = await body(req);
      const target = email(data.email);
      if (!target) return err(res, 400, 'Email không hợp lệ.');
      if (target === user.username) return json(res, 200, { ok: true, changed: false });
      if (!rate(req, user.username) || busy >= 3) return err(res, 429, 'Thử lại sau.');
      busy++;
      try {
        if (!(await verify(data.password, user.password_hash))) return err(res, 401, 'Mật khẩu hiện tại không đúng.');
        const current = await session(req);
        if (!current || current.password_hash !== user.password_hash || current.username !== user.username) return err(res, 401, 'Phiên đã thay đổi.');
        if (await getUser(target)) return err(res, 409, 'Email đã được sử dụng.');
        try {
          await db.transaction(async c => {
            const changed = await db.mutate(`UPDATE ${T.accounts} SET username=?,updated_at=? WHERE id=? AND username=? AND password_hash=?`, [target, now(), user.id, user.username, user.password_hash], c);
            if (Number(changed.rowCount ?? changed.changes) !== 1) throw Object.assign(new Error('Tài khoản đã thay đổi.'), { status: 409 });
            await db.mutate(`DELETE FROM ${T.sessions} WHERE user_id=?`, [user.id], c);
            await audit(user.id, 'email_changed', null, c);
          });
        } catch (e) {
          if (e.code === '23505' || String(e.message).includes('UNIQUE constraint failed')) return err(res, 409, 'Email đã được sử dụng.');
          throw e;
        }
        return json(res, 200, { ok: true, changed: true }, { 'Set-Cookie': cookie('', 0) });
      } finally { busy--; }
    }
    if (user.role !== 'owner') return err(res, 403, 'Chỉ chủ sở hữu có quyền quản lý tài khoản.');
    if (p === '/api/admin/cloud-overview' && method === 'GET') return json(res, 200, { ok: true, ...(await cloudDb.overview(db, cloud)) });
    if (p === '/api/admin/accounts' && method === 'GET') return json(res, 200, { ok: true, accounts: (await db.many(`SELECT id,username,role,active,created_at FROM ${T.accounts} ORDER BY id`)).map(safeUser) });
    if (p === '/api/admin/audit' && method === 'GET') return json(res, 200, { ok: true, events: await db.many(`SELECT a.event,a.target,a.created_at,b.username AS actor FROM ${T.audit} a LEFT JOIN ${T.accounts} b ON b.id=a.actor_id ORDER BY a.id DESC LIMIT 100`) });
    if (p === '/api/admin/accounts' && method === 'POST') {
      const data = await body(req); const name = email(data.email || data.username);
      if (!name || !passwordOK(data.password)) return err(res, 400, 'Email hợp lệ; mật khẩu 12–128 ký tự.');
      if (await getUser(name)) return err(res, 409, 'Tên đăng nhập đã tồn tại.');
      if (busy >= 3) return err(res, 429, 'Thử lại sau.');
      busy++;
      try {
        const passwordHash = await hash(data.password);
        if ((await session(req))?.role !== 'owner') return err(res, 401, 'Phiên đã hết hạn.');
        if (await getUser(name)) return err(res, 409, 'Tên đăng nhập đã tồn tại.');
        await db.transaction(async (c) => { await db.mutate(`INSERT INTO ${T.accounts}(username,password_hash,role,active,created_at,updated_at) VALUES(?,?, 'admin', TRUE, ?,?)`, [name, passwordHash, now(), now()], c); await audit(user.id, 'admin_created', name, c); });
        return json(res, 201, { ok: true, user: safeUser(await getUser(name)) });
      } finally { busy--; }
    }
    if (p === '/api/admin/accounts/status' && method === 'POST') {
      const data = await body(req); const target = await getUser(username(data.username) || '');
      if (!target || target.role !== 'admin' || typeof data.active !== 'boolean') return err(res, 400, 'Chỉ thay đổi trạng thái tài khoản admin.');
      await db.transaction(async (c) => { await db.mutate(`UPDATE ${T.accounts} SET active=?,updated_at=? WHERE id=?`, [data.active, now(), target.id], c); await db.mutate(`DELETE FROM ${T.sessions} WHERE user_id=?`, [target.id], c); await audit(user.id, data.active ? 'admin_enabled' : 'admin_disabled', target.username, c); });
      return json(res, 200, { ok: true });
    }
    return err(res, 404, 'Not found');
  }

  // Returns true when the request was handled here.
  async function handle(req, res, p) {
    const method = req.method;
    if (p === '/api/config' && method === 'GET') { json(res, 200, sb.config); return true; }
    if (p === '/api/config.js' && (method === 'GET' || method === 'HEAD')) { const b = Buffer.from(configJs); res.writeHead(200, { ...HEADERS, 'Content-Type': 'application/javascript; charset=utf-8', 'Content-Length': b.length }); res.end(method === 'HEAD' ? undefined : b); return true; }
    if (p === '/admin' && (method === 'GET' || method === 'HEAD')) {
      if (!fs.existsSync(adminPage)) { err(res, 404, 'Not found'); return true; }
      const b = fs.readFileSync(adminPage); res.writeHead(200, { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': b.length, 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'" }); res.end(method === 'HEAD' ? undefined : b); return true;
    }
    if (p.startsWith('/api/admin/')) {
      try { await api(req, res, p, method); }
      catch (e) { if (res.headersSent) res.destroy(); else { if (!e.status) log('Admin request failed:', e.code || e.name || 'unknown'); err(res, e.status || 500, e.status ? e.message : 'Lỗi máy chủ.'); } }
      return true;
    }
    return false;
  }

  // Offline Owner recovery (needs server/file access, never an HTTP endpoint): LQ_NEW_OWNER_PASSWORD=… node server_v114.cjs reset-owner
  async function resetOwner(pw) {
    if (!db) throw new Error(state.error || 'Admin database is not running.');
    if (!passwordOK(pw)) throw new Error('Set LQ_NEW_OWNER_PASSWORD (12–128 characters).');
    const owner = await db.one(`SELECT * FROM ${T.accounts} WHERE role='owner'`); if (!owner) throw new Error('Owner account does not exist.');
    await db.transaction(async (c) => { await db.mutate(`UPDATE ${T.accounts} SET password_hash=?,updated_at=? WHERE id=?`, [await hash(pw), now(), owner.id], c); await db.mutate(`DELETE FROM ${T.sessions} WHERE user_id=?`, [owner.id], c); await audit(owner.id, 'owner_password_reset', owner.username, c); });
  }
  async function ping() { if (!db) return false; try { await db.one('SELECT 1 AS ok'); return true; } catch { return false; } }

  return { handle, resetOwner, ping, close: async () => { if (db) await db.close(); }, get mode() { return state.mode; }, get error() { return state.error; }, publicConfig: sb.config, get cloudSavesReady() { return cloud.ready; } };
}
module.exports = { createAdmin, publicSupabaseConfig };
