// Elderglen v2 — minimal full-screen overlay UI over the Ink Studio diorama.
'use strict';

const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LORE = window.EGLore || {};
const LOC_NAMES = { tavern: 'The Gilded Ram', stables: 'The Stables', herbalist_shack: "The Herbalist's Shack", lord_castle: "Lord's Castle", village_square: 'Village Square', forest: 'The Forest' };
const locName = id => LOC_NAMES[id] || id || '';
const cap = s => String(s || '').replace(/(^|[\s_-])([a-z])/g, (m, p, c) => p + c.toUpperCase());

const S = { sessionId: null, view: null, busy: false, pending: false, lastResponse: null };
const UI = {
  journal: { open: false, selClue: null },
  bag: { open: false, sel: null },
  logOpen: false,
  pointer: { x: 0, y: 0, onScene: false, inside: true, dragging: false, downX: 0, downY: 0, downT: 0 },
  tip: { el: null, id: null, pinned: null, keep: null, hover: null, key: '', w: 0, h: 0, left: null, top: null, side: '', arrow: '', over: false },
  speech: { items: [], queue: [], opts: null, ttl: 0, measureDirty: true, obs: [], obsAt: 0, started: Date.now() },
  notify: { queue: [], active: 0, max: 3 },
  ach: { session: null, unlocked: new Set() },
  notifySfxNext: 0
};

/* ---------- UI sound (see sfx.js; every call is guarded so audio can never break the UI) ---------- */
function sfx(name, opts) { try { const A = window.EGSfx; if (A && typeof A.play === 'function') A.play(name, opts); } catch (e) { /* ignore */ } }
function soundIsOn() { try { return !window.EGSfx || window.EGSfx.isEnabled(); } catch (e) { return true; } }
function updateSoundToggle() {
  const b = $('sound-toggle'); if (!b) return;
  const on = soundIsOn();
  b.textContent = on ? '\u266A SOUND: ON' : '\u266A SOUND: OFF';
  b.classList.toggle('off', !on);
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
}
function toggleSound(silent) {
  const A = window.EGSfx; if (!A) return;
  const wasOn = A.isEnabled();
  if (wasOn) { sfx('toggle_off', { force: true }); A.setEnabled(false); }
  else { A.setEnabled(true); sfx('toggle_on', { force: true }); }
  updateSoundToggle();
  if (!silent) toast(wasOn ? 'Sound off' : 'Sound on');
}

/* ---------- tiny line icons ---------- */
const SVG = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICONS = {
  journal: SVG('<path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12H7.5A2.5 2.5 0 0 1 5 16.5z"/><path d="M5 16.5A2.5 2.5 0 0 1 7.5 14H18"/><path d="M9 8h6M9 10.5h4"/>'),
  bag: SVG('<path d="M7.5 9V7.5a4.5 4.5 0 0 1 9 0V9"/><rect x="4" y="9" width="16" height="11" rx="3"/><path d="M9 13h6"/>'),
  log: SVG('<path d="M5 6h14M5 10h14M5 14h10M5 18h7"/>'),
  seal: SVG('<circle cx="12" cy="10" r="5"/><path d="M9 14l-1.5 6L12 18l4.5 2L15 14"/>'),
  cross: SVG('<circle cx="12" cy="12" r="8"/><path d="M9 9l6 6M15 9l-6 6"/>'),
  check: SVG('<circle cx="12" cy="12" r="8"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>'),
  chalice: SVG('<path d="M7 4h10v4a5 5 0 0 1-10 0z"/><path d="M12 13v5M8 21h8M9 18h6"/>'),
  crown: SVG('<path d="M4 17l1.5-9 4.5 4 2-6 2 6 4.5-4L20 17z"/>'),
  skull: SVG('<path d="M12 4a7 7 0 0 0-7 7c0 2.3 1.1 4 2.5 5v2.5h9V16C17.9 15 19 13.3 19 11a7 7 0 0 0-7-7z"/><circle cx="9.5" cy="11" r="1.2" fill="currentColor" stroke="none"/><circle cx="14.5" cy="11" r="1.2" fill="currentColor" stroke="none"/><path d="M10 19v2M14 19v2"/>'),
  scroll: SVG('<path d="M7 4h10v16H7z"/><path d="M9.5 8h5M9.5 11h5M9.5 14h3"/>'),
  note: SVG('<path d="M6 4h9l3 3v13H6z"/><path d="M15 4v3h3"/><path d="M9 11h6M9 14h6"/>'),
  flame: SVG('<path d="M12 3c1 3 4 4.5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 .3 1.4 1 2 2 2 .3-2.2-.5-4.5 0-7z"/>'),
  heart: SVG('<path d="M12 20s-7-4.4-7-9.5A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.5C19 15.6 12 20 12 20z"/>'),
  eye: SVG('<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.2"/>'),
  hourglass: SVG('<path d="M7 4h10M7 20h10M8 4c0 5 4 5 4 8s-4 3-4 8M16 4c0 5-4 5-4 8s4 3 4 8"/>'),
  book: SVG('<path d="M4 5.5h6a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2H4zM20 5.5h-6a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2h6z"/>'),
  bottle: SVG('<path d="M10 3h4M10 6h4v3l2 3v8H8v-8l2-3z"/>'),
  key: SVG('<circle cx="8" cy="12" r="3.5"/><path d="M11.5 12H20M17 12v3M20 12v4"/>'),
  blade: SVG('<path d="M14.5 4.5L19 9l-9 9-4.5-4.5z"/><path d="M5.5 13.5l5 5M4 20l3.5-3.5"/>')
};
const ico = name => `<span class="ico">${ICONS[name] || ''}</span>`;
const inlineIco = name => ICONS[name] || '';
function injectIcons() {
  for (const el of document.querySelectorAll('[data-ico]')) el.innerHTML = ICONS[el.dataset.ico] || '';
  for (const el of document.querySelectorAll('[data-px]')) el.innerHTML = pixelSvg(el.dataset.px);
}

