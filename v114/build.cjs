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
const zlib = require('node:zlib');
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
  const h = crypto.createHash('sha256'); const bufs = [];
  for (const f of parts) { const b = fs.readFileSync(path.join(dir, f)); h.update(b); bufs.push(b); }
  const got = h.digest('hex');
  if (got !== EXPECTED) throw new Error(`V113 SHA-256 mismatch: ${got}`);
  log('V113 base verified', EXPECTED);
  return bufs;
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
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return { js: js.replace(/<\/script/gi, '<\\/script'), css, early: early.replace(/<\/script/gi, '<\\/script'), json };
}

function main() {
  const check = process.argv.includes('--check');
  const bufs = verifyParts();
  if (check) { log('check only: inputs OK'); return; }
  // same rule as build.py: each original snippet must occur exactly once inside its own part
  const view = bufs.map((b) => b.toString('latin1'));
  for (const [a, b] of V113_PATCHES) view[0] = replaceOnce(view[0], latin(a), latin(b), 'v113:' + a.slice(0, 40));
  let nPart = 0;
  for (const [idx, list] of Object.entries(V113.parts)) { const i = +idx; if (!view[i]) throw new Error(`build.py patches part ${i}, which does not exist`); for (const [a, b] of list) { view[i] = replaceOnce(view[i], latin(a), latin(b), `v113 part ${i}:` + a.slice(0, 40)); nPart++; } }
  log('V113 frontend patches applied (from v113/build.py):', V113_PATCHES.length, '+', nPart, 'in later parts');
  let s = view.join('');
  const v113Only = process.argv.includes('--v113'); // rollback build: V113 + Claude patches, no V114 engine
  const files = []; let eng = null;
  if (!v113Only) { for (const [label, a, b] of V114_HOOKS) s = replaceOnce(s, a, b, 'v114:' + label); log('V114 hook points applied:', V114_HOOKS.length); eng = buildEngine(files); }
  else log('ROLLBACK build: V113 only (no V114 engine)');
  if (eng) {
  const earlyTag = latin(`<script id="lqe-early">${eng.early}</script>`);
  // /api/config.js (server, see v114/server/admin.cjs) must run before the game's own config script
  s = replaceOnce(s, '<head>', '<head><script src="/api/config.js"></script>' + earlyTag, 'early');
  const tail = latin(`\n<style id="lqe-style">${eng.css}</style>\n<script type="application/json" id="lqe-data">${eng.json}</script>\n<script id="lqe-engine">${eng.js}</script>\n`);
  const end = s.lastIndexOf('</body>'); if (end < 0) throw new Error('</body> not found');
  s = s.slice(0, end) + tail + s.slice(end);
  }
  const out = Buffer.from(s, 'latin1');
  const dist = path.join(ROOT, 'dist'); fs.mkdirSync(dist, { recursive: true });
  const tmp = path.join(dist, 'index.html.tmp'); fs.writeFileSync(tmp, out); try { fs.renameSync(tmp, path.join(dist, 'index.html')); } catch (e) { fs.copyFileSync(tmp, path.join(dist, 'index.html')); fs.unlinkSync(tmp); }
  const gz = zlib.gzipSync(out, { level: 6 }); fs.writeFileSync(path.join(dist, 'index.html.gz'), gz);
  const manifest = { version: 'V114.0', builtAt: new Date().toISOString(), base: { sha256: EXPECTED, bytes: bufs.reduce((a, b) => a + b.length, 0) }, v113Patches: V113_PATCHES.length, v114Hooks: V114_HOOKS.map((h) => h[0]), injected: files, output: { file: 'dist/index.html', bytes: out.length, sha256: sha(out) }, gzip: { file: 'dist/index.html.gz', bytes: gz.length, sha256: sha(gz) }, engineBytes: eng ? Buffer.byteLength(eng.js) + Buffer.byteLength(eng.css) + Buffer.byteLength(eng.json) + Buffer.byteLength(eng.early) : 0, variant: eng ? 'V114' : 'V113-rollback' };
  fs.writeFileSync(path.join(dist, 'build-manifest.json'), JSON.stringify(manifest, null, 2));
  log(`dist/index.html ${(out.length / 1048576).toFixed(1)} MB · engine ${(manifest.engineBytes / 1024).toFixed(0)} KB · sha256 ${manifest.output.sha256}`);
}
if (require.main === module) { try { main(); } catch (e) { console.error('[build] FAILED:', e.message); process.exit(1); } }
module.exports = { main, verifyParts, V114_HOOKS, V113_PATCHES, EXPECTED, CLIENT, SHARED, DATA };
