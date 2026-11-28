'use strict';
/* LifeQuest V114 · reads the V113 frontend patch list straight from v113/build.py.
 * V114 does not keep its own copy of the V113 patches: whatever v113/build.py applies (AI → Claude,
 * Q/J key fix, hidden dev buttons, map clean-up, Oriaris block, placement-test review…) is applied
 * by the V114 build too, in the same order and with the same "exactly once" rule.
 * Supported Python subset (what build.py uses): top-level NAME="..." constants, string literals with
 * escapes, implicit concatenation, `+` with those constants, tuples, lists, {int: list} dicts, # comments.
 * Anything else makes the build stop with a clear message. */
const fs = require('node:fs');

function tokenize(src) {
  const t = []; let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '"' || c === "'") {
      const q = c; let s = ''; i++;
      while (i < src.length && src[i] !== q) {
        if (src[i] === '\n') throw new Error('build.py: unterminated string');
        if (src[i] === '\\') {
          const n = src[i + 1]; i += 2;
          if (n === 'n') s += '\n'; else if (n === 't') s += '\t'; else if (n === 'r') s += '\r';
          else if (n === '\\' || n === '"' || n === "'") s += n;
          else if (n === '\n') { /* line continuation */ } else s += '\\' + n; // Python keeps unknown escapes
          continue;
        }
        s += src[i++];
      }
      i++; t.push({ k: 'str', v: s }); continue;
    }
    if (/[A-Za-z_]/.test(c)) { let w = ''; while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) w += src[i++]; t.push({ k: 'id', v: w }); continue; }
    if (/[0-9]/.test(c)) { let w = ''; while (i < src.length && /[0-9]/.test(src[i])) w += src[i++]; t.push({ k: 'num', v: +w }); continue; }
    if ('()[]{},:+'.includes(c)) { t.push({ k: c }); i++; continue; }
    throw new Error(`build.py: unsupported character ${JSON.stringify(c)}`);
  }
  return t;
}

function parse(src, consts) {
  const t = tokenize(src); let p = 0;
  const peek = () => t[p] || { k: 'eof' };
  const eat = (k) => { const x = peek(); if (x.k !== k) throw new Error(`build.py: expected ${k}, got ${x.k}`); p++; return x; };
  function expr() { // "a" "b" + NAME + "c"
    let s = ''; let any = false;
    for (;;) {
      const x = peek();
      if (x.k === 'str') { s += x.v; p++; any = true; }
      else if (x.k === 'id') { if (!(x.v in consts)) throw new Error(`build.py: unknown name ${x.v}`); s += consts[x.v]; p++; any = true; }
      else if (x.k === '+' && any) p++;
      else break;
    }
    if (!any) throw new Error('build.py: expected a string');
    return s;
  }
  function tuple() { eat('('); const a = expr(); eat(','); const b = expr(); if (peek().k === ',') p++; eat(')'); return [a, b]; }
  function list() { eat('['); const out = []; while (peek().k !== ']') { out.push(tuple()); if (peek().k === ',') p++; } eat(']'); return out; }
  function dict() { eat('{'); const out = {}; while (peek().k !== '}') { const k = eat('num').v; eat(':'); out[k] = list(); if (peek().k === ',') p++; } eat('}'); return out; }
  return { list, dict, done: () => p === t.length };
}

// Returns { part0: [[from, to], …], parts: { index: [[from, to], …] } } as JS (UTF-16) strings.
function load(buildPyPath) {
  const src = fs.readFileSync(buildPyPath, 'utf8').replace(/\r\n/g, '\n');
  const consts = {};
  for (const m of src.matchAll(/^([A-Z_][A-Z0-9_]*)=(".*"|'.*')\s*$/gm)) consts[m[1]] = parse(`[(${m[2]},"")]`, {}).list()[0][0];
  const block = (name, open, close) => {
    const start = src.search(new RegExp(`^${name}=\\${open}`, 'm'));
    if (start < 0) throw new Error(`build.py: ${name} not found`);
    const end = src.indexOf(`\n${close}\n`, start);
    if (end < 0) throw new Error(`build.py: end of ${name} not found`);
    return src.slice(start + name.length + 1, end + 2);
  };
  const a = parse(block('patches', '[', ']'), consts); const part0 = a.list(); if (!a.done()) throw new Error('build.py: unexpected text after patches');
  let parts = {};
  if (/^part_patches=\{/m.test(src)) { const b = parse(block('part_patches', '{', '}'), consts); parts = b.dict(); if (!b.done()) throw new Error('build.py: unexpected text after part_patches'); }
  if (!part0.length) throw new Error('build.py: empty patch list');
  return { part0, parts, consts };
}
module.exports = { load, tokenize };
