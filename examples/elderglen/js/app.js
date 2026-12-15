// Elderglen on Ink Studio — client: live Ink Studio dioramas + game UI + DM/character orchestration front-end.
import { createRenderer } from '../../../webgl.mjs';

const D = window.EGData;
const $ = id => document.getElementById(id);
const GFX = window.EGGraphics;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtUSD = v => '$' + (Math.abs(v) >= 0.01 ? v.toFixed(4) : v.toFixed(5));
const fmtInt = n => Number(n || 0).toLocaleString('en-US');
const fmtTok = n => { n = Number(n || 0); return n >= 1000000 ? (n / 1e6).toFixed(2) + 'M' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n); };
const locName = id => (D.LOCATIONS.find(l => l.id === id) || { name: id }).name;
const locShort = id => (D.LOCATIONS.find(l => l.id === id) || { short: id }).short;
const MOVE_TO = { tavern: 'tavern', stables: 'stables', herbalist_shack: "herbalist's shack", lord_castle: "Lord's Castle", village_square: 'village square', forest: 'forest' };
const charById = id => (S.view && S.view.chars.find(c => c.id === id)) || null;
const portraitOf = id => { const c = charById(id); return c ? c.portrait : 'assets/portraits/player.png'; };

const S = { view: null, board: null, ledger: null, sessionId: null, busy: false, activeLoc: null, chapterShown: 0, bootWarnings: [], lastReport: null, health: null, timerId: null };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(path, body) {
  const res = await fetch(path, { method: body === undefined ? 'GET' : 'POST', headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  let data = null;
  try { data = await res.json(); } catch { data = { error: 'Server returned an unexpected response (' + res.status + ')' }; }
  if (!res.ok) { const err = new Error(data.error || ('Request failed (' + res.status + ')')); err.data = data; err.status = res.status; throw err; }
  return data;
}
function toast(text, cls = '') {
  const el = document.createElement('div'); el.className = 'toast ' + cls; el.textContent = text;
  $('toasts').appendChild(el); setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .4s'; setTimeout(() => el.remove(), 420); }, 4200);
}

// ============================================================
//  INK STUDIO STAGE — live WebGL dioramas
// ============================================================
const stage = {
  canvas: $('stage'), renderer: null, gl: null, glInfo: null, scenes: null, cache: new Map(), world: null, viewWorld: null,
  sceneId: null, wantLoc: null, building: null, cam: null, home: null, drag: null, t: 0, last: 0, lastRafAt: 0,
  lastFrameAt: 0, frameMs: 0, cpuUpdateMs: 0, cpuSubmitMs: 0, fpsShownAt: 0, needsUpload: true, failed: new Set(),
  compat: null, fallback: false, pointer: { x: 0, y: 0, inside: false },
  frameSamples: [], lastProfile: null, bufferLogged: '', adaptive: { acc: 0, count: 0, bad: 0, good: 0 }
};

function getScenes() {
  if (!stage.scenes) {
    if (typeof window.elderglenScenes !== 'function') throw new Error('Elderglen scenes script did not load');
    const extra = {};
    try { if (typeof SpriteSurface !== 'undefined') extra.SpriteSurface = SpriteSurface; if (typeof TexturedSurface !== 'undefined') extra.TexturedSurface = TexturedSurface; } catch (e) { /* optional */ }
    stage.scenes = window.elderglenScenes({ KIT, makeBuilder, makeSculpt, PixelLook, ...extra });
  }
  return stage.scenes;
}
function ensureRenderer() {
  if (stage.renderer) return stage.renderer;
  stage.renderer = createRenderer(stage.canvas, {
    toolkit: { KIT, makeBuilder, makeSculpt, PixelLook },
    onCompatibility: v => { stage.compat = v; }
  });
  const gl = stage.canvas.getContext('webgl2');
  stage.gl = gl;
  if (gl) {
    let gpu = 'unavailable';
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    } catch { /* masked */ }
    stage.glInfo = { gpu: String(gpu), vendor: String(gl.getParameter(gl.VENDOR)), version: String(gl.getParameter(gl.VERSION)) };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) stage.glInfo.unmaskedVendor = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL));
  }
  logDrawingBuffer(true);
  return stage.renderer;
}
// Map a pointer event to the drawing buffer's internal pixels, accounting for CSS scaling and object-fit letterboxing.
function canvasPoint(clientX, clientY) {
  const cv = stage.canvas, r = cv.getBoundingClientRect();
  const pw = cv.width || 1, ph = cv.height || 1, aspect = pw / ph;
  let cw = r.width, ch = r.height, ox = 0, oy = 0;
  if (r.width / Math.max(1, r.height) > aspect) { cw = r.height * aspect; ox = (r.width - cw) / 2; }
  else { ch = r.width / aspect; oy = (r.height - ch) / 2; }
  return { x: ((clientX - r.left - ox) / Math.max(1, cw)) * pw, y: ((clientY - r.top - oy) / Math.max(1, ch)) * ph,
    cssWidth: r.width, cssHeight: r.height, inside: clientX >= r.left + ox && clientX <= r.left + ox + cw && clientY >= r.top + oy && clientY <= r.top + oy + ch };
}
// Keep the WebGL backing store at the selected internal size (1280x720 by default) regardless of CSS size,
// browser zoom, fullscreen transitions or devicePixelRatio.
function enforceDrawingBuffer() {
  if (!GFX) return;
  const px = GFX.pixels(), cv = stage.canvas;
  if (cv.width !== px.width) cv.width = px.width;
  if (cv.height !== px.height) cv.height = px.height;
  logDrawingBuffer(false);
}
function logDrawingBuffer(force) {
  const cv = stage.canvas, gl = stage.gl;
  const px = GFX ? GFX.pixels() : { width: cv.width, height: cv.height };
  const actual = gl ? `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}` : `${cv.width}x${cv.height}`;
  const target = `${cv.width}x${cv.height}`;
  const key = actual + '|' + target + '|' + px.width + 'x' + px.height;
  if (!force && key === stage.bufferLogged) return;
  stage.bufferLogged = key;
  console.info(`[Elderglen] drawing buffer ${actual} (canvas ${target}, target ${px.width}x${px.height}, CSS ${cv.clientWidth}x${cv.clientHeight}, DPR ${window.devicePixelRatio || 1})`);
}
function showStageOverlay(text) { $('stage-overlay-text').textContent = text; $('stage-overlay').classList.remove('hidden'); }
function hideStageOverlay() { $('stage-overlay').classList.add('hidden'); }
function updatePlate(locId) {
  const loc = D.LOCATIONS.find(l => l.id === locId);
  $('stage-loc-name').textContent = loc ? loc.name : '';
  const present = S.view ? S.view.chars.filter(c => c.present && c.location === locId) : [];
  const here = S.view && S.view.player.location === locId;
  const who = present.length ? present.map(c => c.name.split(' ')[0]).join(', ') : 'no one else';
  $('stage-loc-sub').textContent = (here ? 'You are here' : 'Looking ahead — not here yet') + ' · ' + who;
}
function useFallbackImage(locId) {
  stage.fallback = true; stage.world = null; stage.sceneId = locId;
  stage.canvas.style.display = 'none';
  $('stage-wrap').style.background = `#0a0d12 url(assets/locations/${locId}.png) center/cover no-repeat`;
  $('stage-wrap').style.imageRendering = 'pixelated';
  hideStageOverlay();
}
function clearFallback() {
  if (!stage.fallback) return; stage.fallback = false;
  stage.canvas.style.display = 'block'; $('stage-wrap').style.background = '';
}
// A shallow view of the baked world with atmosphere volumes filtered by Graphics settings. Cloned only when a
// setting changes (or a world is applied), so its identity stays stable between frames for the renderer's cache.
function viewWorldFor(world) {
  const mode = GFX ? GFX.state.atmosphere : 'full';
  const volumes = world.atmosphere || [];
  if (mode === 'full' || !volumes.length) return world;
  const atmosphere = mode === 'fog' ? volumes.filter(v => v.type === 'fog') : [];
  return { ...world, atmosphere };
}
function refreshStageWorld() {
  if (!stage.world) { stage.viewWorld = null; return; }
  stage.viewWorld = viewWorldFor(stage.world);
  stage.needsUpload = true;
}
// Mirrors the renderer's main opaque-mode exclusions: when the sort-free path cannot run, a still camera lets the
// renderer reuse its old depth order instead of sorting every frame.
function orderFreeAvailable(world) {
  if (!world) return false;
  const look = world.look || {};
  return !(world.spriteSurfaces || world.meshes?.length || world.reliefLOD?.length || world.surfaceDecals || world.opticalSplats || world.glass ||
    world.water?.count || look.cutaway || look.pbrMaterials || look.coverageAware || look.coverageVote || look.coverageFilter ||
    look.afterimages || look.reconstruction);
}
function applyWorld(locId) {
  const world = stage.cache.get(locId);
  if (!world) return;
  clearFallback();
  stage.world = world; stage.sceneId = locId;
  stage.home = { ...world.cam };
  stage.cam = { ...world.cam };
  stage.drag = null;
  stage.viewWorld = viewWorldFor(world);
  syncCast(world, locId);
  stage.needsUpload = true;
  stage.lastFrameAt = 0;
  if (world.anim && world.anim.rows) world.anim.rows.fill(0);
  hideStageOverlay();
}
function syncCast(world, locId) {
  if (!world || typeof world.direct !== 'function' || !S.view) return;
  const list = S.view.chars.filter(c => c.present && c.location === locId).map(c => ({ id: c.id, mood: c.mood || 'calm' }));
  world.direct(list);
  if (stage.world === world) stage.needsUpload = true;
}
async function showLocation(locId) {
  if (!D.LOCATION_IDS.includes(locId)) locId = 'tavern';
  S.activeLoc = locId;
  stage.wantLoc = locId;
  renderTabs(); updatePlate(locId);
  if (stage.sceneId === locId && stage.world) return;
  if (stage.failed.has(locId)) { useFallbackImage(locId); return; }
  if (stage.cache.has(locId)) { applyWorld(locId); return; }
  if (stage.building === locId) return;
  stage.building = locId;
  showStageOverlay('Sculpting ' + locName(locId) + ' in ink…');
  await sleep(30); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  try {
    const scene = getScenes()[locId];
    const opts = (scene.id === 'tavern' || scene.id === 'village_square') && S.view ? { actors: S.view.chars.filter(c => c.present && c.location === locId).map(c => ({ id: c.id, mood: c.mood || 'calm' })) } : undefined;
    const world = scene.build(scene.seed, opts);
    stage.cache.set(locId, world);
    if (stage.wantLoc === locId) applyWorld(locId);
  } catch (e) {
    console.error('scene build failed', e);
    stage.failed.add(locId);
    if (stage.wantLoc === locId) useFallbackImage(locId);
    toast('Ink Studio could not build ' + locName(locId) + ': ' + e.message, 'error');
  } finally {
    stage.building = null;
    if (stage.wantLoc !== locId) showLocation(stage.wantLoc);
    else if (stage.sceneId === locId) hideStageOverlay();
  }
}
function initStageEvents() {
  const cv = stage.canvas;
  cv.addEventListener('pointerdown', e => {
    if (!stage.cam) return;
    stage.drag = { x: e.clientX, y: e.clientY, yaw: stage.cam.yaw, pitch: stage.cam.pitch };
    cv.setPointerCapture(e.pointerId); cv.focus();
  });
  cv.addEventListener('pointermove', e => {
    const p = canvasPoint(e.clientX, e.clientY);
    stage.pointer = { x: p.x, y: p.y, inside: p.inside };
    if (!stage.drag || !stage.cam) return;
    stage.cam.yaw = stage.drag.yaw - (e.clientX - stage.drag.x) * 0.006;
    stage.cam.pitch = Math.max(-0.05, Math.min(1.15, stage.drag.pitch + (e.clientY - stage.drag.y) * 0.005));
    stage.cam.manual = true;
  });
  cv.addEventListener('pointerleave', () => { stage.pointer.inside = false; });
  const end = () => { stage.drag = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('lostpointercapture', end);
  cv.addEventListener('wheel', e => {
    if (!stage.cam || !stage.home) return;
    e.preventDefault();
    stage.cam.dist = Math.max(stage.home.dist * 0.55, Math.min(stage.home.dist * 1.7, stage.cam.dist * Math.exp(e.deltaY * 0.0012)));
    stage.cam.manual = true;
  }, { passive: false });
  $('orbit-reset').addEventListener('click', () => { if (stage.home) { stage.cam = { ...stage.home }; } });
}
const GFX_DEFAULT = { fps: 60, opaque: true, atmosphere: 'full', drift: true, cull: true, minRadius: 0, minAlpha: 0, supportRadius: 3, profile: false, adaptive: false };
function percentile(sorted, q) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))))];
}
function updatePerfOverlay() {
  const el = $('perf-overlay'); if (!el) return;
  const g = GFX ? GFX.state : GFX_DEFAULT;
  if (!g.profile || !stage.world) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const cv = stage.canvas, gl = stage.gl, p = stage.lastProfile || {};
  const sorted = stage.frameSamples.slice().sort((a, b) => a - b), n = sorted.length;
  const avg = n ? sorted.reduce((a, b) => a + b, 0) / n : 0;
  const p50 = percentile(sorted, 0.5), p95 = percentile(sorted, 0.95), p99 = percentile(sorted, 0.99);
  const fps = avg ? 1000 / avg : 0;
  const f = v => (v == null || !Number.isFinite(Number(v))) ? 'n/a' : (Math.round(Number(v) * 10) / 10).toFixed(1);
  const actualW = gl ? gl.drawingBufferWidth : cv.width, actualH = gl ? gl.drawingBufferHeight : cv.height;
  const gpu = (stage.glInfo && stage.glInfo.gpu) || 'n/a';
  const lines = [
    `<b>${f(fps)} fps</b>   frame ${f(avg)} ms   P50 ${f(p50)}   P95 ${f(p95)}   P99 ${f(p99)}`,
    `CPU update ${f(stage.cpuUpdateMs)} ms   CPU submit ${f(stage.cpuSubmitMs)} ms   GPU ${p.gpuMs != null ? f(p.gpuMs) + ' ms' : 'n/a (timer query unavailable)'}`,
    `sort ${f(p.sortMs)} ms   upload ${f(p.uploadMs)} ms (${p.uploadBytes ? Math.round(p.uploadBytes / 1024) + ' KiB' : '0'})   draw calls ${p.drawCalls ?? '—'}   mode ${p.mode || '—'}`,
    `splats ${p.splats ?? 0} total   ${p.visibleSplats ?? p.splats ?? 0} visible   ${p.culledSplats ?? 0} culled   ${p.submittedSplats ?? 0} submitted`,
    `buffer ${actualW}×${actualH}   CSS ${cv.clientWidth}×${cv.clientHeight}   DPR ${f(window.devicePixelRatio || 1)}   target ${g.resolution}p`,
    `GPU ${esc(gpu)}`,
    `cull ${g.cull ? 'on' : 'off'}   minR ${g.minRadius}px   minAlpha ${g.minAlpha ? '1/' + Math.round(1 / g.minAlpha) : 'off'}   support ${g.supportRadius}σ   adaptive ${g.adaptive ? 'on' : 'off'}   warning: canvas is ${cv.width}×${cv.height}`
  ];
  const html = lines.join('\n');
  if (html !== stage.perfHtml) { stage.perfHtml = html; el.innerHTML = html; }
}
function adaptQuality(ms) {
  const g = GFX ? GFX.state : null, a = stage.adaptive;
  if (!g || !g.adaptive) { a.acc = 0; a.count = 0; a.bad = 0; a.good = 0; return; }
  a.acc += ms; a.count++;
  if (a.acc < 1000) return;
  const avg = a.acc / a.count; a.acc = 0; a.count = 0;
  if (avg > 20) { a.bad++; a.good = 0; } else { a.bad = 0; if (avg < 17) a.good++; else a.good = 0; }
  const list = GFX.FALLBACKS, idx = list.indexOf(GFX.pixels().width);
  if (a.bad >= 2 && idx >= 0 && idx < list.length - 1) { GFX.setResolution(list[idx + 1]); a.bad = 0; a.good = 0; }
  else if (a.good >= 5 && idx > 0) { GFX.setResolution(list[idx - 1]); a.good = 0; a.bad = 0; }
}
function stageFrame(now) {
  requestAnimationFrame(stageFrame);
  if (window.__egPause) return; // dev/automation hook
  if ($('game-screen').classList.contains('hidden')) return;
  syncInputLock(); // self-healing: the prompt must never stay disabled while the game is waiting for the player
  if (!stage.world || stage.fallback) return;
  const gfx = GFX ? GFX.state : GFX_DEFAULT;
  const interval = 1000 / Math.max(15, Number(gfx.fps) || 60) - 4;
  if (stage.last && now - stage.last < interval) return;
  const rafMs = stage.lastRafAt ? now - stage.lastRafAt : 0;
  stage.lastRafAt = now;
  const dt = Math.min(0.05, stage.last ? (now - stage.last) / 1000 : 0.016); stage.last = now;
  if (!stage.drag) stage.t += dt;
  const updateStart = performance.now();
  const world = stage.world;
  // Only advance the puppet stage when a cast is actually directed; an undirected world stays in its baked rest pose.
  let changedRows;
  if (world.castDriven && world.anim && typeof world.anim.update === 'function') {
    world.anim.update(dt, stage.t);
    const flags = world.anim.rows;
    if (flags) {
      let rows = null;
      for (let i = 0; i < flags.length; i++) if (flags[i]) { (rows || (rows = [])).push(i); flags[i] = 0; }
      if (rows) changedRows = rows;
    }
  }
  if (stage.needsUpload) { stage.needsUpload = false; changedRows = undefined; }
  else if (changedRows === undefined) changedRows = [];
  // posed scene meshes (the imported ink cast) change every frame even when no splat row does: redraw fully
  if (world.inkActors && Object.keys(world.inkActors).length) changedRows = undefined;
  // gentle idle orbit so the diorama feels alive (skipped when the sort-free path cannot run, so the order is reused)
  const drift = gfx.drift !== false && (gfx.opaque === false || orderFreeAvailable(world));
  const home = stage.home, cam = stage.cam;
  const yaw = stage.drag ? cam.yaw : home.yaw + (drift ? Math.sin(stage.t * 0.22) * 0.10 : 0);
  const pitch = cam.pitch + (stage.drag || !drift ? 0 : Math.sin(stage.t * 0.17) * 0.012);
  const pixels = GFX ? GFX.pixels() : { width: 1280, height: 720 };
  const profileOn = !!gfx.profile;
  const updateMs = performance.now() - updateStart;
  try {
    if (!stage.renderer) ensureRenderer();
    const submitStart = performance.now();
    stage.renderer.render(stage.viewWorld || world, {
      width: pixels.width, height: pixels.height, time: stage.t, colored: false,
      dither: world.dither == null ? 0 : world.dither,
      damp: false, stepAnimation: false, camera: { target: cam.target, dist: cam.dist, yaw, pitch },
      atmosphere: (gfx.atmosphere || 'full') !== 'off',
      opaque: gfx.opaque !== false,
      cull: gfx.cull !== false,
      minProjectedRadius: gfx.minRadius || 0,
      minAlpha: gfx.minAlpha || 0,
      supportRadius: gfx.supportRadius || 3,
      patterned: gfx.patterns !== false,
      lightShape: gfx.lightShape !== false,
      edges: gfx.edges !== false,
      spriteSurfaces: gfx.surfaces !== false,
      profile: profileOn,
      ...(profileOn ? { onProfile: p => { stage.lastProfile = p; } } : {}),
      ...(changedRows !== undefined ? { changedRows } : {})
    });
    const submitMs = performance.now() - submitStart;
    stage.cpuUpdateMs = stage.cpuUpdateMs ? stage.cpuUpdateMs * 0.85 + updateMs * 0.15 : updateMs;
    stage.cpuSubmitMs = stage.cpuSubmitMs ? stage.cpuSubmitMs * 0.85 + submitMs * 0.15 : submitMs;
    if (rafMs > 0 && rafMs < 5000) {
      stage.frameSamples.push(rafMs);
      if (stage.frameSamples.length > 240) stage.frameSamples.shift();
      stage.frameMs = stage.frameMs ? stage.frameMs * 0.88 + rafMs * 0.12 : rafMs;
    }
    stage.lastFrameAt = now;
    logDrawingBuffer(false);
    adaptQuality(rafMs || 16.7);
    if (now - stage.fpsShownAt > 100) {
      stage.fpsShownAt = now;
      const readout = document.getElementById('gfx-fps');
      if (readout) readout.textContent = stage.frameMs ? Math.round(1000 / stage.frameMs) + ' fps' : '—';
      updatePerfOverlay();
    }
  } catch (e) {
    console.error('stage render failed', e);
    stage.failed.add(stage.sceneId);
    useFallbackImage(stage.sceneId);
  }
}

