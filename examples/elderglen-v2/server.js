#!/usr/bin/env node
// Elderglen v2 server: deterministic kernel + parallel character agents + bounded director.
'use strict';
// Node's fetch ignores the Windows system proxy by default. When the LLM gateway is only reachable through a local
// system proxy (ProxyEnable=1 in the registry), re-exec the server once with NODE_USE_ENV_PROXY + proxy env so the real
// LLM agents (Start/Character/Director/Chapter/Ending/mind) work out of the box. Hidden tests that require() this module are unaffected.
(function autoProxyBoot() {
  if (!require.main || require.main.filename !== __filename) return;
  if (process.env.NODE_USE_ENV_PROXY === '1' || process.env.EG_NO_PROXY_AUTODETECT === '1') return;
  if (process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy) return;
  let proxy = '';
  try {
    if (process.platform === 'win32') {
      const cp = require('node:child_process');
      const q = k => { try { return cp.execSync('reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ' + k, { timeout: 1500, encoding: 'utf8', windowsHide: true }); } catch { return ''; } };
      const en = q('ProxyEnable'); const srv = q('ProxyServer');
      const m = srv.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/);
      if (/ProxyEnable\s+REG_DWORD\s+0x1/i.test(en) && m && m[1]) {
        const raw = m[1].trim().split(';')[0];                          // "127.0.0.1:10809" or "http=host:port;https=host:port"
        const hp = raw.includes('=') ? (raw.split(';').find(x => /^https?=/i.test(x)) || '').split('=')[1] : raw;
        if (hp) proxy = /^https?:\/\//i.test(hp) ? hp : 'http://' + hp;
      }
    }
  } catch { proxy = ''; }
  if (!proxy) return;
  const cp = require('node:child_process');
  global.__EG_PROXY_SUPERVISOR = true;
  const child = cp.spawn(process.execPath, process.argv.slice(1), {
    stdio: 'inherit', windowsHide: true,
    env: Object.assign({}, process.env, { NODE_USE_ENV_PROXY: '1', HTTP_PROXY: proxy, HTTPS_PROXY: proxy, http_proxy: proxy, https_proxy: proxy, NO_PROXY: process.env.NO_PROXY || '127.0.0.1,localhost,::1', no_proxy: process.env.NO_PROXY || '127.0.0.1,localhost,::1' })
  });
  const stop = () => { try { child.kill(); } catch { /* ignore */ } };
  process.on('SIGINT', () => { stop(); process.exit(0); }); process.on('SIGTERM', () => { stop(); process.exit(0); });
  child.on('exit', code => process.exit(code == null ? 0 : code));
})();
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { startSession, playTurn, retryTurn } = require('./engine/turn.js');
const { publicView, migrateState } = require('./engine/world.js');
const { createClient } = require('../elderglen/lib/llm.js');
const C = require('./engine/item-catalog.js');
const { runMind } = require('./agents/mind.js');

const ROOT = __dirname;
const REPO_ROOT = path.resolve(ROOT, '..', '..');
const PUBLIC = path.join(ROOT, 'public');
const SESSIONS = path.join(ROOT, 'sessions');
const PORT = Number(process.env.PORT || 8790);
const HOST = process.env.HOST || '127.0.0.1';
const GZ_EXT = new Set(['.js', '.mjs', '.css', '.html', '.json', '.svg', '.txt']);
const gzipCache = new Map();
function compressedStatic(file, stat) {
  const ext = path.extname(file).toLowerCase();
  if (!GZ_EXT.has(ext) || stat.size < 1024) return null;
  const hit = gzipCache.get(file);
  if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) return hit.gz;
  try {
    const gz = zlib.gzipSync(fs.readFileSync(file), { level: 6 });
    gzipCache.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, gz });
    return gz;
  } catch { return null; }
}
function serveStatic(req, res, file, mime, cacheControl = 'no-cache') {
  const stat = fs.statSync(file);
  const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const headers = { 'Content-Type': mime, 'Cache-Control': cacheControl, 'ETag': etag, 'Last-Modified': stat.mtime.toUTCString(), 'Vary': 'Accept-Encoding' };
  const inm = String(req.headers['if-none-match'] || '');
  if (inm && (inm === '*' || inm.split(',').some(x => x.trim() === etag))) { res.writeHead(304, headers); return res.end(); }
  const acceptsGzip = /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
  const gz = acceptsGzip ? compressedStatic(file, stat) : null;
  if (gz) {
    headers['Content-Encoding'] = 'gzip'; headers['Content-Length'] = gz.length;
    res.writeHead(200, headers);
    return req.method === 'HEAD' ? res.end() : res.end(gz);
  }
  headers['Content-Length'] = stat.size;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  return fs.createReadStream(file).pipe(res);
}

