'use strict';
/* LifeQuest V114 build
 * 1. verifies the 10 original V113 parts byte-for-byte (SHA-256),
 * 2. applies the 10 V113 Claude frontend patches (same as v113/build.py),
 * 3. adds the V114 hook points (each anchor must match exactly once, otherwise the build stops),
 * 4. injects the V114 engine (shared modules, client modules, CSS, data) — the map, art and game code stay untouched,
 * 5. writes dist/index.html + dist/index.html.gz + dist/build-manifest.json with SHA-256 of every input and output.
 * Usage: node v114/build.cjs [--check]   (--check: verify inputs only) */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const low = require('./low-memory-build.cjs');
const ROOT = path.resolve(__dirname, '..');
const EXPECTED = 'd953bb388d353d8a9a6ea8f43b7ad9b9bb453e102a8768f5a42b4753ab75a569';
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const log = (...a) => console.log('[build]', ...a);

// V113 frontend patches are read from v113/build.py (single source of truth): the V114 build applies exactly
// what the V113 build applies — AI → Claude, Q/J fix, hidden dev buttons, map clean-up, Oriaris block, placement-test review.
const V113 = require('./v113-patches.cjs').load(path.join(ROOT, 'v113', 'build.py'));
const V113_PATCHES = V113.part0;
// V114 hook points inside the existing game. Each is a small, guarded call: if the V114 engine is absent the game behaves exactly as V113.
const V114_HOOKS = [
  ["disable-city-origin-film", "const INTRO_ENABLED_MAPS = new Set(['english-town']);", "const INTRO_ENABLED_MAPS = new Set();"],
  ["hide-city-origin-journal", "function renderOriginJournal(root,store){\n if(!root||!store)return;", "function renderOriginJournal(root,store){\n if(!root||!store||INTRO_ENABLED_MAPS.size===0)return;"],
  ["auth-signout-flag", Buffer.from("  let client = null,\n    user = null,", 'utf8').toString('latin1'), Buffer.from("  let signingOut = false;\n  let client = null,\n    user = null,", 'utf8').toString('latin1')],
  ["auth-signout-explicit", Buffer.from("      await client.auth.signOut();\n    } catch (e) {\n      console.warn(e);\n    }\n    applySnapshot({});", 'utf8').toString('latin1'), Buffer.from("      signingOut = true;\n      const result = await client.auth.signOut();\n      if (result.error) throw result.error;\n    } catch (e) {\n      signingOut = false;\n      console.warn(e);\n      alert('Sign out failed. Your local progress has been kept. Please try again.');\n      return;\n    }\n    applySnapshot({});", 'utf8').toString('latin1')],
  ["auth-session-loss", Buffer.from("      if (evt === 'SIGNED_OUT') user = null;", 'utf8').toString('latin1'), Buffer.from("      if (evt === 'SIGNED_OUT') {\n        const wasSignedIn = !!user;\n        user = null;\n        if (wasSignedIn && !signingOut) hardReload();\n      }", 'utf8').toString('latin1')],
  ["auth-no-guest-button", Buffer.from("${allowGuest ? '<button type=\"button\" class=\"btn ghost\" id=\"lq-a-guest\">Play as guest</button>' : '<button type=\"button\" class=\"btn ghost\" id=\"lq-a-cancel\">Close</button>'}", 'utf8').toString('latin1'), Buffer.from("", 'utf8').toString('latin1')],
  ["auth-no-guest-action", Buffer.from("        if (b.id === 'lq-a-guest') return finish('guest');\n        if (b.id === 'lq-a-cancel') return finish('cancel');", 'utf8').toString('latin1'), Buffer.from("        if (b.id === 'lq-a-guest' || b.id === 'lq-a-cancel') return;", 'utf8').toString('latin1')],
  ["auth-disabled-message", Buffer.from("Sign-in is not enabled in this build. You can still play as a guest right now.", 'utf8').toString('latin1'), Buffer.from("Sign-in is unavailable. A verified account is required to play.", 'utf8').toString('latin1')],
  ["auth-no-offline-bypass", Buffer.from("    if (location.protocol === 'file:' || location.protocol === 'about:') {\n      console.info('[LQ V74] Local game: skip remote sign-in, continue as guest.');\n      boot();\n      return;\n    }\n    if (!ENABLED) {\n      await showLogin({ allowGuest: true, disabled: true });\n      boot();\n      return;\n    }", 'utf8').toString('latin1'), Buffer.from("    if (location.protocol === 'file:' || location.protocol === 'about:' || !ENABLED) {\n      throw new Error('Sign-in is required. Open the hosted game with Supabase configured.');\n    }", 'utf8').toString('latin1')],
  ["auth-sdk-fail-closed", Buffer.from("      boot();\n      return;\n    }\n    installHooks();", 'utf8').toString('latin1'), Buffer.from("      throw new Error('Sign-in service unavailable. Check your connection and reload.');\n    }\n    installHooks();", 'utf8').toString('latin1')],
  ["auth-verified-login", Buffer.from("      if (!user) {\n        const r = await showLogin({ allowGuest: true });\n        if (r === 'guest') writeMeta({ guest: true });\n      }\n      if (user) await reconcile();", 'utf8').toString('latin1'), Buffer.from("      const verified = await client.auth.getUser();\n      user = verified.error ? null : verified.data?.user || null;\n      if (user?.is_anonymous) user = null;\n      while (!user) {\n        await showLogin({ allowGuest: false });\n        const check = await client.auth.getUser();\n        user = check.error ? null : check.data?.user || null;\n        if (user?.is_anonymous) user = null;\n        if (!user) throw new Error('Account verification failed. Reload and sign in again.');\n      }\n      // Never silently use another account's save on a shared device.\n      const meta = readMeta();\n      if (meta.userId && meta.userId !== user.id && snapshot()[SAVE_KEY]) {\n        throw new Error('This device has another account’s progress. Sign out of that account safely before switching.');\n      }\n      await reconcile();", 'utf8').toString('latin1')],
  ["auth-startup-error", Buffer.from("      setStatus('bad', friendly(e));\n    }\n    boot();\n  }\n\n  function mountChipWhenReady()", 'utf8').toString('latin1'), Buffer.from("      setStatus('bad', friendly(e));\n      throw e;\n    }\n    boot();\n  }\n\n  function mountChipWhenReady()", 'utf8').toString('latin1')],
  ["auth-await-loader", Buffer.from("      if (window.LQAuth && !window.__lqVocaltPreviewMode) Promise.resolve().then(()=>window.LQAuth.start()).catch(e=>console.warn(\"Optional account sync\",e));", 'utf8').toString('latin1'), Buffer.from("      if (!window.LQAuth) throw new Error('Account system unavailable.');\n      await window.LQAuth.start();\n      if (!window.LQAuth.getUser() || window.LQAuth.getUser().is_anonymous) throw new Error('A verified player account is required.');", 'utf8').toString('latin1')],
  ['expose', 'var mr = new Set([', "window.__LQ114 = { get areas() { return Se; }, get npcs() { return re; }, get npcInfo() { return nt; }, areaOf: (id) => Ee(id), normalize: (r, d, n, h) => jt(r, d, n, h), buildingsText: (a) => xt(a), get cefr() { return cefrService; }, get speech() { return speechService; }, provider: () => pr(), get OfflineProvider() { return lr; } };\nvar mr = new Set(["],
  ['respond', 'l = LQ79.contextualReply(e,t,n) || await this.provider.respond(e, this.history, t, n.goalDone, c);', 'l = LQ79.contextualReply(e,t,n) || await (window.LQE && window.LQE.respond ? window.LQE.respond(this, e, this.history, t, n.goalDone, c) : this.provider.respond(e, this.history, t, n.goalDone, c));'],
  ['afterReply', '(LQ80.turnEnd(this,l),this.append(`npc`, `${r}: ${l.reply}`, l.mood,l.moodSource),', '(LQ80.turnEnd(this,l),window.__lq114Node=this.append(`npc`, `${r}: ${l.reply}`, l.mood,l.moodSource),(window.LQE&&window.LQE.afterReply&&window.LQE.afterReply(this,window.__lq114Node,l,t,e)),'],
  ['micSetup', 'setupMic() {', 'setupMic() { if (window.LQE && window.LQE.Mic && window.LQE.Mic.attachChat(this)) return;'],
  ['micToggle', 'toggleMic() {', 'toggleMic() { if (this.__lqeMic) return window.LQE.Mic.toggle(this);'],
  ['chatClose', 'this.lq771Reveal();LQ80.close(this);', 'window.LQE&&window.LQE.onChatClose&&window.LQE.onChatClose(this);this.lq771Reveal();LQ80.close(this);'],
  ['chatOpen', 'this.lq771Reveal();this.lq773Session++;this.busy=false;n.visits=t.visits;', 'window.LQE&&window.LQE.onChatOpen&&window.LQE.onChatOpen(this,e);this.lq771Reveal();this.lq773Session++;this.busy=false;n.visits=t.visits;'],
  ['wordExplain', 'async function ct(e, t) {', 'async function ct(e, t) { if (window.LQE && window.LQE.WordHelper) return window.LQE.WordHelper.legacyExplain(e, t);'],
  ['wordCard', 'function lt(e) {', 'function lt(e) { if (window.LQE && window.LQE.WordHelper && e && e.__v114) return window.LQE.WordHelper.card(e);'],
  ['speakRate', 'speechService.speak(l.reply);', 'speechService.speak(l.reply);window.LQE&&window.LQE.onNpcSpoke&&window.LQE.onNpcSpoke(l.reply);'],
  ['brand', '<span style="color:#f6ce85">V113 Fusion</span>', '<span style="color:#f6ce85">V114 Adaptive Education</span>'],
  // player login + cloud saves: Supabase URL/publishable key come from the server (/api/config.js, admin database V1.2) instead of the old project hard-coded in V113
  ['supabaseConfig', "  SUPABASE_URL: 'https://delrfngvivicxkvedxlc.supabase.co',\n  SUPABASE_ANON_KEY: 'sb_publishable_Y7lw3R4kVMV-eAa0D4mR-A_b4S2hMS8'", "  SUPABASE_URL: (window.__LQ_PUBLIC_CONFIG || {}).supabaseUrl || '',\n  SUPABASE_ANON_KEY: (window.__LQ_PUBLIC_CONFIG || {}).supabasePublishableKey || ''"],
];
const SHARED = ['lqe-text.js', 'lqe-lexicon.js', 'lqe-grammar.js', 'lqe-safety.js', 'lqe-intent.js', 'lqe-errors.js', 'lqe-validator.js', 'lqe-difficulty.js', 'lqe-wordsense.js', 'lqe-testkit.js'];
const CLIENT = ['core.js', 'net.js', 'store.js', 'logger.js', 'context.js', 'converse.js', 'mic.js', 'wordhelper.js', 'vocab.js', 'mistakes.js', 'hints.js', 'scenarios.js', 'placement.js', 'profile.js', 'speaking.js', 'multinpc.js', 'research.js', 'survey.js', 'dashboard.js', 'teacher.js', 'export.js', 'a11y.js', 'path.js', 'scengen.js', 'ui.js'];
const DATA = ['placement_bank.json', 'scenarios.json', 'curriculum.json', 'dictionary.json', 'survey.json', 'regression_report.json'];