// ============================================================
//  START SCREEN
// ============================================================
function renderStartCast() {
  const html = D.CORE.map(c => `<div class="sc" title="${esc(c.front)}"><img src="${c.portrait}" alt=""><span>${esc(c.name)}</span></div>`).join('');
  $('start-cast').innerHTML = html;
}
function updateStartSlider() {
  const n = Number($('f-chars').value), extras = n - 6;
  $('f-chars-out').textContent = n + ' characters';
  $('f-chars-note').textContent = `6 core schemers + ${extras} supporting soul${extras === 1 ? '' : 's'} from the village pool (max 15).`;
}
function setStartLoading(on, label) {
  const btn = $('start-btn');
  btn.disabled = on || !S.health || !S.health.hasKey;
  btn.querySelector('.btn-label').textContent = on ? (label || 'Weaving the village…') : 'Begin the investigation';
  btn.querySelector('.btn-spinner').classList.toggle('hidden', !on);
}
let startTimer = null;
function startQuips(on) {
  const quips = ['The Dungeon Master is drafting a hidden truth…', 'Nine clues are being hidden around the village…', 'The cast is being given secrets to protect…', 'Still writing — a big cast takes a few more seconds…'];
  let i = 0; clearInterval(startTimer);
  if (!on) return;
  startTimer = setInterval(() => { i = (i + 1) % quips.length; const el = $('start-btn').querySelector('.btn-label'); if (el) el.textContent = quips[i]; }, 5000);
}

