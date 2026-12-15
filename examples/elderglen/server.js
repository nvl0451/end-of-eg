#!/usr/bin/env node
// Elderglen on Ink Studio — local game server.
// Serves the Ink Studio checkout (for the WebGL renderer and bundle) and the Elderglen page,
// and runs the DM + character agents through OpenCode Go. No npm dependencies.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const GAME_DIR = __dirname;
const ROOT = path.resolve(GAME_DIR, '..', '..'); // the ink-studio checkout
const SESSIONS_DIR = path.join(GAME_DIR, 'sessions');
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';

const DATA = require('./lib/data.js');
const K = require('./lib/kernel.js');
const LLM = require('./lib/llm.js');
const DM = require('./lib/dm.js');
const { summarize } = require('./lib/ledger.js');

// ---------- key loading ----------
function loadKey() {
  if (process.env.OPENCODE_API_KEY) return process.env.OPENCODE_API_KEY.trim();
  const envFile = path.join(GAME_DIR, '.env.local');
  if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*OPENCODE_API_KEY\s*=\s*(.+?)\s*$/);
      if (m) return m[1].replace(/^['"]|['"]$/g, '');
    }
  }
  return null;
}
const API_KEY = loadKey();
const MODEL = process.env.ELDERGLEN_MODEL || DATA.MODEL.id;

// ---------- session store ----------
const sessions = new Map(); // id -> { state, client, busy, currentTurn, ledgerLog }

function sessionDir(id) { return path.join(SESSIONS_DIR, id); }
function saveState(state) {
  const dir = sessionDir(state.sessionId);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'state.json');
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state));
  fs.renameSync(tmp, file);
}
function appendLedger(id, entry) {
  try {
    fs.mkdirSync(sessionDir(id), { recursive: true });
    fs.appendFileSync(path.join(sessionDir(id), 'ledger.jsonl'), JSON.stringify(entry) + '\n');
  } catch (e) { console.error('ledger append failed', e.message); }
}
function loadSession(id) {
  if (!/^eg-[a-z0-9-]{6,40}$/.test(id || '')) return null;
  if (sessions.has(id)) return sessions.get(id);
  const file = path.join(sessionDir(id), 'state.json');
  if (!fs.existsSync(file)) return null;
  try {
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    // migrate saves made before clue categories were mapped for c6..c9
    const cats = ['suspect', 'weapon', 'location', 'false', 'false', 'false', 'side', 'side', 'side'];
    (state.clues || []).forEach((c, i) => { if (!c.category) c.category = cats[i]; });
    if (state.truth && state.truth.mask && state.truth.mask.found_at === undefined && state.truth.mask.foundAt) state.truth.mask.found_at = state.truth.mask.foundAt;
    // migrate saves made before anger/strikes/deathmatch/items existed
    if (Array.isArray(state.clues)) for (const c of state.clues) if (c.holder && !state.characters[c.holder]) c.holder = null;
    if (!Array.isArray(state.items)) state.items = [];
    if (state.deathmatch === undefined) state.deathmatch = null;
    if (!Number.isFinite(state.nextItem)) state.nextItem = state.items.length + 1;
    if (state.player && !Number.isFinite(state.player.hp)) { state.player.hp = 100; state.player.maxHp = 100; }
    for (const id of state.roster || []) { const c = state.characters[id]; if (!c) continue; if (!Number.isFinite(c.rage)) c.rage = 0; if (!Number.isFinite(c.strikes)) c.strikes = 0; if (!c.mode) c.mode = 'calm'; if (!Number.isFinite(c.hp)) c.hp = 100; }
    if (state.config) { if (state.config.bloodsport === undefined) state.config.bloodsport = false; }
    const sess = makeSession(state);
    sessions.set(id, sess);
    return sess;
  } catch (e) { console.error('loadSession failed', e.message); return null; }
}
function makeSession(state) {
  const sess = { state, busy: false, currentTurn: 0, client: null };
  sess.client = LLM.createClient({
    apiKey: API_KEY, model: MODEL, sessionHeader: 'elderglen-' + state.sessionId,
    log: entry => {
      entry.turn = sess.currentTurn;
      sess.state.ledgerEntries.push(entry);
      if (sess.state.ledgerEntries.length > 4000) sess.state.ledgerEntries.splice(0, sess.state.ledgerEntries.length - 4000);
      appendLedger(state.sessionId, entry);
    }
  });
  return sess;
}

