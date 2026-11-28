'use strict';
/* LifeQuest V114 · Claude client: official Anthropic SDK, our own retry/backoff, timeout, abort, circuit breaker.
 * The SDK's built-in retries are disabled (maxRetries: 0) so every attempt is visible to the circuit breaker,
 * the budget and the latency statistics. No other AI provider is ever used as a silent fallback. */
const MODEL = 'claude-haiku-4-5-20251001';
let Anthropic = null, sdkError = null;
try { Anthropic = require('@anthropic-ai/sdk'); Anthropic = Anthropic.default || Anthropic; } catch (e) { sdkError = e; }

class CircuitBreaker {
  constructor({ threshold = 5, windowMs = 60000, openMs = 30000, now = () => Date.now() } = {}) { Object.assign(this, { threshold, windowMs, openMs, now }); this.failures = []; this.state = 'closed'; this.openedAt = 0; this.probing = false; }
  canRequest() {
    if (this.state === 'closed') return true;
    if (this.state === 'open' && this.now() - this.openedAt >= this.openMs) { this.state = 'half_open'; this.probing = false; }
    if (this.state === 'half_open' && !this.probing) { this.probing = true; return true; }
    return false;
  }
  success() { this.failures = []; this.state = 'closed'; this.probing = false; }
  failure() {
    const t = this.now(); this.failures = this.failures.filter((x) => t - x < this.windowMs); this.failures.push(t);
    if (this.state === 'half_open' || this.failures.length >= this.threshold) { this.state = 'open'; this.openedAt = t; this.probing = false; }
  }
  retryInMs() { return this.state === 'open' ? Math.max(0, this.openMs - (this.now() - this.openedAt)) : 0; }
  snapshot() { return { state: this.state, recentFailures: this.failures.length, retryInMs: this.retryInMs() }; }
}

class AIError extends Error {
  constructor(kind, message, extra = {}) { super(message); this.kind = kind; Object.assign(this, extra); }
}
// Map any failure to a stable kind. kind drives retry, HTTP status to the browser and E-code (all are E14 unless noted).
function classify(err) {
  if (err instanceof AIError) return err;
  const A = Anthropic;
  const status = err && typeof err.status === 'number' ? err.status : undefined;
  const headers = err && err.headers;
  const getH = (k) => { try { return headers?.get ? headers.get(k) : headers?.[k]; } catch { return undefined; } };
  const retryAfter = Number(getH('retry-after'));
  const type = err?.error?.error?.type || err?.type || '';
  const spendCap = err?.error?.error?.details?.error_code === 'enforced_spend_limit_reached';
  if (A && err instanceof A.APIUserAbortError) return new AIError('aborted', 'Request cancelled', { retryable: false });
  if (A && err instanceof A.APIConnectionTimeoutError) return new AIError('timeout', 'Claude did not answer in time', { retryable: true });
  if (A && err instanceof A.APIConnectionError) return new AIError('network', 'Cannot reach the Claude API', { retryable: true });
  if (err?.name === 'AbortError') return new AIError('timeout', 'Claude did not answer in time', { retryable: true });
  if (status === 400) return new AIError('bad_request', 'Claude rejected the request', { status, retryable: false, detail: String(err?.message || '').slice(0, 200) });
  if (status === 401) return new AIError('auth', 'Invalid Claude API key', { status, retryable: false });
  if (status === 402) return new AIError('billing', 'Claude billing unavailable', { status, retryable: false });
  if (status === 403) return new AIError('permission', 'Claude access denied for this key', { status, retryable: false });
  if (status === 404) return new AIError('not_found', 'Model or endpoint not available', { status, retryable: false });
  if (status === 413) return new AIError('too_large', 'Request too large', { status, retryable: false });
  if (status === 429) return new AIError(spendCap ? 'spend_cap' : 'rate_limit', spendCap ? 'Claude spend limit reached' : 'Claude rate limit reached', { status, retryable: !spendCap && Number.isFinite(retryAfter), retryAfterSec: Number.isFinite(retryAfter) ? retryAfter : null });
  if (status === 529 || type === 'overloaded_error') return new AIError('overloaded', 'Claude is overloaded', { status: 529, retryable: true });
  if (status >= 500) return new AIError('server', 'Claude server error', { status, retryable: true });
  return new AIError('unknown', String(err?.message || err || 'Unknown error').slice(0, 200), { retryable: false });
}
const BROWSER_STATUS = { bad_request: 502, auth: 503, billing: 503, permission: 503, not_found: 503, too_large: 413, rate_limit: 429, spend_cap: 503, overloaded: 503, server: 502, timeout: 504, network: 502, empty: 502, invalid_json: 502, refusal: 502, max_tokens: 502, circuit_open: 503, budget: 429, aborted: 499, unknown: 502, disabled: 503, queue_full: 429, queue_timeout: 503 };