function loadKey() {
  if (process.env.OPENCODE_API_KEY) return process.env.OPENCODE_API_KEY.trim();
  for (const f of [path.join(ROOT, '.env.local'), path.join(ROOT, '..', 'elderglen', '.env.local')]) {
    try {
      if (!fs.existsSync(f)) continue;
      for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
        const m = line.match(/^\s*OPENCODE_API_KEY\s*=\s*(.+?)\s*$/); if (m) return m[1].replace(/^['"]|['"]$/g, '');
      }
    } catch { /* ignore */ }
  }
  return null;
}

function createApp({ client = undefined } = {}) {
  const apiKey = loadKey();
  const llm = client !== undefined ? client : (apiKey ? createClient({ apiKey, log: () => {} }) : null);
  const sessions = new Map();
  const busy = new Set();
  const mindStats = { calls: 0, errors: 0, lastMs: 0, lastMode: null };
  fs.mkdirSync(SESSIONS, { recursive: true });

  const save = state => {
    try {
      const file = path.join(SESSIONS, state.meta.sessionId + '.json');
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(state));
      fs.renameSync(tmp, file);
    } catch (e) { console.error('save failed:', e.message); }
  };
  const load = id => {
    if (!/^eg2-[a-z0-9]+$/.test(id || '')) return null;
    if (sessions.has(id)) return sessions.get(id);
    const file = path.join(SESSIONS, id + '.json');
    if (!fs.existsSync(file)) return null;
    try { const state = migrateState(JSON.parse(fs.readFileSync(file, 'utf8'))); sessions.set(id, state); return state; } catch { return null; }
  };
  const sendJson = (res, status, obj) => {
    const body = JSON.stringify(obj);
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
    if (body.length > 1024 && /\bgzip\b/i.test(String((res.req && res.req.headers && res.req.headers['accept-encoding']) || ''))) {
      const gz = zlib.gzipSync(body);
      headers['Content-Encoding'] = 'gzip'; headers['Content-Length'] = gz.length; headers['Vary'] = 'Accept-Encoding';
      res.writeHead(status, headers);
      return res.end(gz);
    }
    headers['Content-Length'] = Buffer.byteLength(body);
    res.writeHead(status, headers);
    res.end(body);
  };
  const readBody = req => new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', c => { n += c.length; if (n > 1000000) { reject(new Error('Body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('Invalid JSON body')); } });
    req.on('error', reject);
  });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
    const p = url.pathname;
    try {
      if (req.method === 'GET' && p === '/api/health') {
        return sendJson(res, 200, { ok: true, version: 'v2', hasKey: !!apiKey, hasLLM: !!llm, model: 'deepseek-v4.1-flash', port: PORT, mind: { ...mindStats } });
      }
      if (req.method === 'GET' && p === '/api/items') {
        const one = url.searchParams.get('id');
        if (one) { const item = C.describeItem(one); return item ? sendJson(res, 200, { item }) : sendJson(res, 404, { error: 'unknown item' }); }
        return sendJson(res, 200, { catalogCount: C.catalogSize(), extraCount: C.EXTRA_ITEMS.length, totalItems: C.ITEMS.length, totalUses: C.usesCount(), items: C.catalogSummary() });
      }
      if (req.method === 'POST' && p === '/api/start') {
        const body = await readBody(req);
        const id = 'eg2-' + crypto.randomBytes(5).toString('hex');
        const started = await startSession(body.config || {}, { client: llm, sessionId: id });
        sessions.set(id, started.state);
        save(started.state);
        return sendJson(res, 200, { ok: true, sessionId: id, view: started.view, start: started.start, bootMs: started.bootMs });
      }
      if (req.method === 'POST' && p === '/api/turn') {
        const body = await readBody(req);
        const id = String(body.sessionId || '');
        const state = load(id);
        if (!state) return sendJson(res, 404, { error: 'session not found' });
        if (state.meta.pendingTurn) return sendJson(res, 409, { error: 'The previous turn is awaiting retry. Press Try again.', pending: true, retryable: true, view: publicView(state) });
        if (state.meta.phase !== 'playing') return sendJson(res, 400, { error: 'The story is over. Start a new game.' });
        if (busy.has(id)) return sendJson(res, 409, { error: 'The village is still reacting to your last move. Wait a moment.' });
        const turnId = body.turnId ? String(body.turnId) : null;
        if (turnId && state.lastTurnId === turnId && state.lastTurnResponse && state.lastTurnResponse.turnId === turnId) {
          return sendJson(res, 200, { ...state.lastTurnResponse.response, replayed: true, view: publicView(state) });
        }
        busy.add(id);
        try {
          const response = await playTurn(state, { action: String(body.action || ''), intents: body.intents || null, client: llm, turnId });
          if (turnId) {
            state.lastTurnId = turnId;
            state.lastTurnResponse = { turnId, response };
          }
          save(state);
          return sendJson(res, 200, response);
        } catch (e) {
          save(state);
          return sendJson(res, 502, { error: e && e.message ? e.message : String(e), phase: state.meta.phase, view: publicView(state) });
        } finally { busy.delete(id); }
      }
      if (req.method === 'POST' && p === '/api/turn/retry') {
        const body = await readBody(req);
        const id = String(body.sessionId || '');
        const state = load(id);
        if (!state) return sendJson(res, 404, { error: 'session not found' });
        if (!state.meta.pendingTurn) return sendJson(res, 400, { error: 'There is no pending turn to retry.' });
        if (busy.has(id)) return sendJson(res, 409, { error: 'The village is still reacting. Wait a moment.' });
        busy.add(id);
        try {
          const response = await retryTurn(state, { client: llm });
          state.lastTurnResponse = { turnId: state.lastTurnId, response };
          save(state);
          return sendJson(res, 200, response);
        } catch (e) {
          save(state);
          return sendJson(res, 502, { error: e && e.message ? e.message : String(e), view: publicView(state) });
        } finally { busy.delete(id); }
      }
      if (req.method === 'POST' && p === '/api/mind') {
        // M1 mind endpoint: one observation packet in → one validated MotorProgram out (mock local planner or real LLM).
        const body = await readBody(req);
        const actorId = String(body.actorId || 'mira');
        const mode = body.mode === 'mock' ? 'mock' : 'llm';
        if (!body.observation || typeof body.observation !== 'object') return sendJson(res, 400, { error: 'observation required' });
        if (mode === 'llm' && !llm) return sendJson(res, 503, { error: 'No OpenCode API key configured for LLM minds (use mode: "mock" or set OPENCODE_API_KEY).' });
        const t0 = Date.now();
        try {
          const out = await runMind({ actorId, mode, observation: body.observation, memory: body.memory || null, client: llm });
          mindStats.calls++; mindStats.lastMs = Date.now() - t0; mindStats.lastMode = mode;
          return sendJson(res, 200, out);
        } catch (e) {
          mindStats.calls++; mindStats.errors++; mindStats.lastMs = Date.now() - t0; mindStats.lastMode = mode;
          return sendJson(res, 502, { error: e && e.message ? e.message : String(e) });
        }
      }
      if (req.method === 'POST' && p === '/api/resume') {
        const body = await readBody(req); const state = load(String(body.sessionId || ''));
        if (!state) return sendJson(res, 404, { error: 'session not found' });
        return sendJson(res, 200, { ok: true, view: publicView(state), lastResponse: state.lastTurnResponse ? state.lastTurnResponse.response : null });
      }
      if (req.method === 'GET' && p === '/api/sessions') {
        const rows = fs.existsSync(SESSIONS) ? fs.readdirSync(SESSIONS).filter(f => /^eg2-[a-z0-9]+\.json$/.test(f)).map(f => {
          try { const s = JSON.parse(fs.readFileSync(path.join(SESSIONS, f), 'utf8')); return { sessionId: s.meta.sessionId, turn: s.meta.turn, phase: s.meta.phase, identity: s.player && s.player.identity, ending: s.ending ? s.ending.verdict : null, updatedAt: fs.statSync(path.join(SESSIONS, f)).mtimeMs }; } catch { return null; }
        }).filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 12) : [];
        return sendJson(res, 200, { sessions: rows });
      }
      // static frontend
      if (req.method === 'GET' || req.method === 'HEAD') {
        // Ink Studio runtime modules for the tavern diorama (browser bundle is loaded as a classic script).
        if (p.startsWith('/ink/')) {
          const rel = p.slice('/ink/'.length);
          const allowed = /^(webgl|webgpu|show-control)\.mjs$/.test(rel) || /^[a-zA-Z0-9._-]+\.mjs$/.test(rel) || rel.startsWith('src/') || rel.startsWith('dist/');
          if (!allowed || rel.includes('\0')) return sendJson(res, 403, { error: 'Forbidden' });
          const file = path.normalize(path.join(REPO_ROOT, rel));
          if (!file.startsWith(REPO_ROOT + path.sep)) return sendJson(res, 403, { error: 'Forbidden' });
          if (fs.existsSync(file) && fs.statSync(file).isFile()) {
            const ext = path.extname(file).toLowerCase();
            const mime = { '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png' }[ext] || 'application/octet-stream';
            return serveStatic(req, res, file, mime, 'public, max-age=604800, immutable');
          }
          return sendJson(res, 404, { error: 'Not found' });
        }
        let rel = p === '/' ? '/index.html' : p;
        if (rel === '/v2' || rel === '/v2/') rel = '/index.html';
        const file = path.normalize(path.join(PUBLIC, rel));
        if (!file.startsWith(PUBLIC)) return sendJson(res, 403, { error: 'Forbidden' });
        if (fs.existsSync(file) && fs.statSync(file).isFile()) {
          const ext = path.extname(file).toLowerCase();
          const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' }[ext] || 'application/octet-stream';
          const longCache = rel.startsWith('/assets/') || rel === '/scene/ink_cast.js' || rel === '/scene/ink_cast_lod.js' || rel === '/scene/tavern-poster.png';
          return serveStatic(req, res, file, mime, longCache ? 'public, max-age=604800, immutable' : 'no-cache');
        }
        return sendJson(res, 404, { error: 'Not found' });
      }
      return sendJson(res, 405, { error: 'Method not allowed' });
    } catch (e) {
      return sendJson(res, 500, { error: e && e.message ? e.message : String(e) });
    }
  });
  server.locals = { sessions, save, load, llm, apiKey };
  return server;
}

