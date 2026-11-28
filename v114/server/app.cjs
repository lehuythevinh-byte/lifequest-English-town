'use strict';
/* LifeQuest V114 · HTTP server: static game + Claude relay routes + optional admin database (v114/server/admin.cjs).
 * Node ≥ 20 (≥ 22.13 for the local SQLite admin database). Dependencies: @anthropic-ai/sdk, pg (only used when DATABASE_URL is set). */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ClaudeClient, CircuitBreaker, AIError, BROWSER_STATUS, MODEL, sdkAvailable } = require('./claude.cjs');
const { RateLimiter, Queue, Deduper, Budget, Stats } = require('./limits.cjs');
const pipeline = require('./pipeline.cjs');
const VERSION = 'V114.0-adaptive-education';
const ROOT = path.resolve(__dirname, '..', '..');

function loadEnv(file = path.join(ROOT, '.env')) {
  try {
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/); if (!m || line.trim().startsWith('#')) continue;
      if (process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch {}
}
const E_CODE = (kind) => (kind === 'timeout' || kind === 'queue_timeout' ? 'E12' : ['invalid_json', 'empty', 'max_tokens'].includes(kind) ? 'E18' : kind === 'blocked' ? 'E11' : 'E14');
const MSG_VI = { auth: 'Khoá API Claude không hợp lệ (máy chủ).', permission: 'Khoá API không có quyền dùng mô hình này.', billing: 'Tài khoản Claude chưa sẵn sàng thanh toán.', rate_limit: 'Claude đang giới hạn tần suất. Thử lại sau ít giây.', spend_cap: 'Đã chạm hạn mức chi tiêu Claude.', overloaded: 'Claude đang quá tải. Trò chơi chuyển sang chế độ ngoại tuyến.', server: 'Máy chủ Claude gặp lỗi tạm thời.', timeout: 'Claude phản hồi quá chậm.', network: 'Máy chủ không kết nối được tới Claude.', circuit_open: 'AI tạm nghỉ sau nhiều lỗi liên tiếp; sẽ tự thử lại.', budget: 'Đã hết ngân sách AI trong ngày (giáo viên cấu hình).', disabled: 'AI chưa được bật trên máy chủ. Trò chơi vẫn chạy ở chế độ ngoại tuyến.', queue_full: 'Máy chủ đang bận.', queue_timeout: 'Máy chủ đang bận, yêu cầu chờ quá lâu.', invalid_input: 'Yêu cầu không hợp lệ.', invalid_json: 'Claude trả về dữ liệu không đúng định dạng.', empty: 'Claude trả về phản hồi rỗng.', refusal: 'Claude từ chối yêu cầu này.', bad_request: 'Claude từ chối yêu cầu (kiểm tra cấu hình máy chủ).', blocked: 'Phản hồi bị bộ lọc an toàn chặn.', access: 'Cần mã truy cập lớp học để dùng AI.', rate_session: 'Bạn gửi hơi nhanh. Đợi vài giây rồi thử lại nhé.' };

function createApp(opts = {}) {
  const env = opts.env || process.env;
  const apiKey = (env.ANTHROPIC_API_KEY || env.CLAUDE_API_KEY || '').trim();
  const enabledFlag = env.ENABLE_PUBLIC_AI === '1';
  const accessCode = (env.ACCESS_CODE || '').trim();
  const breaker = new CircuitBreaker({ threshold: +env.CB_THRESHOLD || 5, openMs: +env.CB_OPEN_MS || 30000 });
  const client = opts.client || new ClaudeClient({ apiKey, baseURL: opts.baseURL || env.ANTHROPIC_BASE_URL || undefined, timeoutMs: +env.CLAUDE_TIMEOUT_MS || 12000, deadlineMs: +env.CLAUDE_DEADLINE_MS || 22000, maxAttempts: +env.CLAUDE_MAX_ATTEMPTS || 3, breaker, sleep: opts.sleep });
  const limiter = new RateLimiter({ globalPerMin: +env.RATE_GLOBAL_PER_MIN || 30, sessionPerMin: +env.RATE_SESSION_PER_MIN || 10 });
  const queue = new Queue({ concurrency: +env.MAX_CONCURRENCY || 3, maxWaiting: +env.MAX_QUEUE || 20, waitTimeoutMs: +env.QUEUE_TIMEOUT_MS || 8000 });
  const dedupe = new Deduper(4000);
  const envInt = (name, def, lo, hi) => { const v = parseInt(env[name], 10); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def; };
  const budget = new Budget({ dir: opts.dataDir === null ? null : (opts.dataDir || path.join(ROOT, '.data')), dailyUsd: +env.DAILY_BUDGET_USD || 2, maxRequestsPerDay: envInt('AI_DAILY_LIMIT', +env.MAX_REQUESTS_PER_DAY || 500, 1, 100000) }); // same variable and default as v113/server.py
  const stats = new Stats();
  const distDir = opts.distDir || path.join(ROOT, 'dist');
  const aiReady = () => enabledFlag && client.ready;
  const log = opts.log || ((...a) => console.log(new Date().toISOString(), ...a));
  const admin = opts.admin || null; // created by server_v114.cjs (async start-up); null in unit tests

  const call = (signal) => async (params) => {
    budget.check();
    const res = await queue.run(() => client.create(params, { signal }));
    budget.record(res.usage);
    return res;
  };
  const status = () => ({ ok: true, version: VERSION, provider: 'anthropic', model: MODEL, sdk: sdkAvailable(), claude_configured: !!apiKey, public_ai_enabled: enabledFlag, ai_ready: aiReady(), access_code_required: !!accessCode, circuit: breaker.snapshot(), queue: queue.snapshot(), budget: budget.snapshot(), stats: stats.snapshot(), dedupeHits: dedupe.hits, ai_requests_today: budget.snapshot().requests, ai_daily_limit: budget.maxRequestsPerDay, database: admin ? admin.mode : 'off', cloud_accounts_enabled: !!(admin && admin.publicConfig.cloudAccountsEnabled), cloud_saves_ready: !!admin?.cloudSavesReady }); // last two: same fields as v113/server.py

  function send(res, code, payload, head = false) {
    const b = Buffer.from(JSON.stringify(payload));
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
    res.end(head ? undefined : b);
  }
  function fail(res, err, route, t0) {
    const kind = err.kind || 'unknown';
    const code = kind === 'access' ? 401 : kind === 'rate_session' ? 429 : kind === 'invalid_input' ? 400 : kind === 'blocked' ? 502 : (BROWSER_STATUS[kind] || 502);
    stats.record(kind, Date.now() - t0);
    log('AI', route, code, kind, `${Date.now() - t0}ms`);
    send(res, code, { ok: false, error: { kind, code: E_CODE(kind), message: err.message, messageVi: MSG_VI[kind] || 'Lỗi AI.', retryAfterSec: err.retryAfterSec ?? (err.retryInMs ? Math.ceil(err.retryInMs / 1000) : undefined), attempts: err.attempts } });
  }
  function readBody(req, limit) {
    return new Promise((resolve, reject) => {
      const len = +req.headers['content-length'] || 0; if (len > limit) return reject(new AIError('invalid_input', 'Request too large'));
      const chunks = []; let size = 0;
      req.on('data', (c) => { size += c.length; if (size > limit) { reject(new AIError('invalid_input', 'Request too large')); req.destroy(); } else chunks.push(c); });
      req.on('end', () => { try { const t = Buffer.concat(chunks).toString('utf8'); resolve(t ? JSON.parse(t) : {}); } catch { reject(new AIError('invalid_input', 'Invalid JSON body')); } });
      req.on('error', reject);
    });
  }
  function serveStatic(req, res, head) {
    const gz = path.join(distDir, 'index.html.gz'), plain = path.join(distDir, 'index.html');
    const useGz = fs.existsSync(gz) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const file = useGz ? gz : plain;
    if (!fs.existsSync(file)) return send(res, 503, { ok: false, error: 'Run "npm run build" first (node v114/build.cjs).' }, head);
    const st = fs.statSync(file);
    const etag = '"' + st.size.toString(16) + '-' + Math.floor(st.mtimeMs).toString(16) + '"';
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ETag: etag }); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': st.size, 'Cache-Control': 'no-cache', ETag: etag, Vary: 'Accept-Encoding', 'X-Content-Type-Options': 'nosniff', ...(useGz ? { 'Content-Encoding': 'gzip' } : {}) });
    if (head) return res.end();
    fs.createReadStream(file, { highWaterMark: 256 * 1024 }).on('error', () => res.destroy()).pipe(res);
  }
  const ROUTES = { '/api/v114/converse': pipeline.converse, '/api/v114/word': pipeline.word, '/api/v114/multi': pipeline.multi, '/api/v114/review': pipeline.review, '/api/claude': pipeline.legacy, '/api/gemini': pipeline.legacy };

  const server = http.createServer(async (req, res) => {
    const t0 = Date.now(); const url = new URL(req.url, 'http://x'); const p = url.pathname; const head = req.method === 'HEAD';
    try {
      if (admin && (p === '/admin' || p === '/api/config' || p === '/api/config.js' || p.startsWith('/api/admin/')) && await admin.handle(req, res, p)) return;
      if (req.method === 'GET' || head) {
        if (p === '/api/health' || p === '/api/v114/status' || p === '/health') return send(res, 200, status(), head); // /health: probed by older V113 modules
        if (p === '/api/claude' || p === '/api/gemini') return send(res, aiReady() ? 200 : 503, { ok: aiReady(), provider: 'anthropic', model: MODEL, configured: !!apiKey, public_ai_enabled: enabledFlag, circuit: breaker.snapshot().state }, head);
        if (p === '/' || p === '/index.html') return serveStatic(req, res, head);
        return send(res, 404, { ok: false, error: 'Not found' }, head);
      }
      if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Method not allowed' });
      const handler = ROUTES[p]; if (!handler) return send(res, 404, { ok: false, error: 'Not found' });
      if (!aiReady()) return fail(res, new AIError('disabled', apiKey ? 'Public AI is disabled (ENABLE_PUBLIC_AI≠1)' : 'Claude API key is not configured'), p, t0);
      if (accessCode) { const got = String(req.headers['x-lq-access'] || ''); const a = Buffer.from(got), b = Buffer.from(accessCode); if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return fail(res, new AIError('access', 'Access code required'), p, t0); }
      const session = String(req.headers['x-lq-session'] || '').slice(0, 64) || (req.socket.remoteAddress || 'anon');
      const rl = limiter.check(session);
      if (!rl.ok) return fail(res, Object.assign(new AIError(rl.scope === 'session' ? 'rate_session' : 'queue_full', rl.scope === 'session' ? 'Too many requests from this session' : 'Server request limit reached'), { retryInMs: rl.retryInMs }), p, t0);
      const body = await readBody(req, envInt('AI_MAX_REQUEST_KB', 64, 4, 128) * 1024); // same variable and range as v113/server.py
      const ac = new AbortController(); res.on('close', () => { if (!res.writableFinished) ac.abort(); });
      const rid = String(req.headers['x-lq-request-id'] || '').slice(0, 80) || crypto.createHash('sha1').update(p + JSON.stringify(body)).digest('hex');
      const result = await dedupe.run(session + ':' + rid, () => handler(body, { call: call(ac.signal) }));
      stats.record(result.verdict ? 'ok_' + result.verdict.toLowerCase() : 'ok', Date.now() - t0);
      log('AI', p, 200, result.verdict || 'ok', `${Date.now() - t0}ms`, result.codes?.length ? result.codes.join(',') : '');
      return send(res, 200, result);
    } catch (e) {
      const err = e instanceof AIError ? e : Object.assign(new AIError('unknown', 'Internal error'), { cause: e });
      if (!(e instanceof AIError)) log('ERR', p, e && e.stack ? e.stack.split('\n')[0] : e);
      return fail(res, err, p, t0);
    }
  });
  server.requestTimeout = 60000; server.headersTimeout = 20000;
  return { server, status, client, breaker, budget, stats, queue };
}
module.exports = { createApp, loadEnv, VERSION, ROOT };