/* ---------- retro pixel-art sprites (crisp pixel grids, late-80s palette) ---------- */
const PIX_COLORS = {
  K: '#060509', I: '#2a2933', H: '#58576a', D: '#111017', G: '#c99746', h: '#f0cf86', d: '#7a5726',
  R: '#7a1f28', r: '#c23b45', B: '#e8d9b5', b: '#b39c72', W: '#f8f0db', N: '#6e4a2c', n: '#3d2817',
  S: '#a9b2c0', s: '#5a6274', F: '#e08a3a', f: '#ffc45e', O: '#ffb45a', V: '#6f8f5a', v: '#3f5636', k: '#33251a'
};
const PX_GRIDS = {
  journal: [
    '..KKKKKKKK..', '.KBBBBBBBBK.', '.KnRRRRRRRK.', '.KnRGGGRRRK.', '.KnRGRRGRRK.', '.KnRGGGRRRK.',
    '.KnRRRRRRRK.', '.KnRRRRRRGK.', '.KBBBBBBBBK.', '.KRRRRRRRRK.', '..KKKKKKKK..', '............'
  ],
  pack: [
    '...KKKKKK...', '..KNNNNNNK..', '..KNnnnnNK..', '.KKNNKKNNKK.', 'KNNNNNNNNNNK', 'KNNNNGGNNNNK',
    'KNnNNNGNNnNK', 'KNnNNNNNNnNK', 'KNnNNNNNNnNK', 'KNnNNNNNNnNK', 'KNNNNNNNNNNK', '.KKKKKKKKKK.'
  ],
  scroll: [
    '..KKKKKKKK..', '.KBBBBBBBBK.', '.KBbbbbbbBK.', '..KBBBBBBK..', '..KBnnnnBK..', '..KBBBBBBK..',
    '..KBnnnnBK..', '..KBBBBBBK..', '..KBnnnnBK..', '..KBBBBBBK..', '.KBBBBBBBBK.', '..KKKKKKKK..'
  ],
  seal: [
    '...KKKKKK...', '..KRRRRRRK..', '.KRRrRRRRRK.', 'KRRRRGGRRRRK', 'KRRRGGGGRRRK', 'KRRGGhhGGRRK',
    'KRRGGhhGGRRK', 'KRRRGGGGRRRK', 'KRRRRGGRRRRK', '.KRRRRRRRRK.', '..KRRRRRRK..', '...KKKKKK...'
  ],
  coin: [
    '...KKKKKK...', '..KGGGGGGK..', '.KGGhhhhGGK.', 'KGGhGGGGhGGK', 'KGhGGddGGhGK', 'KGhGdGGdGhGK',
    'KGhGdGGdGhGK', 'KGhGGddGGhGK', 'KGGhGGGGhGGK', '.KGGhhhhGGK.', '..KGGGGGGK..', '...KKKKKK...'
  ],
  key: [
    '............', '..KKKKKK....', '.KGGGGGGK...', 'KGGK..KGGK..', 'KGK....KGK..', 'KGGK..KGGK..',
    '.KGGGGGGK...', '..KGGKKGGK..', '.....KGGK...', '.....KGGK...', '.....KGK....', '.....KK.....'
  ],
  blade: [
    '.....KK.....', '....KWSK....', '....KWSK....', '....KWSK....', '....KWSK....', '....KWSK....',
    '....KWSK....', '..KKGHGGKK..', '....KGNK....', '....KGNK....', '...KGGGGK...', '...KKKKKK...'
  ],
  bottle: [
    '....KKKK....', '....KBBK....', '....KBBK....', '...KBBBBK...', '..KBBBBBBK..', '.KBVVVVVVBK.',
    '.KBVvVVvVBK.', 'KBVVvVVvVVBK', 'KBVVVVVVVVBK', 'KBVVVVVVVVBK', '.KBVVVVVVBK.', '..KKKKKKKK..'
  ],
  heart: [
    '..KKK..KKK..', '.KRRRKKRRRK.', 'KRRrRRRRRRRK', 'KRRrRRRRRRRK', 'KRRRRRRRRRRK', 'KRRRRRRRRRRK',
    '.KRRRRRRRRK.', '..KRRRRRRK..', '...KRRRRK...', '....KRRK....', '.....KK.....', '............'
  ],
  bag: [
    '...KKKKKK...', '..KNNNNNNK..', '..KNnnnnNK..', '.KKNNKKNNKK.', 'KNNNNNNNNNNK', 'KNNNNGGNNNNK',
    'KNnNNNGNNnNK', 'KNnNNNNNNnNK', 'KNnNNNNNNnNK', 'KNnNNNNNNnNK', 'KNNNNNNNNNNK', '.KKKKKKKKKK.'
  ],
  crown: [
    '.K...KK...K.', 'KGK.KGGK.KGK', 'KGKGKGGKGKGK', 'KGGGGGGGGGGK', 'KGGGRGGGRGGK', 'KGGGGGGGGGGK',
    'KddddddddddK', '.KKKKKKKKKK.', '............', '............', '............', '............'
  ],
  skull: [
    '..KKKKKKKK..', '.KWWWWWWWWK.', 'KWWWWWWWWWWK', 'KWWKKWWKKWWK', 'KWWKRWWKRWWK', 'KWWKKWWKKWWK',
    'KWWWWKKWWWWK', 'KWWWKKKKWWWK', 'KWWWWWWWWWWK', '.KWWWWWWWWK.', '..KWKWKWKK..', '...KKKKKK...'
  ],
  eye: [
    '...KKKKKK...', '.KKBBBBBBKK.', '.KBWWWWWWBK.', 'KBWWKRRKWWBK', 'KBWWKRRKWWBK', '.KBWWWWWWBK.',
    '.KKBBBBBBKK.', '...KKKKKK...'
  ],
  flame: [
    '.....K......', '....KFK.....', '...KFFK..K..', '..KFFFK.KFK.', '..KFOFFKFFK.', '.KFOOFFOOFK.',
    '.KFFOOOFFFK.', 'KFFOOOOOFFFK', 'KFOOOWOOOFFK', 'KFFOOOWOOFFK', '.KFFOOOOFFK.', '..KKKKKKKK..'
  ],
  hourglass: [
    '.KKKKKKKKKK.', '.KGGGGGGGGK.', '.KddddddddK.', '..KBBBBBBK..', '...KBBBBK...', '....KBBK....',
    '....KBBK....', '...KBBBBK...', '..KBBBBBBK..', '.KddddddddK.', '.KGGGGGGGGK.', '.KKKKKKKKKK.'
  ],
  quill: [
    '.........KK.', '........KWWK', '.......KWWBK', '......KWWBK.', '.....KWWBK..', '....KWWBK...',
    '...KWWBK....', '..KWWBK.....', '.KWWBK......', '.KGGK.......', 'KGGK........', 'KKK.........'
  ],
  banner: [
    '.KKKKKKKKKK.', '.KRRRRRRRRK.', '.KRRRGGGRRK.', '.KRRGGRGGRK.', '.KRRRGGGRRK.', '.KRRRRRRRRK.',
    '.KRRRGGGRRK.', '.KRRRGRRRRK.', '.KRRRRRRRRK.', '..KRRRRRRK..', '...KRRRRK...', '....KKKK....'
  ],
  chalice: [
    '.KKKKKKKKKK.', '.KGhGGGGGdK.', '.KGhGGGGGdK.', '.KGGGGRGGdK.', '..KGGGGGGK..', '..KGGGRGGK..',
    '...KGGGGK...', '....KGGK....', '....KGGK....', '...KGGGGK...', '..KhhGGddK..', '..KKKKKKKK..'
  ],
  cross: [
    '............', '.KKKKKKKKKK.', '.KddddddddK.', '.KddddddddK.', '.KdRRddRRdK.', '.KddRRRRddK.',
    '.KddRRRRddK.', '.KdRRddRRdK.', '.KddddddddK.', '.KddddddddK.', '.KKKKKKKKKK.', '............'
  ]
};
const _pxCache = {};
function pixelSvg(name) {
  const cat = window.EGItemIcons;
  if (!PX_GRIDS[name] && cat && cat.byId && cat.byId[name]) {
    const ik = 'item:' + name;
    if (!_pxCache[ik]) _pxCache[ik] = cat.pixelSvg(name);
    return _pxCache[ik];
  }
  const key = PX_GRIDS[name] ? name : 'bag';
  if (_pxCache[key]) return _pxCache[key];
  const grid = PX_GRIDS[key], w = grid[0].length, h = grid.length, paths = {};
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    if (row.length !== w) console.warn('pixel sprite row mismatch', key, y);
    for (let x = 0; x < row.length; x++) {
      const col = PIX_COLORS[row[x]]; if (!col) continue;
      (paths[col] = paths[col] || []).push('M' + x + ' ' + y + 'h1v1h-1z');
    }
  }
  const body = Object.entries(paths).map(([fill, ds]) => `<path fill="${fill}" d="${ds.join('')}"/>`).join('');
  const svg = `<svg class="px-art" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
  _pxCache[key] = svg;
  return svg;
}

/* ---------- api ---------- */
async function api(path, body) {
  const res = await fetch(path, { method: body === undefined ? 'GET' : 'POST', headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: 'Bad response' }));
  if (!res.ok) { const e = new Error(data.error || ('HTTP ' + res.status)); e.data = data; throw e; }
  return data;
}

/* ---------- tavern stage bridge ---------- */
function stageApi() { return window.EGTavernStage || null; }
function stageActive() { try { const T = stageApi(); return !!(T && T.isTavernActive && T.isTavernActive()); } catch (e) { return false; } }
function syncTavernStage(view) { try { const T = stageApi(); if (T && T.syncGame) T.syncGame(view); } catch (e) { console.warn('tavern stage sync failed', e); } }
function visualApply(v, cues = []) {
  const wrap = $('stage-wrap'); if (!wrap) return;
  if (stageActive() && stageApi().applyVisual) {
    wrap.style.filter = ''; wrap.classList.remove('grade-blood', 'grade-cold', 'grade-ash', 'grade-warm', 'shake');
    stageApi().applyVisual(v, cues); return;
  }
  const w = v.weather || {}, a = v.atmosphere || {}, l = v.lighting || {};
  const fxW = $('fx-weather'); if (fxW) { fxW.className = w.type || ''; fxW.style.opacity = w.type && w.type !== 'clear' ? Math.max(0.25, w.intensity || 0.6) : 0; }
  const fog = $('fx-fog'), smoke = $('fx-smoke'); if (fog) fog.style.opacity = Math.min(0.95, (a.fog || 0) * 1.1); if (smoke) smoke.style.opacity = Math.min(0.95, (a.smoke || 0) * 1.1);
  wrap.style.filter = `brightness(${Math.max(0.35, l.ambient == null ? 1 : l.ambient)})`;
  wrap.classList.remove('grade-blood', 'grade-cold', 'grade-ash', 'grade-warm');
  if (v.colorGrade && v.colorGrade !== 'neutral') wrap.classList.add('grade-' + v.colorGrade);
  const t = (cues || []).find(c => c && (c.type === 'SHAKE' || c.type === 'STRIKE'));
  if (t) { wrap.classList.remove('shake'); void wrap.offsetWidth; wrap.classList.add('shake'); }
}

/* ---------- small helpers ---------- */
function toast(text, isError) {
  const layer = $('toasts'); if (!layer) return;
  sfx(isError ? 'error' : 'notify');
  const el = document.createElement('div'); el.className = 'toast' + (isError ? ' error' : ''); el.textContent = text;
  layer.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .35s'; setTimeout(() => el.remove(), 380); }, 3600);
}
function charById(id) { return (S.view && (S.view.characters || []).find(c => c.id === id)) || null; }
function portraitOf(id) {
  const c = charById(id), l = LORE[id] || {};
  const p = (c && c.portrait) || l.portrait || '';
  return p || 'assets/portraits/player.png';
}
function fallbackInitial(el, name) { el.onerror = () => { el.removeAttribute('src'); el.style.display = 'none'; }; }
function barWidth(v, min, max) { return Math.max(0, Math.min(100, ((Number(v) || 0) - min) / (max - min) * 100)).toFixed(1) + '%'; }

/* ---------- HUD / view rendering ---------- */
function renderHud(view) {
  const v = view || S.view; if (!v) return;
  const narrow = !!(window.matchMedia && window.matchMedia('(max-width: 820px)').matches);
  const bits = [`Turn ${v.turn}${narrow ? '/' : ' / '}${v.maxTurns}`, `${narrow ? 'Ch.' : 'Chapter'} ${v.chapter}`];
  if (v.atmosphereText) bits.push(v.atmosphereText);
  $('turn-line').textContent = bits.join('  ·  ');
  $('scene-loc').textContent = locName(v.player && v.player.location);
  $('scene-atmo').textContent = v.atmosphereText || '';
  if (UI.journal.open) renderJournal();
  if (UI.bag.open) renderBag();
}

/* ---------- log drawer ---------- */
function setLogOpen(open, silent) {
  const next = !!open, changed = UI.logOpen !== next;
  UI.logOpen = next; const p = $('log-panel'); if (!p) return; p.classList.toggle('hidden', !next); if (next) $('feed').scrollTop = $('feed').scrollHeight;
  const sl = $('speech-layer'); if (sl) sl.style.visibility = next ? 'hidden' : '';
  if (changed && !silent && S.view) sfx(next ? 'log_open' : 'log_close');
}
function addLog(html) {
  const feed = $('feed'); if (!feed) return;
  const wrap = document.createElement('div'); wrap.innerHTML = html;
  const el = wrap.firstElementChild || wrap; feed.appendChild(el);
  feed.scrollTop = feed.scrollHeight;
}
function rollChips(res) {
  return (res.playerResults || []).map(x => {
    const r = x.result || {};
    if (!r || (r.roll == null && r.d100 == null)) return '';
    const succ = r.success !== undefined ? r.success : r.ok;
    return `<span class="roll">${esc(String(x.tool || 'check').replace(/_/g, ' ').toLowerCase())} · d100 ${esc(String(r.roll != null ? r.roll : r.d100))} · ${succ === false ? 'fail' : 'pass'}</span>`;
  }).join('');
}
function setNarration(text) {
  const bar = $('narration-bar'), el = $('narration-text'); if (!bar || !el) return;
  const t = String(text || '').trim();
  if (!t) { bar.classList.add('hidden'); el.textContent = ''; return; }
  el.textContent = t; bar.classList.remove('hidden'); el.scrollTop = 0;
}
function eventClass(type) {
  const t = String(type || '');
  if (/CLUE|MURDER|GOAL|PLAN_COMPLETE|TAVERN_OWNED|VILLAGE/.test(t)) return 'clue';
  if (/ATTACK|DUEL|KILL|ARREST|CRIME|DEATH/.test(t)) return 'bad';
  if (/SAY|WAIT|BOOT/.test(t)) return '';
  return '';
}
function logEntryHtml(res, replay) {
  const v = res.view || S.view || {};
  const loc = (res.intent && res.intent.intents && res.intent.intents.find(i => i.tool === 'MOVE')) || null;
  const turn = res.turn != null ? res.turn : v.turn;
  const meta = [`Turn ${turn}`, loc ? locName(v.player && v.player.location) : locName(v.player && v.player.location), res.durationMs ? (Math.round(res.durationMs / 100) / 10) + 's' : ''].filter(Boolean);
  const parts = [`<div class="log-meta">${esc(meta.join('  ·  '))}</div>`];
  const pr = rollChips(res);
  const intentText = res.intent && Array.isArray(res.intent.intents) && res.intent.intents.length
    ? res.intent.intents.map(i => `${String(i.tool || '').toLowerCase()}${i.args && Object.keys(i.args).length ? ' ' + JSON.stringify(i.args) : ''}`).join('  ·  ')
    : (res.action || '');
  if (intentText) parts.push(`<div class="log-player">You: ${esc(intentText)}${pr ? ' ' + pr : ''}</div>`);
  else if (pr) parts.push(`<div class="log-player">${pr}</div>`);
  if (res.narration) parts.push(`<p class="log-prose">${esc(res.narration)}</p>`);
  const dlg = (res.dialogue || []).filter(d => d && d.text);
  if (dlg.length) parts.push(`<div class="log-dialogue">${dlg.map(d => `<div><b>${esc(d.name || d.id)}</b> — ${esc(d.text)}</div>`).join('')}</div>`);
  const evs = (res.events || []).filter(e => e && e.type !== 'SAY' && e.type !== 'WAIT').slice(-10);
  if (evs.length) parts.push(`<div class="log-events">${evs.map(e => `<div class="${eventClass(e.type)}">${esc(e.text || e.type)}</div>`).join('')}</div>`);
  return `<section class="log-entry${replay ? ' replay' : ''}">${parts.join('')}</section>`;
}

/* ---------- rendering a turn / session ---------- */
function applySession(payload) {
  S.sessionId = payload.sessionId || (payload.view && payload.view.sessionId) || S.sessionId;
  S.view = payload.view; S.pending = !!(payload.view && payload.view.pending);
  if (payload.lastResponse) S.lastResponse = payload.lastResponse;
}
function showGameScreen() {
  $('start-screen').classList.add('hidden');
  $('game-screen').classList.remove('hidden');
}
function renderOpening() {
  const v = S.view; if (!v) return;
  addLog(`<section class="log-entry"><div class="log-meta">${esc(v.dm && v.dm.name || 'The Whisper')} · opening</div><p class="log-prose">${esc(v.opening || 'The village is quiet. Too quiet.')}</p></section>`);
  setNarration(v.opening || '');
}
function setQuickActions(list) {
  const box = $('quick-actions'); if (!box) return;
  const items = (list || ['Look around', 'Search the area', 'Go to the village square', 'Go to the Gilded Ram and ask Bram about the dead man']).slice();
  // Story-aware suggestions from the kernel's public story state (never spoils the culprit; just surfaces access/omen hints)
  const st = S.view && S.view.story;
  if (!list && st) {
    const loc = (S.view.player && S.view.player.location) || 'tavern';
    const gates = st.gates || {};
    const inList = t => items.some(x => x.toLowerCase() === t.toLowerCase());
    const add = t => { const s = String(t).slice(0, 80); if (s && !items.some(x => x.toLowerCase() === s.toLowerCase())) items.push(s); };
    if (st.omen && st.omen.active && !st.omen.found && st.omen.loreOk) add('Read the omen');
    else if (st.omen && st.omen.active && !st.omen.found && loc === 'herbalist_shack') add("Earn Elyra's trust");
    if (loc === 'herbalist_shack' && gates.hut_in && !gates.hut_in.open) add('Gather night-blooming herbs and try to get into the hut past the ward');
    if (loc === 'lord_castle' && gates.castle_in && !gates.castle_in.open) add('Try to get into the keep great hall past the guards');
    if (loc === 'forest' && gates.forest && !gates.forest.open) add('Try to take the night road past the gate into the woods');
    if ((st.witnessSaid || []).length < 1) add('Ask around about the murder');
    if (items.length > 7) items.length = 7;
  }
  box.innerHTML = items.map(t => `<button class="chip" type="button">${esc(t)}</button>`).join('');
  for (const el of box.querySelectorAll('.chip')) el.addEventListener('click', () => { sfx('click'); $('action-input').value = el.textContent; $('action-input').focus(); });
}
function renderTurn(res, opts = {}) {
  if (!res) return;
  S.view = res.view || S.view;
  S.pending = !!(res.pending || (S.view && S.view.pending));
  if (!opts.replay) S.lastResponse = res;
  addLog(logEntryHtml(res, !!opts.replay));
  if (res.narration) setNarration(res.narration);
  else if ((res.dialogue || []).length) setNarration(res.dialogue.map(d => `${d.name || d.id}: ${d.text}`).join(' '));
  syncTavernStage(S.view);
  visualApply((S.view && S.view.visual) || {}, res.visualCues || []);
  if (!opts.replay && window.EGLivingAdapter && typeof window.EGLivingAdapter.reactTurn === 'function') { try { window.EGLivingAdapter.reactTurn(res); } catch (e) { /* body reactions are best-effort */ } }
  renderHud(S.view);
  if (!opts.replay) {
    // character dialogue pops as anchored speech bubbles; engine events become quiet notifications
    const liveSays = (res.liveEvents || []).filter(e => e && e.type === 'LIVE_SAY' && e.payload && e.payload.text).map(e => { const c = ((S.view && S.view.characters) || []).find(x => x.id === e.actor); return { id: e.actor, name: (c && c.name) || e.actor, text: e.payload.text }; });
    speechShowFromDialogue((res.dialogue || []).concat(liveSays));
    announceTurn(res, opts.prevView, S.view);
    checkAchievements(S.view);
  } else if (S.view && S.view.pending) {
    showPending(S.view.pending);
  }
  if (res.chapter) { showChapter(res.chapter); notify({ tone: 'chapter', icon: 'journal', kicker: 'Interlude', title: 'Chapter ' + res.chapter.number + ' · ' + (res.chapter.title || ''), text: res.chapter.teaser || '', duration: 4500 }); }
  if (res.pending) showPending({ stage: res.stage || (S.view && S.view.pending && S.view.pending.stage), failedCharacters: res.failedCharacters || (S.view && S.view.pending && S.view.pending.failedCharacters) || [], error: res.error || (S.view && S.view.pending && S.view.pending.error) });
  else {
    $('pending-box').classList.add('hidden'); $('retry-btn').disabled = false; S.pending = !!(S.view && S.view.pending && S.view.pending.turn >= 0 && S.view.phase === 'playing' && S.view.pending.stage);
    if (S.view && S.view.pending) { S.pending = true; showPending(S.view.pending); }
    if (S.view && S.view.phase !== 'playing') { $('act-btn').disabled = true; $('action-input').disabled = true; }
    else if (!S.busy) { $('act-btn').disabled = false; $('action-input').disabled = false; }
  }
  const ending = res.ending || (S.view && S.view.phase === 'over' && S.view.ending) || null;
  if (ending) setTimeout(() => showEnding(ending), opts.replay ? 0 : 350);
}
function showPending(p) {
  if (!p) return;
  S.pending = true;
  $('pending-box').classList.remove('hidden');
  const failed = p.failedCharacters || [];
  const who = Array.isArray(failed) ? failed.join(', ') : Object.keys(failed).join(', ');
  $('pending-text').textContent = (p.stage === 'characters' ? 'Some characters did not answer' + (who ? ': ' + who : '') + '. Received replies are kept; retry only the missing ones.' : 'The Director did not answer. Character actions are kept; retry the narration.') + (p.error ? ' (' + String(p.error).slice(0, 140) + ')' : '');
  $('retry-btn').disabled = false; $('retry-btn').textContent = 'Try again';
  $('act-btn').disabled = true; $('action-input').disabled = true;
}
function showChapter(ch) {
  $('chapter-kicker').textContent = `Chapter ${ch.number}`;
  $('chapter-title').textContent = ch.title || '';
  $('chapter-summary').textContent = ch.summary || '';
  $('chapter-highlights').innerHTML = ch.highlights && ch.highlights.length ? `<ul>${ch.highlights.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : '';
  $('chapter-teaser').textContent = ch.teaser || '';
  $('chapter-card').classList.remove('hidden');
  sfx('chapter');
}