if (require.main === module && !global.__EG_PROXY_SUPERVISOR) {
  const srv = createApp();
  srv.listen(PORT, HOST, () => {
    console.log('Elderglen v2');
    console.log('  play: http://' + HOST + ':' + PORT + '/');
    console.log('  llm:  ' + (srv.locals.llm ? 'OpenCode Go (deepseek-v4.1-flash)' : 'OFFLINE fallback (no key)'));
    // Warm the gzip cache for the big scripts/UI on startup so the first phone request does not wait on compression.
    const warm = [
      path.join(REPO_ROOT, 'dist', 'ink-studio.browser.js'), path.join(PUBLIC, 'scene', 'ink_cast.js'), path.join(PUBLIC, 'scene', 'ink_cast_lod.js'),
      path.join(PUBLIC, 'scene', 'cast.js'), path.join(PUBLIC, 'scene', 'living.js'), path.join(PUBLIC, 'scene', 'tavern-stage.js'), path.join(PUBLIC, 'scene', 'tavern.js'),
      path.join(PUBLIC, 'app.js'), path.join(PUBLIC, 'style.css'), path.join(PUBLIC, 'index.html'), path.join(PUBLIC, 'scene', 'tavern-stage.css'),
      path.join(PUBLIC, 'scene', 'mind.js'), path.join(PUBLIC, 'scene', 'mind.css'), path.join(PUBLIC, 'scene', 'story-play.js'), path.join(PUBLIC, 'scene', 'story-ui.js'), path.join(PUBLIC, 'scene', 'story-mode.css')
    ];
    let wi = 0;
    const warmNext = () => {
      if (wi >= warm.length) return;
      const f = warm[wi++];
      try { if (fs.existsSync(f)) compressedStatic(f, fs.statSync(f)); } catch { /* ignore */ }
      setImmediate(warmNext);
    };
    setImmediate(warmNext);
  });
}
module.exports = { createApp, PORT, HOST };
