/* LifeQuest V114 · network layer: health probe with backoff, timeouts, cancellation, duplicate-request guard.
 * The UI only ever says "Claude Haiku 4.5" when the server really answered; otherwise it shows offline mode. */
(function () {
  'use strict';
  const L = window.LQE;
  let state = location.protocol === 'file:' ? 'offline' : 'unknown', info = null, backoff = 5000, timer = 0, lastError = null;
  const inflight = new Map();
  const N = L.Net = {
    get state() { return state; }, get info() { return info; }, get lastError() { return lastError; },
    aiAvailable: () => state === 'online',
    label() { return { online: 'Claude Haiku 4.5 · trực tuyến', offline: '📴 Ngoại tuyến (câu soạn sẵn)', disabled: '📴 AI chưa bật trên máy chủ', paused: '⏸ AI tạm nghỉ, tự thử lại', unknown: 'Đang kiểm tra kết nối AI…' }[state] || state; },
    async probe() {
      clearTimeout(timer);
      if (location.protocol === 'file:') { set('offline'); return state; }
      try {
        const r = await fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
        info = await r.json();
        if (info.ai_ready && info.circuit?.state !== 'open') { set('online'); backoff = 30000; }
        else if (info.ai_ready) { set('paused'); backoff = Math.max(5000, info.circuit.retryInMs || 15000); }
        else { set(info.claude_configured === false || info.public_ai_enabled === false ? 'disabled' : 'offline'); backoff = Math.min(backoff * 2, 120000); }
      } catch (_) { set('offline'); backoff = Math.min(backoff * 2, 120000); }
      timer = setTimeout(() => N.probe(), state === 'online' ? 60000 : backoff);
      return state;
    },
    // POST to the V114 API. Returns parsed JSON or throws an Error with .kind/.code/.messageVi.
    async post(route, body, { timeoutMs = 25000, signal, requestId } = {}) {
      const rid = requestId || L.uid('rq-');
      if (inflight.has(rid)) return inflight.get(rid);
      const ac = new AbortController(); const stop = () => ac.abort();
      signal?.addEventListener?.('abort', stop, { once: true });
      const to = setTimeout(stop, timeoutMs); const t0 = performance.now();
      const p = (async () => {
        try {
          const headers = { 'Content-Type': 'application/json', 'x-lq-session': L.sessionKey, 'x-lq-request-id': rid };
          if (L.setting('accessCode')) headers['x-lq-access'] = L.setting('accessCode');
          const r = await fetch(route, { method: 'POST', headers, body: JSON.stringify(body), signal: ac.signal, cache: 'no-store' });
          let j = null; try { j = await r.json(); } catch (_) {}
          const ms = Math.round(performance.now() - t0);
          if (!r.ok || !j || j.ok === false) {
            const e = Object.assign(new Error(j?.error?.message || `HTTP ${r.status}`), { kind: j?.error?.kind || 'http', code: j?.error?.code || 'E14', status: r.status, messageVi: j?.error?.messageVi || `Lỗi máy chủ (${r.status}).`, latencyMs: ms, retryAfterSec: j?.error?.retryAfterSec });
            if (['disabled', 'auth', 'permission', 'billing', 'spend_cap', 'budget'].includes(e.kind)) set('disabled');
            else if (['circuit_open', 'overloaded'].includes(e.kind)) { set('paused'); timer = setTimeout(() => N.probe(), (e.retryAfterSec || 20) * 1000); }
            else if (['network', 'timeout', 'server', 'http'].includes(e.kind) && r.status >= 500) { set('offline'); N.probe(); }
            throw e;
          }
          if (state !== 'online') set('online');
          j.clientLatencyMs = ms; return j;
        } catch (e) {
          if (e.kind) { lastError = e; throw e; }
          const aborted = ac.signal.aborted && !signal?.aborted;
          const err = Object.assign(new Error(aborted ? 'timeout' : (e.message || 'network')), { kind: aborted ? 'timeout' : signal?.aborted ? 'aborted' : 'network', code: aborted ? 'E12' : 'E14', messageVi: aborted ? 'Claude phản hồi quá chậm; trò chơi dùng chế độ ngoại tuyến cho lượt này.' : 'Mất kết nối tới máy chủ.', latencyMs: Math.round(performance.now() - t0) });
          if (err.kind !== 'aborted') { set('offline'); N.probe(); }
          lastError = err; throw err;
        } finally { clearTimeout(to); inflight.delete(rid); signal?.removeEventListener?.('abort', stop); }
      })();
      inflight.set(rid, p); return p;
    },
  };
  function set(s) { if (s === state) return; state = s; L.emit('net', { state }); }
  window.addEventListener('online', () => N.probe());
  window.addEventListener('offline', () => set('offline'));
  setTimeout(() => N.probe(), 1500);
})();