async function doStart(e) {
  if (e) e.preventDefault();
  if (S.busy) return;
  $('start-error').classList.add('hidden');
  const config = {
    godEntity: $('f-god').value.trim(), persona: $('f-persona').value.trim(), language: $('f-language').value.trim() || 'English',
    difficulty: $('f-difficulty').value, maxChars: Number($('f-chars').value), budgetUSD: Number($('f-budget').value) || 1,
    seed: $('f-seed').value === '' ? null : Number($('f-seed').value), castMode: $('f-castmode').value
  };
  S.busy = true; setStartLoading(true); startQuips(true);
  try {
    const data = await api('/api/start', { config });
    startQuips(false);
    enterGame(data);
    if (data.bootWarnings && data.bootWarnings.length) toast('The engine adjusted the DM\'s boot: ' + data.bootWarnings[0], 'gold');
  } catch (err) {
    startQuips(false);
    const el = $('start-error'); el.textContent = err.message; el.classList.remove('hidden');
  } finally {
    S.busy = false; setStartLoading(false);
    // enterGame() may have rendered while the boot was still marked busy: re-sync the prompt now that it is not
    if (S.view && !$('game-screen').classList.contains('hidden')) { syncInputLock(); if (S.view.phase === 'playing') $('action-input').focus(); }
  }
}

// The prompt is editable exactly when a turn may be submitted: not while a turn/boot is in flight, not after the story ended.
function syncInputLock() {
  const lock = !!(S.busy || !S.view || S.view.phase !== 'playing');
  const inp = $('action-input'), btn = $('act-btn');
  if (!inp || !btn) return lock;
  if (inp.disabled !== lock) inp.disabled = lock;
  if (btn.disabled !== lock && !S.busy) btn.disabled = lock; // while busy the button keeps its spinner state
  return lock;
}

function enterGame(payload) {
  S.busy = false; // a finished boot/resume is not a turn in flight — otherwise renderAll() would lock the prompt
  S.view = payload.view; S.board = payload.board; S.ledger = payload.ledger; S.sessionId = payload.view.sessionId;
  S.chapterShown = payload.view.chronicle.chapters.length;
  try { localStorage.setItem('elderglen-session', S.sessionId); } catch { /* private mode */ }
  $('start-screen').classList.add('hidden');
  $('ending-overlay').classList.add('hidden');
  $('game-screen').classList.remove('hidden');
  $('action-input').value = '';
  stage.sceneId = null; stage.world = null;  // make sure the stage rebuilds/rebinds cleanly
  renderAll();
  $('feed').scrollTop = 0;
  requestAnimationFrame(() => { showLocation(S.view.player.location); if (stage.world) { stage.t = 0; } });
  setTimeout(() => $('action-input').focus(), 80);
}
function applyPayload(payload) {
  S.view = payload.view; S.board = payload.board; S.ledger = payload.ledger;
  renderAll();
}