/* ---------- full-screen victory / defeat endings ---------- */
function endingKind(v, e) {
  const verdict = String(e && e.verdict || 'other');
  const reason = String((e && e.reason && e.reason.reason) || (v && v.endingReason && v.endingReason.reason) || '');
  const death = ['slain', 'retaliated', 'fallen', 'exiled'].includes(verdict) || ['insta_kill', 'deathmatch', 'game_over'].includes(reason);
  if (death) return 'defeat';
  if ((v && v.progress && v.progress.murderSolved) || verdict === 'solved') return 'victory';
  return 'neutral';
}
function showEnding(e) {
  const ov = $('ending-card'); const v = S.view || {}; if (!ov || !e) return;
  clearNotifications(); speechClear(); hideTip(); setLogOpen(false, true);
  const kind = endingKind(v, e);
  sfx(kind === 'victory' ? 'victory' : kind === 'defeat' ? 'defeat' : 'chapter');
  ov.classList.remove('victory', 'defeat', 'neutral'); ov.classList.add(kind);
  const verdict = String(e.verdict || 'other');
  const big = kind === 'victory' ? 'Victory' : kind === 'defeat' ? (verdict === 'exiled' ? 'Exiled' : verdict === 'fallen' ? 'Fallen' : 'You Died') : 'The Tale Ends';
  const kicker = kind === 'victory' ? 'The case is closed' : kind === 'defeat' ? (verdict === 'retaliated' ? 'You were warned' : verdict === 'exiled' ? 'Cast out of Elderglen' : 'The tale ends in blood') : 'The chronicle closes';
  const verdictLabel = { solved: 'Murder solved', unsolved: 'The case went cold', fallen: 'Fallen', exiled: 'Exiled', retaliated: 'Struck down', slain: 'Slain', other: 'The tale closes' }[verdict] || 'The tale closes';
  const reasonText = (e.reason && e.reason.text) || (v.endingReason && v.endingReason.text) || '';
  const turn = e.turn != null ? e.turn : (v.turn != null ? v.turn : '');
  const paragraphs = String(e.epilogue || '').split(/\n{2,}/).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('');
  const truth = e.truth || {};
  const victim = (truth.victim && (truth.victim.alias || truth.victim.name)) || (v.truth && v.truth.mask && v.truth.mask.alias) || 'the victim';
  let frameName = '';
  if (truth.frame) { const fc = charById(truth.frame); frameName = (fc && fc.name) || (LORE[truth.frame] && LORE[truth.frame].name) || truth.frame; }
  const fates = (e.fates || []).map(f => {
    const c = charById(f.id) || LORE[f.id] || { name: f.id };
    const p = portraitOf(f.id);
    return `<div class="fate-row"><img src="${esc(p)}" alt="" onerror="this.style.visibility='hidden'"><div><b>${esc(c.name || f.id)}</b><span>${esc(f.fate)}</span></div></div>`;
  }).join('');
  const pr = e.progress || v.progress || {};
  const clues = (v.cluesFound || []).length;
  const goals = (v.playerGoals || []).map(g => `<span>${esc(g.text)}: <b>${g.done ? 'done' : 'unfinished'}</b></span>`).join('');
  const stats = [`Clues found: <b>${clues}/9</b>`, `Turns: <b>${esc(String(turn))}</b>`, `Gilded Ram: <b>${['not owned', 'a stake', 'owned'][pr.tavernStep != null ? pr.tavernStep : (v.tavernStep || 0)] || '—'}</b>`, `Village: <b>${['unstable', 'contested', 'controlled'][pr.villageStep != null ? pr.villageStep : (v.villageStep || 0)] || '—'}</b>`].join('');
  $('ending-body').innerHTML = `<div class="ending-head">
      <div class="ending-kicker">${esc(kicker)}</div>
      <h1 class="ending-verdict">${esc(big)}</h1>
      <div class="ending-rule"></div>
      <h2 class="ending-title">${esc(e.title || 'The End of the Tale')}</h2>
      <div class="ending-meta">${esc(verdictLabel)}${turn !== '' ? ' · Turn ' + esc(String(turn)) : ''}${reasonText ? ' · ' + esc(String(reasonText).slice(0, 90)) : ''}</div>
    </div>
    <div class="ending-epilogue">${paragraphs || esc(e.epilogue || '')}</div>
    <section class="ending-section">
      <h3>The Truth</h3>
      <div class="truth-grid">
        <div><span>Killer</span><b>${esc(truth.killerName || 'Unknown')}</b></div>
        <div><span>Victim</span><b>${esc(victim)}</b></div>
        <div><span>Motive</span><b>${esc(truth.motive || '—')}</b></div>
        <div><span>Method</span><b>${esc(truth.method || '—')}</b></div>
        ${frameName ? `<div class="truth-wide"><span>Frame</span><b>They meant to pin it on ${esc(frameName)}.</b></div>` : ''}
      </div>
    </section>
    ${fates ? `<section class="ending-section"><h3>Fates</h3><div class="fates-grid">${fates}</div></section>` : ''}
    <section class="ending-section">
      <h3>The Ledger of the Tale</h3>
      <div class="ending-stats">${stats}${goals}</div>
    </section>`;
  ov.classList.remove('hidden'); ov.scrollTop = 0;
  $('act-btn').disabled = true; $('action-input').disabled = true;
}

