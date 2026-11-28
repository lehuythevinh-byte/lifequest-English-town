/* LifeQuest V114 · client core: namespace, events, settings, DOM helpers, game access, page registry. */
(function () {
  'use strict';
  const L = window.LQE = window.LQE || {};
  L.VERSION = 'V114.0';
  L.MODEL = 'claude-haiku-4-5-20251001';
  // ---- events (event-driven: nothing here runs in the game loop) ----
  const subs = new Map();
  L.on = (type, fn) => { (subs.get(type) || subs.set(type, new Set()).get(type)).add(fn); return () => subs.get(type)?.delete(fn); };
  L.emit = (type, detail) => { for (const fn of subs.get(type) || []) { try { fn(detail); } catch (e) { console.warn('[LQE]', type, e); } } };
  // ---- helpers ----
  L.uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  L.code = (n = 6) => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; const r = crypto.getRandomValues(new Uint8Array(n)); for (const x of r) s += a[x % a.length]; return s; };
  L.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  L.h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v); else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat(Infinity)) if (k !== null && k !== undefined && k !== false) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
    return e;
  };
  L.debounce = (fn, ms = 200) => { let t = 0; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  L.idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 50));
  L.fmtTime = (t) => { const d = new Date(t); return d.toLocaleDateString('vi-VN') + ' ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); };
  L.pct = (num, den) => (den ? (100 * num / den).toFixed(1) + '%' : '—');
  L.median = (arr) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  L.quantile = (arr, q) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]; };
  L.sha256 = async (text) => { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); };
  // ---- settings (small, synchronous; persisted in localStorage) ----
  const DEFAULT_SETTINGS = {
    adaptiveMode: 'auto', fixedLevel: 'A2', confidenceMode: false, scoring: true,
    ttsRate: 1, fontScale: 1, contrast: false, reduceMotion: false, subtitles: true, keyboardHints: true,
    inputPref: 'both', silenceSec: 2.2, maxListenSec: 15, autoListenAfterNpc: false, recordAudioForReview: false,
    storeConversations: true, shareNickname: true, guidanceVi: true, accessCode: '', teacherPinHash: '', teacherSalt: '',
    supportLevel: 'auto', npcMemory: true, hud: true,
  };
  let settings = { ...DEFAULT_SETTINGS };
  try { settings = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('lqe-settings') || '{}') }; } catch (_) {}
  L.settings = () => settings;
  L.setting = (k, v) => { if (v === undefined) return settings[k]; settings[k] = v; try { localStorage.setItem('lqe-settings', JSON.stringify(settings)); } catch (_) {} L.emit('settings', { key: k, value: v }); return v; };
  // ---- embedded data (parsed once, on first use) ----
  let data = null;
  L.data = (key) => { if (!data) { try { data = JSON.parse(document.getElementById('lqe-data')?.textContent || '{}'); } catch (e) { data = {}; console.warn('[LQE] data', e); } } return key ? data[key] : data; };
  // ---- game access (read-only adapters; the Phaser world is never modified) ----
  const G = L.game = {
    scene: () => { try { return window.__lifequestGetScene?.() || null; } catch (_) { return null; } },
    hooks: () => window.__LQ114 || null,
    area: () => G.scene()?.area || null,
    areas: () => { try { return G.hooks()?.areas || []; } catch (_) { return []; } },
    npcDefs: () => { try { return G.hooks()?.npcs || []; } catch (_) { return []; } },
    npcInfo: (id) => { try { return G.hooks()?.npcInfo?.[id] || null; } catch (_) { return null; } },
    store: () => G.scene()?.store || null,
    chat: () => G.scene()?.chat || null,
    inside: () => G.scene()?.inside?.b?.name || '',
    minutes: () => { const m = G.store()?.game?.minutes; return Number.isFinite(m) ? m : 480; },
    day: () => G.store()?.game?.day || 1,
  };
  // Map key from area id/name using the curriculum patterns (70 Years before Old Oriaris: both mention Oriaris).
  const MAP_ORDER = ['years70', 'tech_co', 'wish_valley', 'vocalt', 'forgotten_valley', 'art_district', 'mineral_town', 'old_oriaris', 'english_town'];
  L.mapKeyOf = (area) => {
    const cur = L.data('curriculum')?.maps || {};
    const s = `${area?.id || ''} ${area?.name || ''}`;
    for (const k of MAP_ORDER) { const pat = cur[k]?.areaPattern; try { if (pat && new RegExp(pat, 'i').test(s)) return k; } catch (_) {} }
    if (/^past|et70|70/i.test(area?.id || '')) return 'years70';
    return 'english_town';
  };
  L.currentMap = () => { const a = G.area(); return { key: L.mapKeyOf(a), id: a?.id || '', name: a?.name || '' }; };
  L.mapName = (key) => L.data('curriculum')?.maps?.[key]?.name || key;
  // ---- page registry (rendered by ui.js) ----
  L.pages = [];
  // Public learning hub: research and teacher pages are deliberately not registered.
  L.page = (def) => { if (def?.group === 'learn' && !def.locked) L.pages.push(def); return def; };
  L.toast = (msg, kind = 'info', ms = 3200) => {
    let host = document.getElementById('lqe-toasts'); if (!host) { host = L.h('div', { id: 'lqe-toasts', 'aria-live': 'polite' }); document.body.append(host); }
    const t = L.h('div', { class: `lqe-toast lqe-${kind}`, role: kind === 'error' ? 'alert' : 'status' }, msg); host.append(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, ms);
  };
  // anonymous id for this browser (never a real name)
  L.anonId = () => { let id = localStorage.getItem('lqe-anon'); if (!id) { id = 'ANON-' + L.code(8); localStorage.setItem('lqe-anon', id); } return id; };
  L.sessionKey = (() => { let k = sessionStorage.getItem('lqe-tab'); if (!k) { k = L.uid('tab-'); sessionStorage.setItem('lqe-tab', k); } return k; })();
})();