// ============================================================
//  RENDERING
// ============================================================
function renderAll() {
  if (!S.view) return;
  renderTopbar(); renderTabs(); renderFeed(); renderSide(); renderChips(); updatePlate(S.view.player.location);
  const latest = S.view.log[S.view.log.length - 1];
  if (stage.world && stage.sceneId) syncCast(stage.world, stage.sceneId);
  renderSkillBanner(latest && latest.skillCheck, S.view.phase !== 'playing');
  syncInputLock();
  if (S.view.phase === 'over' && S.view.ending) showEnding();
}
function renderTopbar() {
  const v = S.view;
  $('dm-line').innerHTML = `<b>${esc(v.dm.name)}</b> — the ${esc(v.dm.curse || 'watching')} god of this tale · ${esc(v.dm.tone || '')}`;
  const l = S.ledger;
  const pill = $('cost-pill');
  if (l) {
    const used = l.totals.allowance, cap = l.budget.capUSD;
    pill.textContent = `${fmtUSD(used)} / $${cap.toFixed(2)} · ${fmtTok(l.totals.totalTokens)} tok`;
    pill.className = 'cost-pill' + (l.budget.blocked ? ' over' : used >= cap * 0.7 ? ' warn' : '');
    pill.title = `Session allowance: ${fmtUSD(used)} of $${cap.toFixed(2)} cap · list cost ${fmtUSD(l.totals.listCost)} · ${l.totals.calls} calls · avg ${fmtUSD(l.avgPerTurn)}/turn`;
  } else pill.textContent = '$0.00';
}
function renderTabs() {
  const v = S.view; if (!v) return;
  $('loc-tabs').innerHTML = D.LOCATIONS.map(loc => {
    const present = v.chars.filter(c => c.present && c.location === loc.id);
    const active = S.activeLoc === loc.id;
    const here = v.player.location === loc.id;
    return `<button class="loc-tab${active ? ' active' : ''}" data-loc="${loc.id}" title="${esc(loc.name)}">
      ${here ? '<span class="lt-you"></span>' : ''}
      <span class="lt-name">${esc(loc.short)}</span>
      <span class="lt-sub">${present.length ? esc(present.map(c => c.name.split(' ')[0]).join(', ')) : 'quiet'}</span>
    </button>`;
  }).join('');
  for (const btn of $('loc-tabs').querySelectorAll('.loc-tab')) btn.addEventListener('click', () => {
    const id = btn.dataset.loc;
    showLocation(id);
    if (id !== S.view.player.location && S.view.phase === 'playing' && !S.busy) {
      const inp = $('action-input'); inp.value = `Go to ${MOVE_TO[id] || locName(id)} and `; inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  });
}
const OUTCOME_CLASS = { murder_solved: 'good', truth: 'good', tavern_owned: 'good', village_controlled: 'good', unlock: 'good', tavern: 'good', status: '', game_over: 'bad', betrayal: 'bad', arrest: 'bad', death: 'bad', other: '' };
const EVENT_ICON = { murder_solved: '◆', truth: '✦', tavern_owned: '◆', village_controlled: '◆', unlock: '✦', tavern: '◈', game_over: '☠', betrayal: '✕', arrest: '⛓', status: '•', other: '•' };
function portraitFor(id) { return portraitOf(id); }
function renderFeed() {
  const v = S.view, feed = $('feed');
  const chapters = v.chronicle.chapters || [];
  const cards = [];
  // boot / arrival card
  const boot = v.log[0];
  cards.push(`<article class="turn-card boot-card">
    <div class="tc-head"><span class="tc-turn">Arrival</span><span class="tc-loc">${esc(locName(boot.location))}</span></div>
    <p class="tc-narration">${esc(boot.narration)}</p>
    <p class="tc-action"><b>${esc(v.dm.name)}</b>${esc(v.dm.whisperedDoom)}</p>
  </article>`);
  for (const e of v.log.slice(1)) {
    const ch = chapters.find(c => c.number * v.turnsPerChapter === e.turn);
    if (ch) cards.push(chapterCard(ch));
    cards.push(turnCard(e, v));
  }
  // latest chapter cards whose turn has no log entry seen (e.g. reloaded later)
  for (const ch of chapters) if (!cards.some(html => html.includes('data-chapter="' + ch.number + '"'))) cards.push(chapterCard(ch));
  feed.innerHTML = cards.reverse().join('');
}
function chapterCard(ch) {
  return `<article class="chapter-card" data-chapter="${ch.number}">
    <div class="ch-kicker">Interlude · Chapter ${ch.number}</div>
    <h4>${esc(ch.title)}</h4>
    <p>${esc(ch.summary)}</p>
    ${(ch.highlights || []).length ? `<p class="tc-journal-line">${esc(ch.highlights.join(' · '))}</p>` : ''}
    ${ch.teaser ? `<p class="teaser">${esc(ch.teaser)}</p>` : ''}
  </article>`;
}
function turnCard(e, v) {
  const location = locName(e.location);
  const parts = [];
  parts.push(`<div class="tc-head"><span class="tc-turn">Turn ${e.turn}</span><span class="tc-loc">· ${esc(location)}</span></div>`);
  if (e.action) parts.push(`<p class="tc-action"><b>You</b>${esc(e.action)}</p>`);
  parts.push(`<p class="tc-narration">${esc(e.narration)}</p>`);
  if (e.npcResponses && e.npcResponses.length) {
    parts.push('<div class="tc-responses">' + e.npcResponses.map(r => {
      const c = charById(r.id);
      return `<div class="tc-line"><img src="${portraitFor(r.id)}" alt=""><div class="tl-body"><span class="tl-name">${esc(c ? c.name : r.id)}</span><span class="tl-text">${esc(r.line)}</span></div></div>`;
    }).join('') + '</div>');
  }
  const evHtml = (e.events || []).filter(ev => ev.kind !== 'boot' && ev.kind !== 'other').map(ev => `<div class="tc-event ${OUTCOME_CLASS[ev.kind] || ''}">${EVENT_ICON[ev.kind] || '•'} ${esc(ev.text)}</div>`).join('');
  if (evHtml) parts.push(`<div class="tc-events">${evHtml}</div>`);
  if (e.discoveries && e.discoveries.length) {
    parts.push('<div class="tc-chips">' + e.discoveries.map(id => {
      const c = S.board && S.board.clues.find(x => x.id === id);
      if (!c) return '';
      return `<button class="clue-chip${c.definitive ? ' definitive' : ''}" data-clue="${id}"><span class="cc-cat">${esc(D.CATEGORY_LABEL[c.category])}</span> ${esc(c.fragment || id)}</button>`;
    }).join('') + '</div>');
  }
  const jl = (e.journal || []).filter(j => !/^Clue — /.test(j));
  if (jl.length) parts.push('<div class="tc-journal">' + jl.map(j => `<div class="tc-journal-line">${esc(j)}</div>`).join('') + '</div>');
  const meta = [];
  if (e.skillCheck) meta.push(e.skillCheck.award ? `✧ Roleplay award: ${e.skillCheck.skill}` : `✧ ${e.skillCheck.skill} check · ${e.skillCheck.difficulty}`);
  if (e.discoveries && e.discoveries.length) meta.push(`${e.discoveries.length} clue${e.discoveries.length > 1 ? 's' : ''} found`);
  if (meta.length) parts.push(`<div class="tc-meta">${meta.map(m => `<span>${esc(m)}</span>`).join('')}</div>`);
  return `<article class="turn-card" data-turn="${e.turn}">${parts.join('')}</article>`;
}
function pendingCard(action, elapsed) {
  const el = document.createElement('article');
  el.className = 'turn-card pending'; el.id = 'pending-card';
  el.innerHTML = `<div class="tc-head"><span class="tc-turn">Turn ${S.view.turn + 1}</span><span class="tc-loc">· thinking…</span></div>
    <p class="tc-action"><b>You</b>${esc(action)}</p>
    <div class="thinking-line"><span class="spinner" style="width:16px;height:16px;border-width:2px"></span><span id="pending-text"></span></div>`;
  const feed = $('feed'); feed.insertBefore(el, feed.firstChild); feed.scrollTop = 0;
  return el;
}
function renderSkillBanner(check, hide) {
  const el = $('skill-banner');
  if (!check || hide) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  if (check.award) {
    el.className = 'skill-banner win';
    el.innerHTML = `<b>✧ Roleplay award</b> ${esc(check.skill)} +1 xp${check.xp && check.xp.leveled ? ' · <b>level up → ' + check.xp.value + '</b>' : ''}`;
  } else {
    el.className = 'skill-banner ' + (check.success ? 'win' : 'lose');
    el.innerHTML = `<b>${check.success ? '✓ Success' : '✕ Failure'}</b> ${esc(check.skill)} · ${esc(check.difficulty)} · rolled ${check.roll} vs ${Math.round(check.chance * 100)}%${check.xp && check.xp.leveled ? ' · <b>level up → ' + check.xp.value + '</b>' : check.success ? ' · +1 ' + esc(check.skill) + ' xp' : ''}`;
  }
}
function meterHtml(kind, label, value, max, opts = {}) {
  if (kind === 'trust') {
    const pos = value >= 0, pct = Math.min(100, Math.abs(value) * 100);
    return `<div class="meter trust"><span class="m-label">${label}</span><div class="m-track"><div class="m-fill ${pos ? 'trust-pos' : 'trust-neg'}" style="width:${pct / 2}%"></div></div><span class="m-val">${value >= 0 ? '+' : ''}${value.toFixed(2)}</span></div>`;
  }
  return `<div class="meter ${kind}"><span class="m-label">${label}</span><div class="m-track"><div class="m-fill ${opts.fill || kind}" style="width:${Math.max(0, Math.min(100, (value / max) * 100))}%"></div></div><span class="m-val">${opts.text || (Math.round(value * 100) / 100)}</span></div>`;
}
const TIER_NAMES = { 1: 'mask', 2: 'slip', 3: 'cracked', 4: 'revealed' };
function renderSide() {
  const v = S.view; if (!v) return;
  // turn panel
  $('turn-count').textContent = `${v.turn} / ${v.maxTurns}`;
  $('chapter-label').textContent = 'Chapter ' + Math.min(5, Math.floor(v.turn / v.turnsPerChapter) + 1);
  const chs = v.chronicle.chapters || [];
  $('chapter-title').textContent = chs.length ? '“' + chs[chs.length - 1].title + '”' : 'the first ten turns';
  // room cards
  const here = v.chars.filter(c => c.present);
  $('room-cards').innerHTML = here.length ? here.map(c => {
    const lastNote = (c.revealed && c.revealed.length) ? c.revealed[c.revealed.length - 1].fact : (c.notes && c.notes.length ? c.notes[c.notes.length - 1] : '');
    return `<div class="char-card" data-char="${c.id}">
      <img src="${c.portrait}" alt="">
      <div class="cc-body">
        <div class="cc-name">${esc(c.name)} <span class="tier-tag t${c.tier}">${TIER_NAMES[c.tier]}</span></div>
        <div class="cc-role">${esc(c.role === 'core' ? c.station : c.archetype)}</div>
        ${meterHtml('trust', 'trust', c.trust, 1)}
        ${meterHtml('susp', 'wary', c.suspicion, 1, { fill: 'susp' })}
        ${lastNote ? `<div class="prog-note" style="margin-top:5px">“${esc(lastNote)}”</div>` : ''}
      </div>
    </div>`;
  }).join('') : '<div class="room-empty">No one else is here. Try the tavern — or search the place while you have it to yourself.</div>';
  // progress
  const pr = v.progress, b = S.board;
  const murderPips = pr.murder === 'solved' ? 3 : pr.murder === 'partial' ? 2 : 1;
  const murderNote = pr.murder === 'solved' ? 'The killer is known. The truth is told.' : pr.murder === 'partial' ? 'You have a thread. Find more clues, then confront the killer with at least four.' : 'Gather at least two clues to move this forward.';
  const tavernPips = v.tavernStep === 2 ? 3 : v.tavernStep === 1 ? 2 : 1;
  const tavernNote = v.tavernStep === 2 ? 'The Gilded Ram is yours.' : v.tavernStep === 1 ? 'You hold a stake. Win one more test to own it.' : 'Challenge: ' + (v.challenges.tavernEasy || '');
  const villagePips = v.villageStep === 2 ? 3 : v.villageStep === 1 ? 2 : 1;
  const villageNote = v.flags.villageUnlocked ? 'Challenge: ' + v.challenges.village : 'Locked — solve the murder and own the tavern first. ' + (v.challenges.hardHint || '');
  const cluePills = b.clues.map(c => `<button class="clue-pill${c.found ? (c.definitive ? ' def' : ' found') : ''}" data-clue="${c.id}" title="${c.found ? esc(c.fragment) : 'Undiscovered'}">${c.found ? esc(c.fragment.slice(0, 26)) + (c.fragment.length > 26 ? '…' : '') : '? ' + D.CATEGORY_LABEL[c.category].toLowerCase()}</button>`).join('');
  const skillsHtml = D.SKILLS.map(s => `<div class="skill"><span class="sk-name">${s}</span><span class="sk-pips">${[0, 1, 2, 3, 4].map(i => `<span class="sk-pip${i < v.player.skills[s] ? ' on' : ''}"></span>`).join('')}</span><span style="color:var(--dim);font-size:10px">${v.player.skills[s] >= 5 ? 'max' : (v.player.xp[s] || 0) + '/3 xp'}</span></div>`).join('');
  $('progress-body').innerHTML = `
    <div class="prog-block">
      <div class="prog-head"><span>The Murder</span><span class="prog-state ${pr.murder === 'solved' ? 'done' : pr.murder === 'partial' ? 'mid' : ''}">${pr.murder}</span></div>
      <div class="pips">${[1, 2, 3].map(i => `<span class="pip ${i <= murderPips ? (i === 2 && pr.murder === 'partial' ? 'mid' : 'on') : ''}"></span>`).join('')}</div>
      <div class="prog-note">${murderPips === 2 ? '◈ ' : ''}${esc(murderNote)} <b style="color:var(--gold)">${b.cluesFound.length}/9 clues</b></div>
      <div class="clue-list">${cluePills}</div>
    </div>
    <div class="prog-block">
      <div class="prog-head"><span>The Gilded Ram</span><span class="prog-state ${pr.tavern === 'owned' ? 'done' : pr.tavern === 'partial' ? 'mid' : ''}">${pr.tavern.replace('_', ' ')}</span></div>
      <div class="pips">${[1, 2, 3].map(i => `<span class="pip ${i <= tavernPips ? (i === 2 && tavernPips === 2 ? 'mid' : 'on') : ''}"></span>`).join('')}</div>
      <div class="prog-note">${tavernPips === 2 ? '◈ ' : ''}${esc(tavernNote)}</div>
    </div>
    <div class="prog-block">
      <div class="prog-head"><span>The Village</span><span class="prog-state ${pr.village === 'controlled' ? 'done' : pr.village === 'contested' ? 'mid' : ''}">${pr.village}</span></div>
      <div class="pips">${[1, 2, 3].map(i => `<span class="pip ${i <= villagePips ? (i === 2 && villagePips === 2 ? 'mid' : 'on') : ''}"></span>`).join('')}</div>
      <div class="prog-note">${villagePips === 2 ? '◈ ' : ''}${esc(villageNote)}</div>
    </div>
    <div class="skills-block">${skillsHtml}</div>
    <div class="village-meters">
      ${meterHtml('susp', 'village', v.player.suspicion, 1, { text: Math.round(v.player.suspicion * 100) + '%' })}
      ${meterHtml('heat', 'heat', v.player.heat, 5, { text: v.player.heat + '/5' })}
      ${meterHtml('heat', 'renown', v.player.publicity, 5, { text: v.player.publicity + '/5', fill: 'trust-pos' })}
    </div>`;
  // roster
  $('roster-count').textContent = v.chars.length + ' characters';
  $('roster-grid').innerHTML = v.chars.map(c => {
    const gone = c.status !== 'alive';
    return `<button class="roster-tile${c.present ? ' present' : ''}${gone ? ' gone' : ''}" data-char="${c.id}" title="${esc(c.name)} — ${esc(c.status)}${gone ? '' : ' · ' + esc(locName(c.location))}">
      <img src="${c.portrait}" alt=""><span class="rt-name">${esc(c.name)}</span><span class="rt-loc">${gone ? esc(c.status) : esc(locShort(c.location))}</span>
    </button>`;
  }).join('');
  // chronicle
  $('chronicle-body').innerHTML = chs.length ? chs.slice().reverse().slice(0, 3).map(ch => `<div class="ch-item"><b>Chapter ${ch.number} · ${esc(ch.title)}</b>${esc(ch.summary)}</div>`).join('') : '<div class="none">The chronicler writes an interlude every ten turns. Your choices so far are kept in the feed.</div>';
  bindDynamic();
}
function renderChips() {
  const v = S.view; if (!v) return;
  const list = v.phase === 'playing' ? (v.suggestions || []) : [];
  $('chips').innerHTML = list.map(s => `<button class="chip" type="button">${esc(s)}</button>`).join('');
  for (const chip of $('chips').querySelectorAll('.chip')) chip.addEventListener('click', () => {
    const inp = $('action-input'); inp.value = chip.textContent; inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
  });
}
function bindDynamic() {
  for (const el of document.querySelectorAll('[data-char]')) el.addEventListener('click', () => openDossier(el.dataset.char));
  for (const el of document.querySelectorAll('[data-clue]')) el.addEventListener('click', () => openClue(el.dataset.clue));
}

// ============================================================
//  TURN FLOW
// ============================================================
const TURN_QUIPS = ['The village stirs…', 'Characters are choosing their moves…', 'The Dungeon Master is weighing every scheme…', 'Whispers travel between the tavern and the castle…', 'The engine is checking dice, clues and consequences…', 'Still scheming — a big cast takes a moment…'];
async function submitAction(text) {
  if (S.busy || !S.view || S.view.phase !== 'playing') return;
  const action = (text || '').trim().slice(0, 290);
  if (!action) { $('action-input').focus(); return; }
  S.busy = true;
  const btn = $('act-btn'), inp = $('action-input');
  btn.disabled = true; inp.disabled = true; btn.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px"></span>';
  renderFeed();
  // pending card + stage overlay
  const pend = pendingCard(action);
  const t0 = Date.now(); let qi = 0;
  const pendingText = () => { if ($('pending-text')) $('pending-text').textContent = TURN_QUIPS[qi % TURN_QUIPS.length] + '  (' + Math.floor((Date.now() - t0) / 1000) + 's)'; };
  pendingText();
  clearInterval(S.timerId);
  S.timerId = setInterval(() => { qi++; pendingText(); const ov = $('stage-overlay-text'); if (!$('stage-overlay').classList.contains('hidden')) ov.textContent = TURN_QUIPS[qi % TURN_QUIPS.length] + '  (' + Math.floor((Date.now() - t0) / 1000) + 's)'; }, 2600);
  showStageOverlay(TURN_QUIPS[0] + '  (0s)');
  inp.value = '';
  try {
    const data = await api('/api/turn', { sessionId: S.sessionId, action });
    S.lastReport = data.report || null;
    applyPayload(data);
    const prevLoc = S.activeLoc;
    if (S.view.player.location !== stage.sceneId) showLocation(S.view.player.location); else { S.activeLoc = S.view.player.location; renderTabs(); }
    $('feed').scrollTop = 0;
    if (data.report && data.report.chapter) toast('Interlude — “' + data.report.chapter.title + '” is written into the chronicle.', 'gold');
    if (data.report && data.report.castFailures && data.report.castFailures.length) console.warn('cast failures', data.report.castFailures);
    if (S.view.phase === 'over' && S.view.ending) setTimeout(showEnding, 400);
  } catch (err) {
    console.error('turn error', err);
    if (err.data && err.data.ledger) { S.ledger = err.data.ledger; renderTopbar(); }
    const pc = $('pending-card'); if (pc) pc.remove();
    inp.value = action;
    toast(err.message, 'error');
    if (err.data && err.data.code === 'budget') openLedger();
  } finally {
    S.busy = false; clearInterval(S.timerId);
    hideStageOverlay(); btn.innerHTML = 'Act';
    syncInputLock();
    if (S.view && S.view.phase === 'playing') inp.focus();
  }
}

// ============================================================
//  MODALS: ledger, help, dossier, clue, new game
// ============================================================
function openModal(html) { $('modal-body').innerHTML = html; $('modal').classList.remove('hidden'); $('modal-card-scroll')?.scrollTo?.(0, 0); const card = $('modal').querySelector('.modal-card'); if (card) card.scrollTop = 0; }
function closeModal() { $('modal').classList.add('hidden'); }
function kindLabel(k) { return ({ boot: 'World boot', npc: 'Character', dm: 'Dungeon Master', chapter: 'Chapter interlude', ending: 'Ending' }[k] || k); }

function ledgerHtml() {
  const l = S.ledger, v = S.view, t = l.totals, b = l.budget;
  const pct = Math.min(100, (b.usedUSD / b.capUSD) * 100);
  const barCls = b.blocked ? 'over' : pct >= 70 ? 'warn' : '';
  const kindRows = Object.entries(l.byKind).sort((a, c) => c[1].allowance - a[1].allowance).map(([k, r]) => `<tr><td>${esc(kindLabel(k))}</td><td class="num">${r.calls}</td><td class="num">${fmtInt(r.inputTokens)}</td><td class="num">${fmtInt(r.outputTokens)}</td><td class="num">${fmtInt(r.cachedTokens)}</td><td class="num">${fmtInt(r.reasoningTokens)}</td><td class="num">${fmtUSD(r.allowance)}</td></tr>`).join('');
  const agentRows = Object.entries(l.byAgent).filter(([k]) => k !== 'dm' && k !== 'chronicler').sort((a, c) => c[1].calls - a[1].calls).map(([id, r]) => {
    const c = v.chars.find(x => x.id === id);
    return `<tr><td><span class="agent-cell"><img src="${c ? c.portrait : 'assets/portraits/player.png'}" alt="">${esc(c ? c.name : id)}</span></td><td class="num">${r.calls}</td><td class="num">${fmtInt(r.inputTokens)}</td><td class="num">${fmtInt(r.outputTokens)}</td><td class="num">${fmtInt(r.reasoningTokens)}</td><td class="num">${fmtInt(r.cachedTokens)}</td><td class="num">${fmtUSD(r.allowance)}</td></tr>`;
  }).join('');
  const maxTurn = Math.max(1e-9, ...l.turns.map(x => x.allowance));
  const bars = l.turns.length ? l.turns.map(row => {
    const h = Math.max(2, Math.round((row.allowance / maxTurn) * 64));
    const npcShare = (row.breakdown.npc || 0) / Math.max(1e-12, row.allowance);
    return `<div class="bar${npcShare > 1 - npcShare ? '' : ' npc-heavy'}" style="height:${h}px" title="Turn ${row.turn}: ${fmtUSD(row.allowance)} · ${fmtInt(row.totalTokens || row.promptTokens + row.completionTokens)} tok · ${row.calls} calls"></div>`;
  }).join('') : '';
  const turnRows = l.turns.slice().reverse().slice(0, 12).map(row => `<tr><td>${row.turn === 0 ? 'Boot' : 'Turn ' + row.turn}</td><td class="num">${row.calls}</td><td class="num">${fmtInt(row.promptTokens)}</td><td class="num">${fmtInt(row.completionTokens)}</td><td class="num">${fmtInt(row.reasoningTokens)}</td><td class="num">${fmtInt(row.cachedTokens)}</td><td class="num">${fmtUSD(row.allowance)}</td></tr>`).join('');
  const recent = l.recentEntries.slice().reverse().slice(0, 10).map(e => `<tr><td>${esc(kindLabel(e.kind))}${e.kind === 'npc' ? ' · ' + esc((v.chars.find(x => x.id === e.agent) || { name: e.agent }).name) : ''}</td><td class="num">${e.turn || '—'}</td><td class="num">${e.ok ? fmtInt(e.promptTokens) : '—'}</td><td class="num">${e.ok ? fmtInt(e.completionTokens) : '—'}</td><td class="num">${e.ok ? fmtUSD(e.allowance) : '—'}</td><td class="num">${(e.latencyMs / 1000).toFixed(1)}s</td></tr>`).join('');
  return `<h2>Ledger</h2>
    <p class="lead">Every token the village spends. Model: <b>${esc(l.model.name)}</b> via ${esc(l.model.provider)}. List prices: $${l.pricing.inputPerM}/M in · $${l.pricing.cacheReadPerM}/M cached · $${l.pricing.outputPerM}/M out${l.pricing.peakMultiplier > 1 ? ' (×' + l.pricing.peakMultiplier + ' on weekday peak hours)' : ''}.</p>
    <div class="stat-grid">
      <div class="stat accent"><div class="s-label">Go allowance used</div><div class="s-value">${fmtUSD(t.allowance)}</div><div class="s-sub">list ${fmtUSD(t.listCost)} · local estimate ${fmtUSD(t.estimate)}</div></div>
      <div class="stat"><div class="s-label">Tokens</div><div class="s-value">${fmtTok(t.totalTokens)}</div><div class="s-sub">${fmtTok(t.inputTokens)} in · ${fmtTok(t.outputTokens)} out · ${fmtTok(t.reasoningTokens)} reasoning · ${fmtTok(t.cachedTokens)} cached</div></div>
      <div class="stat"><div class="s-label">Calls</div><div class="s-value">${t.calls}</div><div class="s-sub">${t.ok} ok · ${t.failed} failed · ${(t.latencyMs / Math.max(1, t.calls) / 1000).toFixed(1)}s avg latency</div></div>
      <div class="stat gold"><div class="s-label">Per turn</div><div class="s-value">${fmtUSD(l.avgPerTurn)}</div><div class="s-sub">${l.playedTurns} turns played · full 50-turn projection ${fmtUSD(l.projectedTotal)}</div></div>
    </div>
    <h3>Session budget (Go allowance)</h3>
    <div class="budget-bar ${barCls}"><div style="width:${pct}%"></div></div>
    <p style="margin-bottom:6px">${fmtUSD(b.usedUSD)} of <b>$${b.capUSD.toFixed(2)}</b> used · remaining ${fmtUSD(b.remainingUSD)} · ${l.projectedTurnsLeft === null ? 'set a cap to see how many turns it buys' : 'about <b>' + l.projectedTurnsLeft + ' more turns</b> at the current average'}${b.blocked ? ' · <span style="color:var(--danger)">cap reached — raise it below to keep playing</span>' : ''}</p>
    <div class="ctl-row">
      <label class="field"><span>Session cap (USD)</span><input id="lg-budget" type="number" min="0.05" max="100" step="0.05" value="${b.capUSD.toFixed(2)}"></label>
      <label class="field"><span>Character acting per turn</span><select id="lg-castmode"><option value="full"${v.config.castMode === 'full' ? ' selected' : ''}>Full cast — every living character acts (best story)</option><option value="lean"${v.config.castMode === 'lean' ? ' selected' : ''}>Lean — present + killer + a rotating few (cheaper)</option></select></label>
      <button class="btn primary" id="lg-apply" type="button">Apply</button>
    </div>
    <div class="guide-box" style="margin-top:12px">
      <h4>Cost guidance</h4>
      <ul>
        <li><b>What a turn costs:</b> every living character gets one small call (about 0.3–1.5k tokens), then the DM gets one larger call for the ruling and narration. At list prices that is roughly <b>$0.002–$0.01 per turn</b>; a full 50-turn story is usually well under $0.50 of Go allowance.</li>
        <li><b>Full cast vs lean:</b> full cast is the intended game (up to 15 minds scheming every turn). Switch to lean if you want to cut character calls by about two thirds — the world still moves, just with a smaller spotlight.</li>
        <li><b>Caching:</b> each character keeps a stable prompt prefix, so repeated context is billed at the cached rate ($0.003/M instead of $0.15/M). Keep the same session going to benefit.</li>
        <li><b>Reasoning tokens</b> are included in output tokens and tracked separately above. Peak-hour list prices double (weekday 01:00–04:00 and 06:00–10:00 UTC) but Go allowance is what counts against your plan.</li>
        <li><b>Failed calls</b> cost nothing. If a turn fails, your story is unchanged; just try again.</li>
      </ul>
    </div>
    <h3>By role</h3>
    <table class="ledger-table"><thead><tr><th>Role</th><th class="num">Calls</th><th class="num">Input</th><th class="num">Output</th><th class="num">Cached</th><th class="num">Reasoning</th><th class="num">Allowance</th></tr></thead><tbody>${kindRows || '<tr><td colspan="7">No calls yet.</td></tr>'}</tbody></table>
    <h3>By character</h3>
    <table class="ledger-table"><thead><tr><th>Character</th><th class="num">Calls</th><th class="num">Input</th><th class="num">Output</th><th class="num">Reasoning</th><th class="num">Cached</th><th class="num">Allowance</th></tr></thead><tbody>${agentRows || '<tr><td colspan="7">No character calls yet.</td></tr>'}</tbody></table>
    <h3>Spend per turn</h3>
    <div class="spark">${bars || '<span style="color:var(--dim);font-size:12px">The chart fills in as turns are played.</span>'}</div>
    <p style="font-size:11.5px;color:var(--dim);margin-top:5px">Green bars are mostly character calls; blue bars are mostly the Dungeon Master. Hover a bar for its numbers.</p>
    <div class="two-col">
      <div><h3>Per-turn table</h3><table class="ledger-table"><thead><tr><th>Turn</th><th class="num">Calls</th><th class="num">In</th><th class="num">Out</th><th class="num">Reason</th><th class="num">Cached</th><th class="num">Allowance</th></tr></thead><tbody>${turnRows || '<tr><td colspan="7">Nothing yet.</td></tr>'}</tbody></table></div>
      <div><h3>Recent calls</h3><table class="ledger-table"><thead><tr><th>Call</th><th class="num">Turn</th><th class="num">In</th><th class="num">Out</th><th class="num">Allowance</th><th class="num">Time</th></tr></thead><tbody>${recent || '<tr><td colspan="6">Nothing yet.</td></tr>'}</tbody></table></div>
    </div>`;
}
function openLedger() {
  if (!S.view) return;
  openModal(ledgerHtml());
  $('lg-apply').addEventListener('click', async () => {
    const budgetUSD = Number($('lg-budget').value) || S.view.config.budgetUSD;
    const castMode = $('lg-castmode').value;
    try {
      const data = await api('/api/config', { sessionId: S.sessionId, config: { budgetUSD, castMode } });
      applyPayload(data);
      openLedger(); toast('Settings applied.', 'gold');
    } catch (e) { toast(e.message, 'error'); }
  });
}

function helpHtml() {
  const v = S.view;
  return `<h2>Guide to Elderglen</h2>
    <p class="lead">A single-player murder mystery where every character is played by its own model, and one Dungeon Master rules on all of them.</p>
    <h3>The loop of a turn</h3>
    <div class="steps">
      <div class="step"><b>1 · You act</b><span>Type anything: ask questions, search places, examine clues, accuse, scheme, bargain. Plain English works best — there is no parser or menu to fight.</span></div>
      <div class="step"><b>2 · Every character acts</b><span>All enabled living characters (up to 15) get one private call each. They scheme, gossip, spy, bargain or guard their secrets based on what they know and want.</span></div>
      <div class="step"><b>3 · The DM rules</b><span>The Dungeon Master sees your action, the dice packet and every character proposal. It accepts, bends or rejects each proposal, calls skill checks when needed, and narrates what really happened.</span></div>
      <div class="step"><b>4 · The engine decides</b><span>The deterministic kernel clamps every number, computes skill-check success from its own dice, verifies clues exist where you are and applies progress, journal and saves.</span></div>
    </div>
    <h3>Winning, losing and the three threads</h3>
    <ul>
      <li><b>The Murder.</b> Find clues, then confront the true killer with evidence and see that they pay for the crime — arrested, dead, or exiled. At least 4 clues must be found <i>and</i> the killer must actually be punished before the engine records the case as solved; a pile of clues or an accusation alone is not enough. Clue categories: suspect, weapon, place — plus false leads and side matters.</li>
      <li><b>The Gilded Ram.</b> Win a stake in the tavern by out-thinking Bram or Mira's business challenge (step 1), then own it with a second, bigger win (step 2) — or take the hard road: win Lord Harmon's favour and let him name you keeper.</li>
      <li><b>The Village.</b> Unlocks once the murder is solved <i>and</i> the tavern is owned. Then answer the political challenge convincingly to go from contested to controlled.</li>
      <li><b>Game over</b> only comes from real ruin — death, execution, exile, life imprisonment — or when turn 50 arrives. A failed roll is a setback, not the end.</li>
    </ul>
    <h3>Tips for good play</h3>
    <ul>
      <li>Talk to people where they stand. The <b>In the room</b> panel lists who is present; the location tabs show who is where.</li>
      <li>Click a location tab to walk there: the diorama previews and your input is pre-filled with the move. Drag the diorama to orbit and scroll to zoom.</li>
      <li>Search specific things ("search the well", "check Bram's ledgers", "examine the wine barrels") and name who you are asking — it gives the DM something concrete to rule on.</li>
      <li>Clues are physical: you can only discover one at the place it lies or from the character who holds it.</li>
      <li>Watch <b>trust</b> and <b>wary</b> on each character card. Mask → slip → cracked → revealed: push the right people and they give more away.</li>
      <li>Provoking characters builds strikes: warnings start at strike 1, they turn enraged and may hunt you from strike 5, and only strike 10 brings lethal retaliation.</li>
      <li>Risky actions roll against your skills (observation, charm, stealth, combat), 0–5 each. Success earns xp; every 3 xp raises a skill. Village suspicion lowers your odds.</li>
    </ul>
    <h3>Keep it cheap</h3>
    <ul>
      <li>The top-right pill shows live spend against your cap. Click it (or <b>Ledger</b>) for the full breakdown by role, character and turn.</li>
      <li>If the cap is reached, raise it in the Ledger; or switch to <b>Lean</b> casting to call only the people who matter that turn.</li>
      <li>You can start again with a different cast size (6–15), seed, tone, persona or god-entity at any time.</li>
    </ul>
    <h3>Credits &amp; editions distilled</h3>
    <p class="lead" style="font-size:14px">This port fuses the best of the Elderglen editions: the six schemers and the truth/clue/skill structure (v10), the Cast of Shadows, Cursed Grounds, nine-clue system, chapters, chronicle and archetype pool (Serpent of Elderglen v20), the three-layer propose→validate→narrate pipeline and heat/publicity dials (eg-chain2), and the kernel-is-reality / no-dead-turns / why-view spirit (eg-vectors). Left out on purpose: instant executions, protagonist theft, ragebait NPCs and other noise that made the old builds unfair.</p>
    ${v ? `<h3>DM's private ledger (spoilers)</h3><p style="font-size:13px;color:var(--muted)">For players who want to peek under the table: the hidden truth, clue map and the DM's rulings on character proposals.</p><button class="btn danger" id="spoiler-btn" type="button">Reveal the hidden truth</button><div id="spoiler-box" style="margin-top:10px"></div>` : ''}`;
}
function openHelp() {
  openModal(helpHtml());
  const btn = $('spoiler-btn');
  if (btn) btn.addEventListener('click', async () => {
    try {
      const d = await api('/api/spoilers', { sessionId: S.sessionId });
      const t = d.truth;
      $('spoiler-box').innerHTML = `
        <div class="guide-box" style="border-color:rgba(226,96,111,.4);background:rgba(168,54,69,.08)">
          <h4 style="color:#ffb3bc">The hidden truth</h4>
          <p style="margin-bottom:6px">Killer: <b>${esc(S.view.chars.find(c => c.id === t.killer_id)?.name || t.killer_id)}</b> · Motive: ${esc(t.motive)} · Method: ${esc(t.method)}${t.frame ? ' · Framing: ' + esc(S.view.chars.find(c => c.id === t.frame)?.name || t.frame) : ''}</p>
          <p style="margin-bottom:0">Victim: ${esc(t.mask.alias)}, ${esc(t.mask.occupation)} — found at ${esc(locName(t.mask.found_at))}; visible cause: ${esc(t.mask.visible_cause)}; hidden: ${esc(t.mask.hidden_detail)}</p>
        </div>
        <h3>All nine clues</h3>
        <table class="ledger-table"><thead><tr><th>Id</th><th>Category</th><th>Fragment</th><th>Where / holder</th><th>Found</th></tr></thead><tbody>${d.clues.map(c => `<tr><td>${c.id}</td><td>${c.category}${c.definitive ? ' ★' : ''}</td><td style="white-space:normal">${esc(c.fragment)} — ${esc(c.detail)}</td><td>${esc(locName(c.location))}${c.holder ? ' / ' + esc(S.view.chars.find(x => x.id === c.holder)?.name || c.holder) : ''}</td><td>${c.found ? 'yes' : 'no'}</td></tr>`).join('')}</tbody></table>
        <h3>Recent DM rulings (accepted / rejected character proposals)</h3>
        ${d.acts.slice().reverse().map(a => `<div style="margin-bottom:8px;font-size:13px"><b style="color:var(--gold)">${a.turn ? 'Turn ' + a.turn : 'Boot'}</b>${a.action ? ' — “' + esc(a.action) + '”' : ''}
          ${a.characterActs && a.characterActs.length ? `<div style="color:var(--muted);margin-top:3px">${a.characterActs.map(x => esc((S.view.chars.find(c => c.id === x.id) || { name: x.id }).name) + ': ' + esc(x.action)).join(' · ')}</div>` : ''}
          ${a.debug && a.debug.length ? `<div style="color:#ffb3bc;margin-top:3px">DM notes: ${a.debug.map(esc).join(' · ')}</div>` : ''}
          ${a.notes && a.notes.length ? `<div style="color:var(--gold);margin-top:3px">Engine overrides: ${a.notes.map(esc).join(' · ')}</div>` : ''}
          ${a.rejected && a.rejected.length ? `<div style="color:var(--muted);margin-top:3px">Rejected by engine: ${a.rejected.map(r => esc(r.reason)).join(' · ')}</div>` : ''}
        </div>`).join('') || '<p>No rulings yet.</p>'}`;
      btn.disabled = true; btn.textContent = 'Truth revealed below';
    } catch (e) { toast(e.message, 'error'); }
  });
}

function openDossier(id) {
  const c = S.view.chars.find(x => x.id === id); if (!c) return;
  const base = D.CORE_BY_ID[id] || D.EXTRA_BY_ID[id] || {};
  const tierName = TIER_NAMES[c.tier] || 'mask';
  const notes = (c.revealed && c.revealed.length ? c.revealed.map(r => r.fact) : (c.notes || []));
  openModal(`<div class="dossier"><img src="${c.portrait}" alt=""><div class="d-body">
      <h2>${esc(c.name)}</h2>
      <p class="lead">${c.role === 'core' ? esc(c.station) : esc(c.archetype)} · ${esc(c.faction)} · level ${c.level}${c.status !== 'alive' ? ' · <b style="color:var(--danger)">' + esc(c.status) + '</b>' : ' · at ' + esc(locName(c.location))}</p>
      <p style="font-family:var(--serif);font-size:16px;color:var(--text)">${esc(base.front || base.desc || '')}</p>
    </div></div>
    <div class="two-col" style="margin-top:12px">
      <div><h3>How they see you</h3>${meterHtml('trust', 'trust', c.trust, 1)}${meterHtml('susp', 'wary', c.suspicion, 1, { fill: 'susp' })}
        <p style="font-size:12.5px;color:var(--dim);margin-top:8px">Mask they show: <b>${esc(tierName)}</b>. Trust rises with favours and respect; wariness rises with threats, lies or being caught.</p></div>
      <div><h3>What you have learned</h3>${notes.length ? '<ul>' + notes.map(n => `<li>${esc(n)}</li>`).join('') + '</ul>' : '<p style="color:var(--dim)">Nothing yet. Talk to them, do them a service, or catch them out.</p>'}</div>
    </div>`);
}
function openClue(id) {
  const c = S.board && S.board.clues.find(x => x.id === id); if (!c) return;
  if (!c.found) {
    openModal(`<h2>Undiscovered clue</h2><p class="lead">Category: ${esc(D.CATEGORY_LABEL[c.category])}</p><p>This fragment is still hidden in Elderglen. Clues are physical — it lies somewhere you can search, or in someone's keeping. Visit the places and talk to the people; the narration will tell you when you get closer.</p><p style="color:var(--dim)">Found so far: ${S.board.cluesFound.length} of 9.</p>`);
    return;
  }
  openModal(`<h2>${esc(c.fragment)}</h2><p class="lead">${esc(D.CATEGORY_LABEL[c.category])}${c.definitive ? ' · definitive' : ''} · clue ${esc(c.id)}</p>
    <p style="font-family:var(--serif);font-size:17px">${esc(c.detail || '')}</p>
    ${c.implicates && c.implicates.length ? `<h3>Points toward</h3><p>${c.implicates.map(x => esc((charById(x) || { name: x }).name)).join(', ')}</p>` : ''}`);
}

function openNewGame() {
  if (!S.view) return;
  openModal(`<h2>Start a new story?</h2><p class="lead">This session stays saved on disk, but the page will forget it and you will return to the start screen to choose a new god-entity, persona, cast size and seed.</p>
    <div class="ctl-row" style="justify-content:flex-end"><button class="btn" id="ng-cancel" type="button">Stay in this story</button><button class="btn danger" id="ng-confirm" type="button">New story</button></div>`);
  $('ng-cancel').addEventListener('click', closeModal);
  $('ng-confirm').addEventListener('click', () => { try { localStorage.removeItem('elderglen-session'); } catch { /* ignore */ } location.reload(); });
}

// ============================================================
//  GRAPHICS SETTINGS (shared by the start screen and the in-game modal)
// ============================================================
function graphicsHtml() {
  const g = GFX.state, px = GFX.pixels();
  const presetBtn = key => `<button type="button" class="gfx-preset${g.preset === key ? ' active' : ''}" data-gfx-preset="${key}">${esc(GFX.PRESET_LABELS[key])}</button>`;
  const resOpts = GFX.RESOLUTIONS.map(r => `<option value="${r.value}"${Math.abs(r.value - g.resolution) < 1e-6 ? ' selected' : ''}>${esc(r.label)}</option>`).join('');
  const detailOpts = Object.entries(GFX.DETAILS).map(([k, d]) => `<option value="${k}"${g.detail === k ? ' selected' : ''}>${esc(d.label)}</option>`).join('');
  const atmoOpts = Object.entries(GFX.ATMOS).map(([k, label]) => `<option value="${k}"${g.atmosphere === k ? ' selected' : ''}>${esc(label)}</option>`).join('');
  const fpsOpts = [[60, '60 fps — smooth diorama'], [30, '30 fps — lighter on the GPU']].map(([v, label]) => `<option value="${v}"${Number(g.fps) === v ? ' selected' : ''}>${esc(label)}</option>`).join('');
  const radiusOpts = GFX.RADII.map(r => `<option value="${r.value}"${Math.abs(r.value - g.minRadius) < 1e-6 ? ' selected' : ''}>${esc(r.label)}</option>`).join('');
  const alphaOpts = GFX.ALPHAS.map(a => `<option value="${a.value}"${Math.abs(a.value - g.minAlpha) < 1e-6 ? ' selected' : ''}>${esc(a.label)}</option>`).join('');
  const supportOpts = GFX.SUPPORTS.map(s => `<option value="${s.value}"${Math.abs(s.value - g.supportRadius) < 1e-6 ? ' selected' : ''}>${esc(s.label)}</option>`).join('');
  const world = stage.world;
  const sceneLine = world ? `${fmtInt(world.count)} splats in this diorama` : 'No diorama built yet';
  return `<h2>Graphics settings</h2>
    <p class="lead">Tune the Ink Studio diorama for this machine. Presets change everything below; individual changes switch the preset to Custom. Settings save on this device.</p>
    <div class="gfx-presets" role="group" aria-label="Quality preset">
      ${['performance', 'balanced', 'quality'].map(presetBtn).join('')}
      <span class="gfx-preset-tag${g.preset === 'custom' ? ' active' : ''}">${g.preset === 'custom' ? 'Custom' : ''}</span>
    </div>
    <div class="gfx-grid">
      <label class="gfx-row">
        <span class="gfx-label">Render resolution<em>Internal canvas size, up to 1280×720 (720p); the stage scales it with crisp pixels</em></span>
        <select id="gfx-resolution">${resOpts}</select>
      </label>
      <label class="gfx-row">
        <span class="gfx-label">Scene detail<em>Splat density — changing this rebuilds the diorama</em></span>
        <select id="gfx-detail">${detailOpts}</select>
      </label>
      <label class="gfx-row">
        <span class="gfx-label">Atmosphere &amp; fog<em>Per-pixel fog, haze and window light shafts</em></span>
        <select id="gfx-atmosphere">${atmoOpts}</select>
      </label>
      <label class="gfx-row">
        <span class="gfx-label">Frame rate cap<em>60 is recommended; the browser still paces to the display</em></span>
        <select id="gfx-fps">${fpsOpts}</select>
      </label>
      <label class="gfx-toggle gfx-span">
        <input id="gfx-opaque" type="checkbox"${g.opaque ? ' checked' : ''}>
        <span><b>Sort-free opaque raster</b><em>Depth-tested, unblended splats — skips the per-frame depth sort and uploads only changed splat rows. Falls back automatically when a scene needs glass or blending.</em></span>
      </label>
      <label class="gfx-toggle gfx-span">
        <input id="gfx-drift" type="checkbox"${g.drift ? ' checked' : ''}>
        <span><b>Idle camera drift</b><em>Gentle sway while you are not dragging the diorama.</em></span>
      </label>
    </div>
    <div class="gfx-readout">
      <span id="gfx-fps">—</span>
      <span>${px.width} × ${px.height} internal buffer</span>
      <span>${sceneLine}</span>
    </div>
    <div class="gfx-debug">
      <h3>Developer / performance</h3>
      <div class="gfx-debug-grid">
        <label class="gfx-toggle">
          <input id="gfx-profile" type="checkbox"${g.profile ? ' checked' : ''}>
          <span><b>Performance overlay (F3)</b><em>FPS, P50/P95/P99 frame times, CPU/GPU timings, sort/upload time, splat counts, draw calls, buffer and CSS sizes, GPU info.</em></span>
        </label>
        <label class="gfx-toggle">
          <input id="gfx-adaptive" type="checkbox"${g.adaptive ? ' checked' : ''}>
          <span><b>Adaptive quality</b><em>Steps the internal buffer down (1152×648 → 1024×576 → 960×540) after sustained frames over 20 ms, and restores after sustained frames under 17 ms. Off = strict 1280×720.</em></span>
        </label>
        <label class="gfx-toggle">
          <input id="gfx-cull" type="checkbox"${g.cull ? ' checked' : ''}>
          <span><b>Frustum &amp; splat culling</b><em>Rejects behind-camera, off-screen, hidden, negligible-alpha and (optionally) subpixel splats on the CPU before GPU submission.</em></span>
        </label>
        <label class="gfx-toggle">
          <input id="gfx-patterns" type="checkbox"${g.patterns !== false ? ' checked' : ''}>
          <span><b>Per-pixel material patterns</b><em>Expensive resolve pass that redraws K.pixel patterns (planks, stones, leaves) per pixel. Off uses the splats' baked palette colours for comparison.</em></span>
        </label>
        <label class="gfx-toggle">
          <input id="gfx-lightshape" type="checkbox"${g.lightShape !== false ? ' checked' : ''}>
          <span><b>7×7 light shaper</b><em>Smooths baked light over a 7×7 pixel neighbourhood in the patterned resolve. Off uses the cheaper 3×3 neighbourhood.</em></span>
        </label>
        <label class="gfx-row">
          <span class="gfx-label">Minimum projected radius<em>Subpixel splat rejection threshold</em></span>
          <select id="gfx-minradius">${radiusOpts}</select>
        </label>
        <label class="gfx-row">
          <span class="gfx-label">Minimum effective alpha<em>Negligible-opacity splat rejection</em></span>
          <select id="gfx-minalpha">${alphaOpts}</select>
        </label>
        <label class="gfx-row">
          <span class="gfx-label">Gaussian support radius<em>Quad extent multiplier (sigma)</em></span>
          <select id="gfx-support">${supportOpts}</select>
        </label>
      </div>
    </div>
    <p class="gfx-note">The internal WebGL buffer is whatever resolution you pick here — up to 1280 × 720 (720p) — regardless of CSS size, window zoom, fullscreen or devicePixelRatio; the stage scales it with crisp pixels. Balanced (640 × 360) is the default because it matches the pixel-art art grid; Quality renders natively at 720p, and adaptive quality can step down from 720p if needed. Scene detail changes rebuild the diorama when you change it in a running game.</p>
    <div class="ctl-row gfx-actions">
      <button class="btn" id="gfx-reset" type="button">Reset to balanced</button>
      <button class="btn primary" id="gfx-done" type="button">Done</button>
    </div>`;
}
function openGraphics() {
  if (!GFX) return;
  openModal(graphicsHtml());
  const refresh = () => openGraphics();
  for (const btn of document.querySelectorAll('#modal-body [data-gfx-preset]')) btn.addEventListener('click', () => { GFX.applyPreset(btn.dataset.gfxPreset); refresh(); });
  const bind = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, () => { fn(el); refresh(); }); };
  bind('gfx-resolution', 'change', el => GFX.set({ resolution: Number(el.value) }));
  bind('gfx-detail', 'change', el => GFX.set({ detail: el.value }));
  bind('gfx-atmosphere', 'change', el => GFX.set({ atmosphere: el.value }));
  bind('gfx-fps', 'change', el => GFX.set({ fps: Number(el.value) }));
  bind('gfx-opaque', 'change', el => GFX.set({ opaque: el.checked }));
  bind('gfx-drift', 'change', el => GFX.set({ drift: el.checked }));
  bind('gfx-profile', 'change', el => GFX.set({ profile: el.checked }));
  bind('gfx-adaptive', 'change', el => GFX.set({ adaptive: el.checked }));
  bind('gfx-cull', 'change', el => GFX.set({ cull: el.checked }));
  bind('gfx-patterns', 'change', el => GFX.set({ patterns: el.checked }));
  bind('gfx-lightshape', 'change', el => GFX.set({ lightShape: el.checked }));
  bind('gfx-minradius', 'change', el => GFX.set({ minRadius: Number(el.value) }));
  bind('gfx-minalpha', 'change', el => GFX.set({ minAlpha: Number(el.value) }));
  bind('gfx-support', 'change', el => GFX.set({ supportRadius: Number(el.value) }));
  const resetBtn = $('gfx-reset'); if (resetBtn) resetBtn.addEventListener('click', () => { GFX.reset(); refresh(); });
  const doneBtn = $('gfx-done'); if (doneBtn) doneBtn.addEventListener('click', closeModal);
}
function updateGraphicsSummary() {
  const el = $('start-gfx-summary');
  if (el && GFX) el.textContent = GFX.summary();
}
function onGraphicsChange(next, prev) {
  updateGraphicsSummary();
  if (!prev) { enforceDrawingBuffer(); updatePerfOverlay(); return; }
  // Only an atmosphere change alters the view-world (and needs a one-off full splat upload); resolution, culling,
  // thresholds, overlay and adaptive toggles must never force a re-upload.
  if (prev.atmosphere !== next.atmosphere) refreshStageWorld();
  if (prev.resolution !== next.resolution) enforceDrawingBuffer();
  updatePerfOverlay();
  if (prev.detail !== next.detail && S.view) {
    // Splat density is baked into the scene, so rebuild the cached dioramas with the new detail.
    stage.cache.clear(); stage.failed.clear();
    stage.world = null; stage.sceneId = null; stage.viewWorld = null; stage.needsUpload = true;
    const loc = stage.wantLoc || (S.view.player && S.view.player.location);
    if (loc && !$('game-screen').classList.contains('hidden')) {
      toast('Reshaping the diorama for ' + next.detail + ' detail…', 'gold');
      showLocation(loc);
    }
  }
}