/* ---------- modal / dossier ---------- */
function openModal(kicker, title, html) {
  $('modal-kicker').textContent = kicker || '';
  $('modal-title').textContent = title || '';
  $('modal-body').innerHTML = html || '';
  const was = !$('modal').classList.contains('hidden');
  $('modal').classList.remove('hidden'); $('modal-body').scrollTop = 0;
  if (!was) sfx('paper');
}
function closeModal(silent) { const was = !$('modal').classList.contains('hidden'); $('modal').classList.add('hidden'); if (was && !silent) sfx('back'); }
function affectBars(c, limit) {
  const a = (c && c.affect) || {};
  const rows = [['Trust', a.trust, -1, 1, 'pos'], ['Wary', a.suspicion, 0, 1, 'warm'], ['Anger', a.anger, 0, 1, 'neg'], ['Fear', a.fear, 0, 1, 'warm'], ['Desire', a.desire, 0, 1, 'pos']];
  return rows.slice(0, limit || rows.length).map(([k, val, min, max, cls]) => {
    const v = Number(val) || 0, w = barWidth(v, min, max);
    return `<div class="tip-bar-row"><span class="k">${k}</span><span class="track"><i class="${cls}" style="width:${w}"></i></span><span class="v">${v >= 0 && min < 0 ? '+' : ''}${v.toFixed(2)}</span></div>`;
  }).join('');
}
function charFacts(c, l) {
  const facts = [];
  if (c.location) facts.push(['Where', locName(c.location)]);
  if (c.status && c.status !== 'alive') facts.push(['Standing', c.status]);
  else if (c.mode && c.mode !== 'calm') facts.push(['Mood', c.mode + (c.strikes ? ' · ' + c.strikes + ' strikes' : '')]);
  if (c.strikes && c.mode === 'calm') facts.push(['Strikes', String(c.strikes)]);
  const role = c.archetype || c.station || l.line || '';
  if (c.role !== 'core' && l.faction && l.faction !== 'neutral') facts.push(['Faction', cap(l.faction)]);
  if (c.level) facts.push(['Level', String(c.level)]);
  return facts;
}
function charDossierHtml(c, l) {
  const facts = charFacts(c, l).map(([k, v]) => `<div class="dossier-line"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
  const goal = c.personalGoal ? `<div class="dossier-block"><h4>Personal goal</h4><p class="muted" style="font-size:12.5px;line-height:1.5;margin-bottom:6px">${esc(c.personalGoal.text)}</p><div class="j-bar"><i style="width:${Math.max(0, Math.min(100, Number(c.personalGoal.progress) || 0))}%"></i></div><div class="j-block-note">${esc(String(c.personalGoal.progress || 0))}/100${c.personalGoal.achieved ? ' · achieved' : ''}</div></div>` : '';
  const plan = c.plan && (c.plan.active || c.plan.title) ? `<div class="dossier-block"><h4>Current plan</h4><p class="muted" style="font-size:12.5px;line-height:1.5">${esc(c.plan.title ? c.plan.title + ' — ' : '')}${esc(c.plan.active || (c.plan.complete ? 'complete' : ''))}${c.plan.total ? ' (' + esc(String(c.plan.done || 0)) + '/' + esc(String(c.plan.total)) + ')' : ''}${c.plan.blocked ? ' · blocked' : ''}${c.plan.adapted ? ' · adapted' : ''}</p></div>` : '';
  const belief = c.beliefs && c.beliefs.playerLastKnown ? `<div class="dossier-block"><h4>What they believe</h4><div class="dossier-line"><span>Last saw you</span><b>${esc(locName(c.beliefs.playerLastKnown.location) || 'unknown')}${c.beliefs.playerLastKnown.turn ? ' · turn ' + esc(String(c.beliefs.playerLastKnown.turn)) : ''}</b></div></div>` : '';
  const order = c.orders ? `<div class="dossier-block"><h4>Orders</h4><div class="dossier-line"><span>${esc(c.orders.duty || 'duty')}</span><b>${esc(c.orders.target || c.orders.targetLocation || '—')}</b></div></div>` : '';
  return `<div class="dossier-head"><img src="${esc(portraitOf(c.id))}" alt="" onerror="this.style.visibility='hidden'"><div><h3>${esc(c.name || (l.name || c.id))}</h3><div class="dossier-role">${esc(c.archetype || c.station || l.line || '')}${c.role !== 'core' && l.faction && l.faction !== 'neutral' ? ' · ' + esc(cap(l.faction)) : ''}${c.level ? ' · level ' + esc(String(c.level)) : ''}</div></div></div>
    ${l.text ? `<p class="dossier-bio">${esc(l.text)}</p>` : ''}
    <div class="dossier-grid">
      <div class="dossier-block"><h4>Standing</h4>${facts || '<span class="muted">Nothing known.</span>'}</div>
      <div class="dossier-block"><h4>How they see you</h4><div class="tip-bars">${affectBars(c)}</div></div>
      <div>${goal}${plan}</div>
      <div>${order}${belief}</div>
    </div>`;
}

/* ---------- journal ---------- */
function openJournal(selClue) {
  if (!S.view) return;
  const wasOpen = UI.journal.open;
  hideTip(); closeBag(true); closeModal(true); setLogOpen(false, true);
  UI.journal.open = true; if (selClue) UI.journal.selClue = selClue;
  $('journal-overlay').classList.remove('hidden'); renderJournal();
  sfx(wasOpen ? 'page' : 'journal_open');
}
function closeJournal(silent) { const was = UI.journal.open; $('journal-overlay').classList.add('hidden'); UI.journal.open = false; if (was && !silent) sfx('journal_close'); }
function blockPips(filled, total, cls) {
  let h = '';
  for (let i = 0; i < total; i++) h += `<i class="bp${i < filled ? ' on' + (cls ? ' ' + cls : '') : ''}"></i>`;
  return `<span class="bpips">${h}</span>`;
}
function journalCase(title, stateLabel, cls, steps, total, note) {
  const filled = Math.round(Math.max(0, Math.min(1, steps / total)) * 8);
  return `<div class="cp-block ${cls}"><div class="cp-head"><span class="cp-title">${esc(title)}</span><span class="cp-stamp ${cls}">${esc(stateLabel)}</span></div>${blockPips(filled, 8, cls)}<p class="cp-note">${note}</p></div>`;
}
function renderJournal() {
  const ov = $('journal-overlay'); if (!ov || ov.classList.contains('hidden')) return;
  const v = S.view; if (!v) return;
  const allFound = v.cluesFound || [];
  // base case clues are the nine c1..c9 slots; epic clues (e/m/f) are shown separately so the casebook stays 9/9
  const found = allFound.filter(c => /^c\d$/.test(c.id));
  const epicFound = allFound.filter(c => !/^c\d$/.test(c.id));
  const selectedId = UI.journal.selClue && allFound.some(c => c.id === UI.journal.selClue) ? UI.journal.selClue : (allFound[0] ? allFound[0].id : null);
  UI.journal.selClue = selectedId;
  const sel = allFound.find(c => c.id === selectedId) || null;
  const missing = Math.max(0, 9 - found.length);
  const epicHtml = epicFound.length ? `<div class="cp-sec"><span>ANOMALIES</span><span>${epicFound.length} FOUND</span></div><div class="ev-list">${epicFound.map((c, i) => `<button class="ev-row found${c.id === selectedId ? ' sel' : ''}" type="button" data-jclue="${esc(c.id)}"><span class="ev-ico">${pixelSvg('seal')}</span><span class="ev-mid"><b>${esc(c.fragment || c.id)}</b><em>${esc(c.category || 'epic')}${c.epic ? ' · EPIC' : ''}</em></span><span class="ev-no">E${String(i + 1).padStart(2, '0')}</span></button>`).join('')}</div>` : '';
  const ctag = c => [c.lost ? 'LOST' : null, c.raw && !c.verified && !c.lost ? 'RAW' : null, c.verified ? (c.falseLead ? 'FALSE LEAD' : 'VERIFIED') : null].filter(Boolean).join(' · ');
  const cluesHtml = found.map((c, i) => `<button class="ev-row found${c.id === selectedId ? ' sel' : ''}${c.lost ? ' missed' : ''}" type="button" data-jclue="${esc(c.id)}"><span class="ev-ico">${pixelSvg(c.definitive ? 'seal' : 'scroll')}</span><span class="ev-mid"><b>${esc(c.fragment || c.id)}</b><em>${esc(c.category || 'clue')}${c.definitive ? ' · DEFINITIVE' : ''}${ctag(c) ? ' · ' + esc(ctag(c)) : ''}</em></span><span class="ev-no">${String(i + 1).padStart(2, '0')}</span></button>`).join('')
    + Array.from({ length: missing }, () => '<div class="ev-row missed"><span class="ev-ico">' + pixelSvg('scroll') + '</span><span class="ev-mid"><b>? ? ?</b><em>UNDISCOVERED</em></span><span class="ev-no">--</span></div>').join('');
  const clueDetail = sel
    ? `<div class="ev-note"><span class="ev-note-seal">${pixelSvg(sel.definitive ? 'seal' : 'scroll')}</span><div><span class="ev-note-cat">${esc(sel.category || 'clue')}${sel.definitive ? ' · DEFINITIVE' : ''}${ctag(sel) ? ' · ' + esc(ctag(sel)) : ''}</span><h4>${esc(sel.fragment || '')}</h4><p>${esc(sel.detail || 'A fragment of the truth, entered into the casebook.')}</p>${sel.holder ? `<p>Held by ${esc((charById(sel.holder) || { name: sel.holder }).name)}.</p>` : ''}${sel.location ? `<p>Found at ${esc(locName(sel.location))}.</p>` : ''}</div></div>`
    : `<div class="ev-note"><span class="ev-note-seal">${pixelSvg('scroll')}</span><div><span class="ev-note-cat">EVIDENCE</span><h4>Nothing recorded yet</h4><p>Search the places and watch the people who guard their secrets.</p></div></div>`;
  const pr = v.progress || {};
  const goalsHtml = (v.playerGoals || []).map(go => `<div class="cp-goal${go.done ? ' done' : ''}"><span class="cb">${go.done ? 'X' : ''}</span><span>${esc(go.text)}</span></div>`).join('');
  const murderState = pr.murderSolved ? 'SOLVED' : (found.length >= 2 ? 'PARTIAL' : 'INCOMPLETE');
  const murderCls = pr.murderSolved ? 'done' : (found.length >= 2 ? 'mid' : '');
  const murderSteps = pr.murderSolved ? 3 : (found.length >= 2 ? 2 : (found.length ? 1 : 0));
  const tavStep = v.tavernStep || 0;
  const tavLabel = ['NOT OWNED', 'A STAKE', 'OWNED'][tavStep] || 'NOT OWNED';
  const vilUnlocked = !!(v.flags && v.flags.villageUnlocked);
  const vilStep = v.villageStep || 0;
  const vilLabel = vilStep >= 2 ? 'CONTROLLED' : (vilStep === 1 ? 'CONTESTED' : 'UNSTABLE');
  const vilSteps = vilStep >= 2 ? 3 : (vilStep === 1 ? 2 : (vilUnlocked ? 1 : 0));
  const chapters = (v.chronicle && v.chronicle.chapters) || [];
  const chaptersHtml = chapters.length ? chapters.slice().reverse().map(ch => `<div class="cp-chapter"><div class="num">CHAPTER ${esc(String(ch.number))}</div><b>${esc(ch.title || '')}</b><p>${esc(ch.summary || '')}</p>${ch.teaser ? `<p class="teaser">${esc(ch.teaser)}</p>` : ''}</div>`).join('') : '<div class="p-empty">The chronicler writes an interlude every ten turns.</div>';
  const entries = (v.journal || []).slice().reverse();
  const entriesHtml = entries.length ? `<div class="cp-quotes">${entries.map(e => `<div class="cp-quote">${esc(e)}</div>`).join('')}</div>` : '<div class="p-empty">Nothing has been written yet.</div>';
  const threads = v.threads || [];
  const threadsHtml = threads.length ? `<div class="cp-quotes">${threads.slice(-5).map(t => `<div class="cp-quote">${esc(t.text || t)}</div>`).join('')}</div>` : '<div class="p-empty">No open threads.</div>';
  const st = v.story || null;
  let storyHtml = '';
  if (st) {
    const gateNames = { hut_in: "Elyra's ward", castle_in: 'The keep great hall', forest: 'The forest road' };
    const gatesHtml = Object.entries(st.gates || {}).map(([id, g]) => {
      const open = !!(g && g.open);
      const hint = !open && g && Array.isArray(g.methods) ? (g.methods.find(m => m && m.available) || g.methods[0]) : null;
      return `<div class="cp-quote"><b>${open ? 'OPEN' : 'SEALED'}</b> - ${esc(gateNames[id] || id)}${hint ? ': ' + esc(hint.label || hint.id || '') : ''}${!open && hint && hint.hint ? ' <i>(' + esc(hint.hint) + ')</i>' : ''}</div>`;
    }).join('');
    const om = st.omen && st.omen.active ? (st.omen.found ? 'The omen has been read and enters your evidence.' : `Signs gather near ${st.omen.placeLabel || 'somewhere in the village'}${st.omen.loreOk ? '' : " - earn Elyra's trust (0.25+) or the forest bond to read them"}.`) : 'No omen clings to this case.';
    const witHtml = (st.witnessSaid || []).length ? st.witnessSaid.map(w => `<div class="cp-quote"><b>${esc(w.name || w.id)}</b>: ${esc(w.text)}</div>`).join('') : '<div class="p-empty">No witness has spoken yet. Trust, favours, coin, threats or hard evidence loosen tongues.</div>';
    const baseCount = (found || []).filter(c => /^c\d$/.test(c.id)).length;
    storyHtml = `<div class="cp-sec"><span>THE INVESTIGATION</span><span>${esc((st.case && st.case.victim) || '')}</span></div>
      <div class="cp-quote">${esc((st.case && st.case.occupation) || '')} - found at ${esc((st.case && st.case.site) || '')}. ${st.case && st.case.magic ? 'Old magic clings to this case.' : 'No magic in this case.'} ${esc((st.case && st.case.witnessHint) || '')}</div>
      <div class="cp-quote">Time: <b>${esc(st.time || '')}</b> - Coins: <b>${esc(String(st.coins == null ? 0 : st.coins))}</b> - Standing: <b>${esc(String(st.standing == null ? 0 : st.standing))}</b> - Heat: <b>${esc(String(st.heat == null ? 0 : st.heat))}</b> - Clues in hand: <b>${baseCount}</b>/9${st.truthTold ? ' - <b>CONFESSION</b>' : ''}</div>
      <div class="cp-quote">${esc(om)}</div>
      ${gatesHtml}
      ${witHtml}${(() => { const cw = v.casework || {}; const bits = []; if (cw.leads && cw.leads.length) bits.push('<div class="cp-quote"><b>LEADS</b> (focus a search): ' + cw.leads.map(l => esc(l.label || l.location) + ' - ' + esc((l.reasons && l.reasons[l.reasons.length - 1]) || '')).join(' | ') + '</div>'); if (cw.witnesses && cw.witnesses.length) bits.push('<div class="cp-quote"><b>WITNESSES</b>: ' + cw.witnesses.map(w => esc(w.name) + ' (' + (w.retracted ? 'frightened off' : w.secured ? 'testimony secured' : 'spoken, unprotected') + ')').join(' | ') + '</div>'); if (cw.watch) bits.push('<div class="cp-quote"><b>WATCH</b>: ' + esc(cw.watch.label || cw.watch.location) + ' (turn ' + esc(String(cw.watch.untilTurn)) + ')</div>'); if (cw.rawCount || cw.verifiedCount || cw.lostCount) bits.push('<div class="cp-quote"><b>EVIDENCE STATE</b>: raw ' + esc(String(cw.rawCount || 0)) + ' - verified ' + esc(String(cw.verifiedCount || 0)) + ' - lost ' + esc(String(cw.lostCount || 0)) + ' | exposure ' + esc(String(cw.exposure || 0)) + '</div>'); if (cw.powerUsed && cw.powerTell) bits.push('<div class="cp-quote"><b>LEVERAGE SPENT</b>: ' + esc(cw.powerTell) + '</div>'); if (cw.flightWarned) bits.push('<div class="cp-quote"><b>' + (cw.fled ? 'THE KILLER HAS FLED.' : 'WARNING: the killer is preparing to flee - close the case now.') + '</b></div>'); return bits.length ? '<div class="cp-sec"><span>CASEWORK</span></div>' + bits.join('') : ''; })()}`;
  }
  const p = v.player || {};
  const hp = Math.max(0, Number(p.hp) || 0), maxHp = Math.max(1, Number(p.maxHp) || 100);
  const susp = Math.max(0, Math.min(1, Number(p.suspicion) || 0));
  const heat = Math.max(0, Math.min(5, Number(p.heat) || 0));
  const pub = Math.max(0, Math.min(5, Number(p.publicity) || 0));
  const skills = Object.entries(p.skills || {}).map(([k, lv]) => `<div class="cp-skill"><span class="name">${esc(cap(k))}</span>${blockPips(Math.round(Number(lv) || 0), 5, 'r')}<span class="lv">${esc(String(lv || 0))}/5</span></div>`).join('');
  $('journal-sub').textContent = `TURN ${v.turn}/${v.maxTurns} · ${String(p.identity || 'INVESTIGATOR').toUpperCase()}`;
  const left = `<div class="tome-page left">
    <div class="t-head"><h3>THE CASE</h3><span class="t-folio">- I -</span></div>
    ${journalCase('THE MURDER', murderState, murderCls, murderSteps, 3, pr.murderSolved ? 'The killer is named and the truth is told.' : 'Two clues make a thread. Four are enough to close the case.')}
    ${journalCase('THE GILDED RAM', tavLabel, tavStep >= 2 ? 'done' : (tavStep === 1 ? 'mid' : ''), tavStep >= 2 ? 3 : (tavStep === 1 ? 2 : 0), 3, tavStep >= 2 ? 'The Gilded Ram is yours.' : (tavStep === 1 ? 'You hold a stake. One more test and the tavern is yours.' : 'Win the tavern through its challenges or through leverage.'))}
    ${journalCase('THE VILLAGE', vilLabel, vilStep >= 2 ? 'done' : (vilStep === 1 ? 'mid' : ''), vilSteps, 3, vilUnlocked ? 'The political challenge is open. The village is watching.' : 'Locked until the murder is solved and the tavern is owned.')}
    <div class="cp-sec"><span>GOALS</span></div>
    <div>${goalsHtml || '<div class="p-empty">No goals recorded.</div>'}</div>
    <div class="cp-sec"><span>EVIDENCE</span><span>${found.length} OF 9 FOUND</span></div>
    <div class="ev-list">${cluesHtml}</div>
    ${epicHtml}
    ${clueDetail}
    ${storyHtml}
  </div>`;
  const right = `<div class="tome-page right">
    <div class="t-head"><h3>THE INVESTIGATOR</h3><span class="t-folio">- II -</span></div>
    <div class="cp-ident"><span class="cp-portrait"><img src="assets/portraits/player.png" alt="" onerror="this.style.visibility='hidden'"></span><div><b>${esc(p.identity || 'A stranger')}</b><span>${esc(v.dm && v.dm.name ? v.dm.name + ' · ' : '')}${esc(v.config && v.config.difficulty ? v.config.difficulty : '')} · ${esc(locName(p.location))}</span></div></div>
    <div class="cp-stats">
      <div class="cp-stat"><span class="k">VIGOR</span>${blockPips(Math.round(hp / maxHp * 10), 10, 'moss')}<span class="v">${hp}/${maxHp}</span></div>
      <div class="cp-stat"><span class="k">SUSPICION</span>${blockPips(Math.round(susp * 10), 10, 'warn')}<span class="v">${Math.round(susp * 100)}%</span></div>
      <div class="cp-stat"><span class="k">HEAT</span>${blockPips(Math.round(heat), 5, 'bad')}<span class="v">${heat}/5</span></div>
      <div class="cp-stat"><span class="k">RENOWN</span>${blockPips(Math.round(pub), 5, 'gold')}<span class="v">${pub}/5</span></div>
    </div>
    <div class="cp-sec"><span>SKILLS</span></div>
    <div class="cp-skills">${skills || '<div class="p-empty">No skills recorded.</div>'}</div>
    <div class="cp-sec"><span>THREADS</span></div>
    ${threadsHtml}
    <div class="cp-sec"><span>JOURNAL</span></div>
    ${entriesHtml}
    <div class="cp-sec"><span>CHRONICLE</span></div>
    ${chaptersHtml}
  </div>`;
  $('journal-body').innerHTML = left + right;
  for (const btn of $('journal-body').querySelectorAll('[data-jclue]')) btn.addEventListener('click', () => { sfx('page'); UI.journal.selClue = btn.dataset.jclue; renderJournal(); });
}

/* ---------- backpack ---------- */
function itemIcon(name, desc) {
  const cat = window.EGItemIcons;
  if (cat && cat.find) { try { const hit = cat.find(name, desc); if (hit) return hit.id; } catch (e) {} }
  const s = (String(name) + ' ' + String(desc)).toLowerCase();
  if (/book|journal|notebook|tome|ledger|codex|letter|note|scroll|map|paper|document/.test(s)) return 'scroll';
  if (/key/.test(s)) return 'key';
  if (/blade|sword|dagger|knife|weapon|dirk|axe/.test(s)) return 'blade';
  if (/potion|flask|vial|poison|elixir|bottle|wine|ale/.test(s)) return 'bottle';
  if (/coin|gold|silver|purse|ring|seal|signet|amulet|charm|token/.test(s)) return 'seal';
  if (/bread|food|herb|flower|leaf/.test(s)) return 'heart';
  return 'bag';
}
function bagEntries() {
  const v = S.view; if (!v) return [];
  const out = [];
  for (const it of (v.items || [])) {
    if (!it) continue;
    const name = it.name || 'Relic', desc = it.desc || 'An object in your keeping.';
    out.push({ key: 'item:' + (it.id || name), kind: 'item', id: it.id, name, desc, icon: itemIcon(name, desc), meta: it.turn != null ? 'Carried since turn ' + it.turn : 'In your keeping' });
  }
  for (const c of (v.cluesFound || [])) {
    out.push({ key: 'clue:' + c.id, kind: 'evidence', id: c.id, name: c.fragment || ('Evidence ' + c.id), desc: c.detail || 'A fragment of evidence.', icon: c.definitive ? 'seal' : 'scroll', meta: (c.category || 'clue') + (c.definitive ? ' · definitive' : '') });
  }
  return out;
}
function openBag(sel) {
  if (!S.view) return;
  const wasOpen = UI.bag.open;
  hideTip(); closeJournal(true); closeModal(true); setLogOpen(false, true);
  UI.bag.open = true; if (sel) UI.bag.sel = sel;
  $('bag-overlay').classList.remove('hidden'); renderBag();
  sfx(wasOpen ? 'pick' : 'bag_open');
}
function closeBag(silent) { const was = UI.bag.open; $('bag-overlay').classList.add('hidden'); UI.bag.open = false; if (was && !silent) sfx('bag_close'); }
function renderBag() {
  const ov = $('bag-overlay'); if (!ov || ov.classList.contains('hidden')) return;
  const v = S.view; if (!v) return;
  const entries = bagEntries(), SLOTS = 24;
  if (!UI.bag.sel || !entries.some(e => e.key === UI.bag.sel)) UI.bag.sel = entries.length ? entries[0].key : null;
  const sel = entries.find(e => e.key === UI.bag.sel) || null;
  const nItems = entries.filter(e => e.kind === 'item').length, nEv = entries.filter(e => e.kind === 'evidence').length;
  $('bag-sub').textContent = `${entries.length}/${SLOTS} · ${nItems} ITEM${nItems === 1 ? '' : 'S'} · ${nEv} EVIDENCE`;
  const pockets = [];
  for (let i = 0; i < SLOTS; i++) {
    const e = entries[i];
    if (e) pockets.push(`<button class="islot filled ${e.kind === 'evidence' ? 'evidence' : ''}${sel && e.key === sel.key ? ' sel' : ''}" type="button" data-bagkey="${esc(e.key)}" title="${esc(e.name)}">${e.kind === 'evidence' ? '<span class="isl-tag">EV</span>' : ''}<span class="isl-art">${pixelSvg(e.icon)}</span><span class="isl-name">${esc(String(e.name).slice(0, 16))}</span></button>`);
    else pockets.push('<div class="islot empty" aria-hidden="true"><span class="isl-rivet"></span></div>');
  }
  const worn = [['IN HAND', 'blade'], ['WORN', 'bag'], ['CHARM', 'seal'], ['KEEPSAKE', 'heart']].map(([label, icon]) => `<div class="wslot">${pixelSvg(icon)}<div class="w-txt"><b>${label}</b><em>EMPTY</em></div></div>`).join('');
  const note = sel
    ? `<aside class="pk-card"><div class="pk-art"><div class="pk-niche">${pixelSvg(sel.icon)}</div><span class="pk-kind${sel.kind === 'evidence' ? ' ev' : ''}">${sel.kind === 'evidence' ? 'EVIDENCE' : 'ITEM'}</span></div><h3>${esc(sel.name)}</h3><div class="pk-meta">${esc(sel.meta)}</div><div class="pk-div"></div><p class="pk-desc">${esc(sel.desc)}</p><div class="pk-actions">${sel.kind === 'evidence' ? `<button class="rbtn rbtn-primary" type="button" data-bag-clue="${esc(sel.id)}">READ IN JOURNAL</button>` : `<button class="rbtn rbtn-primary" type="button" data-bag-use="${esc(sel.name)}">CARRY TO ACTION</button>`}</div></aside>`
    : `<aside class="pk-card"><div class="pk-art"><div class="pk-niche">${pixelSvg('bag')}</div><span class="pk-kind">SATCHEL</span></div><h3>Nothing chosen</h3><div class="pk-div"></div><p class="pk-desc">Things you pick up in Elderglen, and the evidence you gather, are kept here.</p></aside>`;
  $('bag-body').innerHTML = `<div class="pack-left">
      <div class="pk-cap"><span>SATCHEL</span><span>${entries.length} / ${SLOTS} SLOTS</span></div>
      <div class="pk-grid">${pockets.join('')}</div>
      <div class="pk-cap pk-cap2"><span>ON YOUR PERSON</span><span>4 SLOTS</span></div>
      <div class="pk-worn">${worn}</div>
    </div>${note}`;
  for (const btn of $('bag-body').querySelectorAll('[data-bagkey]')) btn.addEventListener('click', () => {
    sfx('pick'); UI.bag.sel = btn.dataset.bagkey; renderBag();
    if (window.matchMedia && window.matchMedia('(max-width: 820px)').matches) {
      const card = $('bag-body') && $('bag-body').querySelector('.pk-card');
      if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
  const useBtn = $('bag-body').querySelector('[data-bag-use]');
  if (useBtn) useBtn.addEventListener('click', () => { const name = useBtn.dataset.bagUse; sfx('confirm'); closeBag(true); const inp = $('action-input'); if (inp && !inp.disabled) { inp.value = 'Use ' + name; inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } });
  const clueBtn = $('bag-body').querySelector('[data-bag-clue]');
  if (clueBtn) clueBtn.addEventListener('click', () => openJournal(clueBtn.dataset.bagClue));
}

/* ---------- notifications / achievements / trial reports ---------- */
function notify(opts) { if (!opts) return; UI.notify.queue.push(opts); pumpNotify(); }
const NOTIFY_SFX = { achievement: 'achievement', success: 'success', failure: 'failure', neutral: 'notify' };
function queueNotifySound(tone) {
  if (tone === 'chapter') return; // showChapter already strikes the gong
  const name = NOTIFY_SFX[tone] || 'notify';
  const now = performance.now(), at = Math.max(now, UI.notifySfxNext || 0), delay = at - now;
  UI.notifySfxNext = at + (name === 'achievement' ? 1000 : 330);
  if (delay < 20) sfx(name); else setTimeout(() => sfx(name), delay);
}
function clearNotifications() {
  UI.notify.queue = [];
  const layer = $('notify-layer'); if (layer) for (const el of layer.querySelectorAll('.note')) el.remove();
  UI.notify.active = 0;
}
function pumpNotify() {
  const layer = $('notify-layer'); if (!layer) return;
  while (UI.notify.active < UI.notify.max && UI.notify.queue.length) {
    const opts = UI.notify.queue.shift(); UI.notify.active++;
    const tone = opts.tone || 'neutral';
    const icon = opts.icon || (tone === 'failure' ? 'cross' : tone === 'achievement' ? 'crown' : tone === 'success' ? 'check' : 'seal');
    const el = document.createElement('div');
    el.className = `note ${tone}`;
    el.innerHTML = `<span class="note-ico">${inlineIco(icon)}</span><div class="note-body"><span class="note-kicker">${esc(opts.kicker || '')}</span><b class="note-title">${esc(opts.title || '')}</b>${opts.text ? `<p class="note-text">${esc(opts.text)}</p>` : ''}</div><button class="note-x" type="button" aria-label="Dismiss">&times;</button>`;
    let done = false, timer = 0;
    const dismiss = () => { if (done) return; done = true; clearTimeout(timer); el.classList.remove('show'); el.classList.add('leaving'); setTimeout(() => { el.remove(); UI.notify.active = Math.max(0, UI.notify.active - 1); pumpNotify(); }, 300); };
    el.querySelector('.note-x').addEventListener('click', () => { sfx('back'); dismiss(); });
    layer.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    queueNotifySound(tone);
    timer = setTimeout(dismiss, opts.duration || 5200);
  }
}
const ACHIEVEMENTS = [
  { id: 'first_clue', title: 'The First Thread', desc: 'Find your first clue.', icon: 'scroll', test: v => (v.cluesFound || []).length >= 1 },
  { id: 'four_clues', title: 'A Case Taking Shape', desc: 'Gather four clues — enough to name a killer.', icon: 'scroll', test: v => (v.cluesFound || []).length >= 4 },
  { id: 'all_clues', title: 'Nothing Escapes You', desc: 'Find all nine clues.', icon: 'eye', test: v => (v.cluesFound || []).length >= 9 },
  { id: 'case_closed', title: 'The Case Is Closed', desc: 'Prove who committed the murder.', icon: 'seal', test: v => !!(v.progress && v.progress.murderSolved) },
  { id: 'tavern_stake', title: 'A Stake in the Ram', desc: 'Gain a stake in the Gilded Ram.', icon: 'chalice', test: v => (v.tavernStep || 0) >= 1 },
  { id: 'tavern_owned', title: 'Master of the Gilded Ram', desc: 'Own the tavern outright.', icon: 'crown', test: v => (v.tavernStep || 0) >= 2 },
  { id: 'village_unlocked', title: 'The Village Listens', desc: 'Unlock the village challenge.', icon: 'key', test: v => !!(v.flags && v.flags.villageUnlocked) },
  { id: 'village_controlled', title: 'Voice of the Village', desc: 'Win the village to your side.', icon: 'crown', test: v => (v.villageStep || 0) >= 2 },
  { id: 'trusted', title: 'A Trusted Hand', desc: 'Earn deep trust from someone.', icon: 'heart', test: v => (v.characters || []).some(c => Number(c.affect && c.affect.trust) >= 0.5) },
  { id: 'marked', title: 'Marked Man', desc: 'Reach heat 4 or 80% suspicion.', icon: 'flame', test: v => Number(v.player && v.player.heat) >= 4 || Number(v.player && v.player.suspicion) >= 0.8 },
  { id: 'long_night', title: 'The Long Night', desc: 'Reach chapter two.', icon: 'hourglass', test: v => (v.turn || 0) >= 10 }
];
function achKey() { return 'eg2-ach-v1-' + (S.sessionId || 'x'); }
function loadAchievements() {
  UI.ach.session = S.sessionId; UI.ach.unlocked = new Set();
  try { const raw = localStorage.getItem(achKey()); if (raw) JSON.parse(raw).forEach(id => UI.ach.unlocked.add(id)); } catch (e) { /* ignore */ }
}
function saveAchievements() { try { localStorage.setItem(achKey(), JSON.stringify([...UI.ach.unlocked])); } catch (e) { /* ignore */ } }
function checkAchievements(view) {
  const v = view; if (!v || !S.sessionId) return;
  if (UI.ach.session !== S.sessionId) loadAchievements();
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (UI.ach.unlocked.has(a.id)) continue;
    let ok = false; try { ok = !!a.test(v); } catch (e) { ok = false; }
    if (ok) { UI.ach.unlocked.add(a.id); fresh.push(a); }
  }
  if (!fresh.length) return;
  saveAchievements();
  for (const a of fresh.slice(0, 3)) notify({ tone: 'achievement', icon: a.icon, kicker: 'Achievement', title: a.title, text: a.desc, duration: 6000 });
}
function viewSnapshot(v) {
  if (!v) return null;
  const goals = {}; for (const g of (v.playerGoals || [])) goals[g.id] = !!g.done;
  return { tavernStep: v.tavernStep || 0, villageStep: v.villageStep || 0, villageUnlocked: !!(v.flags && v.flags.villageUnlocked), murderSolved: !!(v.progress && v.progress.murderSolved), clues: (v.cluesFound || []).length, goals };
}
function announceTurn(res, prev, v) {
  if (!v) return;
  // rolls & skill tests
  for (const x of (res.playerResults || [])) {
    const r = x && x.result; if (!r) continue;
    const roll = r.roll != null ? r.roll : r.d100;
    const succ = r.success !== undefined ? r.success : r.ok;
    if (roll == null || typeof succ !== 'boolean') continue;
    const tool = cap(String(x.tool || 'Test').replace(/_/g, ' ').toLowerCase());
    const skill = r.skill ? ' · ' + cap(r.skill) : '';
    notify({ tone: succ ? 'success' : 'failure', icon: succ ? 'check' : 'cross', kicker: succ ? 'Test passed' : 'Test failed', title: tool + skill, text: `d100 ${roll}${r.chance != null ? ' vs ' + Math.round(r.chance * 100) + '%' : ''}${r.success === false ? '' : x.ok === false ? ' · rejected' : ''}`, duration: 4200 });
  }
  if (prev) {
    const firstStep = (from, to) => from < to;
    if (firstStep(prev.tavernStep || 0, v.tavernStep || 0)) {
      if ((v.tavernStep || 0) >= 2) notify({ tone: 'success', icon: 'chalice', kicker: 'Trial passed', title: 'Master of the Gilded Ram', text: 'The tavern is yours outright.', duration: 5000 });
      else notify({ tone: 'success', icon: 'chalice', kicker: 'Trial advanced', title: 'The Gilded Ram', text: 'You hold a stake in the tavern.', duration: 4600 });
    }
    if (!prev.villageUnlocked && v.flags && v.flags.villageUnlocked) notify({ tone: 'neutral', icon: 'key', kicker: 'Trial unlocked', title: 'The Village Listens', text: 'The political challenge of Elderglen opens to you.', duration: 5000 });
    if (firstStep(prev.villageStep || 0, v.villageStep || 0)) {
      if ((v.villageStep || 0) >= 2) notify({ tone: 'success', icon: 'crown', kicker: 'Trial passed', title: 'Voice of the Village', text: 'The village is yours to shape.', duration: 5200 });
      else notify({ tone: 'success', icon: 'flag', kicker: 'Trial advanced', title: 'The Village', text: 'The village weighs your claim.', duration: 4600 });
    }
    if (!prev.murderSolved && v.progress && v.progress.murderSolved) notify({ tone: 'success', icon: 'seal', kicker: 'Trial passed', title: 'The Murder', text: 'The killer is named and the case is closed.', duration: 5200 });
    for (const g of (v.playerGoals || [])) if (g.done && prev.goals && !prev.goals[g.id]) notify({ tone: 'success', icon: 'check', kicker: 'Goal achieved', title: g.text, text: 'One of your three goals in Elderglen is complete.', duration: 4600 });
    if (prev.clues !== (v.cluesFound || []).length) { const n = (v.cluesFound || []).length; if (n > 0) notify({ tone: 'neutral', icon: 'scroll', kicker: 'Evidence', title: (n === 1 ? 'First clue recorded' : 'Clue recorded'), text: (v.cluesFound || [])[n - 1]?.fragment ? String((v.cluesFound || [])[n - 1].fragment).slice(0, 110) : '', duration: 3800 }); }
  }
}

/* ---------- speech bubbles: queued, anchored, collision-solved ---------- */
function speechLinesFromDialogue(dialogue) {
  const byId = new Map();
  for (const d of (dialogue || [])) {
    if (!d || !d.text) continue;
    const id = d.id || d.actor || '';
    if (id === 'player' || /^you$/i.test(String(d.name || ''))) continue;
    byId.set(id, { id, name: d.name || id, line: String(d.text) });
  }
  return [...byId.values()].slice(0, 8);
}
function speechShowFromDialogue(dialogue) {
  const lines = speechLinesFromDialogue(dialogue);
  if (lines.length) speechShow(lines);
}
function ensureSpeechLayer() {
  let layer = $('speech-layer');
  if (!layer) { layer = document.createElement('div'); layer.id = 'speech-layer'; layer.className = 'speech-layer'; document.body.appendChild(layer); }
  return layer;
}
function speechClear() {
  clearTimeout(UI.speech.ttl); UI.speech.ttl = 0;
  UI.speech.queue = []; UI.speech.opts = null;
  for (const b of UI.speech.items) { clearTimeout(b.removeTimer); b.el.remove(); }
  UI.speech.items = [];
  const layer = $('speech-layer'); if (layer) for (const el of layer.querySelectorAll('.speech-bubble')) el.remove();
  UI.speech.measureDirty = true;
}
function speechDismiss() {
  clearTimeout(UI.speech.ttl); UI.speech.ttl = 0;
  const list = UI.speech.items; UI.speech.items = [];
  for (const b of list) { b.el.classList.add('leaving'); clearTimeout(b.removeTimer); b.removeTimer = setTimeout(() => b.el.remove(), 320); }
  if (UI.speech.queue.length) { const opts = UI.speech.opts || {}; UI.speech.ttl = setTimeout(() => speechNext(opts), 650); }
}
function speechNext(opts) {
  const list = (UI.speech.queue || []).splice(0, 4);
  if (!list.length) return;
  const layer = ensureSpeechLayer();
  for (const l of list) {
    const c = charById(l.id) || LORE[l.id] || { name: l.name || l.id };
    const el = document.createElement('div');
    el.className = 'speech-bubble'; el.dataset.char = l.id;
    const p = portraitOf(l.id);
    el.innerHTML = `<span class="sb-tail" aria-hidden="true"></span><div class="sb-portrait"><img src="${esc(p)}" alt="" onerror="this.style.visibility='hidden'"></div><div class="sb-txt"><b class="sb-name">${esc(c.name || l.name || l.id)}</b><span class="sb-line">${esc(l.line)}</span></div>`;
    el.style.left = '-9999px'; el.style.top = '-9999px';
    layer.appendChild(el);
    UI.speech.items.push({ id: l.id, el, w: 0, h: 0, left: null, top: null, side: '', tail: '' });
  }
  UI.speech.measureDirty = true;
  clearTimeout(UI.speech.ttl);
  UI.speech.ttl = setTimeout(speechDismiss, (opts && opts.duration) || 11000);
}
function speechShow(lines, opts) {
  speechClear();
  const list = (lines || []).filter(l => l && l.line).map(l => ({ id: l.id || '', name: l.name || l.id || '', line: l.line }));
  if (!list.length) return;
  UI.speech.queue = list; UI.speech.opts = opts || {};
  speechNext(UI.speech.opts);
}
function overlapArea(ax, ay, aw, ah, r) {
  const x = Math.max(0, Math.min(ax + aw, r.left + r.width) - Math.max(ax, r.left));
  const y = Math.max(0, Math.min(ay + ah, r.top + r.height) - Math.max(ay, r.top));
  return x * y;
}
function updateSpeechLayer() {
  const items = UI.speech.items; if (!items.length) return;
  const hits = stageHotspots();
  const byId = {}; for (const h of hits) if (!byId[h.id]) byId[h.id] = h;
  if (UI.speech.measureDirty) { for (const b of items) { b.w = b.el.offsetWidth || 210; b.h = b.el.offsetHeight || 56; } UI.speech.measureDirty = false; }
  const vw = window.innerWidth || 1280, vh = window.innerHeight || 720, mx = 12, mt = 68, mb = 12, gap = 12;
  const now = performance.now();
  if (now - (UI.speech.obsAt || 0) > 140) {
    const list = [];
    for (const id of ['notify-layer', 'bottom-ui', 'topbar']) {
      const el = $(id); if (!el || el.classList.contains('hidden')) continue;
      const r = el.getBoundingClientRect(); if (r.width > 4 && r.height > 4) list.push({ left: r.left, top: r.top, width: r.width, height: r.height });
    }
    const tip = UI.tip.el;
    if (tip && !tip.classList.contains('hidden')) { const r = tip.getBoundingClientRect(); if (r.width > 4 && r.height > 4) list.push({ left: r.left, top: r.top, width: r.width, height: r.height }); }
    UI.speech.obs = list; UI.speech.obsAt = now;
  }
  const obstacles = (UI.speech.obs || []).map(r => ({ ...r }));
  let freeSlot = 0;
  items.forEach(b => {
    const hit = byId[b.id] || null, w = b.w, h = b.h;
    const cands = [];
    const push = (left, top, pref) => cands.push({ left, top, pref });
    if (hit) {
      const hx = hit.topX, hy = hit.topY - 4, rx = hit.rx, fy = hit.footY;
      for (let k = 0; k < 5; k++) push(hx - w / 2, hy - gap - h - k * (h + 6), 0.35 + k * 0.45);
      for (let k = -5; k <= 5; k++) push(hx + rx + gap, hy - h / 2 + k * (h + 6), 0.9 + Math.abs(k) * 0.25);
      for (let k = -5; k <= 5; k++) push(hx - rx - gap - w, hy - h / 2 + k * (h + 6), 0.95 + Math.abs(k) * 0.25);
      for (let k = -3; k <= 6; k++) push(hx - w / 2, hy - h / 2 + k * (h + 6), 0.85 + Math.abs(k) * 0.3);
      for (let k = 0; k < 4; k++) push(hx - w / 2, fy + 10 + k * (h + 6), 1.5 + k * 0.45);
      for (let k = -2; k <= 3; k++) {
        push(hx - rx - gap - w, hy - gap - h - k * (h + 6), 1.25 + Math.abs(k) * 0.25);
        push(hx + rx + gap, hy - gap - h - k * (h + 6), 1.25 + Math.abs(k) * 0.25);
      }
    } else {
      // unanchored lines (other locations / CSS backdrop) stack quietly along the left edge
      while (cands.length < 12) { push(26, 118 + freeSlot * (h + 8), 0.2 + freeSlot * 0.05); freeSlot++; }
    }
    let best = null, bestScore = Infinity;
    for (const c of cands) {
      const cl = Math.max(mx, Math.min(vw - w - mx, c.left)), ct = Math.max(mt, Math.min(vh - h - mb, c.top));
      let overlap = 0; for (const o of obstacles) overlap += overlapArea(cl - 4, ct - 4, w + 8, h + 8, o);
      let anchorPenalty = 0, side = 'top', tail = '';
      if (hit) {
        const dx = hit.topX - (cl + w / 2), dy = (hit.topY - 4) - (ct + h / 2);
        const dist = Math.hypot(dx, dy);
        const shift = Math.abs(cl - c.left) + Math.abs(ct - c.top);
        anchorPenalty = dist * 0.02;
        if (Math.abs(dx) / w > Math.abs(dy) / h) side = dx > 0 ? 'right' : 'left'; else side = dy > 0 ? 'bottom' : 'top';
        if (side === 'top' || side === 'bottom') tail = 'x' + Math.round(Math.max(16, Math.min(w - 16, hit.topX - cl)));
        else tail = 'y' + Math.round(Math.max(16, Math.min(h - 16, (hit.topY - 4) - ct)));
        var extra = shift * 0.8;
      } else { side = 'none'; tail = ''; var extra = Math.abs(cl - c.left) * 2; }
      const score = overlap * 30 + anchorPenalty + extra + c.pref * 12;
      if (score < bestScore) { bestScore = score; best = { left: cl, top: ct, side, tail }; }
    }
    obstacles.push({ left: best.left, top: best.top, width: w, height: h });
    if (b.el.dataset.side !== best.side) b.el.dataset.side = best.side;
    if (b.tail !== best.tail) {
      if (best.tail[0] === 'x') b.el.style.setProperty('--tail-x', best.tail.slice(1) + 'px');
      else if (best.tail[0] === 'y') b.el.style.setProperty('--tail-y', best.tail.slice(1) + 'px');
      b.tail = best.tail;
    }
    const L = Math.round(best.left), T = Math.round(best.top);
    if (b.left !== L) { b.el.style.left = L + 'px'; b.left = L; }
    if (b.top !== T) { b.el.style.top = T + 'px'; b.top = T; }
  });
}

/* ---------- hotspot projection (tavern diorama) ---------- */
// The 16:9 WebGL buffer is drawn with CSS object-fit: cover, so map NDC through the visible drawn rect.
function sceneViewRect() {
  const vw = window.innerWidth || 1280, vh = window.innerHeight || 720;
  const gl = document.querySelector('#eg-tavern-rig .eg-tav-gl');
  const r = gl && gl.getBoundingClientRect ? gl.getBoundingClientRect() : null;
  const baseAspect = gl && gl.width > 0 && gl.height > 0 ? gl.width / gl.height : 16 / 9;
  if (!r || !(r.width > 4 && r.height > 4)) return { left: 0, top: 0, width: vw, height: vh, aspect: baseAspect };
  let dw, dh;
  if (r.width / r.height > baseAspect) { dh = r.height; dw = dh * baseAspect; }
  else { dw = r.width; dh = dw / baseAspect; }
  return { left: r.left + (r.width - dw) / 2, top: r.top + (r.height - dh) / 2, width: dw, height: dh, aspect: baseAspect };
}
function stageHotspots() {
  const T = stageApi(); if (!T || !stageActive()) return [];
  let world = null, view = null;
  try { world = T.world && T.world(); view = T.renderCam && T.renderCam(); } catch (e) { return []; }
  if (!world || !view || typeof world.getHotspots !== 'function') return [];
  const list = world.getHotspots(); if (!Array.isArray(list) || !list.length) return [];
  const map = sceneViewRect(), aspect = map.aspect || (1280 / 720);
  const fov = (world.cam && world.cam.fov) || (56 * Math.PI / 180);
  const sy = Math.sin(view.yaw), cy = Math.cos(view.yaw), sp = Math.sin(view.pitch), cp = Math.cos(view.pitch);
  const bx = cp * sy, by = sp, bz = cp * cy;
  const t = view.target || [0, 0, 0], dist = view.dist;
  const ex = t[0] + dist * bx, ey = t[1] + dist * by, ez = t[2] + dist * bz;
  const tan = Math.tan(fov / 2);
  const proj = pt => {
    const rx = pt[0] - ex, ry = pt[1] - ey, rz = pt[2] - ez;
    const fwd = -(rx * bx + ry * by + rz * bz); if (!(fwd > 0.08)) return null;
    const xc = rx * cy - rz * sy, yc = -rx * sp * sy + ry * cp - rz * sp * cy;
    const nx = xc / (fwd * tan * aspect), ny = yc / (fwd * tan);
    return { x: map.left + (nx * 0.5 + 0.5) * map.width, y: map.top + (0.5 - ny * 0.5) * map.height, depth: fwd, scale: map.height / (2 * fwd * tan), inside: Math.abs(nx) <= 1.06 && Math.abs(ny) <= 1.08 };
  };
  const out = [];
  for (const h of list) {
    if (!h || h.kind !== 'char' || !h.id) continue;
    const mid = proj([h.x, h.y * 0.56, h.z]); if (!mid) continue;
    const head = proj([h.x, h.y + 0.12, h.z]) || mid;
    const foot = proj([h.x, 0.05, h.z]);
    if (!mid.inside && !head.inside && !(foot && foot.inside)) continue;
    const bodyH = foot ? Math.hypot(head.x - foot.x, head.y - foot.y) : mid.scale * 2.1;
    out.push({ id: h.id, x: mid.x, y: mid.y, topX: head.x, topY: head.y, footX: foot ? foot.x : mid.x, footY: foot ? foot.y : mid.y,
      rx: Math.max(20, Math.max(bodyH * 0.26, mid.scale * 0.48)), ry: Math.max(30, bodyH * 0.60), depth: mid.depth });
  }
  out.sort((a, b) => a.depth - b.depth);
  return out;
}
function pickHit(hits, x, y) {
  let best = null, bestD = 1;
  for (const h of hits) {
    const dx = (x - h.x) / h.rx, dy = (y - h.y) / h.ry, d = dx * dx + dy * dy;
    if (d <= 1 && (!best || d < bestD - 1e-6 || (Math.abs(d - bestD) <= 1e-6 && h.depth < best.depth))) { best = h; bestD = d; }
  }
  return best ? best.id : null;
}

/* ---------- character tooltip ---------- */
function ensureTip() {
  if (UI.tip.el && UI.tip.el.isConnected) return UI.tip.el;
  const el = document.createElement('div'); el.id = 'eg-tip'; el.className = 'tip hidden'; el.setAttribute('role', 'tooltip');
  el.innerHTML = '<span class="tip-arrow" aria-hidden="true"></span><div class="tip-card"></div>';
  document.body.appendChild(el);
  const card = el.querySelector('.tip-card');
  el.addEventListener('pointerenter', () => { UI.tip.over = true; });
  el.addEventListener('pointerleave', () => { UI.tip.over = false; if (!UI.tip.pinned && !UI.pointer.onScene) hideTip(); });
  el.addEventListener('pointerdown', e => e.stopPropagation());
  el.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation();
    const id = UI.tip.id; if (!id) return;
    if (e.target.closest('[data-tip-close]')) { sfx('back'); UI.tip.pinned = null; hideTip(); return; }
    if (e.target.closest('[data-tip-dossier]')) { const c = charById(id) || LORE[id] || { id }; UI.tip.pinned = null; hideTip(); openModal(c.role === 'extra' ? 'Dossier' : 'Dossier', c.name || id, charDossierHtml(charById(id) || { id, name: c.name }, LORE[id] || {})); return; }
    if (!UI.tip.pinned) { sfx('paper'); UI.tip.pinned = id; UI.tip.keep = id; renderTip(id); }
  });
  UI.tip.el = el; UI.tip.card = card;
  return el;
}
function hideTip() {
  const t = UI.tip; if (t.el) t.el.classList.add('hidden');
  t.id = null; t.hover = null; t.keep = null; t.key = ''; t.left = null; t.top = null; t.side = ''; t.arrow = '';
  const gl = document.querySelector('#stage-wrap .eg-tav-gl'); if (gl) gl.classList.remove('over-char');
}
function renderTip(id) {
  const c = charById(id) || { id, name: (LORE[id] && LORE[id].name) || id };
  const l = LORE[id] || {};
  const expanded = UI.tip.pinned === id;
  const key = [id, expanded ? 'x' : 'c', c.name, c.archetype, c.station, c.location, c.status, c.mode, c.affect && c.affect.trust, c.affect && c.affect.suspicion, c.affect && c.affect.anger, c.affect && c.affect.fear, c.affect && c.affect.desire, c.personalGoal && c.personalGoal.progress, c.currentActivity, c.plan && c.plan.active, c.plan && c.plan.done, c.strikes].join('|');
  const el = ensureTip();
  if (UI.tip.key !== key) {
    const role = c.archetype || c.station || l.line || '';
    const p = portraitOf(id);
    if (!expanded) {
      UI.tip.card.innerHTML = `<div class="tip-head"><div class="tip-portrait"><img src="${esc(p)}" alt="" onerror="this.style.visibility='hidden'"></div><div class="tip-txt"><b class="tip-name">${esc(c.name || l.name || id)}</b><span class="tip-sub">${esc(role)}</span></div><span class="tip-hint">Details</span></div>`;
      el.dataset.mode = 'compact';
    } else {
      const facts = charFacts(c, l).slice(0, 4).map(([k, v]) => `<div class="tip-fact"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
      const activity = c.currentActivity ? `<div class="tip-activity"><b>Now:</b> ${esc(c.currentActivity)}</div>` : '';
      const goal = c.personalGoal ? `<div class="tip-activity"><b>Wants:</b> ${esc(c.personalGoal.text)}${c.personalGoal.achieved ? ' — achieved' : ''}</div><div class="tip-bar-row" style="margin-top:5px"><span class="k">Goal</span><span class="track"><i class="warm" style="width:${Math.max(0, Math.min(100, Number(c.personalGoal.progress) || 0))}%"></i></span><span class="v">${esc(String(c.personalGoal.progress || 0))}</span></div>` : '';
      UI.tip.card.innerHTML = `<div class="tip-head"><div class="tip-portrait"><img src="${esc(p)}" alt="" onerror="this.style.visibility='hidden'"></div><div class="tip-txt"><b class="tip-name">${esc(c.name || l.name || id)}</b><span class="tip-sub">${esc(role)}</span></div><button class="tip-x" type="button" data-tip-close="1" aria-label="Close">&times;</button></div>
        ${l.text ? `<p class="tip-bio">${esc(l.text)}</p>` : ''}
        <div class="tip-facts">${facts}</div>
        <div class="tip-divider"></div>
        <div class="tip-bars">${affectBars(c, 3)}</div>
        ${goal}${activity}
        <div class="tip-foot"><button class="tip-btn" type="button" data-tip-dossier="1">Full dossier</button><span class="tip-esc">Esc</span></div>`;
      el.dataset.mode = 'expanded';
    }
    el.classList.toggle('expanded', expanded);
    el.classList.remove('hidden');
    UI.tip.key = key; UI.tip.w = el.offsetWidth || 240; UI.tip.h = el.offsetHeight || 60; UI.tip.left = null; UI.tip.top = null;
  }
  el.classList.remove('hidden');
  el.dataset.char = id;
  return expanded;
}
function placeTip(hit, expanded) {
  const el = UI.tip.el, w = UI.tip.w || 240, h = UI.tip.h || 60;
  const vw = window.innerWidth || 1280, vh = window.innerHeight || 720, m = 10, topMin = 64, bottomMax = vh - 10, gap = 12;
  const ax = hit.topX, ay = Math.max(topMin + 8, hit.topY - 6);
  const cands = [];
  const add = (left, top, pref, side) => cands.push({ left, top, pref, side });
  add(ax - w / 2, ay - gap - h, 0, 'top');
  add(hit.x + hit.rx + gap, ay - h / 2, 1, 'left');
  add(hit.x - hit.rx - gap - w, ay - h / 2, 1.05, 'right');
  add(ax - w / 2, hit.footY + 12, 1.7, 'bottom');
  add(hit.x + hit.rx + gap, ay - h - 4, 0.7, 'left');
  add(hit.x - hit.rx - gap - w, ay - h - 4, 0.75, 'right');
  let best = null, bestScore = Infinity;
  for (const c of cands) {
    const cl = Math.max(m, Math.min(vw - w - m, c.left)), ct = Math.max(topMin, Math.min(bottomMax - h, c.top));
    const shift = Math.abs(cl - c.left) + Math.abs(ct - c.top);
    const score = shift + c.pref * 20;
    if (score < bestScore) { bestScore = score; best = { left: cl, top: ct, side: c.side }; }
  }
  UI.tip.side = best.side;
  if (el.dataset.side !== best.side) el.dataset.side = best.side;
  const L = Math.round(best.left), T = Math.round(best.top);
  if (UI.tip.left !== L) { el.style.left = L + 'px'; UI.tip.left = L; }
  if (UI.tip.top !== T) { el.style.top = T + 'px'; UI.tip.top = T; }
  const arrow = (best.side === 'top' || best.side === 'bottom')
    ? 'x' + Math.round(Math.max(16, Math.min(w - 16, ax - best.left)))
    : 'y' + Math.round(Math.max(16, Math.min(h - 16, ay - best.top)));
  if (UI.tip.arrow !== arrow) {
    if (arrow[0] === 'x') el.style.setProperty('--arrow-x', arrow.slice(1) + 'px'); else el.style.setProperty('--arrow-y', arrow.slice(1) + 'px');
    UI.tip.arrow = arrow;
  }
}
function updateHover() {
  const gl = document.querySelector('#stage-wrap .eg-tav-gl');
  const pinnedId = UI.tip.pinned;
  if (UI.journal.open || UI.bag.open || $('modal').classList.contains('hidden') === false || $('ending-card').classList.contains('hidden') === false || !$('chapter-card').classList.contains('hidden')) {
    if (UI.tip.el && !UI.tip.el.classList.contains('hidden')) hideTip();
    return;
  }
  const hits = stageHotspots();
  let hoverId = null;
  if (UI.pointer.onScene && !UI.pointer.dragging && UI.pointer.inside) hoverId = pickHit(hits, UI.pointer.x, UI.pointer.y);
  if (!hoverId && UI.tip.over && UI.tip.keep) hoverId = UI.tip.keep;
  if (hoverId) UI.tip.keep = hoverId;
  UI.tip.hover = hoverId;
  if (gl) gl.classList.toggle('over-char', !!(hoverId && UI.pointer.onScene && !UI.pointer.dragging && !pinnedId));
  const activeId = pinnedId || hoverId;
  if (!activeId) { if (UI.tip.el && !UI.tip.el.classList.contains('hidden')) hideTip(); return; }
  const hit = hits.find(x => x.id === activeId);
  if (!hit) {
    if (pinnedId) { if (UI.tip.el) UI.tip.el.classList.add('hidden'); UI.tip.key = ''; UI.tip.id = null; }
    return;
  }
  const expanded = renderTip(activeId);
  UI.tip.hover = hoverId; UI.tip.id = activeId;
  placeTip(hit, expanded);
}