function ledgerPayload(sess) { return summarize(sess.state.ledgerEntries, sess.state); }
function sessionPayload(sess, extra = {}) {
  return { view: K.publicView(sess.state), board: K.detectiveBoard(sess.state), ledger: ledgerPayload(sess), ...extra };
}

// ---------- tiny router ----------
const routes = new Map();
function route(method, pathname, fn) { routes.set(method + ' ' + pathname, fn); }

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}
function readBody(req, limit = 200000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('Request too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('Invalid JSON body')); } });
    req.on('error', reject);
  });
}

// ---------- API ----------
route('GET', '/api/health', async (req, res) => {
  sendJson(res, 200, { ok: true, hasKey: !!API_KEY, model: MODEL, modelName: DATA.MODEL.name, provider: DATA.MODEL.provider, baseUrl: LLM.DEFAULT_BASE, limits: { minChars: DATA.MIN_CHARS, maxChars: DATA.MAX_CHARS, maxTurns: DATA.MAX_TURNS } });
});

route('POST', '/api/start', async (req, res) => {
  if (!API_KEY) return sendJson(res, 500, { error: 'No OpenCode API key configured on the server. Put OPENCODE_API_KEY in examples/elderglen/.env.local or the environment.' });
  const body = await readBody(req);
  const config = K.clampConfig(body.config || {});
  const sessionId = 'eg-' + crypto.randomBytes(5).toString('hex');
  const state = K.createState({ sessionId, config });
  const sess = makeSession(state);
  sessions.set(sessionId, sess);
  sess.busy = true; sess.currentTurn = 0;
  try {
    const boot = await DM.bootWorld({ client: sess.client, state: sess.state });
    saveState(sess.state);
    sendJson(res, 200, sessionPayload(sess, { bootWarnings: boot.warnings, attempts: boot.attempts }));
  } catch (e) {
    console.error('boot failed', e);
    // still return the session if the kernel fallback boot was applied
    if (sess.state.booted) { saveState(sess.state); sendJson(res, 200, sessionPayload(sess, { bootWarnings: ['boot error: ' + e.message] })); }
    else sendJson(res, 500, { error: 'Could not start the game: ' + e.message });
  } finally { sess.busy = false; }
});

route('POST', '/api/turn', async (req, res) => {
  const body = await readBody(req);
  const sess = loadSession(body.sessionId);
  if (!sess) return sendJson(res, 404, { error: 'Session not found.' });
  if (sess.busy) return sendJson(res, 409, { error: 'The village is still reacting to your last move. Wait a moment.' });
  if (sess.state.phase !== 'playing') return sendJson(res, 400, { error: 'The story is over. Start a new game to play again.' });
  const action = K.str(body.action, 300);
  if (!action) return sendJson(res, 400, { error: 'Type what you want to do first.' });
  const ledger = ledgerPayload(sess);
  if (ledger.budget.blocked) return sendJson(res, 402, { error: 'Session budget reached ($' + ledger.budget.capUSD.toFixed(2) + '). Raise the cap in the Ledger panel to keep playing.', code: 'budget', ledger });
  sess.busy = true; sess.currentTurn = sess.state.turn + 1;
  const t0 = Date.now();
  try {
    const report = await DM.takeTurn({ client: sess.client, state: sess.state, action });
    delete report.rolls ? null : null;
    saveState(sess.state);
    sendJson(res, 200, sessionPayload(sess, { report, elapsedMs: Date.now() - t0 }));
  } catch (e) {
    console.error('turn failed:', e.stack || e.message);
    saveState(sess.state);
    sendJson(res, 502, { error: 'The Dungeon Master could not finish the turn: ' + e.message + ' Your story is unchanged — try again.', ledger: ledgerPayload(sess) });
  } finally { sess.busy = false; }
});

route('POST', '/api/resume', async (req, res) => {
  const body = await readBody(req);
  const sess = loadSession(body.sessionId);
  if (!sess) return sendJson(res, 404, { error: 'Session not found.' });
  sendJson(res, 200, sessionPayload(sess));
});