function showEnding() {
  const v = S.view, e = v.ending; if (!e || !$('ending-overlay').classList.contains('hidden')) return;
  const l = S.ledger;
  const verdictLabel = { solved: 'Murder solved', unsolved: 'The case went cold', fallen: 'Fallen', exiled: 'Exiled', other: 'The tale closes' }[e.verdict] || 'The tale closes';
  const fates = (e.fates || []).map(f => { const c = charById(f.id); if (!c) return ''; return `<div class="fate-row"><img src="${c.portrait}" alt=""><span><b>${esc(c.name)}</b> — ${esc(f.fate)}</span></div>`; }).join('');
  $('ending-body').innerHTML = `<div class="e-kicker">The tale ends · ${esc(verdictLabel)}${e.reason ? ' · turn ' + e.turn : ''}</div>
    <h2>${esc(e.title)}</h2>
    <div class="e-epilogue">${esc(e.epilogue)}</div>
    <div class="e-truth"><b>The truth:</b> ${esc(e.truth.killerName)} killed ${esc(e.truth.mask ? e.truth.mask.alias : v.truth?.alias || 'the victim')} — ${esc(e.truth.motive)} Method: ${esc(e.truth.method)}${e.truth.frame ? ' They meant to pin it on ' + esc((charById(e.truth.frame) || { name: e.truth.frame }).name) + '.' : ''}</div>
    ${fates ? `<div class="fates-grid">${fates}</div>` : ''}
    <div class="e-stats">
      <span>Progress: <b>murder ${esc(e.progress.murder)}</b> · tavern ${esc(e.progress.tavern.replace('_', ' '))} · village ${esc(e.progress.village)}</span>
      <span>Clues found: <b>${S.board.cluesFound.length}/9</b></span>
      ${l ? `<span>Session: <b>${fmtUSD(l.totals.allowance)}</b> · ${fmtTok(l.totals.totalTokens)} tokens · ${l.totals.calls} calls</span>` : ''}
    </div>`;
  $('ending-overlay').classList.remove('hidden');
}

