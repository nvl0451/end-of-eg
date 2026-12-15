// OpenCode Go client for the Elderglen cast. Every call is logged with real token and cost data.
'use strict';
const DATA = require('./data.js');

const DEFAULT_BASE = process.env.OPENCODE_GO_BASE || 'https://opencode.ai/inference/go/v1';
const DEFAULT_MODEL = process.env.ELDERGLEN_MODEL || DATA.MODEL.id;

// OpenCode Go doubles list prices on weekdays 01:00-04:00 and 06:00-10:00 UTC.
function peakMultiplier(date = new Date()) {
  const day = date.getUTCDay();
  if (day === 0 || day === 6) return 1;
  const h = date.getUTCHours();
  return (h >= 1 && h < 4) || (h >= 6 && h < 10) ? 2 : 1;
}

// Local list-price estimate (USD) from token counts; the gateway's own `usage.opencode` wins when present.
function estimateListCost({ input = 0, cacheRead = 0, output = 0, at = new Date() } = {}) {
  const r = DATA.MODEL.rates;
  return ((input * r.input + cacheRead * r.cacheRead + output * r.output) / 1e6) * peakMultiplier(at);
}

function usageFrom(response, at = new Date()) {
  const u = response && response.usage ? response.usage : {};
  const o = u.opencode || {};
  const t = o.tokens || {};
  const promptTokens = Number.isFinite(u.prompt_tokens) ? u.prompt_tokens : 0;
  const completionTokens = Number.isFinite(u.completion_tokens) ? u.completion_tokens : 0;
  const cached = Number.isFinite(u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) ? u.prompt_tokens_details.cached_tokens : (Number.isFinite(t.cache_read) ? t.cache_read : 0);
  const reasoning = Number.isFinite(u.completion_tokens_details && u.completion_tokens_details.reasoning_tokens) ? u.completion_tokens_details.reasoning_tokens : (Number.isFinite(t.reasoning) ? t.reasoning : 0);
  const inputTokens = Number.isFinite(t.input) ? t.input : Math.max(0, promptTokens - cached);
  const outputTokens = Number.isFinite(t.output) ? t.output : completionTokens;
  const cacheRead = Number.isFinite(t.cache_read) ? t.cache_read : cached;
  const estimated = estimateListCost({ input: inputTokens, cacheRead, output: outputTokens, at });
  const listCost = Number.isFinite(o.list_cost) ? o.list_cost : estimated;
  const allowance = Number.isFinite(o.allowance) ? o.allowance : listCost;
  return {
    promptTokens, completionTokens, totalTokens: Number.isFinite(u.total_tokens) ? u.total_tokens : promptTokens + completionTokens,
    inputTokens, outputTokens, cachedTokens: cacheRead, reasoningTokens: reasoning,
    listCost, allowance, estimate: estimated, realCost: Number.isFinite(u.cost) ? u.cost : null,
    billingSource: o.billing_source || null
  };
}

// Pull the first JSON object out of a model reply. Handles code fences, chatter, trailing commas and smart quotes.
function extractJson(text) {
  if (text && typeof text === 'object') return text;
  if (typeof text !== 'string') throw new Error('Model returned no text');
  let s = text.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const start = s.indexOf('{');
  if (start === -1) throw new Error('No JSON object found in model reply');
  let depth = 0, inStr = false, esc = false, end = -1;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
  }
  if (end === -1) throw new Error('Unterminated JSON object in model reply');
  const raw = s.slice(start, end);
  const attempts = [raw, repairJson(raw)];
  let lastErr;
  for (const attempt of attempts) {
    try { return JSON.parse(attempt); } catch (e) { lastErr = e; }
  }
  throw new Error('Could not parse model JSON: ' + lastErr.message);
}

// Minimal JSON repair: comments, trailing commas, smart quotes outside of strings, unterminated strings.
function repairJson(src) {
  let s = src.replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'");
  let out = '', inStr = false, esc = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s[i + 1];
    if (inStr) {
      if (esc) { out += c; esc = false; continue; }
      if (c === '\\') { out += c; esc = true; continue; }
      if (c === '"') { inStr = false; out += c; continue; }
      if (c === '\n') { out += '\\n'; continue; }
      if (c === '\r') continue;
      if (c === '\t') { out += '\\t'; continue; }
      out += c; continue;
    }
    if (c === '"') { inStr = true; out += c; continue; }
    if (c === '/' && n === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { i += 2; while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) i++; i++; continue; }
    out += c;
  }
  // trailing commas before } or ]
  let prev;
  do { prev = out; out = out.replace(/,\s*([}\]])/g, '$1'); } while (out !== prev);
  // close an unterminated string/object conservatively
  if (inStr) out += '"';
  return out;
}