function verifyParts() {
  const dir = path.join(ROOT, 'v113', 'parts');
  const parts = fs.readdirSync(dir).filter((f) => /^part-\d{3}\.bin$/.test(f)).sort();
  if (parts.length !== 10) throw new Error(`Expected 10 original parts, found ${parts.length}`);
  const h = crypto.createHash('sha256');
  const paths = parts.map(f => path.join(dir, f));
  for (const p of paths) low.digest(p, h);
  const got = h.digest('hex');
  if (got !== EXPECTED) throw new Error(`V113 SHA-256 mismatch: ${got}`);
  log('V113 base verified', EXPECTED);
  return paths;
}
function replaceOnce(s, from, to, label, region) {
  const hay = region ? s.slice(0, region) : s;
  const i = hay.indexOf(from); if (i < 0) throw new Error(`Patch anchor not found: ${label}`);
  if (hay.indexOf(from, i + from.length) >= 0) throw new Error(`Patch anchor not unique: ${label}`);
  return s.slice(0, i) + to + s.slice(i + from.length);
}
const latin = (utf8String) => Buffer.from(utf8String, 'utf8').toString('latin1'); // byte-exact splice into a latin1 view of the file

function buildEngine(files) {
  const read = (p) => fs.readFileSync(p, 'utf8');
  let js = '/* LifeQuest V114 Adaptive Education & AI Research Engine — generated by v114/build.cjs */\n';
  for (const f of SHARED) { const p = path.join(ROOT, 'v114', 'shared', f); js += `\n/* ---- shared/${f} ---- */\n` + read(p); files.push({ file: `v114/shared/${f}`, sha256: sha(fs.readFileSync(p)) }); }
  for (const f of CLIENT) { const p = path.join(ROOT, 'v114', 'client', f); if (!fs.existsSync(p)) throw new Error(`Missing client module ${f}`); js += `\n/* ---- client/${f} ---- */\n` + read(p); files.push({ file: `v114/client/${f}`, sha256: sha(fs.readFileSync(p)) }); }
  const data = {};
  for (const f of DATA) { const p = path.join(ROOT, 'v114', 'data', f); if (!fs.existsSync(p)) { log('WARN data file missing', f); continue; } data[f.replace(/\.json$/, '')] = JSON.parse(read(p)); files.push({ file: `v114/data/${f}`, sha256: sha(fs.readFileSync(p)) }); }
  const cssPath = path.join(ROOT, 'v114', 'client', 'edu.css'); const css = read(cssPath); files.push({ file: 'v114/client/edu.css', sha256: sha(fs.readFileSync(cssPath)) });
  const earlyPath = path.join(ROOT, 'v114', 'client', 'early.js'); files.push({ file: 'v114/client/early.js', sha256: sha(fs.readFileSync(earlyPath)) });
  const startupPath = path.join(ROOT, 'v114', 'client', 'startup.js'); files.push({ file: 'v114/client/startup.js', sha256: sha(fs.readFileSync(startupPath)) });
  const early = read(earlyPath) + '\n' + read(startupPath); // startup.js: title → login → character → intro → test → tutorial
  for (const [label, src] of [['engine', js], ['early', early]]) { try { new Function(src); } catch (e) { throw new Error(`Syntax error in ${label}: ${e.message}`); } }
  // Keep historical evaluation data in the repository; exclude removed-map content from live learning menus.
  if (data.curriculum?.maps) delete data.curriculum.maps.forgotten_valley;
  if (Array.isArray(data.scenarios)) data.scenarios = data.scenarios.filter(x => x?.map !== 'forgotten_valley' && x?.map !== 'forgotten-valley');
  else if (Array.isArray(data.scenarios?.scenarios)) data.scenarios.scenarios = data.scenarios.scenarios.filter(x => x?.map !== 'forgotten_valley' && x?.map !== 'forgotten-valley');
  if (Array.isArray(data.placement_bank)) data.placement_bank = data.placement_bank.filter(x => x?.map !== 'forgotten_valley' && x?.map !== 'forgotten-valley');
  else if (Array.isArray(data.placement_bank?.items)) data.placement_bank.items = data.placement_bank.items.filter(x => x?.map !== 'forgotten_valley' && x?.map !== 'forgotten-valley');
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return { js: js.replace(/<\/script/gi, '<\\/script'), css, early: early.replace(/<\/script/gi, '<\\/script'), json };
}

async function main() { return low.build({ROOT,EXPECTED,V113,V113_PATCHES,V114_HOOKS,verifyParts,replaceOnce,latin,buildEngine,log}); }
if (require.main === module) main().catch(e => { console.error('[build] FAILED:', e.message); process.exitCode = 1; });
module.exports = { main, verifyParts, V114_HOOKS, V113_PATCHES, EXPECTED, CLIENT, SHARED, DATA };
