'use strict';
// Production Supabase cloud-save readiness and privacy-preserving Owner overview.
const fs = require('node:fs');
const path = require('node:path');
function sameProject(databaseUrl, supabaseUrl) {
  try {
    const d = new URL(databaseUrl), s = new URL(supabaseUrl);
    const ref = s.hostname.match(/^([a-z0-9]+)\.supabase\.co$/i)?.[1];
    if (!ref || s.protocol !== 'https:') return false;
    return d.hostname.toLowerCase() === 'db.' + ref.toLowerCase() + '.supabase.co' ||
      (d.hostname.toLowerCase().endsWith('.pooler.supabase.com') &&
       decodeURIComponent(d.username).toLowerCase() === 'postgres.' + ref.toLowerCase());
  } catch { return false; }
}
async function prepareCloud(db, env, config, root) {
  if (!db || db.mode !== 'postgresql' || !config.cloudAccountsEnabled) return { ready: false, reason: 'not_configured' };
  if (!sameProject(env.DATABASE_URL, config.supabaseUrl)) return { ready: false, reason: 'project_not_verified' };
  if (env.DB_AUTO_MIGRATE === '0') return { ready: false, reason: 'auto_migration_disabled' };
  // Only the verified Supabase project. No DROP TABLE, TRUNCATE, deletion or rewriting of save rows.
  const sql = fs.readFileSync(path.join(root, 'v114', 'database', 'supabase-saves.sql'), 'utf8');
  await db.transaction(async c => {
    await db.mutate("SET LOCAL lock_timeout = '5s'; SET LOCAL statement_timeout = '20s';", [], c);
    const r = await db.one("SELECT to_regclass('auth.users') IS NOT NULL AS ok", [], c);
    if (!r?.ok) throw new Error('Supabase auth schema not found');
    await db.mutate(sql, [], c);
    const check = await db.one("SELECT relrowsecurity AS ok FROM pg_class WHERE oid = 'public.saves'::regclass", [], c);
    if (!check?.ok) throw new Error('Cloud save RLS not enabled');
  });
  return { ready: true, reason: null };
}
async function overview(db, cloud) {
  if (!cloud.ready) return { ready: false, reason: cloud.reason, counts: null };
  const r = await db.one(`
    SELECT (SELECT count(*) FROM auth.users)::text AS players,
      (SELECT count(*) FROM auth.users WHERE confirmed_at IS NOT NULL)::text AS confirmed,
      (SELECT count(*) FROM auth.users WHERE last_sign_in_at >= now() - interval '24 hours')::text AS signed_in_24h,
      (SELECT count(*) FROM public.saves)::text AS saves,
      (SELECT count(*) FROM public.saves WHERE updated_at >= now() - interval '24 hours')::text AS saves_24h,
      (SELECT max(updated_at) FROM public.saves) AS last_save_at
  `);
  return { ready: true, reason: null, counts: r };
}
module.exports = { sameProject, prepareCloud, overview };