class ClaudeClient {
  constructor(opts = {}) {
    this.apiKey = opts.apiKey; this.model = opts.model || MODEL;
    this.timeoutMs = opts.timeoutMs ?? 12000; this.deadlineMs = opts.deadlineMs ?? 22000; this.maxAttempts = opts.maxAttempts ?? 3;
    this.baseURL = opts.baseURL; this.breaker = opts.breaker || new CircuitBreaker(opts.breakerOpts);
    this.sleep = opts.sleep || ((ms, signal) => new Promise((res, rej) => { const t = setTimeout(res, ms); signal?.addEventListener?.('abort', () => { clearTimeout(t); rej(new AIError('aborted', 'Request cancelled')); }, { once: true }); }));
    this.useStructured = opts.structured !== false;
    this.stats = { attempts: 0, retries: 0, structuredFallbacks: 0 };
    this.client = (Anthropic && this.apiKey) ? new Anthropic({ apiKey: this.apiKey, baseURL: this.baseURL, maxRetries: 0, timeout: this.timeoutMs }) : null;
  }
  get ready() { return !!this.client; }
  backoff(attempt, retryAfterSec) {
    if (Number.isFinite(retryAfterSec) && retryAfterSec >= 0) return Math.min(retryAfterSec * 1000, 5000);
    const base = 400 * 2 ** (attempt - 1); return Math.min(3000, base) * (0.75 + Math.random() * 0.5);
  }
  /* params: { system, messages, maxTokens, schema } → { text, json?, usage, stopReason, attempts, latencyMs } */
  async create(params, { signal } = {}) {
    if (!this.client) throw new AIError('disabled', sdkError ? 'Anthropic SDK is not installed (run npm install)' : 'Claude is not configured');
    if (!this.breaker.canRequest()) throw new AIError('circuit_open', 'Claude temporarily paused after repeated failures', { retryInMs: this.breaker.retryInMs() });
    const started = Date.now(); let attempt = 0, last;
    while (attempt < this.maxAttempts) {
      attempt++; this.stats.attempts++;
      if (attempt > 1) this.stats.retries++;
      const ac = new AbortController(); const onAbort = () => ac.abort();
      signal?.addEventListener?.('abort', onAbort, { once: true });
      const remaining = this.deadlineMs - (Date.now() - started);
      const t = setTimeout(() => ac.abort(), Math.max(1000, Math.min(this.timeoutMs, remaining)));
      try {
        const body = { model: this.model, max_tokens: params.maxTokens || 800, system: [{ type: 'text', text: params.system, cache_control: { type: 'ephemeral' } }], messages: params.messages };
        if (params.schema && this.useStructured) body.output_config = { format: { type: 'json_schema', schema: params.schema } };
        const res = await this.client.messages.create(body, { signal: ac.signal, timeout: this.timeoutMs });
        clearTimeout(t); signal?.removeEventListener?.('abort', onAbort);
        if (res.stop_reason === 'refusal') { this.breaker.success(); throw new AIError('refusal', 'Claude declined this request', { retryable: false }); }
        const text = (res.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
        if (!text) throw new AIError('empty', 'Claude returned an empty answer', { retryable: true });
        if (res.stop_reason === 'max_tokens' && params.schema) throw new AIError('max_tokens', 'Answer was cut off', { retryable: false });
        this.breaker.success();
        return { text, usage: res.usage || {}, stopReason: res.stop_reason, attempts: attempt, latencyMs: Date.now() - started, model: res.model || this.model };
      } catch (e) {
        clearTimeout(t); signal?.removeEventListener?.('abort', onAbort);
        if (signal?.aborted) throw new AIError('aborted', 'Request cancelled');
        last = classify(e);
        // Structured outputs rejected (older gateway / account setting): retry once without output_config, validate in code.
        if (last.kind === 'bad_request' && params.schema && this.useStructured && /output_config|json_schema|format/i.test(last.detail || '')) { this.useStructured = false; this.stats.structuredFallbacks++; attempt--; continue; }
        if (last.retryable && ['rate_limit', 'overloaded', 'server', 'timeout', 'network', 'empty'].includes(last.kind)) this.breaker.failure();
        const elapsed = Date.now() - started;
        const wait = this.backoff(attempt, last.retryAfterSec);
        if (!last.retryable || attempt >= this.maxAttempts || elapsed + wait + 1500 > this.deadlineMs || (last.kind === 'rate_limit' && (last.retryAfterSec ?? 0) > 5)) break;
        if (!this.breaker.canRequest()) { last = new AIError('circuit_open', 'Claude temporarily paused after repeated failures', { retryInMs: this.breaker.retryInMs() }); break; }
        await this.sleep(wait, signal);
      }
    }
    last.attempts = attempt; last.latencyMs = Date.now() - started; throw last;
  }
}
module.exports = { ClaudeClient, CircuitBreaker, AIError, classify, BROWSER_STATUS, MODEL, sdkAvailable: () => !!Anthropic };