route('POST', '/api/config', async (req, res) => {
  const body = await readBody(req);
  const sess = loadSession(body.sessionId);
  if (!sess) return sendJson(res, 404, { error: 'Session not found.' });
  const cfg = body.config || {};
  if (cfg.budgetUSD !== undefined) sess.state.config.budgetUSD = K.clamp(K.num(cfg.budgetUSD, sess.state.config.budgetUSD), 0.05, 100);
  if (cfg.castMode !== undefined) sess.state.config.castMode = cfg.castMode === 'lean' ? 'lean' : 'full';
  saveState(sess.state);
  sendJson(res, 200, sessionPayload(sess));
});

// Spoilers: the hidden truth and the DM's private rulings. Only shown when the player asks for them.
route('POST', '/api/spoilers', async (req, res) => {
  const body = await readBody(req);
  const sess = loadSession(body.sessionId);
  if (!sess) return sendJson(res, 404, { error: 'Session not found.' });
  const s = sess.state;
  sendJson(res, 200, {
    truth: s.truth, clues: s.clues, notes: s.privateNotes.slice(-40),
    acts: s.log.slice(-6).map(e => ({ turn: e.turn, action: e.action, debug: e.debug || [], notes: e.notes || [], rejected: e.rejected || [], characterActs: e.characterActs || [] }))
  });
});

route('GET', '/api/sessions', async (req, res) => {
  try {
    const rows = fs.existsSync(SESSIONS_DIR) ? fs.readdirSync(SESSIONS_DIR).filter(d => /^eg-[a-z0-9-]+$/.test(d)).map(id => {
      try { const s = JSON.parse(fs.readFileSync(path.join(SESSIONS_DIR, id, 'state.json'), 'utf8')); return { sessionId: id, turn: s.turn, phase: s.phase, identity: s.player && s.player.identity, dm: s.dm && s.dm.name, updatedAt: fs.statSync(path.join(SESSIONS_DIR, id, 'state.json')).mtimeMs }; } catch { return null; }
    }).filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8) : [];
    sendJson(res, 200, { sessions: rows });
  } catch (e) { sendJson(res, 200, { sessions: [] }); }
});

// ---------- static files (Ink Studio checkout + the game page) ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm' };
const BLOCKED = [/^\/examples\/elderglen\/sessions(\/|$)/, /^\/examples\/elderglen\/server\.js$/, /^\/examples\/elderglen\/lib\/(?!data\.js$)/, /(^|\/)\.env/, /(^|\/)\.git(\/|$)/, /(^|\/)node_modules(\/|$)/, /^\/tests(\/|$)/, /^\/examples\/elderglen\/(start\.sh|README\.md)$/];
function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return sendJson(res, 400, { error: 'Bad path' }); }
  if (rel.includes('\0') || rel.split('/').some(s => s === '..')) return sendJson(res, 403, { error: 'Forbidden' });
  if (rel === '/' || rel === '') { res.writeHead(302, { Location: '/examples/elderglen/' }); return res.end(); }
  if (BLOCKED.some(rx => rx.test(rel))) return sendJson(res, 403, { error: 'Forbidden' });
  if (rel === '/examples/elderglen' || rel === '/examples/elderglen/') rel = '/examples/elderglen/index.html';
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep)) return sendJson(res, 403, { error: 'Forbidden' });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    const ext = path.extname(file).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': ext === '.png' ? 'public, max-age=3600' : 'no-cache' };
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).on('error', () => { res.destroy(); }).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const pathname = url.pathname;
  const fn = routes.get(req.method + ' ' + pathname);
  if (fn) {
    try { await fn(req, res); }
    catch (e) { console.error('API error', pathname, e); if (!res.headersSent) sendJson(res, 500, { error: e.message || 'Server error' }); else res.end(); }
    return;
  }
  if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Unknown API route' });
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Method not allowed' });
  serveStatic(req, res, pathname);
});

fs.mkdirSync(SESSIONS_DIR, { recursive: true });
server.listen(PORT, HOST, () => {
  console.log('Elderglen on Ink Studio');
  console.log('  play:   http://' + HOST + ':' + PORT + '/examples/elderglen/');
  console.log('  model:  ' + MODEL + ' (' + DATA.MODEL.name + ') via OpenCode Go — key ' + (API_KEY ? 'loaded' : 'MISSING'));
});
