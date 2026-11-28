'use strict';
/* LifeQuest V114 · request governance: rate limits (global + per session), FIFO queue with concurrency cap,
 * duplicate-request prevention, daily token/cost budget, rolling latency statistics. */
const fs = require('node:fs');
const path = require('node:path');
const { AIError } = require('./claude.cjs');

class SlidingWindow {
  constructor(limit, windowMs, now = () => Date.now()) { Object.assign(this, { limit, windowMs, now }); this.hits = []; }
  take() { const t = this.now(); this.hits = this.hits.filter((x) => t - x < this.windowMs); if (this.hits.length >= this.limit) return false; this.hits.push(t); return true; }
  retryInMs() { const t = this.now(); return this.hits.length ? Math.max(0, this.windowMs - (t - this.hits[0])) : 0; }
}
class RateLimiter {
  constructor({ globalPerMin = 30, sessionPerMin = 10, maxSessions = 5000, now } = {}) { this.global = new SlidingWindow(globalPerMin, 60000, now); this.sessionPerMin = sessionPerMin; this.sessions = new Map(); this.maxSessions = maxSessions; this.now = now || (() => Date.now()); }
  check(sessionId) {
    let s = this.sessions.get(sessionId);
    if (!s) { if (this.sessions.size >= this.maxSessions) this.sessions.delete(this.sessions.keys().next().value); s = new SlidingWindow(this.sessionPerMin, 60000, this.now); this.sessions.set(sessionId, s); }
    if (!s.take()) return { ok: false, scope: 'session', retryInMs: s.retryInMs() };
    if (!this.global.take()) { s.hits.pop(); return { ok: false, scope: 'global', retryInMs: this.global.retryInMs() }; }
    return { ok: true };
  }
}
class Queue {
  constructor({ concurrency = 3, maxWaiting = 20, waitTimeoutMs = 8000 } = {}) { Object.assign(this, { concurrency, maxWaiting, waitTimeoutMs }); this.active = 0; this.waiting = []; }
  async run(fn) {
    if (this.active >= this.concurrency) {
      if (this.waiting.length >= this.maxWaiting) throw new AIError('queue_full', 'Server busy; please retry shortly');
      await new Promise((resolve, reject) => {
        const item = { resolve, reject };
        item.timer = setTimeout(() => { const i = this.waiting.indexOf(item); if (i >= 0) this.waiting.splice(i, 1); reject(new AIError('queue_timeout', 'Server busy; request waited too long')); }, this.waitTimeoutMs);
        this.waiting.push(item);
      });
    }
    this.active++;
    try { return await fn(); } finally {
      this.active--;
      const next = this.waiting.shift(); if (next) { clearTimeout(next.timer); next.resolve(); }
    }
  }
  snapshot() { return { active: this.active, waiting: this.waiting.length, concurrency: this.concurrency }; }
}
// Same request (id) or same session+payload within a short window → share one upstream call.
class Deduper {
  constructor(ttlMs = 4000) { this.ttlMs = ttlMs; this.inflight = new Map(); this.recent = new Map(); this.hits = 0; }
  async run(key, fn) {
    if (this.inflight.has(key)) { this.hits++; return this.inflight.get(key); }
    const r = this.recent.get(key); if (r && Date.now() - r.t < this.ttlMs) { this.hits++; return r.value; }
    const p = (async () => fn())();
    this.inflight.set(key, p);
    try { const value = await p; this.recent.set(key, { t: Date.now(), value }); if (this.recent.size > 500) this.recent.delete(this.recent.keys().next().value); return value; }
    finally { this.inflight.delete(key); }
  }
}
// Haiku 4.5 list prices (USD per million tokens). Cache writes ~1.25×, cache reads ~0.1× input.
const PRICE = { input: 1.0, output: 5.0, cacheWrite: 1.25, cacheRead: 0.1 };
class Budget {
  constructor({ dir, dailyUsd = 2, maxRequestsPerDay = 2000, now = () => new Date() } = {}) { Object.assign(this, { dir, dailyUsd, maxRequestsPerDay, now }); this.day = ''; this.data = null; }
  file(day) { return this.dir ? path.join(this.dir, `usage-${day}.json`) : null; }
  load() {
    const day = this.now().toISOString().slice(0, 10);
    if (this.day === day && this.data) return this.data;
    this.day = day; this.data = { day, requests: 0, inputTokens: 0, outputTokens: 0, cacheRead: 0, cacheWrite: 0, usd: 0 };
    try { const f = this.file(day); if (f && fs.existsSync(f)) this.data = { ...this.data, ...JSON.parse(fs.readFileSync(f, 'utf8')) }; } catch {}
    return this.data;
  }
  check() {
    const d = this.load();
    if (d.usd >= this.dailyUsd) throw new AIError('budget', `Daily AI budget reached (${this.dailyUsd} USD)`);
    if (d.requests >= this.maxRequestsPerDay) throw new AIError('budget', 'Daily request limit reached');
  }
  record(usage = {}) {
    const d = this.load();
    d.requests++; d.inputTokens += usage.input_tokens || 0; d.outputTokens += usage.output_tokens || 0;
    d.cacheRead += usage.cache_read_input_tokens || 0; d.cacheWrite += usage.cache_creation_input_tokens || 0;
    d.usd = +(d.inputTokens * PRICE.input / 1e6 + d.outputTokens * PRICE.output / 1e6 + d.cacheRead * PRICE.cacheRead / 1e6 + d.cacheWrite * PRICE.cacheWrite / 1e6).toFixed(5);
    this.save();
  }
  save() { try { const f = this.file(this.day); if (!f) return; fs.mkdirSync(this.dir, { recursive: true }); const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(this.data)); try { fs.renameSync(tmp, f); } catch { fs.copyFileSync(tmp, f); fs.unlinkSync(tmp); } } catch {} }
  snapshot() { const d = this.load(); return { day: d.day, requests: d.requests, usd: d.usd, limitUsd: this.dailyUsd, maxRequestsPerDay: this.maxRequestsPerDay }; }
}
class Stats {
  constructor(size = 300) { this.size = size; this.lat = []; this.counts = {}; this.started = Date.now(); this.total = 0; }
  record(kind, latencyMs) { this.total++; this.counts[kind] = (this.counts[kind] || 0) + 1; if (Number.isFinite(latencyMs)) { this.lat.push(latencyMs); if (this.lat.length > this.size) this.lat.shift(); } }
  pct(p) { if (!this.lat.length) return null; const s = [...this.lat].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(p / 100 * s.length) - 1)]; }
  snapshot() { return { total: this.total, byOutcome: this.counts, latencyMs: { samples: this.lat.length, p50: this.pct(50), p95: this.pct(95), p99: this.pct(99) }, uptimeSec: Math.round((Date.now() - this.started) / 1000) }; }
}
module.exports = { SlidingWindow, RateLimiter, Queue, Deduper, Budget, Stats, PRICE };