// ============================================================
//  STANDALONE TAVERN SCENE — just the room, no game UI, no LLM calls
// ============================================================
const tstage = { canvas: null, renderer: null, world: null, active: false, loading: false, t: 0, last: 0, raf: 0, cam: null, home: null, drag: null };
function initTavernEvents() {
  const cv = tstage.canvas, back = $('tavern-back');
  if (back) back.addEventListener('click', closeTavernScene);
  cv.addEventListener('pointerdown', e => { if (!tstage.cam) return; tstage.drag = { x: e.clientX, y: e.clientY, yaw: tstage.cam.yaw, pitch: tstage.cam.pitch }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!tstage.drag || !tstage.cam) return; tstage.cam.yaw = tstage.drag.yaw - (e.clientX - tstage.drag.x) * 0.005; tstage.cam.pitch = Math.max(-0.02, Math.min(0.9, tstage.drag.pitch + (e.clientY - tstage.drag.y) * 0.004)); });
  const end = () => { tstage.drag = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('lostpointercapture', end);
  cv.addEventListener('wheel', e => { if (!tstage.cam || !tstage.home) return; e.preventDefault(); tstage.cam.dist = Math.max(tstage.home.dist * 0.6, Math.min(tstage.home.dist * 1.5, tstage.cam.dist * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
}
function tavernFrame(now) {
  if (!tstage.active) return;
  tstage.raf = requestAnimationFrame(tavernFrame);
  if (!tstage.world || tstage.loading) return;
  const gfx = GFX ? GFX.state : GFX_DEFAULT;
  const dt = Math.min(0.05, tstage.last ? (now - tstage.last) / 1000 : 0.016); tstage.last = now;
  if (!tstage.drag) tstage.t += dt;
  const world = tstage.world;
  let changedRows;
  if (world.anim && typeof world.anim.update === 'function') {
    world.anim.update(dt, tstage.t);
    const flags = world.anim.rows;
    if (flags) { let rows = null; for (let i = 0; i < flags.length; i++) if (flags[i]) { (rows || (rows = [])).push(i); flags[i] = 0; } if (rows) changedRows = rows; }
  }
  const pixels = GFX ? GFX.pixels() : { width: 1280, height: 720 };
  const cv = tstage.canvas;
  if (cv.width !== pixels.width) cv.width = pixels.width;
  if (cv.height !== pixels.height) cv.height = pixels.height;
  const cam = tstage.cam;
  const yaw = tstage.drag ? cam.yaw : cam.yaw + Math.sin(tstage.t * 0.18) * 0.055;
  const pitch = tstage.drag ? cam.pitch : cam.pitch + Math.sin(tstage.t * 0.13) * 0.008;
  try {
    tstage.renderer.render(world, {
      width: pixels.width, height: pixels.height, time: tstage.t, colored: false,
      dither: world.dither == null ? 0 : world.dither, damp: false, stepAnimation: false,
      camera: { target: cam.target, dist: cam.dist, yaw, pitch },
      atmosphere: (gfx.atmosphere || 'full') !== 'off', opaque: gfx.opaque !== false, cull: gfx.cull !== false,
      minProjectedRadius: gfx.minRadius || 0, minAlpha: gfx.minAlpha || 0, supportRadius: gfx.supportRadius || 3,
      patterned: gfx.patterns !== false, lightShape: gfx.lightShape !== false, edges: gfx.edges !== false,
      spriteSurfaces: gfx.surfaces !== false,
      ...(changedRows !== undefined ? { changedRows } : {})
    });
  } catch (e) { console.error('tavern scene render failed', e); }
}
async function openTavernScene() {
  if (tstage.loading) return;
  try {
    tstage.canvas = tstage.canvas || $('tavern-canvas');
    if (!tstage.renderer) { tstage.renderer = createRenderer(tstage.canvas, { toolkit: { KIT, makeBuilder, makeSculpt, PixelLook } }); initTavernEvents(); }
  } catch (e) { toast('Ink Studio could not start: ' + e.message, 'error'); return; }
  $('start-screen').classList.add('hidden'); $('game-screen').classList.add('hidden'); $('tavern-screen').classList.remove('hidden');
  tstage.active = true;
  if (!tstage.world) {
    tstage.loading = true; const ov = $('tavern-overlay'); ov.classList.remove('hidden');
    await sleep(40); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      const scene = getScenes().tavern; if (!scene) throw new Error('Tavern scene is not available');
      const world = scene.build(scene.seed, { actors: [{ id: 'mira', mood: 'calm' }, { id: 'bram', mood: 'calm' }] });
      tstage.world = world; tstage.home = { ...world.cam }; tstage.cam = { ...world.cam }; tstage.t = 0; tstage.last = 0;
      if (world.anim && world.anim.rows) world.anim.rows.fill(0);
    } catch (e) {
      console.error('tavern scene build failed', e); toast('Ink Studio could not build the tavern: ' + e.message, 'error');
      tstage.active = false; tstage.loading = false; ov.classList.add('hidden');
      $('tavern-screen').classList.add('hidden'); $('start-screen').classList.remove('hidden'); return;
    }
    tstage.loading = false; ov.classList.add('hidden');
  }
  cancelAnimationFrame(tstage.raf); tstage.last = 0; tstage.raf = requestAnimationFrame(tavernFrame);
}
function closeTavernScene() {
  tstage.active = false; tstage.loading = false; cancelAnimationFrame(tstage.raf);
  tstage.drag = null;
  $('tavern-screen').classList.add('hidden'); $('tavern-overlay').classList.add('hidden'); $('start-screen').classList.remove('hidden');
}

// ============================================================
//  INIT
// ============================================================
async function init() {
  renderStartCast(); updateStartSlider();
  $('f-chars').addEventListener('input', updateStartSlider);
  $('start-form').addEventListener('submit', doStart);
  $('action-form').addEventListener('submit', e => { e.preventDefault(); const v = $('action-input').value; submitAction(v); });
  $('modal-close').addEventListener('click', closeModal);
  $('modal').addEventListener('click', e => { if (e.target === $('modal')) closeModal(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!$('tavern-screen').classList.contains('hidden')) { closeTavernScene(); return; } closeModal(); const eo = $('ending-overlay'); if (!eo.classList.contains('hidden')) eo.classList.add('hidden'); }
    if (e.key === 'F3' || e.key === '`') { e.preventDefault(); if (GFX) GFX.set({ profile: !GFX.state.profile }); updatePerfOverlay(); }
  });
  $('ending-close').addEventListener('click', () => $('ending-overlay').classList.add('hidden'));
  $('ending-new').addEventListener('click', () => { try { localStorage.removeItem('elderglen-session'); } catch { /* ignore */ } location.reload(); });
  for (const btn of document.querySelectorAll('[data-open]')) btn.addEventListener('click', () => {
    const what = btn.dataset.open;
    if (what === 'ledger') openLedger(); else if (what === 'help') openHelp(); else if (what === 'newgame') openNewGame(); else if (what === 'graphics') openGraphics();
  });
  $('cost-pill').addEventListener('click', openLedger);
  const startGfx = $('start-graphics-btn'); if (startGfx) startGfx.addEventListener('click', openGraphics);
  const tavBtn = $('tavern-scene-btn'); if (tavBtn) tavBtn.addEventListener('click', openTavernScene);
  const perfBtn = $('perf-toggle'); if (perfBtn) perfBtn.addEventListener('click', () => { if (GFX) GFX.set({ profile: !GFX.state.profile }); updatePerfOverlay(); });
  if (GFX) { GFX.subscribe(onGraphicsChange); updateGraphicsSummary(); enforceDrawingBuffer(); updatePerfOverlay(); }
  window.addEventListener('resize', enforceDrawingBuffer);
  document.addEventListener('fullscreenchange', enforceDrawingBuffer);
  document.addEventListener('visibilitychange', () => { stage.last = 0; stage.lastRafAt = 0; stage.lastFrameAt = 0; });
  initStageEvents();
  requestAnimationFrame(stageFrame);

  try {
    S.health = await api('/api/health');
    if (!S.health.hasKey) { const el = $('start-error'); el.textContent = 'The server has no OpenCode API key. Set OPENCODE_API_KEY in examples/elderglen/.env.local (or the environment) and restart ./start.sh.'; el.classList.remove('hidden'); $('start-btn').disabled = true; }
    if (S.health.modelName) $('start-btn').querySelector('.btn-label').textContent = 'Begin the investigation';
  } catch (e) {
    const el = $('start-error'); el.textContent = 'Cannot reach the game server. Run ./start.sh and open the printed URL. (' + e.message + ')'; el.classList.remove('hidden');
  }
  // saved sessions: offer up to three, most recently used first
  try {
    let last = null; try { last = localStorage.getItem('elderglen-session'); } catch { /* ignore */ }
    const list = await api('/api/sessions');
    const saved = list.sessions.filter(s => s.phase !== 'over' || s.turn > 0).slice(0, 5);
    saved.sort((a, b) => (b.sessionId === last) - (a.sessionId === last) || b.updatedAt - a.updatedAt);
    const wrap = $('resume-list');
    for (const item of saved.slice(0, 3)) {
      const btn = document.createElement('button');
      btn.className = 'btn ghost resume-btn'; btn.type = 'button';
      btn.innerHTML = `<span class="rb-main">Continue — turn ${item.turn}/${D.MAX_TURNS} · ${esc(item.dm || 'DM')}</span><span class="rb-sub">${esc((item.identity || 'a stranger').slice(0, 54))}${item.phase === 'over' ? ' · finished' : ''}</span>`;
      btn.addEventListener('click', async () => {
        try {
          setStartLoading(true, 'Reopening the village…');
          const data = await api('/api/resume', { sessionId: item.sessionId });
          startQuips(false); setStartLoading(false); S.busy = false;
          enterGame(data);
        } catch (e) { setStartLoading(false); S.busy = false; const el = $('start-error'); el.textContent = e.message; el.classList.remove('hidden'); }
      });
      wrap.appendChild(btn);
    }
  } catch { /* no saved sessions */ }
}
init();

// debug handle for automated checks (not used by the game itself)
window.__elderglen = { S, stage, showLocation, graphics: GFX, openTavernScene, closeTavernScene, tstage };