/* ---------- pointer / keyboard glue for the overlay ---------- */
function bindPointer() {
  window.addEventListener('pointermove', e => {
    const t = e.target;
    const onScene = !!(t && t.classList && t.classList.contains('eg-tav-gl'));
    UI.pointer.x = e.clientX; UI.pointer.y = e.clientY;
    UI.pointer.onScene = onScene;
    UI.pointer.inside = e.clientX >= 0 && e.clientY >= 0 && e.clientX <= window.innerWidth && e.clientY <= window.innerHeight;
    if (onScene) UI.pointer.dragging = (e.buttons & 1) === 1 || (UI.pointer.downT && performance.now() - UI.pointer.downT < 120);
    if (onScene && !UI.pointer.dragging && Math.hypot(e.clientX - UI.pointer.downX, e.clientY - UI.pointer.downY) < 4) UI.tip.over = UI.tip.over || false;
  }, true);
  window.addEventListener('pointerdown', e => {
    const t = e.target; const onScene = !!(t && t.classList && t.classList.contains('eg-tav-gl'));
    if (onScene) { UI.pointer.downX = e.clientX; UI.pointer.downY = e.clientY; UI.pointer.downT = performance.now(); UI.pointer.dragging = true; }
  }, true);
  window.addEventListener('pointerup', e => {
    const t = e.target; const onScene = !!(t && t.classList && t.classList.contains('eg-tav-gl'));
    const wasSceneDown = UI.pointer.downT && performance.now() - UI.pointer.downT < 600;
    const moved = Math.hypot(e.clientX - UI.pointer.downX, e.clientY - UI.pointer.downY);
    UI.pointer.dragging = false;
    if (onScene && wasSceneDown && moved <= 4 && !e.button) {
      // a click (not an orbit drag) on a character toggles its card; on empty ground it dismisses a pinned card
      const hits = stageHotspots(); const id = pickHit(hits, e.clientX, e.clientY);
      if (id) { const next = UI.tip.pinned === id ? null : id; UI.tip.pinned = next; UI.tip.keep = id; UI.tip.over = false; UI.tip.key = ''; sfx(next ? 'paper' : 'back'); }
      else if (UI.tip.pinned) { UI.tip.pinned = null; hideTip(); sfx('back'); }
    }
    UI.pointer.downT = 0;
  }, true);
  window.addEventListener('pointerleave', () => { UI.pointer.onScene = false; UI.pointer.inside = false; }, true);
  window.addEventListener('blur', () => { UI.pointer.dragging = false; });
}

