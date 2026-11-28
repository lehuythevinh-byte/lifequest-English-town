/* LifeQuest V114 · storage: IndexedDB with an in-memory write queue, batched asynchronous writes,
 * crash recovery (pending records mirrored to localStorage), retention limits, export and deletion. */
(function () {
  'use strict';
  const L = window.LQE;
  const DB = 'lifequest-v114', VER = 1;
  const STORES = { events: 'id', kv: 'key', reports: 'id', sessions: 'id', surveys: 'id', turns: 'id', reviews: 'id', imported: 'id' };
  const LIMITS = { events: 50000, turns: 20000, reports: 5000, reviews: 20000 };
  let dbp = null, queue = [], flushing = false, timer = 0;
  const cache = new Map();
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      const r = indexedDB.open(DB, VER);
      r.onupgradeneeded = () => { const db = r.result; for (const [name, key] of Object.entries(STORES)) if (!db.objectStoreNames.contains(name)) { const s = db.createObjectStore(name, { keyPath: key }); if (name !== 'kv') { s.createIndex('t', 't'); s.createIndex('sessionId', 'sessionId'); } } };
      r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
    return dbp;
  }
  const tx = async (store, mode, fn) => { const db = await open(); return new Promise((resolve, reject) => { const t = db.transaction(store, mode); const s = t.objectStore(store); const out = fn(s); t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error); }); };
  const PENDING = 'lqe-pending';
  function mirror() { try { localStorage.setItem(PENDING, JSON.stringify(queue.slice(-400))); } catch (_) {} }
  async function flush() {
    if (flushing || !queue.length) return; flushing = true;
    const batch = queue.splice(0, 200);
    try {
      const byStore = {}; for (const it of batch) (byStore[it.store] ||= []).push(it.value);
      const db = await open();
      await new Promise((resolve, reject) => { const t = db.transaction(Object.keys(byStore), 'readwrite'); for (const [s, vals] of Object.entries(byStore)) { const os = t.objectStore(s); for (const v of vals) os.put(v); } t.oncomplete = resolve; t.onerror = () => reject(t.error); });
      mirror();
    } catch (e) { queue.unshift(...batch); console.warn('[LQE] store flush failed', e); }
    flushing = false; if (queue.length) schedule();
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(() => L.idle(flush), queue.length > 40 ? 50 : 1500); }
  const S = L.Store = {
    put(store, value) { if (!STORES[store]) throw new Error('unknown store ' + store); queue.push({ store, value }); mirror(); schedule(); return value; },
    async putNow(store, value) { await tx(store, 'readwrite', (s) => s.put(value)); return value; },
    async get(store, key) { await flush(); return tx(store, 'readonly', (s) => s.get(key)); },
    async all(store, { index, value, limit } = {}) {
      await flush();
      return tx(store, 'readonly', (s) => { const src = index ? s.index(index) : s; return src.getAll(value === undefined ? undefined : IDBKeyRange.only(value), limit); });
    },
    async count(store) { await flush(); return tx(store, 'readonly', (s) => s.count()); },
    async del(store, key) { cache.delete(store + ':' + key); return tx(store, 'readwrite', (s) => s.delete(key)); },
    async clear(store) { await flush(); return tx(store, 'readwrite', (s) => s.clear()); },
    // small key-value records (profile, vocab, mistakes…) with a synchronous cache
    kv: {
      async load(key, def) { if (cache.has('kv:' + key)) return cache.get('kv:' + key); let v; try { v = (await S.get('kv', key))?.value; } catch (_) { try { v = JSON.parse(localStorage.getItem('lqe-kv-' + key) || 'null'); } catch (_) {} } if (v === undefined || v === null) v = typeof def === 'function' ? def() : def; cache.set('kv:' + key, v); return v; },
      peek(key) { return cache.get('kv:' + key); },
      set(key, value) { cache.set('kv:' + key, value); saveKv(key); return value; },
    },
    flush,
    async retention() {
      for (const [store, max] of Object.entries(LIMITS)) {
        try { const n = await S.count(store); if (n <= max) continue; const rows = await tx(store, 'readonly', (s) => s.index('t').getAllKeys(null, n - max)); await tx(store, 'readwrite', (s) => { for (const k of rows) s.delete(k); }); } catch (_) {}
      }
    },
    async exportAll() { await flush(); const out = { app: 'LifeQuest', version: L.VERSION, exportedAt: new Date().toISOString(), anonId: L.anonId(), stores: {} }; for (const s of Object.keys(STORES)) out.stores[s] = await S.all(s).catch(() => []); return out; },
    async deleteAll() { queue = []; mirror(); for (const s of Object.keys(STORES)) await S.clear(s).catch(() => {}); cache.clear(); for (const k of Object.keys(localStorage)) if (k.startsWith('lqe-kv-')) localStorage.removeItem(k); L.emit('data-deleted'); },
  };
  const kvTimers = {};
  function saveKv(key) { clearTimeout(kvTimers[key]); kvTimers[key] = setTimeout(() => { const v = cache.get('kv:' + key); S.put('kv', { key, value: v, t: Date.now() }); try { localStorage.setItem('lqe-kv-' + key, JSON.stringify(v)); } catch (_) {} }, 400); }
  // crash recovery: anything still pending from the last page is written now
  try { const pending = JSON.parse(localStorage.getItem(PENDING) || '[]'); if (Array.isArray(pending) && pending.length) { queue.push(...pending.filter((x) => x && STORES[x.store])); schedule(); } } catch (_) {}
  const finalFlush = () => { mirror(); flush(); };
  addEventListener('pagehide', finalFlush); document.addEventListener('visibilitychange', () => { if (document.hidden) finalFlush(); });
  setTimeout(() => L.idle(() => S.retention()), 20000);
})();