class GatewayError extends Error {
  constructor(message, { status = 0, retryable = false, body = null } = {}) {
    super(message);
    this.status = status; this.retryable = retryable; this.body = body;
  }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function createClient({ apiKey, baseUrl = DEFAULT_BASE, model = DEFAULT_MODEL, sessionHeader, maxRetries = 2, log = () => {} } = {}) {
  if (!apiKey) throw new Error('No OpenCode API key. Set OPENCODE_API_KEY (or put it in examples/elderglen/.env.local).');
  const url = baseUrl.replace(/\/+$/, '') + '/chat/completions';
  let seq = 0;

  async function call({ kind, agent, system, user, messages, maxTokens = 800, temperature = 0.7, sessionKey, timeoutMs = 90000, expectJson = true, reasoningEffort }) {
    let id = ++seq;
    const started = Date.now();
    const body = {
      model,
      messages: messages || [{ role: 'system', content: system }, { role: 'user', content: user }],
      max_tokens: maxTokens, temperature, stream: false,
      reasoning_effort: reasoningEffort || 'none'
    };
    if (expectJson) body.response_format = { type: 'json_object' };
    let lastError;
    let response = null;
    let preParsed = null;
    const at = new Date();
    let first = true;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (!first) id = ++seq;
      const callAt = new Date();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          method: 'POST', signal: controller.signal,
          headers: {
            Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json',
            'x-opencode-session': sessionKey || sessionHeader || 'elderglen'
          },
          body: JSON.stringify(body)
        });
        clearTimeout(timer);
        const text = await res.text();
        let parsed = null;
        try { parsed = text ? JSON.parse(text) : null; } catch { /* non-JSON error page */ }
        if (!res.ok) {
          const message = parsed && parsed.error ? (parsed.error.message || parsed.error.type || JSON.stringify(parsed.error)) : ('HTTP ' + res.status + ' ' + text.slice(0, 200));
          const retryable = res.status === 429 || res.status >= 500;
          const err = new GatewayError(message, { status: res.status, retryable, body: parsed });
          if (!retryable || attempt === maxRetries) { lastError = err; break; }
          lastError = err;
          log({ kind, agent, event: 'retry', attempt: attempt + 1, status: res.status, message: message.slice(0, 160) });
          await sleep(700 * Math.pow(2, attempt) + Math.random() * 300);
          continue;
        }
        // Degrade gracefully: if reasoning ate the whole budget (empty/truncated reply), log it and retry once without reasoning.
        const ch = parsed && parsed.choices && parsed.choices[0];
        const content0 = ch && ch.message ? (ch.message.content || '') : '';
        const truncated = !content0.trim() || (ch && ch.finish_reason === 'length');
        if (truncated && body.reasoning_effort !== 'none' && attempt < maxRetries) {
          log({ id, ts: callAt.toISOString(), kind, agent, model: model, ok: false, latencyMs: Date.now() - started, finish: ch ? ch.finish_reason : null,
            error: 'truncated before any answer (retrying with reasoning off)', ...usageFrom(parsed, callAt), turn: undefined });
          body.reasoning_effort = 'none';
          body.max_tokens = Math.max(body.max_tokens, 1200);
          first = false;
          continue;
        }
        // Degrade gracefully: truncated JSON or unparseable JSON earns one more attempt (more room, cooler).
        if (expectJson && attempt < maxRetries) {
          let problem = null;
          if (truncated) problem = 'reply truncated (finish=' + (ch ? ch.finish_reason : '?') + ')';
          else { try { preParsed = extractJson(content0); } catch (pe) { problem = pe.message; } }
          if (problem) {
            log({ id, ts: callAt.toISOString(), kind, agent, model: model, ok: false, latencyMs: Date.now() - started, finish: ch ? ch.finish_reason : null,
              error: problem + ' (retrying with more room)', ...usageFrom(parsed, callAt) });
            body.max_tokens = Math.round(Math.min(8000, body.max_tokens * 1.7));
            body.temperature = Math.max(0.25, body.temperature - 0.12);
            if (body.reasoning_effort !== 'none') body.reasoning_effort = 'none';
            preParsed = null; first = false;
            continue;
          }
        }
        response = parsed;
        break;
      } catch (e) {
        clearTimeout(timer);
        const aborted = e && e.name === 'AbortError';
        lastError = new GatewayError(aborted ? 'Request timed out after ' + timeoutMs + 'ms' : ('Network error: ' + (e && e.message ? e.message : String(e))), { retryable: true });
        if (attempt === maxRetries) break;
        log({ kind, agent, event: 'retry', attempt: attempt + 1, message: lastError.message.slice(0, 160) });
        await sleep(700 * Math.pow(2, attempt) + Math.random() * 300);
      }
    }
    const latencyMs = Date.now() - started;
    if (!response) {
      const entry = { id, ts: at.toISOString(), kind, agent, model, ok: false, latencyMs, error: lastError ? lastError.message : 'Unknown error',
        promptTokens: 0, completionTokens: 0, totalTokens: 0, inputTokens: 0, outputTokens: 0, cachedTokens: 0, reasoningTokens: 0, listCost: 0, allowance: 0, estimate: 0 };
      log(entry);
      throw lastError || new Error('LLM call failed');
    }
    const usage = usageFrom(response, at);
    const choice = response.choices && response.choices[0];
    const content = choice && choice.message ? (choice.message.content || '') : '';
    const finish = choice ? choice.finish_reason : null;
    const entry = { id, ts: at.toISOString(), kind, agent, model: response.model || model, ok: true, latencyMs, finish, reasoningEffort: body.reasoning_effort,
      ...usage, calls: 1 };
    try {
      const json = expectJson ? (preParsed !== null ? preParsed : extractJson(content)) : null;
      log(entry);
      return { json, text: content, entry };
    } catch (e) {
      entry.ok = false; entry.parseError = e.message; entry.snippet = content.slice(0, 200);
      log(entry);
      throw new Error('Bad JSON from ' + agent + ': ' + e.message);
    }
  }
  return { call, model, baseUrl: url };
}

// Run async tasks with bounded concurrency.
async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

module.exports = { createClient, extractJson, repairJson, estimateListCost, peakMultiplier, usageFrom, GatewayError, pool, DEFAULT_BASE, DEFAULT_MODEL };