/* ---------- turn flow ---------- */
async function submitAction(text) {
  if (S.busy || S.pending) return;
  if (!text.trim()) { sfx('back'); return; }
  const action = text.trim().slice(0, 400);
  sfx('stamp');
  S.busy = true; $('act-btn').disabled = true; $('action-input').disabled = true; $('action-input').value = '';
  speechClear(); hideTip();
  const pendingEntry = document.createElement('section'); pendingEntry.className = 'log-entry'; pendingEntry.id = 'pending-entry';
  pendingEntry.innerHTML = `<div class="log-meta">Turn ${(S.view && S.view.turn || 0) + 1}</div><div class="log-player">You: ${esc(action)}</div><p class="log-prose muted">The village considers your move…</p>`;
  $('feed').appendChild(pendingEntry); $('feed').scrollTop = $('feed').scrollHeight;
  const prevView = viewSnapshot(S.view);
  try {
    const digest = (window.EGLivingAdapter && typeof window.EGLivingAdapter.collectDigest === 'function') ? window.EGLivingAdapter.collectDigest() : undefined;
    const res = await api('/api/turn', { sessionId: S.sessionId, action, turnId: 't-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), ...(digest ? { digest } : {}) });
    pendingEntry.remove();
    renderTurn(res, { prevView });
    if (window.EGLivingAdapter && typeof window.EGLivingAdapter.saveCheckpoint === 'function') window.EGLivingAdapter.saveCheckpoint(S.sessionId);
  } catch (e) {
    pendingEntry.remove();
    if (e.data && e.data.view) { S.view = e.data.view; syncTavernStage(S.view); renderHud(S.view); }
    if (e.data && e.data.pending) { showPending({ stage: 'characters', failedCharacters: [], error: e.message }); }
    toast(e.message, true);
  } finally {
    S.busy = false;
    if (S.view && S.view.phase === 'playing' && !S.pending) { $('act-btn').disabled = false; $('action-input').disabled = false; $('action-input').focus(); }
    else { $('act-btn').disabled = true; $('action-input').disabled = true; }
  }
}
async function retryPendingTurn() {
  if (S.busy || !S.sessionId) return;
  S.busy = true; $('retry-btn').disabled = true; $('retry-btn').textContent = 'Retrying…';
  const prevView = viewSnapshot(S.view);
  try {
    const res = await api('/api/turn/retry', { sessionId: S.sessionId });
    $('pending-box').classList.add('hidden'); S.pending = false;
    renderTurn(res, { prevView });
  } catch (e) { toast(e.message, true); $('pending-box').classList.remove('hidden'); }
  finally {
    S.busy = false; $('retry-btn').textContent = 'Try again'; $('retry-btn').disabled = false;
    if (S.view && S.view.phase === 'playing' && !S.pending && !$('pending-box').off) { $('act-btn').disabled = false; $('action-input').disabled = false; $('action-input').focus(); }
  }
}
const LAST_KEY = 'eg2_last_session';
async function continueSession(id) {
  try {
    const res = await api('/api/resume', { sessionId: id });
    S.sessionId = id; S.view = res.view; S.lastResponse = res.lastResponse || null; S.pending = !!res.view.pending;
    try { localStorage.setItem(LAST_KEY, id); } catch (e) { /* ignore */ }
    showGameScreen();
    $('feed').innerHTML = ''; closeJournal(); closeBag(); closeModal(); setLogOpen(false); clearNotifications(); speechClear(); hideTip();
    const ending = $('ending-card'); ending.classList.add('hidden'); ending.classList.remove('victory', 'defeat', 'neutral');
    if (res.lastResponse && res.lastResponse.turn >= 1) { renderTurn(res.lastResponse, { replay: true }); }
    else { renderOpening(); syncTavernStage(res.view); visualApply(res.view.visual || {}); renderHud(res.view); }
    if (res.sceneCheckpoint && window.EGLivingAdapter && typeof window.EGLivingAdapter.restoreCheckpoint === 'function') setTimeout(() => { try { window.EGLivingAdapter.restoreCheckpoint(res.sceneCheckpoint); } catch (e) { /* ignore */ } }, 1100);
    setQuickActions();
    loadAchievements(); checkAchievements(res.view);
    if (res.view.pending) showPending(res.view.pending);
    if (res.view.phase !== 'playing') {
      $('act-btn').disabled = true; $('action-input').disabled = true;
      if (res.view.ending && !res.lastResponse) showEnding(res.view.ending);
      else if (res.view.ending) setTimeout(() => showEnding(res.view.ending), 500);
    }
  } catch (e) { try { localStorage.removeItem(LAST_KEY); } catch (_) { /* ignore */ } $('continue-btn').classList.add('hidden'); }
}
function enterNewGame(res) {
  S.sessionId = res.sessionId; S.view = res.view; S.lastResponse = null; S.pending = false;
  try { localStorage.setItem(LAST_KEY, res.sessionId); } catch (e) { /* ignore */ }
  showGameScreen();
  $('feed').innerHTML = ''; closeJournal(); closeBag(); closeModal(); setLogOpen(false); clearNotifications(); speechClear(); hideTip();
  $('ending-card').classList.add('hidden'); $('ending-card').classList.remove('victory', 'defeat', 'neutral');
  $('pending-box').classList.add('hidden'); $('act-btn').disabled = false; $('action-input').disabled = false;
  renderOpening(); syncTavernStage(res.view); visualApply(res.view.visual || {}); renderHud(res.view);
  loadAchievements(); checkAchievements(res.view);
  setQuickActions();
  if (res.start && res.start.warnings && res.start.warnings.length) addLog(`<section class="log-entry"><div class="log-meta">Engine notes</div><div class="log-events">${res.start.warnings.map(w => `<div>${esc(w)}</div>`).join('')}</div></section>`);
  if (res.view.ending) showEnding(res.view.ending);
  setTimeout(() => $('action-input').focus(), 60);
}

/* ---------- frame loop: keep anchored tooltip + speech bubbles attached to characters ---------- */
function uiFrame() {
  requestAnimationFrame(uiFrame);
  if (!S.view || $('game-screen').classList.contains('hidden')) return;
  try {
    if (UI.speech.items.length) updateSpeechLayer();
    updateHover();
  } catch (e) { /* keep the scene running even if an overlay hiccups */ }
}

/* ---------- init & event wiring ---------- */
/* ---------- story mode entry: playable generated cases (EGStoryCore + EGStoryRuntime + EGStoryPlay + EGStoryUI) ---------- */
let storyLoadPromise = null;
function loadStoryScripts() {
  if (window.EGStoryUI) return Promise.resolve();
  if (storyLoadPromise) return storyLoadPromise;
  const srcs = ['/scene/story-core.js', '/scene/story-runtime.js', '/scene/story-play.js', '/scene/story-ui.js'];
  storyLoadPromise = srcs.reduce((p, src) => p.then(() => new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.async = false;
    s.onload = () => res();
    s.onerror = () => { storyLoadPromise = null; rej(new Error('Could not load ' + src)); };
    document.head.appendChild(s);
  })), Promise.resolve());
  return storyLoadPromise;
}
const STORY_SAVE_KEY = 'eg2_story_save_v1';
function readStorySave() {
  try {
    const raw = localStorage.getItem(STORY_SAVE_KEY); if (!raw) return null;
    const G = JSON.parse(raw);
    if (!G || G.v !== 1 || !G.run || !G.run.case || !G.run.case.truth) return null;
    return G;
  } catch (e) { return null; }
}
async function startStoryMode(seed, resume) {
  const st = $('start-status'), err = $('start-error');
  try {
    if (err) err.classList.add('hidden');
    if (st) { st.classList.remove('hidden'); st.textContent = resume ? 'Opening the case file…' : 'Unrolling a fresh case file…'; }
    await loadStoryScripts();
    if (st) st.classList.add('hidden');
    if (resume) { if (!window.EGStoryUI.resume()) startStoryMode(seed); return; }
    const diffEl = $('f-diff'); const difficulty = diffEl && /^(forgiving|standard|hardboiled)$/.test(diffEl.value) ? diffEl.value : 'standard';
    window.EGStoryUI.start({ seed: Number(seed) || Number(($('f-seed') && $('f-seed').value) || 0) || 41001, difficulty });
  } catch (e) {
    if (st) st.classList.add('hidden');
    if (err) { err.textContent = e.message; err.classList.remove('hidden'); }
  }
}
function initStoryEntry() {
  if (!document.querySelector('link[data-story-css]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/scene/story-mode.css'; l.dataset.storyCss = '1'; document.head.appendChild(l);
  }
  const actions = document.querySelector('#start-form .start-actions');
  if (!actions || $('story-entry')) return;
  const box = document.createElement('div'); box.id = 'story-entry';
  actions.insertAdjacentElement('afterend', box);
  const paintEntry = () => {
    const saved = readStorySave();
    const label = saved ? ('CONTINUE STORY · #' + (saved.run.seed >>> 0) + ' · ' + (saved.run.verdict ? 'case closed' : 'turn ' + saved.run.turn)) : '';
    box.innerHTML = (saved ? '<button type="button" id="story-continue-btn" class="rbtn rbtn-primary">' + label + '</button>' : '') +
      '<button type="button" id="story-start-btn" class="rbtn">STORY MODE · GENERATED CASE</button>' +
      '<small>Playable case constellation: travel, gates, searches, witnesses, omens and endings — runs offline in the browser, no LLM needed. Your progress is saved in this browser.</small>';
    const b = $('story-start-btn'); if (b) b.addEventListener('click', () => { sfx('confirm'); startStoryMode(); });
    const c = $('story-continue-btn'); if (c) c.addEventListener('click', () => { sfx('confirm'); startStoryMode(undefined, true); });
  };
  paintEntry();
  try {
    const q = new URLSearchParams(location.search);
    const v = q.get('story');
    if (v != null && (v === '' || v === '1' || /^\d+$/.test(v))) {
      const sd = /^\d+$/.test(v) ? Number(v) : undefined;
      setTimeout(() => startStoryMode(sd), 80);
    }
  } catch (e) { /* ignore */ }
}
function initUi() {
  injectIcons();
  const bind = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  bind('retry-btn', 'click', () => { sfx('click'); retryPendingTurn(); });
  bind('chapter-close', 'click', () => { sfx('click'); $('chapter-card').classList.add('hidden'); });
  bind('ending-close', 'click', () => { sfx('click'); $('ending-card').classList.add('hidden'); });
  bind('ending-new', 'click', () => { sfx('confirm'); try { localStorage.removeItem(LAST_KEY); } catch (e) { /* ignore */ } setTimeout(() => location.reload(), 140); });
  bind('log-close', 'click', () => setLogOpen(false));
  bind('btn-log', 'click', () => setLogOpen(!UI.logOpen));
  bind('btn-journal', 'click', () => { if (UI.journal.open) closeJournal(); else openJournal(); });
  bind('btn-bag', 'click', () => { if (UI.bag.open) closeBag(); else openBag(); });
  bind('journal-close', 'click', () => closeJournal());
  bind('bag-close', 'click', () => closeBag());
  bind('modal-close', 'click', () => closeModal());
  bind('sound-toggle', 'click', () => toggleSound());
  for (const id of ['journal-overlay', 'bag-overlay', 'modal']) {
    const el = $(id); if (el) el.addEventListener('click', e => { if (e.target === el) { if (id === 'journal-overlay') closeJournal(); else if (id === 'bag-overlay') closeBag(); else closeModal(); } });
  }
  bind('continue-btn', 'click', () => { sfx('confirm'); continueSession($('continue-btn').dataset.id); });
  // switches & fields on the title screen
  bind('f-bloodsport', 'change', () => sfx($('f-bloodsport').checked ? 'toggle_on' : 'toggle_off'));
  bind('f-diff', 'change', () => sfx('click'));
  const sf = $('start-form');
  if (sf) sf.addEventListener('focusin', e => { const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT') && t.type !== 'checkbox') sfx('hover'); });
  const isTyping = e => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!$('modal').classList.contains('hidden')) { closeModal(); return; }
      if (UI.journal.open) { closeJournal(); return; }
      if (UI.bag.open) { closeBag(); return; }
      if (!$('chapter-card').classList.contains('hidden')) { sfx('back'); $('chapter-card').classList.add('hidden'); return; }
      if (UI.tip.pinned) { sfx('back'); UI.tip.pinned = null; hideTip(); return; }
      if (!$('ending-card').classList.contains('hidden')) { sfx('back'); $('ending-card').classList.add('hidden'); return; }
      if (UI.logOpen) { setLogOpen(false); return; }
      if (UI.tip.el && !UI.tip.el.classList.contains('hidden')) { sfx('back'); hideTip(); return; }
      return;
    }
    if (isTyping(e) || !S.view || $('game-screen').classList.contains('hidden')) return;
    if (e.key === 'j' || e.key === 'J') { if (!e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); if (UI.journal.open) closeJournal(); else openJournal(); } }
    else if (e.key === 'i' || e.key === 'I') { if (!e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); if (UI.bag.open) closeBag(); else openBag(); } }
    else if (e.key === 'l' || e.key === 'L') { if (!e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); setLogOpen(!UI.logOpen); } }
    else if (e.key === 'm' || e.key === 'M') { if (!e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); toggleSound(); } }
  });
  $('action-form').addEventListener('submit', e => { e.preventDefault(); submitAction($('action-input').value); });
  $('start-form').addEventListener('submit', async e => {
    e.preventDefault(); $('start-error').classList.add('hidden');
    sfx('confirm');
    const btn = $('start-btn'); btn.disabled = true; $('start-status').classList.remove('hidden'); $('start-status').textContent = 'Building the village and calling the Start Agent (≤10s)…';
    const cfg = { godEntity: $('f-god').value, persona: $('f-persona').value, difficulty: $('f-diff').value, maxChars: Number($('f-chars').value), seed: Number($('f-seed').value), bloodsport: $('f-bloodsport').checked, language: 'English', castMode: 'full', budgetUSD: 1 };
    try {
      const res = await api('/api/start', { config: cfg });
      $('start-status').classList.add('hidden'); enterNewGame(res);
    } catch (err) { $('start-status').classList.add('hidden'); $('start-error').textContent = err.message; $('start-error').classList.remove('hidden'); sfx('error'); }
    finally { btn.disabled = false; }
  });
  updateSoundToggle();
  window.addEventListener('resize', () => { UI.speech.obsAt = 0; UI.speech.measureDirty = true; UI.tip.key = ''; UI.tip.left = null; UI.tip.top = null; });
  window.addEventListener('scroll', () => { UI.speech.obsAt = 0; }, true);
  bindPointer();
  initStoryEntry();
  requestAnimationFrame(uiFrame);
  (async () => {
    try { const h = await api('/api/health'); if (!h.hasLLM) { $('start-status').classList.remove('hidden'); $('start-status').textContent = 'No OpenCode API key detected — character agents and Director have no fallback until a key is configured.'; } } catch (e) { /* ignore */ }
    try {
      const id = localStorage.getItem(LAST_KEY);
      if (id && /^eg2-[a-z0-9]+$/.test(id)) {
        const chk = await api('/api/resume', { sessionId: id });
        if (chk && chk.ok) { $('continue-btn').dataset.id = id; $('continue-btn').textContent = 'Continue last story · turn ' + chk.view.turn + (chk.view.pending ? ' · needs retry' : ''); $('continue-btn').classList.remove('hidden'); }
      }
    } catch (e) { try { localStorage.removeItem(LAST_KEY); } catch (_) { /* ignore */ } }
  })();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUi, { once: true }); else initUi();

// test / debug handle
window.__elderglenV2 = { S, UI, api, openJournal, closeJournal, openBag, closeBag, openModal, closeModal, notify, clearNotifications, speechShow, speechClear, showEnding, showChapter, renderTurn, announceTurn, viewSnapshot, checkAchievements, stageHotspots, enterNewGame, continueSession, renderJournal, renderBag, setQuickActions, sfx, toggleSound };
