// Elderglen v2 — The Gilded Ram tavern scene, Animation Lab and Director FX stage.
// Uses the Ink Studio WebGL tavern diorama + imported Mira/Bram meshes (EGCast) inside the v2 app.
// The kernel/Director never touches DOM or animation directly: this module deterministically interprets
// VisualState + visualCues (lights, smoke, fog, weather, grades, prop drops, camera, scene frames) on top
// of the baked scene, and exposes the full cast action library through the Animation Lab.
// The WebGL renderer module graph (~40 modules) is imported lazily together with the scene scripts, after the start
// screen has painted; the first-load critical path only needs this stage controller + graphics settings.
let rendererModulePromise = null;
function ensureRendererModule() {
  return rendererModulePromise ||= import('/ink/webgl.mjs');
}

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const lerp = (a, b, k) => a + (b - a) * k;
const ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const cap = s => String(s || '').replace(/(^|[\s_-])([a-z])/g, (m, p, c) => p + c.toUpperCase());
const RENDER_W = 1280, RENDER_H = 720, FOV = 56 * Math.PI / 180;

// Shader trim hook (runs before the Ink Studio renderer creates its GL programs):
// 1. The cleanup resolve (CLEAN_FS) is never enabled by the tavern/studio looks; compiling a stub saves a cold
//    multi-second program link on ANGLE/FXC.
// 2. In the patterned resolve shader the renderer always runs its KEY_FS pass first and sets u_keyOn = 1, so the
//    inline keyCalc() fallback path is dead code; removing it cuts the POST_FS link from ~6.5 s to ~2.2 s with
//    identical output (verified against reference screenshots).
// 3. createSplatPipeline eagerly links a featureless "full" splat program that the tavern never binds (it always
//    requests a specialised owner/pattern variant), but the ported vista scenes (castle.js / herbalist.js) DO use it,
//    so it must keep compiling for real.
(function trimInkStudioShaders() {
  const mobile = !!(window.EGGraphics && window.EGGraphics.isMobile);
  try {
    if (typeof WebGL2RenderingContext === 'undefined') return;
    const proto = WebGL2RenderingContext.prototype;
    if (proto.__egTavernShaderTrim) return;
    const origShaderSource = proto.shaderSource;
    proto.shaderSource = function (shader, source) {
      if (typeof source === 'string') {
        if (source.indexOf('uniform sampler2D u_look, u_dep;') >= 0 && source.indexOf('uniform float u_keep, u_lineClean;') >= 0) {
          source = '#version 300 es\nprecision highp float;\nout vec4 o;\nvoid main(){ o = vec4(0.0); }\n';
        } else if (source.indexOf('out vec4 o;') >= 0 && source.indexOf('Cell cellAtL(') >= 0 && source.indexOf('ivec3 keyCalc(ivec2 q) {') >= 0) {
          const a = source.indexOf('ivec3 keyCalc(ivec2 q) {');
          const b = source.indexOf('bool differs', a);
          if (a >= 0 && b > a) {
            source = source.slice(0, a) + source.slice(b);
            const k1 = source.indexOf('ivec3 keyAt(ivec2 q) {');
            const k2 = source.indexOf('bool differs', k1);
            if (k1 >= 0 && k2 > k1) {
              source = source.slice(0, k1) + 'ivec3 keyAt(ivec2 q) { ivec2 s = textureSize(u_keyTex, 0); if (q.x < 0 || q.y < 0 || q.x >= s.x || q.y >= s.y) return ivec3(-99999); ivec4 k = texelFetch(u_keyTex, q, 0); return k.w == 1 ? k.xyz : ivec3(-99999); }\n' + source.slice(k2);
            }
            source = source.replace('ivec3 keyCalc(ivec2 q);', '');
            if (mobile) {
              // Phone resolve budget: per-pixel patterned materials already return a palette colour and banded ramp
              // shade. Drop the 3x3/7x7 neighbourhood light smoothing (9-25 texel fetches per pixel) and skip the
              // second dither + 64-entry nearest-palette search for those already-palette pixels. The 2D overlay
              // handles grade/dim; bricks, planks, seams and palette bands stay intact.
              const s0 = source.indexOf('bool shp = u_shape > 0.5;');
              const s1 = source.indexOf('int ci;', s0);
              if (s0 >= 0 && s1 > s0) source = source.slice(0, s0) + 'float t = A.y;\n  ' + source.slice(s1);
              source = source.replace('} else c = pixColour(p, c);\n  }', '} else c = pixColour(p, c);\n  }\n  if (g_pixed) return c;');
              // v2 never paints over patterns and never uses edge sprites (u_sprOn / u_paintOn stay 0): drop both
              // dead branches so the resolve keeps only the pixColour + palette path.
              const pr = source.indexOf('if (u_pixOn > 0.5) { if (u_sprOn > 0.5) {');
              const pEnd = '} else c = pixColour(p, c);\n  }';
              const pe = source.indexOf(pEnd, pr);
              if (pr >= 0 && pe > pr) source = source.slice(0, pr) + 'if (u_pixOn > 0.5) c = pixColour(p, c);' + source.slice(pe + pEnd.length);
            }
          }
        }
      }
      return origShaderSource.call(this, shader, source);
    };
    proto.__egTavernShaderTrim = true;
  } catch { /* shader trim is optional */ }
})();
const GRADES = ['neutral', 'warm', 'cold', 'blood', 'ash'];
const WEATHERS = ['clear', 'rain', 'storm', 'fog', 'snow'];
const LAB_IDS = ['mira', 'bram'];
const SIM_IDS = ['mira', 'bram', 'igan', 'elyra'];
const PIT_CX = -0.25, PIT_CZ = 0.25;
const LAB_SPOTS = { mira: { x: -1.2, z: 2.2, yaw: 7 }, bram: { x: 1.2, z: 2.2, yaw: -7 } };
const LAB_HOME = { target: [0.3, 1.08, 1.3], dist: 5.9, yaw: 0.02, pitch: 0.06 };
const BUILD_ACTORS = [{ id: 'mira', mood: 'calm' }, { id: 'bram', mood: 'calm' }, { id: 'igan', mood: 'calm' }, { id: 'elyra', mood: 'calm' }];
const ACTION_GROUP_ORDER = ['Ambient', 'Social', 'Work', 'Movement', 'Combat', 'Fun', 'States'];

const GFX = window.EGGraphics;
const MOBILE = !!(GFX && GFX.isMobile);
if (GFX && typeof GFX.applyPreset === 'function') {
  // Desktop keeps the full-quality look it always forced; phones run the mobile preset on the authored 640x360 art
  // grid (atmosphere off, low-detail splat spacing, character LOD and the other phone optimisations carry the budget).
  try {
    GFX.applyPreset(MOBILE ? 'mobile' : 'quality');
    if (MOBILE) GFX.set({ lightShape: false, minRadius: 0.25, minAlpha: 1 / 255, supportRadius: 2.5 });
  } catch { /* keep saved */ }
}
const GFX_FALLBACK = { resolution: MOBILE ? 640 : 1280, detail: MOBILE ? 'low' : 'medium', atmosphere: MOBILE ? 'off' : 'full', opaque: true, fps: 60, drift: true, cull: true, minRadius: 0, minAlpha: 0, supportRadius: 3, patterns: true, lightShape: !MOBILE, edges: true, surfaces: true };
const FX_W_MOBILE = 480, FX_H_MOBILE = 270;
function gfxState() { try { return (GFX && GFX.state) || GFX_FALLBACK; } catch { return GFX_FALLBACK; } }
function pixelTarget() { try { return (GFX && GFX.pixels && GFX.pixels()) || { width: RENDER_W, height: RENDER_H }; } catch { return { width: RENDER_W, height: RENDER_H }; } }
function artTarget() { try { return (GFX && GFX.artPixels && GFX.artPixels()) || { width: 640, height: 360 }; } catch { return { width: 640, height: 360 }; } }

function defaultFxTarget() {
  return { smoke: 0, fog: 0, dust: 0, vignette: 0.18, weather: 'clear', weatherInt: 0, ambient: 1, hearth: 1, lamps: 0.82, moon: 0.45, chandelier: 1, grade: 'neutral', flicker: false, alert: 0 };
}

const FX = {
  T: defaultFxTarget(), C: defaultFxTarget(),
  shake: 0, flash: 0, flashColor: '#fff', alertPulse: 0,
  particles: [], lastGrade: 'neutral', chandelierDropped: false,
  sceneFrame: null, noticeTimer: 0,
};
const DUST = Array.from({ length: 64 }, (_, i) => ({ x: (i * 197.3 + 31) % RENDER_W, y: 40 + (i * 83.7) % 610, ph: i * 1.37, sp: 0.25 + (i % 5) * 0.08, r: 1 + (i % 3) * 0.6 }));

const S = {
  inited: false, rig: null, frameEl: null, glCanvas: null, fxCanvas: null, ctx: null, sceneFrameEl: null, noticeEl: null, loadingEl: null, gameMount: null, labEl: null, labMount: null,
  renderer: null, world: null, mainWorld: null, studioWorld: null, isolated: false, studioBuilding: null, scene: null, worldCount: 0, mainWorldCount: 0, spaceScene: null, spaceLoc: null, previewLoc: null, building: null,
  ready: false, running: false, raf: 0, lastTs: 0, t: 0, labClock: 0, fps: 0, fpsAcc: 0, fpsN: 0, fpsAt: 0, lastFilter: '', renderCam: null,
  cam: null, home: null, camAnim: null, focusReturnAt: 0, lastVisualFocus: 'wide', sway: 1, drag: null, lastGameSession: null,
  mobile: MOBILE, fxW: RENDER_W, fxH: RENDER_H, lastHud: 0, lastHudText: '', lowFps: 0, adaptStage: 0, readyAt: 0,
  sim: null, simFireSmoke: 0, lastFireSmoke: 0, fireVisuals: [], paintedOrig: null, paintedK: {}, lastSimHudAt: 0, paintAcc: 0, barkNext: 0, barks: [], bubbles: [], bubbleSeq: 0, burntOut: false, palMix: 0,
  lab: { active: false, actor: 'mira', mode: 'center', venue: 'tavern', current: { mira: 'idle', bram: 'idle' }, timers: { mira: 0, bram: 0 }, rage: { mira: false, bram: false } },
  game: { active: false, tavern: false, shown: false, loc: null, space: null, view: null, actors: [] },
  fx: FX,
};

// ================================================================ helpers & DOM
function $(id) { return document.getElementById(id); }
function sceneStartedError(e) { console.error('[tavern-stage]', e); }

function createDom() {
  if (S.inited) return; S.inited = true;
  const holder = document.createElement('div'); holder.id = 'eg-rig-holder'; document.body.appendChild(holder);
  const rig = document.createElement('div'); rig.id = 'eg-tavern-rig';
  rig.innerHTML = `
    <div class="eg-tav-frame">
      <canvas class="eg-tav-gl"></canvas>
      <canvas class="eg-tav-fx"></canvas>
      <div class="eg-tav-scene-frame"><div class="eg-frame-box"></div><div class="eg-frame-title"></div></div>
      <div class="eg-tav-notice"></div>
      <div class="eg-tav-hint">Drag to orbit · wheel to zoom</div>
      <div class="eg-tav-loading hidden">
        <div class="eg-load-poster-wrap"><img alt="The Gilded Ram"></div>
        <div class="eg-load-sheen"><i></i></div>
        <div class="eg-load-caption"><span class="eg-load-bar"><i></i></span><span class="eg-load-text">Unfolding the Gilded Ram…</span></div>
      </div>
    </div>`;
  holder.appendChild(rig);
  S.rig = rig;
  S.frameEl = rig.querySelector('.eg-tav-frame');
  S.glCanvas = rig.querySelector('.eg-tav-gl');
  S.fxCanvas = rig.querySelector('.eg-tav-fx');
  S.sceneFrameEl = rig.querySelector('.eg-tav-scene-frame');
  S.noticeEl = rig.querySelector('.eg-tav-notice');
  S.loadingEl = rig.querySelector('.eg-tav-loading');
  S.loadingEl.querySelector('img').src = '/scene/tavern-poster.png';
  S.ctx = S.fxCanvas.getContext('2d');
  S.fxW = MOBILE ? FX_W_MOBILE : RENDER_W; S.fxH = MOBILE ? FX_H_MOBILE : RENDER_H;
  S.glCanvas.width = RENDER_W; S.glCanvas.height = RENDER_H;
  S.fxCanvas.width = S.fxW; S.fxCanvas.height = S.fxH;

  // in-game mount inside #stage-wrap (below scene labels / people chips)
  const wrap = $('stage-wrap');
  if (wrap) {
    const gm = document.createElement('div'); gm.id = 'tavern-game-mount'; gm.className = 'tavern-mount hidden';
    const label = $('scene-label');
    if (label && label.parentElement === wrap) wrap.insertBefore(gm, label); else wrap.appendChild(gm);
    S.gameMount = gm;
  }

  // full-screen Animation Lab overlay
  const lab = document.createElement('section'); lab.id = 'tavern-lab'; lab.className = 'hidden';
  lab.innerHTML = `
    <div id="tavern-lab-mount" class="tavern-mount"></div>
    <header class="eg-lab-top">
      <div class="eg-lab-title"><span class="kicker">The Gilded Ram · Animation Lab</span><h2>Mira &amp; Bram</h2></div>
      <div class="eg-lab-status" id="eg-lab-status">loading…</div>
      <div class="eg-lab-top-actions">
        <button type="button" id="eg-lab-reset-cam">Reset camera</button>
        <button type="button" id="eg-lab-close">Back · Esc</button>
      </div>
    </header>
    <aside class="eg-lab-panel">
      <div class="eg-lab-section">
        <div class="eg-lab-row"><span>Actor</span><div class="eg-seg" id="eg-lab-actors"><button type="button" data-actor="mira" class="on">Mira</button><button type="button" data-actor="bram">Bram</button><button type="button" data-actor="both">Both</button></div></div>
        <div class="eg-lab-row"><span>Mode</span><div class="eg-seg" id="eg-lab-modes"><button type="button" data-mode="center" class="on">Stage center</button><button type="button" data-mode="ambient">Living sim</button></div></div>
        <div class="eg-lab-row"><span>Venue</span><div class="eg-seg" id="eg-lab-venues"><button type="button" data-venue="tavern" class="on">Tavern</button><button type="button" data-venue="fight_club">Fight club</button></div></div>
        <div class="eg-lab-row"><span>Preview</span><div class="eg-seg" id="eg-lab-view"><button type="button" data-view="room" class="on">Tavern</button><button type="button" data-view="studio">Isolated black</button></div></div>
        <div class="eg-lab-current" id="eg-lab-current">Loading the room…</div>
      </div>
      <div class="eg-lab-section">
        <div class="eg-lab-row"><span>Actions</span><span><button type="button" class="eg-mini" id="eg-lab-rage" title="Toggle the floating rage ! mark">Rage !</button> <button type="button" class="eg-mini" id="eg-lab-random">Random</button> <button type="button" class="eg-mini" id="eg-lab-idle">Idle</button></span></div>
        <div id="eg-lab-actions"></div>
      </div>
      <div class="eg-lab-section">
        <div class="eg-lab-head">Director FX</div>
        <div class="eg-fx-grid" id="eg-fx-weather">
          <button type="button" class="eg-fx-btn" data-weather="clear">Clear</button>
          <button type="button" class="eg-fx-btn" data-weather="rain">Rain</button>
          <button type="button" class="eg-fx-btn" data-weather="storm">Storm</button>
          <button type="button" class="eg-fx-btn" data-weather="fog">Fog</button>
          <button type="button" class="eg-fx-btn" data-weather="snow">Snow</button>
        </div>
        <div class="eg-fx-grid" id="eg-fx-atmo">
          <button type="button" class="eg-fx-btn big" data-fx="smoke">Smoke puff</button>
          <button type="button" class="eg-fx-btn big" data-fx="fogbank">Fog bank</button>
          <button type="button" class="eg-fx-btn big" data-fx="dust">Dust burst</button>
          <button type="button" class="eg-fx-btn big warn" data-fx="fire">Fire starts</button>
          <button type="button" class="eg-fx-btn big" data-fx="resetworld">Reset scene</button>
          <button type="button" class="eg-fx-btn big warn" data-fx="chand">Drop chandelier</button>
          <button type="button" class="eg-fx-btn big" data-fx="chandreset">Reset chandelier</button>
          <button type="button" class="eg-fx-btn big" data-fx="shake">Shake camera</button>
          <button type="button" class="eg-fx-btn big" data-fx="restore">Restore air &amp; light</button>
        </div>
        <div class="eg-fx-grid" id="eg-fx-grade">
          <button type="button" class="eg-fx-btn" data-grade="neutral">Neutral</button>
          <button type="button" class="eg-fx-btn" data-grade="warm">Warm</button>
          <button type="button" class="eg-fx-btn" data-grade="cold">Cold</button>
          <button type="button" class="eg-fx-btn" data-grade="blood">Blood</button>
          <button type="button" class="eg-fx-btn" data-grade="ash">Ash</button>
        </div>
        <div class="eg-fx-grid" id="eg-fx-cam">
          <button type="button" class="eg-fx-btn" data-cam="wide">Wide</button>
          <button type="button" class="eg-fx-btn" data-cam="mira">Mira</button>
          <button type="button" class="eg-fx-btn" data-cam="bram">Bram</button>
          <button type="button" class="eg-fx-btn" data-cam="hearth">Hearth</button>
          <button type="button" class="eg-fx-btn" data-cam="bar">Bar</button>
        </div>
        <div class="eg-fx-grid" id="eg-fx-scene">
          <button type="button" class="eg-fx-btn" data-scene="trial">Trial frame</button>
          <button type="button" class="eg-fx-btn" data-scene="feast">Feast</button>
          <button type="button" class="eg-fx-btn" data-scene="duel">Duel</button>
          <button type="button" class="eg-fx-btn" data-scene="close">Close scene</button>
        </div>
        <div class="eg-lab-sliders">
          <label>Ambient <input type="range" id="eg-sl-ambient" min="0.2" max="1" step="0.01" value="1"></label>
          <label>Smoke <input type="range" id="eg-sl-smoke" min="0" max="1" step="0.01" value="0"></label>
          <label>Fog <input type="range" id="eg-sl-fog" min="0" max="1" step="0.01" value="0"></label>
          <label>Hearth <input type="range" id="eg-sl-hearth" min="0" max="1" step="0.01" value="1"></label>
          <label>Candles <input type="range" id="eg-sl-lamps" min="0" max="1" step="0.01" value="0.82"></label>
          <label>Moon <input type="range" id="eg-sl-moon" min="0" max="1" step="0.01" value="0.45"></label>
        </div>
      </div>
    </aside>`;
  document.body.appendChild(lab);
  S.labEl = lab; S.labMount = lab.querySelector('#tavern-lab-mount');
  bindLabEvents(lab);
  bindPointerEvents(rig);
  installLabButtons();
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && S.lab.active) { e.preventDefault(); e.stopPropagation(); closeLab(); return; }
    if (e.key === 'F2' && !S.lab.active) { e.preventDefault(); e.stopPropagation(); openLab(); }
  }, true);
  try {
    const mq = window.matchMedia('(max-width: 820px) and (orientation: portrait)');
    const mql = window.matchMedia('(orientation: landscape) and (max-height: 560px) and (max-width: 960px)');
    const onLayout = () => {
      if (!S.cam) return;
      if (S.lab.active) setCameraHome(labHomeCam());
      else if (S.game.active && S.game.tavern) setCameraHome(gameHomeCam());
    };
    if (mq.addEventListener) mq.addEventListener('change', onLayout); else if (mq.addListener) mq.addListener(onLayout);
    if (mql.addEventListener) mql.addEventListener('change', onLayout); else if (mql.addListener) mql.addListener(onLayout);
  } catch { /* ignore */ }
}

function installLabButtons() {
  const addStart = () => {
    if ($('tavern-lab-open')) return;
    const btn = document.createElement('button'); btn.type = 'button'; btn.id = 'tavern-lab-open'; btn.className = 'eg-lab-open-btn';
    btn.innerHTML = `<span><b>The Gilded Ram · Animation Lab</b><span class="sub">Mira &amp; Bram · every action · Director FX<span class="eg-lab-f2"> · no LLM needed · F2 in game</span></span></span><span class="eg-lab-open-arrow">→</span>`;
    btn.addEventListener('click', e => { e.preventDefault(); openLab(); });
    const actions = document.querySelector('#start-form .start-actions') || $('start-form');
    if (actions) { const list = $('resume-list'); if (list && list.parentElement === actions) actions.insertBefore(btn, list); else actions.appendChild(btn); }
    else if ($('start-screen')) $('start-screen').appendChild(btn);
  };
  addStart();
  // Some UI rebuilds (chapter/ending/new game) may replace the start form; keep the entry button present.
  try {
    const obs = new MutationObserver(() => { addStart(); });
    const sc = $('start-screen');
    if (sc) obs.observe(sc, { childList: true, subtree: true });
  } catch { /* ignore */ }
}

// ================================================================ camera & pointer controls
function cloneCam(c) { return c ? { target: [...c.target], dist: c.dist, yaw: c.yaw, pitch: c.pitch } : null; }
function gameHomeCam() {
  const c = S.world && S.world.cam;
  const isTavern = !S.mainWorld || S.world === S.mainWorld;
  if (isTavern && labPortraitLayout()) {
    // Portrait phone: frame Mira & Bram at the bar in the middle band between the HUD and the command deck.
    return { target: [3.55, 1.25, -1.6], dist: 6.4, yaw: -0.1, pitch: 0.08 };
  }
  if (isTavern && gameLandscapeLayout()) {
    // Landscape phone: keep the pair above the compact command deck.
    return { target: [3.55, 1.02, -1.6], dist: 6.5, yaw: -0.1, pitch: 0.08 };
  }
  return c ? { target: [...c.target], dist: c.dist, yaw: c.yaw, pitch: c.pitch } : { target: [-0.05, 1.82, -1.85], dist: 6.9, yaw: -0.2, pitch: 0.09 };
}
// In-game tavern guard rails: keep the eye in front of the open side, inside the walls and under the roof beams.
const GAME_CAM_LIMITS = { yaw: [-0.62, 0.62], pitch: [-0.04, 0.55], eyeMinY: 0.75, eyeMaxY: 5.9, wallX: 4.9 };
function clampGameCam(cam) {
  if (!cam || S.lab.active || (S.mainWorld && S.world && S.world !== S.mainWorld)) return cam;
  const L = GAME_CAM_LIMITS, target = cam.target || [0, 0, 0], dist = Math.max(0.5, Number(cam.dist) || 1);
  let yMin = L.yaw[0], yMax = L.yaw[1], pMin = L.pitch[0], pMax = L.pitch[1];
  const cp = Math.max(0.2, Math.cos(Number(cam.pitch) || 0));
  const lim = Math.asin(Math.max(0.05, Math.min(0.98, L.wallX / (dist * cp))));
  yMin = Math.max(yMin, -lim); yMax = Math.min(yMax, lim);
  const minY = (L.eyeMinY - target[1]) / dist, maxY = (L.eyeMaxY - target[1]) / dist;
  pMin = Math.max(pMin, Math.asin(Math.max(-1, Math.min(1, minY))));
  pMax = Math.min(pMax, Math.asin(Math.max(-1, Math.min(1, maxY))));
  if (yMax < yMin) yMax = yMin;
  if (pMax < pMin) pMax = pMin;
  cam.yaw = clamp(Number(cam.yaw) || 0, yMin, yMax);
  cam.pitch = clamp(Number(cam.pitch) || 0, pMin, pMax);
  return cam;
}
function labPortraitLayout() {
  try { return window.matchMedia('(max-width: 820px) and (orientation: portrait)').matches; } catch { return false; }
}
function gameLandscapeLayout() {
  try { return window.matchMedia('(orientation: landscape) and (max-height: 560px) and (max-width: 960px)').matches; } catch { return false; }
}
function labHomeCam() {
  if (labPortraitLayout()) {
    // Bottom-sheet layout: the stage is a wide band at the top, so sit closer and keep both actors in the cropped frame.
    return cloneCam(S.isolated ? { target: [0.05, 1.02, 1.05], dist: 4.0, yaw: 0.03, pitch: 0.04 } : { target: [0.05, 1.05, 1.35], dist: 4.3, yaw: 0.03, pitch: 0.06 });
  }
  return cloneCam(S.isolated ? { target: [0, 1.05, 1.25], dist: 5.2, yaw: 0.04, pitch: 0.07 } : LAB_HOME);
}
function activeHome() { return S.lab.active ? labHomeCam() : gameHomeCam(); }

function setCameraHome(cam) {
  S.home = cloneCam(cam); S.cam = cloneCam(cam); S.camAnim = null; S.focusReturnAt = 0;
}
function focusTargetFor(name) {
  const n = String(name || 'wide').toLowerCase();
  const base = S.lab.active ? labHomeCam() : gameHomeCam();
  if (n === 'wide' || n === 'player' || n === 'all' || n === 'room' || n === 'none') return base;
  if (S.world?.setDomainState) {
    const p = S.world.getHotspots().find(p => p.id === n);
    if (p && S.world.spaceId === 'forest') {
      if (n === 'bell') return {target:[3.7,2.81,-8.8],dist:12,yaw:.04,pitch:.05};
      if (n === 'mere') return {target:[2.8,2.5,-5.64],dist:7.5,yaw:0,pitch:.09};
      if (n === 'reflection') return {target:[4.82,.33,-10],dist:7.63,yaw:.02,pitch:.43};
      if (n === 'procession') return {target:[-2.5,2,-4],dist:7,yaw:0,pitch:.09};
      if (n === 'vane') return {target:[p.x,p.y,p.z],dist:3.3,yaw:.09,pitch:.32};
      if (n === 'witness') return {target:[p.x,p.y,p.z],dist:4,yaw:0,pitch:.05};
    }
    if (p && S.world.spaceId === 'stables_in') {
      if (n === 'trough') return { target: [p.x,p.y,p.z], dist: 4.2, yaw: -.13, pitch: .44 };
      if (n === 'coach') return { target: [p.x,p.y,p.z], dist: 5.6, yaw: -.31, pitch: .09 };
      if (n === 'ledger') return { target: [p.x,p.y,p.z], dist: 3.3, yaw: .06, pitch: .46 };
    }
    if (p && S.world.spaceId === 'hut_in') {
      if (n === 'pilings') return { target: [p.x,p.y,p.z], dist: 4.7, yaw: -.14, pitch: .65 };
      if (n === 'table') return { target: [p.x,p.y,p.z], dist: 3.64, yaw: .14, pitch: .42 };
    }
    if (p) return { target: [p.x,p.y,p.z], dist: n === 'bell' ? 8 : 5, yaw: 0, pitch: .12 };
  }
  if (S.lab.active) {
    if (n === 'mira' || n === 'bram') {
      const h = S.world && S.world.getHotspots ? S.world.getHotspots().find(p => p.id === n) : null;
      return h ? { target: [h.x, 1.1, h.z], dist: 4.3, yaw: 0.06, pitch: 0.07 } : base;
    }
  } else if (S.world && n !== 'hearth' && n !== 'bar' && n !== 'chandelier' && n !== 'window') {
    const h = S.world.getHotspots ? S.world.getHotspots().find(p => String(p.id).toLowerCase() === n) : null;
    if (h) return { target: [h.x, Math.min(h.y || 1.2, 1.6), h.z], dist: 4.6, yaw: S.game.view && S.game.view.player ? 0.06 : 0.06, pitch: 0.09 };
  }
  if (/hearth|fire|flame/.test(n)) return { target: [-0.9, 1.35, -3.1], dist: 4.3, yaw: -0.08, pitch: 0.12 };
  if (/bar|counter|bottle|tankard/.test(n)) return { target: [3.55, 1.5, -1.2], dist: 5.0, yaw: -0.42, pitch: 0.12 };
  if (/chand/.test(n)) return { target: [2.1, 2.5, 0.5], dist: 5.2, yaw: -0.28, pitch: 0.22 };
  if (/window|moon/.test(n)) return { target: [-4.5, 2.7, -2.9], dist: 4.8, yaw: 0.42, pitch: 0.14 };
  if (/table|ledger|well|stairs|door|gallery/.test(n)) return { target: [0.4, 1.2, 1.2], dist: 5.2, yaw: 0.1, pitch: 0.08 };
  return base;
}
function focusCamera(name, dur = 0.85, hold = 0) {
  if (!S.cam) return;
  const to = focusTargetFor(name);
  S.camAnim = { from: cloneCam(S.cam), to, t: 0, dur: Math.max(0.05, dur) };
  S.focusReturnAt = hold > 0 ? S.t + hold : 0;
}
function bindPointerEvents(rig) {
  const pointers = new Map();
  let drag = null;
  let pinch = null;
  const frame = rig.querySelector('.eg-tav-frame');
  const gl = rig.querySelector('.eg-tav-gl');
  const zoomLimits = () => { const homeDist = S.home ? S.home.dist : 6.9; return [homeDist * 0.55, homeDist * 1.65]; };
  const down = e => {
    if (e.pointerType !== 'touch' && e.button !== undefined && e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { gl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (S.lab.active) e.preventDefault();
    if (pointers.size === 2 && S.cam) {
      const pts = [...pointers.values()];
      pinch = { gap: Math.max(20, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)), dist: S.cam.dist };
      drag = null; S.drag = null; gl.classList.remove('dragging');
      S.camAnim = null; S.focusReturnAt = 0;
      return;
    }
    if (pointers.size === 1) {
      pinch = null;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: S.cam ? S.cam.yaw : 0, pitch: S.cam ? S.cam.pitch : 0 };
      S.drag = drag; S.camAnim = null; S.focusReturnAt = 0; gl.classList.add('dragging');
    }
  };
  const move = e => {
    const p = pointers.get(e.pointerId); if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (pinch && pointers.size >= 2 && S.cam) {
      const pts = [...pointers.values()];
      const gap = Math.max(20, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
      const [lo, hi] = zoomLimits();
      S.cam.dist = clamp(pinch.dist * pinch.gap / gap, lo, hi);
      clampGameCam(S.cam);
      return;
    }
    if (!drag || !S.cam || e.pointerId !== drag.id) return;
    const dx = (e.clientX - drag.x) / Math.max(160, frame.clientWidth || 640);
    const dy = (e.clientY - drag.y) / Math.max(120, frame.clientHeight || 360);
    drag.x = e.clientX; drag.y = e.clientY;
    if (S.lab.active) {
      S.cam.yaw = clamp(S.cam.yaw - dx * 1.5, -1.35, 1.35);
      S.cam.pitch = clamp(S.cam.pitch + dy * 1.1, -0.22, 0.78);
    } else {
      // Accumulate per-move deltas and clamp each step so reversing at a guard rail responds immediately.
      S.cam.yaw -= dx * 1.5;
      S.cam.pitch += dy * 1.1;
      clampGameCam(S.cam);
    }
  };
  const up = e => {
    pointers.delete(e.pointerId);
    try { if (gl.hasPointerCapture && e.pointerId !== undefined && gl.hasPointerCapture(e.pointerId)) gl.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 1 && S.cam) {
      const [id, p] = [...pointers.entries()][0];
      drag = { id, x: p.x, y: p.y, yaw: S.cam.yaw, pitch: S.cam.pitch };
      S.drag = drag; gl.classList.add('dragging');
    } else if (pointers.size === 0) {
      drag = null; S.drag = null; gl.classList.remove('dragging');
    }
  };
  gl.addEventListener('pointerdown', down);
  gl.addEventListener('pointermove', move);
  gl.addEventListener('pointerup', up);
  gl.addEventListener('pointercancel', up);
  gl.addEventListener('lostpointercapture', up);
  gl.addEventListener('wheel', e => {
    if (!S.cam) return;
    e.preventDefault();
    S.camAnim = null;
    const [lo, hi] = zoomLimits();
    S.cam.dist = clamp(S.cam.dist * Math.exp(e.deltaY * 0.0011), lo, hi);
    clampGameCam(S.cam);
  }, { passive: false });
}

// ================================================================ world build & renderer
function showLoading(text) {
  if (!S.loadingEl) return;
  const img = S.loadingEl.querySelector('img');
  S.loadingEl.querySelector('.eg-load-text').textContent = text || 'Unfolding the Gilded Ram…';
  S.loadingEl.classList.remove('hidden', 'leaving');
  if (img) { img.style.animation = 'none'; void img.offsetWidth; img.style.animation = ''; }
}
function hideLoading() {
  if (!S.loadingEl) return;
  S.loadingEl.classList.add('leaving');
  setTimeout(() => { if (S.loadingEl) { S.loadingEl.classList.add('hidden'); S.loadingEl.classList.remove('leaving'); } }, 460);
}
function revealCanvas() {
  if (!S.frameEl) return;
  // The 3D unfold animation re-rasterises a full-screen WebGL canvas for 0.76s; skip it on phones where the first
  // painted frames are the most fragile (the loading poster already unfolded while the world baked).
  if (S.mobile) { clearTimeout(S.revealTimer); S.frameEl.classList.remove('reveal'); return; }
  S.frameEl.classList.remove('reveal'); void S.frameEl.offsetWidth; S.frameEl.classList.add('reveal');
  clearTimeout(S.revealTimer); S.revealTimer = setTimeout(() => S.frameEl && S.frameEl.classList.remove('reveal'), 760);
}

let sceneScriptsPromise = null;
function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = false;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });
}
// The Ink Studio bundle (15 MB) and the imported cast meshes (1.7 MB) are loaded off the start-screen critical path.
// They are fetched after first paint / before the Lab or the tavern needs them, instead of parsing up front.
function ensureSceneScripts() {
  const scriptsReady = typeof window.makeBuilder === 'function' && window.EGInkCast && window.EGLiving;
  const mod = ensureRendererModule();
  if (scriptsReady) return mod.then(() => {});
  if (!sceneScriptsPromise) {
    sceneScriptsPromise = (async () => {
      if (!window.EGLiving) await loadClassicScript('/scene/living.js');
      if (typeof window.makeBuilder !== 'function') await loadClassicScript('/ink/dist/ink-studio.browser.js');
      if (!window.EGInkCast) await loadClassicScript(MOBILE ? '/scene/ink_cast_lod.js' : '/scene/ink_cast.js');
      await mod;
    })().catch(e => { sceneScriptsPromise = null; throw e; });
  }
  return sceneScriptsPromise;
}
function makeScene() {
  if (typeof window.EGMakeTavern !== 'function' || typeof window.EGCast === 'undefined') throw new Error('Tavern scene scripts did not load');
  const SS = (typeof SpriteSurface !== 'undefined' ? SpriteSurface : window.SpriteSurface);
  const kit = { KIT, makeBuilder, makeSculpt, PixelLook, ...(SS ? { SpriteSurface: SS } : {}) };
  return window.EGMakeTavern(kit, window.EGCast);
}

async function ensureWorld() {
  if (S.world) return S.world;
  if (S.building) return S.building;
  const nextPaint = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const setCaption = text => { const el = S.loadingEl && S.loadingEl.querySelector('.eg-load-text'); if (el) el.textContent = text; };
  S.building = (async () => {
    showLoading(MOBILE ? 'Unfolding the Gilded Ram…' : 'Unfolding the Gilded Ram…');
    // Let the poster and loading overlay paint before each synchronous step blocks the main thread.
    await nextPaint();
    setCaption(MOBILE ? 'Carving oak and stone…' : 'Building the hall…');
    await ensureSceneScripts();
    const scene = makeScene();
    const world = scene.build(scene.seed || 11, { actors: BUILD_ACTORS.map(a => ({ ...a })) });
    if (!S.renderer) {
      setCaption('Lighting the hearth…');
      await nextPaint();
      // The palette-lookup post shader is a huge optional variant (multi-second ANGLE/Metal compile). The regular
      // palette resolve renders the same pixel art without it; skip it so first load is much faster.
      const renderLook = Object.assign(Object.create(PixelLook), { paletteLookup: null });
      const { createRenderer } = await ensureRendererModule();
      S.renderer = createRenderer(S.glCanvas, { toolkit: { KIT, makeBuilder, makeSculpt, PixelLook: renderLook } });
    }
    S.scene = scene; S.world = world; S.mainWorld = world; S.ready = false;
    world.spaceId = 'tavern_in'; world.kernelLoc = 'tavern';
    S.worldCount = world.count || (world.data ? Math.round(world.data.length / 16) : 0);
    S.mainWorldCount = S.worldCount; S.spaceLoc = null; S.spaceScene = null;
    if (S.lab.active) setupLabScene();
    else if (S.game.active && S.game.tavern) setupGameScene();
    else { world.direct(BUILD_ACTORS); setCameraHome(gameHomeCam()); }
    setCaption('Warming the hearth…');
    await nextPaint();
    startLoop();
    return world;
  })();
  try { return await S.building; } catch (e) {
    console.error('[tavern-stage] world build failed', e);
    if (S.loadingEl) S.loadingEl.querySelector('.eg-load-text').textContent = 'Could not build the tavern: ' + (e && e.message ? e.message : e);
    throw e;
  } finally { S.building = null; }
}

// ================================================================ village spaces: location stage
// Kernel location -> v2 space + builder. Tavern is the v2 diorama; the square is the preliminary legacy scene;
// the keep (castle.js + keep-paint.js) and the herbalist hut (herbalist.js + hut-paint.js, Heartwood v20) are the
// first-person vista exteriors ported from the art branches; their interiors (castle_in / hut_in) and the stables and
// forest are playable locations from domains.js. Locations with an exterior + interior carry a `subs` map; the game
// enters the interior when the story/cue says SPACE (or EGStoryCore gate logic allows) — exterior is the default.
const STAGE_LOCS = {
  tavern: { space: 'tavern_in', builder: 'tavern', label: 'The Gilded Ram' },
  village_square: { space: 'square', builder: 'square', label: 'Village square', spacing: 4.4, cast: ['mira', 'bram', 'igan', 'elyra', 'guard_adder', 'spy_red', 'lord_harmon', 'lady_harmon'] },
  stables: { space: 'stables_in', builder: 'stables', label: 'The stables', cast: ['igan', 'mira', 'bram', 'elyra', 'hand_haystack', 'guard_adder'] },
  forest: { space: 'forest', builder: 'forest', label: 'The forest', cast: ['elyra', 'igan', 'mira', 'bram', 'guard_adder', 'spy_red'] },
  herbalist_shack: { space: 'hut_ext', builder: 'herbalist', label: 'Elyra\'s hut on the black mere',
    subs: { hut_in: { builder: 'hut_in', label: 'The herbalist\'s hut — inside', cast: ['elyra', 'igan', 'mira', 'bram', 'guard_adder'] } } },
  lord_castle: { space: 'castle_ext', builder: 'castle', label: 'The Black Keep',
    subs: { castle_in: { builder: 'castle_in', label: 'The keep — great hall', cast: ['lord_harmon', 'lady_harmon', 'guard_cobra', 'guard_viper', 'guard_mamba', 'spy_red', 'elyra', 'mira'] } } }
};
const spaceCache = {};      // spaceId -> { scene, world }
const spaceScenes = {};     // builder|spaceId -> scene object
function spaceEntry(loc, spaceId) {
  const L = STAGE_LOCS[loc]; if (!L) return null;
  if (!spaceId || spaceId === L.space) return { loc, space: L.space, builder: L.builder, label: L.label, cast: L.cast || [], spacing: L.spacing, entry: L };
  const sub = L.subs && L.subs[spaceId]; if (!sub) return null;
  return Object.assign({ loc, space: spaceId }, sub);
}
function defaultSpaceFor(loc) { const L = STAGE_LOCS[loc]; return L ? L.space : null; }
function spaceIdBelongsTo(spaceId, loc) { return !!spaceEntry(loc, spaceId); }
function spaceScriptReady(builder) {
  if (builder === 'tavern') return true;
  if (builder === 'square') return typeof window.EGMakeSquare === 'function';
  if (builder === 'castle') return typeof window.EGMakeCastle === 'function' && !!window.KeepPaint;
  if (builder === 'herbalist') return typeof window.EGMakeHerbalist === 'function' && !!window.HutPaint;
  return typeof window.EGMakeDomain === 'function' && !!(window.EGMakeDomain.META && window.EGMakeDomain.META[builder]);
}
async function ensureSpaceScript(builder) {
  if (spaceScriptReady(builder)) return;
  if (builder === 'square') await loadClassicScript('/scene/square.js');
  else if (builder === 'castle') { if (!window.KeepPaint) await loadClassicScript('/scene/keep-paint.js'); if (typeof window.EGMakeCastle !== 'function') await loadClassicScript('/scene/castle.js'); }
  else if (builder === 'herbalist') { if (!window.HutPaint) await loadClassicScript('/scene/hut-paint.js'); if (typeof window.EGMakeHerbalist !== 'function') await loadClassicScript('/scene/herbalist.js'); }
  else await loadClassicScript('/scene/domains.js');
  if (!spaceScriptReady(builder)) throw new Error('Space script did not register ' + builder);
}
function makeSpaceWorld(loc, spaceId) {
  const def = spaceEntry(loc, spaceId); if (!def) return null;
  const SS = (typeof SpriteSurface !== 'undefined' ? SpriteSurface : window.SpriteSurface);
  const kit = { KIT, makeBuilder, makeSculpt, PixelLook, ...(SS ? { SpriteSurface: SS } : {}) };
  const key = def.builder + '|' + def.space;
  let scene = spaceScenes[key];
  if (!scene) {
    if (def.builder === 'square') scene = window.EGMakeSquare(kit, window.EGCast);
    else if (def.builder === 'castle') scene = window.EGMakeCastle(kit, window.EGCast);
    else if (def.builder === 'herbalist') scene = window.EGMakeHerbalist(kit, window.EGCast);
    else scene = window.EGMakeDomain(def.builder, kit, window.EGCast);
    spaceScenes[key] = scene;
  }
  const wopts = {};
  if (def.cast && def.cast.length) wopts.actors = def.cast.map(id => ({ id, mood: 'calm' }));
  if (def.spacing != null) wopts.spacing = MOBILE ? def.spacing + 2.4 : def.spacing;      // square (legacy splat budget)
  else if (def.builder !== 'square' && def.builder !== 'castle' && def.builder !== 'herbalist' && MOBILE) wopts.spacing = 1.55; // domains.js: coarser on phones
  const world = scene.build(scene.seed || 7, wopts);
  world.spaceId = def.space; world.kernelLoc = loc; world.spaceName = def.label;
  // legacy vista scenes advertise their native art grid on the scene object (640x360): carry it onto the world so the
  // render loop keeps their authored pixel footprint (otherwise the far castle splats quantize away at 1280x720)
  if (scene.artWidth && scene.artHeight) { world.artWidth = scene.artWidth; world.artHeight = scene.artHeight; }
  return { scene, world };
}
async function ensureStageRenderer() {
  if (S.renderer) return;
  // The palette-lookup post shader is a huge optional variant (multi-second ANGLE/Metal compile). The regular
  // palette resolve renders the same pixel art without it; skip it so first load is much faster.
  const renderLook = Object.assign(Object.create(PixelLook), { paletteLookup: null });
  const { createRenderer } = await ensureRendererModule();
  S.renderer = createRenderer(S.glCanvas, { toolkit: { KIT, makeBuilder, makeSculpt, PixelLook: renderLook } });
}
async function ensureLocationWorld(loc, spaceId) {
  if (loc === 'tavern') return ensureWorld();
  const def = spaceEntry(loc, spaceId); if (!def) return null;
  const id = def.space;
  if (spaceCache[id]) return spaceCache[id].world;
  if (S.spaceBuilding && S.spaceBuilding[id]) return S.spaceBuilding[id];
  S.spaceBuilding = S.spaceBuilding || {};
  S.spaceBuilding[id] = (async () => {
    showLoading('Unfolding ' + (def.label || 'the village') + '…');
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    await ensureSceneScripts();
    await ensureStageRenderer();
    await ensureSpaceScript(def.builder);
    const built = makeSpaceWorld(loc, id);
    spaceCache[id] = built;
    return built.world;
  })();
  try { return await S.spaceBuilding[id]; } finally { delete S.spaceBuilding[id]; }
}
function applyLocationWorld(loc, spaceId) {
  if (loc === 'tavern') {
    if (!S.mainWorld) return false;
    S.world = S.mainWorld; S.spaceScene = null; S.spaceLoc = null; S.worldCount = S.mainWorldCount || S.mainWorld.count || 0;
    return true;
  }
  const id = spaceId || defaultSpaceFor(loc);
  const c = spaceCache[id]; if (!c) return false;
  S.world = c.world; S.spaceScene = c.scene; S.spaceLoc = loc; S.worldCount = c.world.count || 0;
  return true;
}
// S2: in non-tavern spaces the stage shows the characters that the kernel says are physically in this location.
function refreshSpaceActors(loc) {
  const w = S.world; if (!w || !w.direct) return;
  const chars = (S.game.view && S.game.view.characters) || [];
  const actors = [];
  for (const c of chars) { if (c && c.status === 'alive' && c.location === loc && !c.hidden) actors.push({ id: c.id, mood: 'calm' }); }
  S.game.actors = actors;
  if (w.clearActorOverrides) w.clearActorOverrides();
  w.direct(actors);
}
function setupSpaceGameScene(loc, resetCamera) {
  const w = S.world; if (!w) return;
  refreshSpaceActors(loc);
  if (resetCamera) setCameraHome(gameHomeCam());
}
// Switch between the exterior and the interior of the current location (cue SPACE or the story gate logic).
async function enterSpace(spaceId) {
  if (S.lab.active) return false;
  const loc = (S.game.active && S.game.loc) || S.previewLoc || null;
  if (!loc || loc === 'tavern' || !spaceIdBelongsTo(spaceId, loc)) return false;
  S.game.space = spaceId;
  if (!spaceCache[spaceId]) { try { await ensureLocationWorld(loc, spaceId); } catch (e) { sceneStartedError(e); return false; } }
  if (S.game.active) S.previewLoc = null;
  applyLocationWorld(loc, spaceId);
  if (S.game.active) setupSpaceGameScene(loc, true); else setCameraHome(gameHomeCam());
  hideLoading(); revealCanvas(); ensureLoopIfNeeded();
  return true;
}
async function showLocationDebug(loc, castIds, spaceId) {
  if (S.lab.active) return false;
  if (!S.inited) createDom();
  const wrap0 = $('stage-wrap'); if (wrap0) wrap0.classList.add('tavern-live');
  if (S.gameMount) { mountRig(S.gameMount); S.gameMount.classList.remove('hidden'); }
  if (loc === 'tavern') {
    if (!S.mainWorld) { try { await ensureWorld(); } catch (e) { sceneStartedError(e); return false; } }
    S.previewLoc = 'tavern';
    applyLocationWorld('tavern'); S.game.shown = false; S.game.tavern = false; S.game.loc = 'tavern'; S.game.space = null;
    S.ready = true; hideLoading(); revealCanvas();
    setCameraHome(gameHomeCam()); ensureLoopIfNeeded(); return true;
  }
  if (!STAGE_LOCS[loc]) return false;
  const sid = (spaceId && spaceIdBelongsTo(spaceId, loc)) ? spaceId : defaultSpaceFor(loc);
  try { await ensureLocationWorld(loc, sid); } catch (e) { sceneStartedError(e); return false; }
  S.previewLoc = loc; S.game.shown = false; S.game.tavern = false; S.game.loc = loc; S.game.space = sid;
  applyLocationWorld(loc, sid); S.ready = true; hideLoading(); revealCanvas();
  const w = S.world;
  if (w && w.direct) { const ids = Array.isArray(castIds) ? castIds : ((spaceEntry(loc, sid).cast) || []).slice(0, 4); w.direct(ids.map(id => ({ id, mood: 'calm' }))); }
  setCameraHome(gameHomeCam()); ensureLoopIfNeeded();
  return true;
}

function setupGameScene(resetCamera = true) {
  if (!S.world || S.lab.active) return;
  S.world.clearActorOverrides();
  const sim = ensureSim();
  if (sim) { sim.resume(); syncSimEnvFromView(S.game.view); }
  refreshActors();
  if (resetCamera) setCameraHome(gameHomeCam());
}

function setupLabScene() {
  if (!S.world) return;
  S.world.clearActorOverrides();
  if (S.isolated) {
    S.world.direct([{ id: 'mira', mood: 'calm' }, { id: 'bram', mood: 'calm' }]);
    for (const id of LAB_IDS) { const spot = LAB_SPOTS[id]; S.world.setActorOverride(id, { x: spot.x, z: spot.z, yaw: spot.yaw, mode: S.lab.current[id] || 'idle' }); }
    setCameraHome(labHomeCam());
    return;
  }
  const sim = ensureSim();
  if (sim) {
    for (const id of SIM_IDS) sim.setActorActive(id, true);
    if (S.lab.mode === 'ambient') {
      sim.resume();
      refreshActors();
      setCameraHome(venueHomeCam(sim.venueId));
    } else {
      sim.pause();
      S.world.direct(LAB_IDS.map(id => ({ id, mood: 'calm' })));
      for (const id of LAB_IDS) { const spot = LAB_SPOTS[id]; S.world.setActorOverride(id, { x: spot.x, z: spot.z, yaw: spot.yaw, mode: S.lab.current[id] || 'idle' }); }
      setCameraHome(labHomeCam());
    }
  } else {
    S.world.direct([{ id: 'mira', mood: 'calm' }, { id: 'bram', mood: 'calm' }]);
    for (const id of LAB_IDS) { const spot = LAB_SPOTS[id]; S.world.setActorOverride(id, { x: spot.x, z: spot.z, yaw: spot.yaw, mode: S.lab.current[id] || 'idle' }); }
    setCameraHome(labHomeCam());
  }
}

// ================================================================ actor lab state
function actionDef(name) {
  const G = window.EGCast;
  return (G && G.DEFAULT_ACTIONS && G.DEFAULT_ACTIONS[name]) || null;
}
function applyLabAction(id, name) {
  if (!S.world) return;
  const def = actionDef(name);
  if (!def) return;
  if (S.lab.mode !== 'center') setLabMode('center', true);
  S.lab.current[id] = name;
  const spot = LAB_SPOTS[id];
  const base = S.world.actorOverride && S.world.actorOverride[id] ? S.world.actorOverride[id] : null;
  S.world.setActorOverride(id, { x: base ? base.x : spot.x, z: base ? base.z : spot.z, yaw: base ? base.yaw : spot.yaw, mode: name });
  if (def.loop === false && def.dur > 0) S.lab.timers[id] = S.t + def.dur + 0.12;
  else S.lab.timers[id] = 0;
  updateLabUI();
}
function setLabMode(mode, silent = false) {
  S.lab.mode = mode === 'ambient' ? 'ambient' : 'center';
  if (!S.world) { if (!silent) updateLabUI(); return; }
  const sim = ensureSim();
  if (S.lab.mode === 'ambient') {
    S.isolated = S.isolated && S.world === S.studioWorld;
    if (S.isolated) { if (S.mainWorld) S.world = S.mainWorld; if (S.fxCanvas) S.fxCanvas.style.display = ''; }
    S.world.clearActorOverrides();
    S.lab.timers.mira = 0; S.lab.timers.bram = 0;
    if (sim) { for (const id of SIM_IDS) sim.setActorActive(id, true); sim.resume(); }
    refreshActors();
    setCameraHome(sim && !S.isolated ? venueHomeCam(sim.venueId) : labHomeCam());
  } else {
    if (sim) sim.pause();
    S.world.clearActorOverrides();
    S.world.direct(LAB_IDS.map(id => ({ id, mood: 'calm' })));
    for (const id of LAB_IDS) {
      if (!S.lab.current[id]) S.lab.current[id] = 'idle';
      const spot = LAB_SPOTS[id];
      S.world.setActorOverride(id, { x: spot.x, z: spot.z, yaw: spot.yaw, mode: S.lab.current[id] });
      const def = actionDef(S.lab.current[id]);
      if (def && def.loop === false && def.dur > 0) S.lab.timers[id] = S.t + def.dur + 0.12; else S.lab.timers[id] = 0;
    }
  }
  if (!silent) updateLabUI();
}

// ================================================================ living simulation integration
function ensureSim() {
  if (S.sim || !S.world) return S.sim;
  const L = window.EGLiving; const w = S.world;
  if (!L || !w.livingScene) return null;
  S.sim = L.createSim({ actions: (window.EGCast && window.EGCast.DEFAULT_ACTIONS) || null, scene: w.livingScene, seed: 20261217 });
  w.living = S.sim;
  if (w.stageFx) w.stageFx.parts = S.sim.parts;
  return S.sim;
}
function venueHomeCam(venue) {
  const sim = S.sim;
  const v = sim && sim.scene && sim.scene.venues && sim.scene.venues[venue];
  if (v && v.camera) return { target: v.camera.target.slice(), dist: v.camera.dist, yaw: v.camera.yaw, pitch: v.camera.pitch };
  return labHomeCam();
}
function syncSimEnvFromView(view) {
  const sim = S.sim; if (!sim || !view || !view.visual) return;
  const v = view.visual;
  if (v.timeOfDay) sim.setTimeOfDay(v.timeOfDay);
  if (v.weather && v.weather.type) sim.setWeather(v.weather.type, v.weather.intensity);
}
function simRunning() {
  if (!S.sim || S.isolated) return false;
  if (S.lab.active) return S.lab.mode === 'ambient' && S.world === S.mainWorld;
  return !!(S.game.active && S.game.tavern);
}
function refreshActors() {
  const w = S.world; if (!w || !w.direct || S.isolated) return;
  if (S.lab.active) {
    if (S.lab.mode === 'center') { w.direct(LAB_IDS.map(id => ({ id, mood: 'calm' }))); return; }
    const sim = ensureSim(); if (!sim) return;
    w.direct(sim.activeActors().map(a => ({ id: a.id, mood: 'calm' })));
    return;
  }
  if (S.game.active && S.game.tavern) {
    const sim = ensureSim();
    const chars = (S.game.view && S.game.view.characters) || [];
    const allIn = !!(sim && sim.venueId !== 'tavern');
    const actors = [];
    for (const id of SIM_IDS) {
      const c = chars.find(x => x.id === id);
      const on = allIn || !!(c && c.status === 'alive' && c.location === 'tavern' && !c.hidden);
      if (sim) sim.setActorActive(id, on);
      const out = !!(sim && sim.actors.get(id) && sim.actors.get(id).outside);
      if (on && !out) actors.push({ id, mood: c && ['enraged', 'hunting', 'fighting', 'retaliator', 'provoked', 'calm'].includes(c.mode) ? c.mode : 'calm' });
    }
    S.game.actors = actors;
    w.direct(actors);
  }
}
function resetSceneState(silent, venue) {
  const sim = S.sim;
  if (sim) {
    if (venue && sim.venueId !== venue && sim.scene.venues && sim.scene.venues[venue]) sim.setVenue(venue);
    else sim.reset();
    sim.drainEvents();
  }
  if (S.lastFireSmoke > 0 && FX.T.smoke <= S.lastFireSmoke + 0.03) FX.T.smoke = 0;
  S.simFireSmoke = 0; S.lastFireSmoke = 0; S.barks.length = 0; S.barkNext = 0; S.paintAcc = 0;
  S.bubbles.length = 0;
  S.burntOut = false;
  applyPaletteBurn(0, true);
  if (S.mainWorld && S.mainWorld.stageFx) S.mainWorld.stageFx.hearth = 1;
  if (S.mainWorld && S.mainWorld.resetChandelier) S.mainWorld.resetChandelier();
  FX.chandelierDropped = false; FX.T.chandelier = 1;
  restorePaintedFaces(true);
  if (!silent) notify('Scene reset');
}
// Global palette char: lerps ENV swatches toward EGLiving.BURNT_PALETTE while the room burns.
function applyPaletteBurn(mix, force) {
  const w = S.mainWorld; if (!w || !w.pal || !w.palOriginal) return;
  const L = window.EGLiving, burnt = L && L.BURNT_PALETTE; if (!burnt) return;
  const m = clamp(num(mix, 0), 0, 1);
  if (!force && Math.abs(m - (S.palMix || 0)) < 0.004) return;
  S.palMix = m;
  const pal = w.pal, orig = w.palOriginal, n = Math.min(burnt.length, orig.length, pal.length);
  for (let i = 0; i < n; i++) {
    const a = orig[i], b = burnt[i];
    pal[i] = (Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, m)) << 16) | (Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, m)) << 8) | Math.round(lerp(a & 255, b & 255, m));
  }
}

// ---- painted face burning (runtime SpriteSurface atlas repaint)
function ensurePaintedOrig(w) {
  if (!w || !w.atlas || !w.paintedFaces) return null;
  if (S.paintedOrig && S.paintedOrig._atlas === w.atlas) return S.paintedOrig;
  const atlas = w.atlas, orig = { _atlas: atlas };
  for (const id of Object.keys(w.paintedFaces)) {
    const r = w.paintedFaces[id].region; if (!r) continue;
    const buf = new Uint8Array(r.width * r.height * 4);
    for (let row = 0; row < r.height; row++) {
      const s = ((r.y + row) * atlas.width + r.x) * 4;
      buf.set(atlas.pixels.subarray(s, s + r.width * 4), row * r.width * 4);
    }
    orig[id] = buf;
  }
  S.paintedOrig = orig;
  return orig;
}
function paintBurnFace(id, k, force) {
  const w = S.mainWorld || S.world; if (!w || !w.atlas || !w.paintedFaces || !w.paintedFaces[id]) return;
  const SS = (typeof SpriteSurface !== 'undefined' ? SpriteSurface : window.SpriteSurface);
  if (!SS || typeof SS.update !== 'function') return;
  const orig = ensurePaintedOrig(w); if (!orig) return;
  const info = w.paintedFaces[id], reg = info.region, buf = orig[id]; if (!reg || !buf) return;
  const kind = info.kind || 'cloth';
  k = clamp(num(k, 0), 0, 1);
  if (!force && S.paintedK[id] !== undefined && Math.abs(S.paintedK[id] - k) < 0.03) return;
  S.paintedK[id] = k;
  const W = reg.width, H = reg.height, need = W * H * 4;
  if (!S.paintBuf || S.paintBuf.length < need) S.paintBuf = new Uint8Array(Math.max(need, 65536));
  const rgba = S.paintBuf.subarray(0, need);
  if (k <= 0.001) rgba.set(buf);
  else {
    const seed = id.length * 37 + id.charCodeAt(0) * 11 + id.charCodeAt(id.length - 1) * 3;
    const line = 1 - k;
    for (let y = 0; y < H; y++) {
      const v = (y + 0.5) / H;
      for (let x = 0; x < W; x++) {
        const o = (y * W + x) * 4, a0 = buf[o + 3];
        if (a0 === 0) continue;
        const n = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453, rnd = n - Math.floor(n);
        const edge = 0.055 * Math.sin(x * 0.7 + seed) + 0.07 * (rnd - 0.5);
        const d = v - (line + edge);
        if (d <= 0) { rgba[o] = buf[o]; rgba[o + 1] = buf[o + 1]; rgba[o + 2] = buf[o + 2]; rgba[o + 3] = a0; continue; }
        const hot = d < 0.045 ? 1 - d / 0.045 : 0;
        const base = (buf[o] * 0.22 + buf[o + 1] * 0.2 + buf[o + 2] * 0.16);
        let cr = 18 + base * 0.35, cg = 13 + base * 0.28, cb = 10 + base * 0.22;
        if (hot > 0) { cr += 170 * hot * rnd; cg += 66 * hot * rnd; cb += 18 * hot * rnd; }
        if (rnd < 0.08) { cr *= 0.5; cg *= 0.5; cb *= 0.5; }
        rgba[o] = Math.min(255, cr); rgba[o + 1] = Math.min(255, cg); rgba[o + 2] = Math.min(255, cb);
        let al = a0;
        if (kind === 'cloth') {
          const holeLine = line + 0.15 + 0.16 * rnd;
          if (v > holeLine) al = rnd < 0.13 + 0.1 * Math.sin(x * 1.3 + seed) ? 255 : 0;
        } else {
          if (rnd < 0.05) al = 0; // charred gaps in the burnt door
        }
        rgba[o + 3] = al;
      }
    }
  }
  try { SS.update(w.atlas, { x: reg.x, y: reg.y, width: W, height: H }, { w: W, h: H, rgba }); } catch (e) { /* ignore */ }
}
function restorePaintedFaces(force) {
  const w = S.mainWorld || S.world; if (!w || !w.paintedFaces) return;
  S.paintedK = {};
  for (const id of Object.keys(w.paintedFaces)) paintBurnFace(id, 0, true);
}
function syncPaintedBurn() {
  const sim = S.sim; if (!sim) return;
  const w = S.mainWorld || S.world; if (!w || !w.paintedFaces) return;
  for (const o of sim.objectList) {
    if (!o.face) continue;
    const k = o.state === 'intact' ? 0 : o.state === 'charred' ? 1 : clamp(o.t / o.fuel, 0, 1);
    const prev = S.paintedK[o.id];
    if (prev === undefined || Math.abs(prev - k) >= 0.03 || (k === 1 && prev !== 1) || (k === 0 && prev !== 0)) paintBurnFace(o.id, k, false);
  }
}
function startFire() {
  const sim = ensureSim();
  S.burntOut = false;
  if (S.mainWorld && S.mainWorld.stageFx) S.mainWorld.stageFx.hearth = 1;
  if (sim) {
    if (S.lab.active) {
      if (S.isolated) setLabIsolated(false);
      if (S.lab.mode !== 'ambient') setLabMode('ambient', true);
      for (const id of SIM_IDS) sim.setActorActive(id, true);
      sim.resume();
      refreshActors();
    }
    sim.igniteFire();
  } else spawnFireBurst();
  FX.flash = Math.max(FX.flash, 0.16); FX.flashColor = '#ffb05a'; addShake(0.28);
  notify('Fire catches in the rafters!');
}
function resetScene() {
  const sim = ensureSim();
  resetSceneState(true);
  const dft = defaultFxTarget();
  FX.T.smoke = 0; FX.T.hearth = 1; FX.T.chandelier = 1; FX.T.lamps = dft.lamps; FX.T.ambient = 1; FX.particles.length = 0;
  if (sim) {
    if (S.lab.active) { for (const id of SIM_IDS) sim.setActorActive(id, true); if (S.lab.mode === 'ambient') sim.resume(); }
    else if (S.game.active && S.game.tavern) { sim.resume(); syncSimEnvFromView(S.game.view); }
  }
  refreshActors();
  if (S.lab.active && S.world) setCameraHome(venueHomeCam(sim ? sim.venueId : 'tavern'));
  updateLabUI();
  notify('Scene reset');
}
function setVenue(id) {
  const sim = ensureSim(); if (!sim) return;
  const vid = sim.setVenue(id);
  sim.drainEvents();
  S.lab.venue = vid;
  if (S.lab.active) {
    if (S.isolated) setLabIsolated(false);
    for (const cid of SIM_IDS) sim.setActorActive(cid, true);
    if (S.lab.mode !== 'ambient') { S.lab.mode = 'ambient'; if (S.world) S.world.clearActorOverrides(); }
    sim.resume();
  }
  S.simFireSmoke = 0; S.lastFireSmoke = 0; S.paintAcc = 0; S.burntOut = false;
  applyPaletteBurn(0, true);
  if (S.mainWorld && S.mainWorld.stageFx) S.mainWorld.stageFx.hearth = 1;
  if (S.mainWorld && S.mainWorld.resetChandelier) S.mainWorld.resetChandelier();
  FX.chandelierDropped = false; FX.T.chandelier = 1; FX.T.smoke = 0; FX.T.hearth = 1; FX.T.lamps = defaultFxTarget().lamps; FX.T.ambient = 1; FX.particles.length = 0;
  restorePaintedFaces(true);
  refreshActors();
  if (S.lab.active) { setCameraHome(venueHomeCam(vid)); updateLabUI(); }
  notify(vid === 'fight_club' ? 'The Gilded Ram becomes a fight club' : 'The Gilded Ram is a tavern again');
  return vid;
}
function spawnShards(x, y, z, kind) {
  const p = projectWorld(x, y, z); if (!p) return;
  const sc = Math.max(0.65, (p.s || 100) / 105);
  const pal = kind === 'glass' ? ['#d6ecec', '#8fbcc8', '#fff0c0', '#c7dada'] : kind === 'wood' ? ['#ac7840', '#7e3710', '#d4a35c'] : ['#d8c9a6', '#ac7840', '#f0e4c4'];
  const n = kind === 'wood' ? 5 : 7;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, sp = (40 + Math.random() * 150) * sc;
    spawnParticle({ kind: 'shard', x: p.x + (Math.random() - 0.5) * 12 * sc, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.65 - (40 + Math.random() * 80) * sc, r: (2.0 + Math.random() * 2.6) * sc, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 14, col: pal[Math.floor(Math.random() * pal.length)], age: 0, life: 0.55 + Math.random() * 0.8, a: 0.9 + Math.random() * 0.1 });
  }
  if (kind === 'glass') spawnBurst(p.x, p.y, 3, 'spark', 0.45);
  else spawnSmokePuff(p.x, p.y, 12 * sc);
}
// SpeechQueue hook (M0): one place that queues/limits speech bubbles produced by the body (Lab overlay bubbles / game DOM barks).
function speechEnqueue(ev) {
  if (!ev || !ev.text) return;
  const text = String(ev.text);
  if (S.lab.active) {
    const arr = S.bubbles;
    // the same actor replaces its own bubble; an identical line within 1.2 s is a duplicate and is dropped
    for (let i = arr.length - 1; i >= 0; i--) if (arr[i].actor === ev.actor && arr[i].text === text && S.t - (arr[i].bornAt || 0) < 1.2) return;
    for (let i = arr.length - 1; i >= 0; i--) if (arr[i].actor === ev.actor) arr.splice(i, 1);
    arr.push({ actor: ev.actor, name: ev.name, text, until: S.t + 3.0, bornAt: S.t, id: ++S.bubbleSeq, volume: ev.volume || 'public', target: ev.target || null });
    if (arr.length > 4) arr.shift();
    notify(ev.name + ': ' + text);
    return;
  }
  const q = S.barks;
  if (q.length && q[q.length - 1].id === ev.actor && q[q.length - 1].line === text) return;
  q.push({ id: ev.actor, name: ev.name, line: text, volume: ev.volume || 'public' });
  if (q.length > 5) q.shift();
}
function speechQueueState() { return { lab: S.bubbles.map(b => ({ actor: b.actor, text: b.text, until: +b.until.toFixed(2) })), game: S.barks.map(b => ({ id: b.id, line: b.line })) }; }
function handleSimEvent(ev) {
  if (!ev) return;
  if (ev.type === 'say') { speechEnqueue(ev); return; }
  if (ev.type === 'object.burst') { spawnShards(ev.x, ev.y, ev.z, ev.kind); return; }
  if (ev.type === 'actor.escape') {
    refreshActors();
    if (S.lab.active) notify(ev.name + (ev.via === 'window' ? ' leaps out of the gothic window!' : ' bursts out through the front door!'));
    return;
  }
  if (ev.type === 'object.ignite') {
    const p = (typeof ev.x === 'number') ? projectWorld(ev.x, ev.y, ev.z) : null;
    if (p) { spawnBurst(p.x, p.y, 12, 'spark', 0.95); spawnBurst(p.x, p.y, 5, 'dust', 0.6); }
    addShake(0.1);
    if (S.lab.active && /^(front-door|tapestry|banner-|gallery-banner|crest|barCounter|hutch|beams)/.test(ev.id)) notify('Fire catches: ' + ev.label);
    return;
  }
  if (ev.type === 'match.phase') {
    if (S.lab.active) {
      const nm = id => { const a = S.sim && S.sim.actors.get(id); return a ? a.name : id; };
      if (ev.phase === 'call') notify('A fight is called in the pit');
      else if (ev.phase === 'round') notify('The fight begins!');
      else if (ev.phase === 'down') notify('Down! ' + nm(ev.winner) + ' wins!');
    }
    return;
  }
  if (ev.type === 'hit') { if (S.lab.active) addShake(0.12 + Math.min(0.22, (ev.dmg || 8) / 90)); return; }
  if (ev.type === 'all.escaped') { if (S.lab.active) notify('Everyone got out!'); return; }
  if (ev.type === 'fire.burntout') {
    S.burntOut = true;
    const w = S.mainWorld || S.world;
    if (w && w.stageFx) w.stageFx.hearth = 0.18;
    FX.T.hearth = Math.min(FX.T.hearth, 0.26); FX.T.lamps = Math.min(FX.T.lamps, 0.1); FX.T.chandelier = Math.min(FX.T.chandelier, 0.03); FX.T.ambient = Math.min(FX.T.ambient, 0.8);
    if (S.lab.active) notify('The fire burns itself out — only embers and soot remain');
    return;
  }
}
function syncSimToStage(dt) {
  const sim = S.sim; if (!sim) return;
  const running = simRunning();
  // player presence for the body's sensors: the stranger stands at the hearth-side spot during game scenes in the tavern
  if (sim.setPlayer) sim.setPlayer({ active: !!(S.game.active && S.game.tavern && !S.lab.active), x: 0.4, z: 3.0 });
  if (running) { if (sim.paused) sim.resume(); sim.update(dt); } else if (!sim.paused) sim.pause();
  const evs = sim.drainEvents();
  if (evs.length) for (const ev of evs) handleSimEvent(ev);
  // particles + fire visuals for the overlay
  S.fireVisuals = sim.fireVisuals ? sim.fireVisuals() : [];
  if (running && !S.isolated && S.fireVisuals.length) {
    for (const f of S.fireVisuals) {
      const p = projectWorld(f.x, f.y, f.z); if (!p) continue;
      const sc = p.s || 100;
      if (Math.random() < dt * (3.4 * f.intensity + 1.1)) spawnSmokePuff(p.x + (Math.random() - 0.5) * sc * 0.3, p.y - sc * 0.08, Math.max(12, sc * 0.2 + Math.random() * sc * 0.22));
      if (Math.random() < dt * (8 * f.intensity + 2)) addEmber({ x: p.x + (Math.random() - 0.5) * sc * 0.32, y: p.y - Math.random() * sc * 0.18 });
    }
  }
  // fire smoke floor in the 2D overlay (kept separate from director smoke targets)
  const target = running ? Math.max(sim.fireSmokeLevel ? sim.fireSmokeLevel() : 0, sim.fire.active ? 0.16 : 0) : 0;
  S.simFireSmoke += (target - S.simFireSmoke) * (1 - Math.exp(-dt * 1.7));
  if (S.simFireSmoke > 0.01) {
    if (FX.T.smoke < S.simFireSmoke) { FX.T.smoke = S.simFireSmoke; S.lastFireSmoke = FX.T.smoke; }
    else if (Math.abs(FX.T.smoke - S.lastFireSmoke) < 1e-6) S.lastFireSmoke = S.simFireSmoke;
  } else if (S.lastFireSmoke > 0) {
    if (Math.abs(FX.T.smoke - S.lastFireSmoke) < 1e-6) FX.T.smoke = 0;
    S.lastFireSmoke = 0;
  }
  // painted banners/tapestry/door/crest burn in the sprite atlas (~6 Hz repaint)
  S.paintAcc += dt;
  if (S.paintAcc >= 0.16) { S.paintAcc = 0; syncPaintedBurn(); }
  // global palette char: ENV swatches darken toward BURNT_PALETTE as the architecture soot spreads
  const st = sim.soot;
  if (st) {
    const avgS = ((st.back || 0) + (st.left || 0) + (st.right || 0) + (st.ceil || 0) + (st.floor || 0)) / 5;
    const maxS = Math.max(st.back || 0, st.left || 0, st.right || 0, st.ceil || 0, st.floor || 0);
    const bm = clamp(avgS * 0.6 + maxS * 0.4, 0, 1);
    const pm = bm <= 0.08 ? 0 : clamp((bm - 0.08) / 0.84, 0, 1);
    applyPaletteBurn(pm * pm * (3 - 2 * pm));
  }
  // speech barks queue (game speech bubbles / lab notice)
  if (S.barks.length && !S.lab.active && performance.now() >= S.barkNext) {
    const api = window.__elderglenV2;
    if (api && typeof api.speechShow === 'function') {
      const b = S.barks.shift();
      try { api.speechShow([{ id: b.id, name: b.name, line: b.line }], { duration: 2200 }); } catch { /* ignore */ }
      S.barkNext = performance.now() + 1850;
    }
  }
}
function updateSimHud() {
  if (!S.lab.active || S.lab.mode !== 'ambient' || !S.sim) return;
  const cur = $('eg-lab-current'); if (!cur) return;
  const sim = S.sim;
  const nice = s => { const t = String(s).charAt(0).toUpperCase() + String(s).slice(1); return t; };
  const bits = sim.activeActors().map(a => {
    const act = a.outside ? 'escaped' : (a.activity || a.intent || a.mode || 'idle');
    const fear = a.fear > 0.05 ? ` <span style="color:#e08a5a">fear ${(a.fear * 100) | 0}%</span>` : '';
    return `<b>${a.name}</b>: ${nice(String(act).replace(/^fight:/, ''))}${fear}`;
  });
  let nf = 0; for (const o of sim.objectList) if (o.state !== 'intact') nf++;
  const active = sim.fire.active || sim.pending.length > 0;
  const fireTxt = active ? ` <span style="color:#ff9a4a">· FIRE (${nf})</span>` : (sim.fire.burntOut && nf ? ' · burnt out' : '');
  const mtxt = sim.venueId === 'fight_club' ? ` · pit: ${sim.match.phase}${sim.match.winner ? ' (' + sim.match.winner + ')' : ''}` : '';
  cur.innerHTML = `<b>${sim.venueId === 'fight_club' ? 'Fight club' : 'Living tavern'}</b>${fireTxt}${mtxt}<br>${bits.join(' · ')}`;
  const st = $('eg-lab-status');
  if (st) st.textContent = `${sim.venueId === 'fight_club' ? 'Fight club' : 'Living sim'} · splats ${S.worldCount ? S.worldCount.toLocaleString('en-US') : '…'} · ${S.fps ? S.fps.toFixed(0) + ' fps' : 'loading…'}`;
}
let sootData = null;
function hash01(i, s) { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); }
function ensureSootData() {
  if (sootData) return sootData;
  const patches = [];
  const addPlane = (zone, plane, n, seed, rMin, rMax, thMax) => {
    for (let i = 0; i < n; i++) {
      const u = hash01(i, seed), v = hash01(i, seed + 1.7), w = hash01(i, seed + 3.3);
      let x, y, z;
      if (plane === 'back') { x = -5.2 + u * 10.4; y = 0.3 + v * 6.1; z = -4.4; }
      else if (plane === 'left') { x = -5.4; z = -4.3 + u * 9.2; y = 0.3 + v * 6.0; }
      else if (plane === 'right') { x = 5.4; z = -4.3 + u * 9.2; y = 0.3 + v * 6.0; }
      else if (plane === 'ceil') { x = -5.1 + u * 10.2; y = 6.64; z = -4.2 + v * 8.8; }
      else { x = -4.9 + u * 9.8; y = 0.04; z = -4.1 + v * 8.7; }
      patches.push({ zone, x, y, z, r: rMin + w * (rMax - rMin), th: w * thMax, n: hash01(i, seed + 5.1), c: Math.floor(hash01(i, seed + 7.7) * 3) });
    }
  };
  addPlane('back', 'back', 24, 11.3, 0.9, 2.4, 0.7);
  addPlane('left', 'left', 20, 23.1, 0.9, 2.3, 0.72);
  addPlane('right', 'right', 20, 37.7, 0.9, 2.3, 0.72);
  addPlane('ceil', 'ceil', 18, 51.9, 1.0, 2.6, 0.75);
  addPlane('floor', 'floor', 26, 67.1, 0.9, 2.5, 0.75);
  const embers = [];
  for (let i = 0; i < 34; i++) {
    const u = hash01(i, 91.7), v = hash01(i, 95.3), sel = i % 5;
    let zone, x, y, z;
    if (sel === 0) { zone = 'back'; x = -4.8 + u * 9.6; y = 0.3 + v * 5.6; z = -4.38; }
    else if (sel === 1) { zone = 'left'; x = -5.38; z = -4.0 + u * 8.6; y = 0.4 + v * 5.4; }
    else if (sel === 2) { zone = 'right'; x = 5.38; z = -4.0 + u * 8.6; y = 0.4 + v * 5.4; }
    else if (sel === 3) { zone = 'ceil'; x = -4.6 + u * 9.2; y = 6.6; z = -3.8 + v * 8.2; }
    else { zone = 'floor'; x = -4.4 + u * 8.8; y = 0.05; z = -3.9 + v * 8.3; }
    embers.push({ zone, x, y, z, ph: hash01(i, 99.1) * 6.28, sp: 0.7 + hash01(i, 101.3) * 1.8, sz: 0.018 + hash01(i, 103.7) * 0.02 });
  }
  sootData = { patches, embers };
  return sootData;
}
function drawSimSoot(ctx, t) {
  const sim = S.sim; if (!sim || !sim.soot) return;
  const soot = sim.soot;
  const sb = clamp(soot.back || 0, 0, 1), sl = clamp(soot.left || 0, 0, 1), sr = clamp(soot.right || 0, 0, 1), sc = clamp(soot.ceil || 0, 0, 1), sf = clamp(soot.floor || 0, 0, 1);
  if (sb + sl + sr + sc + sf < 0.02) return;
  const data = ensureSootData();
  const quad = (pts, color) => {
    const out = [];
    for (const q of pts) { const p = projectWorld(q[0], q[1], q[2]); if (!p) return; out.push(p); }
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(out[0].x, out[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(out[i].x, out[i].y);
    ctx.closePath(); ctx.fill();
  };
  ctx.save();
  // walls / ceiling / floor charring base
  if (sl > 0.01) quad([[-5.42, 0.02, -4.45], [-5.42, 0.02, 5.6], [-5.42, 6.7, 5.6], [-5.42, 6.7, -4.45]], `rgba(12,10,10,${(0.13 * sl).toFixed(3)})`);
  if (sr > 0.01) quad([[5.42, 0.02, -4.45], [5.42, 0.02, 5.6], [5.42, 6.7, 5.6], [5.42, 6.7, -4.45]], `rgba(12,10,10,${(0.13 * sr).toFixed(3)})`);
  if (sb > 0.01) quad([[-5.42, 0.02, -4.42], [5.42, 0.02, -4.42], [5.42, 6.7, -4.42], [-5.42, 6.7, -4.42]], `rgba(12,10,10,${(0.13 * sb).toFixed(3)})`);
  if (sc > 0.01) quad([[-5.42, 6.66, -4.42], [5.42, 6.66, -4.42], [5.42, 6.66, 5.6], [-5.42, 6.66, 5.6]], `rgba(10,9,9,${(0.22 * sc).toFixed(3)})`);
  if (sf > 0.01) quad([[-5.4, 0.03, -4.4], [5.4, 0.03, -4.4], [5.4, 0.03, 5.6], [-5.4, 0.03, 5.6]], `rgba(11,9,9,${(0.10 * sf).toFixed(3)})`);
  // blotchy soot stains in world space (kept subtle: the palette char does the heavy lifting)
  for (const pch of data.patches) {
    const lvl = soot[pch.zone] || 0; if (lvl <= pch.th) continue;
    const p = projectWorld(pch.x, pch.y, pch.z); if (!p) continue;
    const k = clamp((lvl - pch.th) / Math.max(0.12, 1 - pch.th), 0, 1);
    const rr = pch.r * (p.s || 100) * (0.24 + 0.3 * k);
    const al = Math.min(0.46, k * (0.2 + 0.26 * pch.n));
    if (pch.c === 0) drawRadial(ctx, p.x, p.y, rr, al, 'sootA', [[0, '9,7,7', 1], [0.55, '12,9,8', 0.72], [1, '16,12,10', 0]]);
    else if (pch.c === 1) drawRadial(ctx, p.x, p.y, rr, al * 0.7, 'sootB', [[0, '30,20,14', 1], [0.55, '24,16,11', 0.62], [1, '18,13,10', 0]]);
    else drawRadial(ctx, p.x, p.y, rr, al * 0.3, 'sootC', [[0, '104,94,84', 1], [0.55, '78,69,62', 0.45], [1, '50,45,40', 0]]);
  }
  // lingering embers / glowing cracks in the char
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (const em of data.embers) {
    const lvl = soot[em.zone] || 0; if (lvl < 0.12) continue;
    const p = projectWorld(em.x, em.y, em.z); if (!p) continue;
    const fl = 0.5 + 0.5 * Math.sin(t * em.sp + em.ph);
    const hot = clamp((lvl - 0.12) / 0.88, 0, 1) * (0.22 + 0.62 * fl);
    if (hot < 0.03) continue;
    drawRadial(ctx, p.x, p.y, Math.max(5, em.sz * (p.s || 100) * 3.6), 0.8 * hot, 'ember', [[0, '255,190,105', 1], [0.4, '255,110,45', 0.55], [1, '140,40,10', 0]]);
  }
  ctx.restore();
  ctx.restore();
}
function pixelFlame(ctx, cx, baseY, w, h, t, seed) {
  const S = Math.max(2, Math.round(w / 10));
  const cols = ['#7e3710', '#b95614', '#ea7c1e', '#ffa63a', '#ffd06e', '#fff0c0'];
  const tongues = [[0, 1.0, 1.0], [-0.62, 0.62, 0.8], [0.6, 0.66, 0.82], [-1.08, 0.4, 0.62], [1.05, 0.42, 0.64]];
  for (let j = 0; j < tongues.length; j++) {
    const off = tongues[j][0], hgt = tongues[j][1], wd = tongues[j][2];
    const flick = 0.84 + 0.16 * Math.sin(t * (7.3 + j * 1.1) + seed + j * 1.9);
    const hh = h * hgt * flick, ww = Math.max(S * 2, w * wd * 0.44);
    const bx = cx + off * w * 0.52;
    const steps = Math.max(4, Math.round(hh / (S * 2.2)));
    for (let k = 0; k < steps; k++) {
      const u = k / steps;
      const sway = Math.sin(t * (5.2 + j * 0.5) + seed * 1.7 + u * 3.4 + j) * ww * 0.4 * u;
      const f2 = 0.5 + 0.5 * Math.sin(t * (11 + j) + seed + k * 1.4 + j * 2.3);
      const lvl = Math.max(0, Math.min(5, Math.floor((1 - u) * 5.0 + (f2 - 0.5) * 1.1 + (j === 0 ? 1.2 : 0))));
      const rows = Math.max(1, Math.round(ww * (1 - u * 0.9) / S) - (k > steps * 0.72 && ((k + j) & 1) ? 1 : 0));
      const wpx = Math.max(S, rows * S), hpx = Math.ceil(S * 1.5);
      ctx.fillStyle = cols[Math.min(5, Math.max(0, lvl))];
      ctx.fillRect(Math.round((bx + sway) / S) * S - wpx / 2, Math.round((baseY - (k + 1) * (hh / steps)) / S) * S, wpx, hpx);
    }
  }
}
function labVisibleLogical() {
  // Logical 1280x720 rect actually visible in the Lab stage (cover-mapped canvas minus the Lab panel overlay).
  const el = S.glCanvas || S.fxCanvas; if (!el || !el.getBoundingClientRect) return { x0: 0, x1: RENDER_W, y0: 0, y1: RENDER_H };
  const r = el.getBoundingClientRect();
  if (!(r.width > 10 && r.height > 10)) return { x0: 0, x1: RENDER_W, y0: 0, y1: RENDER_H };
  let vx0 = r.left, vx1 = r.right, vy0 = r.top, vy1 = r.bottom;
  const panel = S.labEl && S.labEl.querySelector('.eg-lab-panel');
  const pr = panel && panel.getBoundingClientRect();
  if (pr && pr.width > 10 && pr.height > 10) {
    if (pr.left > r.left + r.width * 0.5) vx1 = Math.min(vx1, pr.left);
    else if (pr.top > r.top + r.height * 0.3) vy1 = Math.min(vy1, pr.top);
  }
  const sc = Math.max(r.width / RENDER_W, r.height / RENDER_H);
  const ox = r.left + (r.width - RENDER_W * sc) / 2, oy = r.top + (r.height - RENDER_H * sc) / 2;
  return {
    x0: clamp((vx0 - ox) / sc, 0, RENDER_W), x1: clamp((vx1 - ox) / sc, 0, RENDER_W),
    y0: clamp((vy0 - oy) / sc, 0, RENDER_H), y1: clamp((vy1 - oy) / sc, 0, RENDER_H)
  };
}
function drawSimBubbles(ctx) {
  const sim = S.sim; if (!sim || !S.bubbles.length) return;
  const vb = labVisibleLogical();
  const bx0 = vb.x0, bx1 = vb.x1, by0 = vb.y0, by1 = vb.y1;
  const placed = [];
  ctx.font = 'bold 20px ui-monospace, Consolas, monospace';
  for (const b of S.bubbles) {
    const a = sim.actors.get(b.actor); if (!a || a.outside) continue;
    const p = projectWorld(a.x, 2.02, a.z); if (!p) continue;
    if (!b.lines) {
      const words = String(b.text || '').split(/\s+/).filter(Boolean);
      const lines = []; let cur = '';
      for (const w of words) {
        const nx = cur ? cur + ' ' + w : w;
        if (ctx.measureText(nx).width > 236 && cur) { lines.push(cur); cur = w; } else cur = nx;
        if (lines.length >= 2 && cur) break;
      }
      if (cur && lines.length < 3) lines.push(cur);
      b.lines = lines;
      let wmax = 0; for (const l of lines) wmax = Math.max(wmax, ctx.measureText(l).width);
      b.w = Math.min(268, wmax + 22); b.h = lines.length * 24 + 14;
    }
    const x = clamp(p.x - b.w / 2, bx0 + 8, bx1 - b.w - 8);
    let y = clamp(p.y - b.h - 26, by0 + 10, by1 - b.h - 16);
    // stack upward if it would overlap an earlier bubble
    for (let guard = 0; guard < 4; guard++) {
      const hit = placed.find(r => x < r.x + r.w + 6 && x + b.w + 6 > r.x && y < r.y + r.h + 12 && y + b.h + 12 > r.y);
      if (!hit) break;
      if (y - hit.y > by0 + 10) { y = hit.y - b.h - 12; break; }
      y = Math.min(by1 - b.h - 12, hit.y + hit.h + 12);
    }
    y = clamp(y, by0 + 8, by1 - b.h - 14);
    placed.push({ x, y, w: b.w, h: b.h });
    ctx.save();
    ctx.font = 'bold 20px ui-monospace, Consolas, monospace'; ctx.textBaseline = 'top';
    // pixel-cut panel with a tail pointing at the speaker
    ctx.fillStyle = 'rgba(10,8,7,0.92)'; ctx.fillRect(x + 4, y, b.w - 8, b.h); ctx.fillRect(x, y + 4, b.w, b.h - 8);
    ctx.strokeStyle = 'rgba(214,164,92,0.92)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 4, y + 1); ctx.lineTo(x + b.w - 4, y + 1); ctx.moveTo(x + b.w - 1, y + 4); ctx.lineTo(x + b.w - 1, y + b.h - 4); ctx.moveTo(x + b.w - 4, y + b.h - 1); ctx.lineTo(x + 4, y + b.h - 1); ctx.moveTo(x + 1, y + b.h - 4); ctx.lineTo(x + 1, y + 4); ctx.stroke();
    const tx = clamp(p.x, x + 14, x + b.w - 14);
    ctx.fillStyle = 'rgba(10,8,7,0.92)'; ctx.beginPath(); ctx.moveTo(tx - 6, y + b.h - 1); ctx.lineTo(tx + 6, y + b.h - 1); ctx.lineTo(tx, y + b.h + 9); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(214,164,92,0.92)'; ctx.beginPath(); ctx.moveTo(tx - 6, y + b.h - 1); ctx.lineTo(tx, y + b.h + 9); ctx.lineTo(tx + 6, y + b.h - 1); ctx.stroke();
    ctx.fillStyle = '#ffe8c2';
    b.lines.forEach((l, i) => ctx.fillText(l, x + 11, y + 8 + i * 24));
    ctx.restore();
  }
}
function drawSimWorldFx(ctx, t) {
  const sim = S.sim; if (!sim || S.isolated) return;
  // fight-club ring chalked on the floor
  if (sim.venueId === 'fight_club') {
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    for (const [rad, al, lw] of [[1.32, 0.42, 2.4], [1.46, 0.2, 1.4]]) {
      ctx.beginPath(); let started = false;
      for (let i = 0; i <= 36; i++) {
        const a = i / 36 * TAU, p = projectWorld(PIT_CX + Math.cos(a) * rad, 0.06, PIT_CZ + Math.sin(a) * rad);
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = `rgba(255,224,170,${al})`; ctx.lineWidth = lw; ctx.stroke();
    }
    ctx.restore();
  }
  // charring / soot on walls, ceiling and floor (world-projected; persists after burnout until reset)
  drawSimSoot(ctx, t);
  // charred wreckage: irregular soot scars + debris chunks (never clean rectangles)
  const chars = sim.charredVisuals ? sim.charredVisuals() : [];
  if (chars.length) {
    ctx.save();
    for (const c of chars) {
      const seed = c.x * 3.7 + c.z * 9.1 + c.hx * 5.3;
      const hsh = i => { const v = Math.sin(seed + i * 12.9898) * 43758.5453; return v - Math.floor(v); };
      const ring = (n, rr0, rr1, phase, yy) => {
        const out = [];
        for (let i = 0; i < n; i++) {
          const a = i / n * TAU + phase, w = rr0 + (rr1 - rr0) * hsh(i + (phase ? 20 : 0));
          const p = projectWorld(c.x + Math.cos(a) * c.hx * w, yy, c.z + Math.sin(a) * c.hz * w);
          if (!p) return null; out.push(p);
        }
        return out;
      };
      const outer = ring(13, 0.68, 1.12, 0, 0.045); if (!outer) continue;
      ctx.fillStyle = c.kind === 'runner' ? 'rgba(9,7,6,0.62)' : 'rgba(11,8,7,0.72)';
      ctx.beginPath(); ctx.moveTo(outer[0].x, outer[0].y); for (let i = 1; i < outer.length; i++) ctx.lineTo(outer[i].x, outer[i].y); ctx.closePath(); ctx.fill();
      const inner = ring(9, 0.36, 0.74, 0.35, 0.048);
      if (inner) {
        ctx.fillStyle = 'rgba(5,4,4,0.55)';
        ctx.beginPath(); ctx.moveTo(inner[0].x, inner[0].y); for (let i = 1; i < inner.length; i++) ctx.lineTo(inner[i].x, inner[i].y); ctx.closePath(); ctx.fill();
      }
      const nd = c.kind === 'runner' ? 6 : 10;
      for (let i = 0; i < nd; i++) {
        const a = hsh(i + 40) * TAU, rr = 0.5 + hsh(i + 50) * 0.68;
        const p = projectWorld(c.x + Math.cos(a) * c.hx * rr, 0.055, c.z + Math.sin(a) * c.hz * rr); if (!p) continue;
        const sz = Math.max(1.6, (p.s || 100) * (0.022 + hsh(i + 60) * 0.034));
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(hsh(i + 70) * TAU);
        ctx.fillStyle = i % 4 === 0 ? 'rgba(66,50,38,0.85)' : 'rgba(9,7,6,0.92)';
        ctx.fillRect(-sz, -sz * 0.55, sz * 2, sz * 1.1); ctx.restore();
      }
      const p = projectWorld(c.x, 0.07, c.z);
      if (p) { ctx.save(); ctx.globalCompositeOperation = 'screen'; drawRadial(ctx, p.x, p.y, (p.s || 100) * Math.max(c.hx, c.hz) * 0.44, 0.15 + 0.06 * Math.sin(t * 3.1 + c.x), 'a', [[0, '255,120,50', 1], [0.5, '180,60,20', 0.4], [1, '80,20,10', 0]]); ctx.restore(); }
    }
    ctx.restore();
  }
  const fires = S.fireVisuals;
  if (!fires || !fires.length) return;
  // soft warm glow behind the flames (screen), then crisp pixel tongues drawn opaque on top
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (const f of fires) {
    const p = projectWorld(f.x, f.y, f.z); if (!p) continue;
    const inten = clamp(f.intensity, 0.1, 1.1);
    lightGlow(ctx, p, '255,120,42', 0.26 * inten, 150 + 120 * f.radius);
  }
  ctx.restore();
  ctx.save();
  for (const f of fires) {
    const p = projectWorld(f.x, f.y, f.z); if (!p) continue;
    const sc = p.s || 100, inten = clamp(f.intensity, 0.1, 1.1);
    const tall = f.kind === 'cloth' || f.kind === 'door', struct = f.kind === 'structure';
    const baseY = p.y + (tall ? sc * f.radius * 0.35 : 0);
    const wpx = sc * (struct ? 0.5 : f.kind === 'runner' ? 0.34 : (tall ? 0.42 : 0.36 + 0.3 * f.radius));
    const hpx = sc * (struct ? 0.34 + 0.28 * inten : tall ? 0.55 + 0.35 * inten : 0.38 + 0.36 * inten) * (0.72 + 0.28 * inten);
    const seed = f.x * 3.1 + f.z * 5.7;
    const clusters = struct ? 2 : f.kind === 'runner' ? 2 : f.kind === 'furniture' ? 3 : 1;
    for (let c = 0; c < clusters; c++) {
      const mid = Math.floor(clusters / 2);
      const ox = clusters === 1 ? 0 : (c / (clusters - 1) - 0.5) * sc * (struct ? f.radius * 0.9 : f.radius * (f.kind === 'runner' ? 0.95 : 0.8));
      pixelFlame(ctx, p.x + ox, baseY, wpx * (c === mid ? 1 : 0.72), hpx * (c === mid ? 1 : 0.74), t, seed + c * 2.3);
    }
  }
  ctx.restore();
}
function applyRage() {
  for (const w of [S.mainWorld, S.studioWorld]) if (w && typeof w.setForceMark === 'function') for (const id of LAB_IDS) w.setForceMark(id, !!S.lab.rage[id]);
}
async function setLabIsolated(on) {
  if (!S.lab.active) return;
  on = !!on;
  if (on) {
    if (!S.scene) { try { await ensureWorld(); } catch (e) { return; } }
    if (!S.studioWorld && S.scene && typeof S.scene.studio === 'function') {
      if (!S.studioBuilding) S.studioBuilding = Promise.resolve().then(() => S.scene.studio(11, { actors: BUILD_ACTORS.map(a => ({ ...a })) })).then(w => (S.studioWorld = w));
      try { await S.studioBuilding; } catch (e) { console.error('[tavern-stage] studio build failed', e); } finally { S.studioBuilding = null; }
    }
    if (!S.studioWorld) return;
    S.isolated = true; S.world = S.studioWorld;
    if (S.fxCanvas) S.fxCanvas.style.display = 'none';
    applyRage(); setupLabScene(); setCameraHome(labHomeCam());
  } else {
    S.isolated = false;
    if (S.mainWorld) S.world = S.mainWorld;
    if (S.fxCanvas) S.fxCanvas.style.display = '';
    setupLabScene(); setCameraHome(labHomeCam());
  }
  updateLabUI();
}
function setLabCam(yaw, pitch, dist, tx, ty, tz) {
  const c = S.cam; if (!c) return;
  S.camAnim = null; S.focusReturnAt = 0;
  if (Number.isFinite(yaw)) c.yaw = S.isolated ? yaw : clamp(yaw, -1.35, 1.35);
  if (Number.isFinite(pitch)) c.pitch = clamp(pitch, -0.22, 0.78);
  if (Number.isFinite(dist)) c.dist = clamp(dist, S.isolated ? 0.55 : 2.0, 9.5);
  if (Number.isFinite(tx) && Number.isFinite(ty) && Number.isFinite(tz)) c.target = [tx, ty, tz];
  clampGameCam(c);
}
function updateLabTimers() {
  for (const id of LAB_IDS) {
    if (S.lab.timers[id] && S.t >= S.lab.timers[id]) {
      S.lab.timers[id] = 0;
      if (S.lab.current[id] !== 'idle') {
        S.lab.current[id] = 'idle';
        const spot = LAB_SPOTS[id];
        const base = S.world && S.world.actorOverride && S.world.actorOverride[id];
        if (S.world && S.lab.mode === 'center') S.world.setActorOverride(id, { x: base ? base.x : spot.x, z: base ? base.z : spot.z, yaw: base ? base.yaw : spot.yaw, mode: 'idle' });
        if (S.lab.active) updateLabUI();
      }
    }
  }
}

// ================================================================ lab & game lifecycle
function mountRig(container) {
  if (!S.rig || !container) return;
  if (S.rig.parentElement !== container) container.appendChild(S.rig);
  container.classList.remove('hidden');
}
function parkRig() {
  if (!S.rig) return;
  const holder = $('eg-rig-holder');
  if (holder && S.rig.parentElement !== holder) holder.appendChild(S.rig);
  if (S.gameMount) S.gameMount.classList.add('hidden');
  const wrap = $('stage-wrap'); if (wrap) wrap.classList.remove('tavern-live');
}
function loopWanted() { return !!(S.world && (S.lab.active || S.previewLoc || (S.game.active && S.game.shown))); }
function startLoop() {
  if (S.running) return;
  S.running = true; S.lastTs = 0;
  S.raf = requestAnimationFrame(tick);
}
function stopLoop() {
  S.running = false; cancelAnimationFrame(S.raf); S.raf = 0;
}
function ensureLoopIfNeeded() {
  if (loopWanted()) {
    if (!S.running) startLoop();
    else if (!S.raf) S.raf = requestAnimationFrame(tick);
  } else stopLoop();
}

function syncGame(view) {
  if (!S.inited) createDom();
  const prevTavern = S.game.tavern;
  const prevShown = !!(S.game.active && S.game.shown);
  const prevLoc = S.game.loc;
  S.game.view = view || null;
  if (window.EGLivingAdapter) { try { window.EGLivingAdapter.syncView(view); } catch { /* ignore */ } }
  const active = !!(view && view.player);
  const loc = active ? view.player.location : null;
  const def = loc && STAGE_LOCS[loc] ? STAGE_LOCS[loc] : null;
  S.game.active = active;
  S.game.loc = loc;
  S.game.tavern = loc === 'tavern';
  S.game.shown = !!(active && def);
  if (S.lab.active) return;
  const wrap = $('stage-wrap');
  if (!S.game.shown) {
    parkRig(); stopLoop();
    if (wrap) { wrap.classList.remove('tavern-live'); wrap.style.filter = ''; wrap.classList.remove('grade-blood', 'grade-cold', 'grade-ash', 'grade-warm', 'shake'); }
    return;
  }
  S.previewLoc = null;
  // New session: reset transient staging before applying the first view visual.
  const sid = view.sessionId || (view.meta && view.meta.sessionId) || null;
  const newSession = !!(sid && sid !== S.lastGameSession);
  if (newSession) { S.lastGameSession = sid; resetFx(true); closeSceneFrame(true); resetChandelierFx(true); if (S.world === S.mainWorld && S.sim) resetSceneState(true, 'tavern'); }
  const entered = newSession || !prevShown || prevLoc !== loc;
  if (entered) S.game.space = null;                 // every fresh visit starts at the location's primary space (exterior)
  const curSpace = () => (loc === 'tavern' ? null : ((S.game.space && spaceIdBelongsTo(S.game.space, loc)) ? S.game.space : defaultSpaceFor(loc)));
  const gm = S.gameMount || (createDom(), S.gameMount);
  if (wrap) wrap.classList.add('tavern-live');
  if (gm) { mountRig(gm); gm.classList.remove('hidden'); }
  const reveal = () => {
    if (S.lab.active || !S.game.shown || S.game.loc !== loc) return;
    if (loc === 'tavern') {
      if (S.world !== S.mainWorld) applyLocationWorld('tavern');
      setupGameScene(entered);
    } else {
      const sp = curSpace();
      if (S.world !== (spaceCache[sp] && spaceCache[sp].world)) { applyLocationWorld(loc, sp); setupSpaceGameScene(loc, true); }
      else setupSpaceGameScene(loc, entered);
      hideLoading();
    }
    applyVisualState(S.game.view && S.game.view.visual);
    ensureLoopIfNeeded();
    if (S.ready) revealCanvas();
  };
  if (loc === 'tavern') {
    if (S.mainWorld) reveal();
    else ensureWorld().then(reveal).catch(sceneStartedError);
  } else if (spaceCache[curSpace()]) {
    reveal();
  } else {
    ensureLocationWorld(loc, curSpace()).then(reveal).catch(sceneStartedError);
  }
}

function openLab() {
  if (!S.inited) createDom();
  if (S.lab.active) return;
  S.lab.active = true;
  S.previewLoc = null;
  if (S.mainWorld && S.world !== S.mainWorld) { S.world = S.mainWorld; S.worldCount = S.mainWorldCount || S.mainWorld.count || 0; S.spaceLoc = null; }
  S.labEl.classList.remove('hidden');
  S.labEl.classList.add('building');
  const lm = S.labMount; mountRig(lm);
  // keep game state; lab owns the rig now
  const wrap = $('stage-wrap'); if (wrap) wrap.classList.remove('tavern-live');
  const gm = S.gameMount; if (gm) gm.classList.add('hidden');
  resetFx(false);
  closeSceneFrame(true);
  resetChandelierFx(true);
  S.lab.actor = S.lab.actor || 'mira';
  S.lab.mode = 'center';
  S.lab.venue = 'tavern';
  for (const id of LAB_IDS) { S.lab.current[id] = 'idle'; S.lab.timers[id] = 0; }
  if (S.world && S.world === S.mainWorld) { ensureSim(); resetSceneState(true, 'tavern'); }
  updateLabUI();
  if (S.world) {
    setupLabScene();
    S.labEl.classList.remove('building');
    if (S.ready) { revealCanvas(); ensureLoopIfNeeded(); } else { ensureLoopIfNeeded(); }
  } else {
    ensureWorld().then(() => {
      if (!S.lab.active) return;
      setupLabScene();
      S.labEl.classList.remove('building');
      updateLabUI();
    }).catch(sceneStartedError);
  }
}

function closeLab() {
  if (!S.lab.active) return;
  S.lab.active = false;
  S.labEl.classList.add('hidden');
  S.labEl.classList.remove('building');
  if (S.isolated) { S.isolated = false; if (S.mainWorld) S.world = S.mainWorld; if (S.fxCanvas) S.fxCanvas.style.display = ''; }
  if (S.world && S.world === S.mainWorld && S.sim) resetSceneState(true, 'tavern');
  S.barks.length = 0; S.barkNext = 0;
  if (S.game.active && (S.game.tavern || S.game.shown)) {
    const wrap = $('stage-wrap'); if (wrap) wrap.classList.add('tavern-live');
    const gm = S.gameMount; if (gm) { mountRig(gm); gm.classList.remove('hidden'); }
    if (S.mainWorld && S.world !== S.mainWorld) { S.world = S.mainWorld; S.worldCount = S.mainWorldCount || S.mainWorld.count || 0; }
    syncGame(S.game.view);
  } else {
    parkRig(); stopLoop();
  }
}

// ================================================================ Director / VisualState mapping
function resetFx(instant) {
  FX.T = defaultFxTarget();
  if (instant) FX.C = defaultFxTarget();
  FX.particles.length = 0;
  FX.shake = 0; FX.flash = 0; FX.alertPulse = 0;
  S.lastVisualFocus = 'wide'; S.focusReturnAt = 0;
}
function resetChandelierFx(silent) {
  if (S.world && S.world.resetChandelier) S.world.resetChandelier();
  FX.chandelierDropped = false;
  FX.T.chandelier = 1;
  if (!silent) notify('Chandelier reset');
}
function triggerChandelierFall() {
  if (!S.world || !S.world.dropChandelier) return;
  const cf = S.world.stageFx && S.world.stageFx.chand;
  if (cf && (cf.falling || cf.fallen)) return;
  if (FX.chandelierDropped) return;
  FX.chandelierDropped = true;
  FX.T.chandelier = 0.08;
  S.world.dropChandelier();
  if (S.sim) S.sim.stimulus({ type: 'chandelier_fall' });
  notify('The chandelier is falling!');
}
function onChandelierImpact() {
  FX.shake = Math.max(FX.shake, 0.95);
  FX.flash = Math.max(FX.flash, 0.28); FX.flashColor = '#ffcf8a';
  FX.T.dust = Math.max(FX.T.dust, 0.5);
  FX.T.chandelier = 0;
  if (S.sim) S.sim.stimulus({ type: 'shake', intensity: 0.9 });
  const p = projectWorld(2.62, 0.35, 0.95);
  if (p) spawnBurst(p.x, p.y, 34, 'dust', 1.5);
  if (p) spawnBurst(p.x, p.y, 18, 'spark', 1.1);
  notify('The chandelier crashes to the floor!');
}
function addShake(intensity) { FX.shake = Math.min(1, Math.max(FX.shake, clamp(num(intensity, 0.5), 0, 1))); }
function notify(text) {
  if (!S.noticeEl) return;
  S.noticeEl.textContent = text;
  S.noticeEl.classList.add('on');
  clearTimeout(FX.noticeTimer);
  FX.noticeTimer = setTimeout(() => { if (S.noticeEl) S.noticeEl.classList.remove('on'); }, 2600);
}
function propState(p) { return p && typeof p === 'object' ? String(p.state || p.mode || p.verb || '') : String(p || ''); }

function applyVisualState(v) {
  if (!v || typeof v !== 'object') return;
  const t = FX.T;
  if (v.weather && typeof v.weather === 'object') {
    if (WEATHERS.includes(v.weather.type)) t.weather = v.weather.type;
    if (v.weather.intensity != null) t.weatherInt = clamp(num(v.weather.intensity, 0), 0, 1);
  }
  if (v.atmosphere && typeof v.atmosphere === 'object') {
    for (const k of ['fog', 'smoke', 'dust', 'vignette']) if (v.atmosphere[k] != null) t[k] = clamp(num(v.atmosphere[k], t[k]), 0, 1);
  }
  if (v.lighting && typeof v.lighting === 'object') {
    if (v.lighting.ambient != null) t.ambient = clamp(num(v.lighting.ambient, t.ambient), 0.05, 1);
    t.flicker = !!v.lighting.flicker;
    const src = v.lighting.sources;
    if (src && typeof src === 'object') {
      if (src.hearth != null) t.hearth = clamp(num(src.hearth, t.hearth), 0, 1);
      if (src.lamps != null) t.lamps = clamp(num(src.lamps, t.lamps), 0, 1);
      if (src.moon != null) t.moon = clamp(num(src.moon, t.moon), 0, 1);
    }
  }
  if (v.colorGrade && GRADES.includes(v.colorGrade)) t.grade = v.colorGrade;
  if (v.props && typeof v.props === 'object') {
    for (const [name, raw] of Object.entries(v.props)) {
      const key = name.toLowerCase(), state = propState(raw).toLowerCase();
      if (/chand/.test(key)) {
        if (/drop|broken|fallen|fall/.test(state)) { if (!FX.chandelierDropped) triggerChandelierFall(); }
        else if (/out|douse/.test(state)) { t.chandelier = 0.05; }
        else if (/normal|lit|burn|ignite|ok/.test(state) && FX.chandelierDropped) resetChandelierFx(true);
      } else if (/hearth/.test(key)) {
        if (/out|douse/.test(state)) t.hearth = 0.06;
        else if (/burn|ignite|lit/.test(state)) t.hearth = Math.max(t.hearth, 0.9);
      } else if (/lamp|lantern|candle/.test(key)) {
        if (/out|douse/.test(state)) t.lamps = Math.min(t.lamps, 0.08);
        else if (/burn|ignite|lit/.test(state)) t.lamps = Math.max(t.lamps, 0.9);
      }
    }
  }
  if (v.camera && typeof v.camera === 'object') {
    if (v.camera.shake > 0.03) addShake(num(v.camera.shake, 0.4) * 0.55);
    if (v.camera.focus) {
      const f = String(v.camera.focus);
      if (f !== S.lastVisualFocus) {
        S.lastVisualFocus = f;
        if (f === 'wide' || f === 'player' || f === 'none') focusCamera('wide', 0.85, 0);
        else focusCamera(f, 0.9, 0);
      }
    }
  }
}

function applyCue(c) {
  if (!c || typeof c !== 'object') return;
  const type = String(c.type || '').toUpperCase();
  const t = FX.T;
  if (type === 'PROP') {
    const prop = String(c.prop || c.target || '').toLowerCase();
    const mode = String(c.mode || c.verb || c.state || '').toLowerCase();
    if (/chand/.test(prop)) {
      if (/drop|break|broken|fall/.test(mode) || /drop|broken/.test(String(c.state || '').toLowerCase())) triggerChandelierFall();
      else if (/douse|out/.test(mode)) { t.chandelier = 0.05; }
      else if (/ignite|burn|lit/.test(mode)) { t.chandelier = 1; if (S.world && S.world.stageFx) S.world.stageFx.chandelier = 1; }
      else if (/reset|normal/.test(mode)) resetChandelierFx(true);
    } else if (/hearth/.test(prop)) {
      if (/douse|out|extinguish/.test(mode)) t.hearth = 0.06;
      else if (/ignite|light|burn|drop/.test(mode)) t.hearth = 1;
    } else if (/lamp|lantern|candle/.test(prop)) {
      if (/douse|out|extinguish/.test(mode)) t.lamps = 0.08;
      else if (/ignite|light|burn/.test(mode)) t.lamps = 1;
    } else if (/ignite|burn|catch|light/.test(mode) && S.sim && (/banner|tapestry|curtain|runner|table|door|barrel|crate|cloth/.test(prop) || (S.sim.objects && S.sim.objects[prop]))) {
      ensureSim();
      if (S.sim && S.sim.venueId) {
        if (S.lab.active && S.lab.mode !== 'ambient') setLabMode('ambient', true);
        if (S.sim.igniteObject(prop)) notify('Fire catches: ' + cap(prop));
      }
    } else if (/drop|break|dropped|broken/.test(mode)) {
      addShake(0.35); notify(cap(prop || 'Something') + ' hits the floor');
      const p = projectWorld(0.6, 0.5, 0.4); if (p) spawnBurst(p.x, p.y, 12, 'dust', 0.9);
    }
  } else if (type === 'LIGHT') {
    const target = String(c.target || '').toLowerCase(), verb = String(c.verb || '').toLowerCase();
    if (c.level != null) t.ambient = clamp(num(c.level, t.ambient), 0.05, 1);
    if (c.ambient != null) t.ambient = clamp(num(c.ambient, t.ambient), 0.05, 1);
    if (c.flicker != null) t.flicker = !!c.flicker;
    if (c.sources && typeof c.sources === 'object') {
      if (c.sources.hearth != null) t.hearth = clamp(num(c.sources.hearth, t.hearth), 0, 1);
      if (c.sources.lamps != null) t.lamps = clamp(num(c.sources.lamps, t.lamps), 0, 1);
      if (c.sources.moon != null) t.moon = clamp(num(c.sources.moon, t.moon), 0, 1);
    }
    if (target && /hearth/.test(target)) t.hearth = /douse|out/.test(verb) ? 0.06 : /ignite|light/.test(verb) ? 1 : t.hearth;
    else if (target && /lamp|candle|lantern/.test(target)) t.lamps = /douse|out/.test(verb) ? 0.08 : /ignite|light/.test(verb) ? 1 : t.lamps;
    else if (verb) {
      if (/douse|out|extinguish/.test(verb)) { t.lamps = 0.12; t.hearth = 0.25; t.chandelier = 0.08; }
      else if (/ignite|light/.test(verb)) { t.hearth = 1; t.lamps = 1; t.chandelier = 1; }
    }
  } else if (type === 'ATMOSPHERE') {
    for (const k of ['fog', 'smoke', 'dust', 'vignette']) if (c[k] != null) t[k] = clamp(num(c[k], t[k]), 0, 1);
  } else if (type === 'SMOKE') {
    if (c.density != null) t.smoke = clamp(num(c.density, t.smoke), 0, 1);
    if (c.smoke != null) t.smoke = clamp(num(c.smoke, t.smoke), 0, 1);
    notify('Smoke curls through the room');
  } else if (type === 'WEATHER') {
    if (WEATHERS.includes(c.weather)) t.weather = c.weather;
    if (c.intensity != null) t.weatherInt = clamp(num(c.intensity, t.weatherInt), 0, 1);
  } else if (type === 'COLOR') {
    if (GRADES.includes(c.grade)) t.grade = c.grade;
  } else if (type === 'FIRE' || type === 'FIRE_STARTS') {
    startFire();
  } else if (type === 'SHAKE') {
    addShake(num(c.intensity, 0.5));
    if (S.sim) S.sim.stimulus({ type: 'shake', intensity: num(c.intensity, 0.5) });
  } else if (type === 'STRIKE') {
    addShake(0.75); FX.flash = Math.max(FX.flash, 0.28); FX.flashColor = '#ffd9a0';
    if (S.sim) S.sim.stimulus({ type: 'shake', intensity: 0.75 });
  } else if (type === 'FOCUS') {
    if (c.target) focusCamera(String(c.target), 0.85, 2.6);
  } else if (type === 'SCENE_FRAME') {
    if (c.open) openSceneFrame(c.sceneId || c.scene || 'scene'); else closeSceneFrame();
  } else if (type === 'SECURITY') {
    t.alert = clamp(num(c.level, 2) / 5, 0, 1); notify('Guards are on alert');
  } else if (type === 'NPC_ARRIVE') {
    notify('A newcomer steps in from the night');
  } else if (type === 'CROWD') {
    notify('A crowd gathers in the square');
  } else if (type === 'RUMOR_RIPPLE') {
    notify('A rumour ripples through the room');
  } else if (type === 'ALERT' || type === 'PATROL') {
    notify('The watch is moving');
  } else if (type === 'SAY' || type === 'SPEECH') {
    if (S.sim) S.sim.stimulus({ type: 'say', actor: c.actor || c.speaker || c.id, text: c.text || c.line || '' });
  } else if (type === 'SPACE') {
    if (c.space) enterSpace(String(c.space));
  } else if (type === 'CHAPTER_CARD' || type === 'MOVE' || type === 'SCENE') {
    // handled by the surrounding v2 UI / location sync
  }
  // M2 living adapter: translate kernel cues into body stimuli / scene scripts (guarded against recursion)
  if (window.EGLivingAdapter && !applyCue._inAdapter) {
    applyCue._inAdapter = true; try { window.EGLivingAdapter.applyCue(c); } catch { /* ignore */ } finally { applyCue._inAdapter = false; }
  }
}

function applyVisual(v, cues) {
  if (!S.inited) createDom();
  if (S.lab.active) return;
  if (!S.game.active || !(S.game.tavern || S.game.shown)) return;
  applyVisualState(v);
  if (S.sim && v && S.world === S.mainWorld) { if (v.timeOfDay) S.sim.setTimeOfDay(v.timeOfDay); if (v.weather && v.weather.type) S.sim.setWeather(v.weather.type, v.weather.intensity); }
  if (Array.isArray(cues)) for (const c of cues) applyCue(c);
}

function openSceneFrame(sceneId) {
  const id = String(sceneId || 'scene').toLowerCase();
  const titles = { trial: 'The Trial · The Gilded Ram', feast: 'The Feast · The Gilded Ram', duel: 'The Duel · The Gilded Ram', interrogation: 'Interrogation · The Gilded Ram' };
  FX.sceneFrame = id;
  if (S.sceneFrameEl) {
    S.sceneFrameEl.querySelector('.eg-frame-title').textContent = titles[id] || id.replace(/_/g, ' ').toUpperCase();
    S.sceneFrameEl.classList.add('on');
  }
  notify(titles[id] || cap(id) + ' begins');
}
function closeSceneFrame(silent) {
  FX.sceneFrame = null;
  if (S.sceneFrameEl) S.sceneFrameEl.classList.remove('on');
  if (!silent) notify('Scene closes');
}

// ================================================================ FX simulation (lights, smoke, particles)
function spawnParticle(p) {
  if (FX.particles.length > 230) FX.particles.shift();
  FX.particles.push(p);
}
function spawnSmokePuff(x, y, size) {
  spawnParticle({ kind: 'smoke', x, y, vx: 8 + Math.random() * 16, vy: -10 - Math.random() * 16, r: size || (34 + Math.random() * 36), grow: 14 + Math.random() * 20, age: 0, life: 2.8 + Math.random() * 2.4, a: 0.14 + Math.random() * 0.12, ph: Math.random() * TAU });
}
function spawnBurst(x, y, count, kind, power = 1) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU, sp = (30 + Math.random() * 150) * power;
    if (kind === 'spark') spawnParticle({ kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50, r: 1.5 + Math.random() * 2.2, age: 0, life: 0.45 + Math.random() * 0.5, a: 0.7 + Math.random() * 0.3 });
    else spawnParticle({ kind: 'dust', x, y, vx: Math.cos(a) * sp * 0.8, vy: Math.sin(a) * sp * 0.55 - 35, r: 8 + Math.random() * 18, grow: 20 + Math.random() * 30, age: 0, life: 1.2 + Math.random() * 1.4, a: 0.12 + Math.random() * 0.2 });
  }
}
function spawnFireBurst() {
  const p = projectWorld(-0.9, 1.0, -3.45);
  if (p) { spawnBurst(p.x, p.y, 26, 'spark', 1.2); spawnBurst(p.x, p.y, 14, 'dust', 0.8); }
}
function addEmber(p) {
  spawnParticle({ kind: 'ember', x: p.x + (Math.random() - 0.5) * 55, y: p.y + (Math.random() - 0.5) * 35, vx: (Math.random() - 0.5) * 24, vy: -20 - Math.random() * 40, r: 1 + Math.random() * 1.8, age: 0, life: 0.7 + Math.random() * 1.1, a: 0.7 + Math.random() * 0.3, ph: Math.random() * TAU });
}

function updateFx(dt) {
  const T = FX.T, C = FX.C, k = 1 - Math.exp(-dt * 2.6), kf = 1 - Math.exp(-dt * 1.5);
  for (const key of ['smoke', 'fog', 'dust', 'vignette', 'ambient', 'hearth', 'lamps', 'moon', 'chandelier', 'alert']) C[key] += (T[key] - C[key]) * k;
  C.weatherInt += (T.weatherInt - C.weatherInt) * kf;
  C.weather = T.weather; C.grade = T.grade; C.flicker = T.flicker;
  FX.shake *= Math.exp(-dt * 4.2); if (FX.shake < 0.002) FX.shake = 0;
  FX.flash *= Math.exp(-dt * 5.5); if (FX.flash < 0.002) FX.flash = 0;
  FX.alertPulse += dt;

  // ambient smoke puffs / embers (projected from the room each frame; camera motion simply re-seeds positions)
  if (C.smoke > 0.03 && Math.random() < dt * C.smoke * 15) {
    const src = Math.random() < 0.55 ? projectWorld(-0.9, 1.7 + Math.random() * 1.2, -3.1) : projectWorld(0.2 + Math.random() * 2.0, 2.8 + Math.random() * 1.3, -0.8 + Math.random() * 1.8);
    if (src) spawnSmokePuff(src.x + (Math.random() - 0.5) * 90, src.y + (Math.random() - 0.5) * 40, 30 + Math.random() * 44);
  }
  if (C.hearth > 0.25 && Math.random() < dt * C.hearth * (C.flicker ? 16 : 8)) {
    const p = projectWorld(-0.9 + (Math.random() - 0.5) * 0.7, 0.55 + Math.random() * 0.7, -3.5);
    if (p) addEmber(p);
  }
  if (C.fog > 0.05 && Math.random() < dt * C.fog * 5) {
    const p = projectWorld(-2 + Math.random() * 4, 0.5 + Math.random() * 2.0, -2.5 + Math.random() * 3.5);
    if (p) spawnParticle({ kind: 'fog', x: p.x + (Math.random() - 0.5) * 200, y: p.y, vx: (Math.random() - 0.5) * 22 + 8, vy: (Math.random() - 0.5) * 5, r: 140 + Math.random() * 170, grow: 0, age: 0, life: 5 + Math.random() * 4, a: 0.06 + Math.random() * 0.07, ph: Math.random() * TAU });
  }

  const arr = FX.particles;
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i]; p.age += dt;
    if (p.age >= p.life) { arr.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'smoke' || p.kind === 'fog') { p.vx += 1.5 * dt; p.r += (p.grow || 0) * dt; p.vx *= 0.998; }
    else if (p.kind === 'shard') { p.vy += 380 * dt; p.vx *= 0.992; p.rot += (p.vr || 0) * dt; }
    else if (p.kind === 'spark' || p.kind === 'ember') { p.vy += 55 * dt; p.vx *= 0.985; p.vy *= 0.985; }
    else if (p.kind === 'dust') { p.vx *= 0.955; p.vy = p.vy * 0.955 + 12 * dt; p.r += (p.grow || 0) * dt; }
  }
}

// ================================================================ FX drawing
function projectWorld(x, y, z) {
  const cam = S.renderCam || S.cam;
  if (!cam) return null;
  const yaw = cam.yaw, pitch = cam.pitch, dist = cam.dist;
  const cp = Math.cos(pitch), sp = Math.sin(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw);
  const cx = cam.target[0] + dist * sy * cp, cyy = cam.target[1] + dist * sp, cz = cam.target[2] + dist * cy * cp;
  const fx = cam.target[0] - cx, fy = cam.target[1] - cyy, fz = cam.target[2] - cz;
  const fl = Math.hypot(fx, fy, fz) || 1;
  const f = [fx / fl, fy / fl, fz / fl];
  const rl = Math.hypot(f[2], f[0]) || 1;
  const right = [-f[2] / rl, 0, f[0] / rl];
  const up = [right[1] * f[2] - right[2] * f[1], right[2] * f[0] - right[0] * f[2], right[0] * f[1] - right[1] * f[0]];
  const qx = x - cx, qy = y - cyy, qz = z - cz;
  const zc = qx * f[0] + qy * f[1] + qz * f[2];
  if (zc <= 0.25) return null;
  const xc = qx * right[0] + qy * right[1] + qz * right[2];
  const yc = qx * up[0] + qy * up[1] + qz * up[2];
  const focal = 0.5 / Math.tan(FOV / 2);
  return { x: RENDER_W * (0.5 + (xc / zc) * focal / (RENDER_W / RENDER_H)), y: RENDER_H * (0.5 - (yc / zc) * focal), z: zc, s: focal / zc * RENDER_H };
}
function radial(ctx, x, y, r, stops) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, Math.max(1, r), 0, TAU); ctx.fill();
}
const glowCache = new Map();
function glowSprite(color, mid, midAlpha) {
  const key = color + '|' + mid + '|' + midAlpha;
  let c = glowCache.get(key);
  if (!c && typeof document !== 'undefined') {
    c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, `rgba(${color},1)`);
    grd.addColorStop(mid, `rgba(${color},${midAlpha})`);
    grd.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    glowCache.set(key, c);
  }
  return c;
}
const radialSpriteCache = new Map();
function drawRadial(ctx, x, y, r, alpha, key, stops) {
  let sp = radialSpriteCache.get(key);
  if (!sp && typeof document !== 'undefined') {
    sp = document.createElement('canvas'); sp.width = sp.height = 64;
    const g = sp.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [o, col, a] of stops) grd.addColorStop(o, `rgba(${col},${a})`);
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    radialSpriteCache.set(key, sp);
  }
  if (!sp) return;
  ctx.save(); ctx.globalAlpha = clamp(alpha, 0, 1); ctx.drawImage(sp, x - r, y - r, r * 2, r * 2); ctx.restore();
}
const vignetteCache = new Map();
function vignetteSprite(vc) {
  let c = vignetteCache.get(vc);
  if (!c && typeof document !== 'undefined') {
    c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 64 * 0.248, 64, 64, 64);
    grd.addColorStop(0, `rgba(${vc},0)`);
    grd.addColorStop(0.62, `rgba(${vc},0.35)`);
    grd.addColorStop(1, `rgba(${vc},1)`);
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    vignetteCache.set(vc, c);
  }
  return c;
}
function lightGlow(ctx, point, color, alpha, radius) {
  if (!point || alpha <= 0.005) return;
  const r = clamp(radius * (point.s / 150), 70, 620);
  const sp = glowSprite(color, 0.45, 0.42);
  if (sp) {
    ctx.save(); ctx.globalAlpha = clamp(alpha, 0, 1); ctx.drawImage(sp, point.x - r, point.y - r, r * 2, r * 2); ctx.restore();
  } else {
    radial(ctx, point.x, point.y, r, [[0, `rgba(${color},${alpha.toFixed(3)})`], [0.45, `rgba(${color},${(alpha * 0.42).toFixed(3)})`], [1, `rgba(${color},0)`]]);
  }
}

function renderFxOverlay(dt, renderCam) {
  const ctx = S.ctx;
  if (!ctx) return;
  const C = FX.C, T = FX.T, t = S.t;
  // The 2D overlay is drawn in a fixed 1280x720 logical space; on phones the backing canvas is a smaller 480x270 so
  // full-screen fills/gradients/veils cover 7x fewer pixels.
  const fsx = S.fxCanvas.width / RENDER_W, fsy = S.fxCanvas.height / RENDER_H;
  ctx.setTransform(fsx, 0, 0, fsy, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, RENDER_W, RENDER_H);
  ctx.globalCompositeOperation = 'source-over';

  const alert = clamp(C.alert, 0, 1);
  const fogEff = clamp(C.fog + (C.weather === 'fog' ? C.weatherInt * 0.65 : 0), 0, 1);
  const dim = clamp((1 - C.ambient) * 0.52 + C.smoke * 0.10 + fogEff * 0.08 + (C.weather === 'storm' ? C.weatherInt * 0.12 : 0) + (C.weather === 'rain' ? C.weatherInt * 0.05 : 0), 0, 0.78);
  if (dim > 0.004) { ctx.fillStyle = `rgba(3,7,11,${dim.toFixed(3)})`; ctx.fillRect(0, 0, RENDER_W, RENDER_H); }

  // ---- additive light pools (screen blend)
  ctx.globalCompositeOperation = 'screen';
  const flick = C.flicker ? (0.86 + 0.09 * Math.sin(t * 12.3) + 0.06 * Math.sin(t * 23.7 + 1.2)) : (0.95 + 0.05 * Math.sin(t * 7.1));
  const flick2 = C.flicker ? (0.85 + 0.1 * Math.sin(t * 9.7 + 0.5) + 0.05 * Math.sin(t * 17.3)) : 0.96;
  const hearthP = projectWorld(-0.9, 1.15, -3.2);
  lightGlow(ctx, hearthP, '255,138,60', 0.42 * clamp(C.hearth, 0, 1.2) * flick, 320);
  const chandDrop = S.world && S.world.stageFx && S.world.stageFx.chand ? clamp(S.world.stageFx.chand.t / 0.92, 0, 1) : 0;
  const chandY = 4.14 - 3.02 * chandDrop * chandDrop;
  const chandP = projectWorld(2.55 + 0.34 * chandDrop, chandY, 0.75 + 0.22 * chandDrop);
  lightGlow(ctx, chandP, '255,184,98', 0.34 * clamp(C.chandelier, 0, 1.1) * (1 - 0.65 * chandDrop) * flick, 250);
  const lampsOn = clamp(C.lamps, 0, 1.1);
  lightGlow(ctx, projectWorld(-5.15, 2.42, -3.9), '255,170,85', 0.24 * lampsOn * flick2, 170);
  lightGlow(ctx, projectWorld(0.5, 1.05, 0.15), '255,179,71', 0.17 * lampsOn * flick2, 150);
  lightGlow(ctx, projectWorld(-2.6, 1.05, 0.55), '255,179,71', 0.15 * lampsOn * flick2, 140);
  lightGlow(ctx, projectWorld(4.1, 1.3, -2.1), '255,179,71', 0.13 * lampsOn * flick2, 140);
  const moonOn = clamp(C.moon, 0, 1.1);
  lightGlow(ctx, projectWorld(-5.2, 3.0, -3.0), '130,200,230', 0.25 * moonOn, 220);
  lightGlow(ctx, projectWorld(-4.6, 0.25, -2.5), '110,175,210', 0.15 * moonOn, 200);
  if (C.weather === 'storm' && C.weatherInt > 0.1) lightGlow(ctx, projectWorld(-5.2, 3.0, -3.0), '190,220,255', 0.22 * C.weatherInt * (0.5 + 0.5 * Math.sin(t * 2.1)), 260);
  drawSimWorldFx(ctx, t);
  ctx.globalCompositeOperation = 'source-over';

  // ---- fog / smoke / dust / spark particles (pre-rendered radial sprites; no gradient objects per frame)
  for (const p of FX.particles) {
    const u = p.age / p.life, fade = Math.sin(Math.PI * Math.min(1, Math.max(0, u)));
    if (p.kind === 'smoke') {
      const a = p.a * (0.55 + 0.45 * C.smoke) * fade;
      if (a < 0.005) continue;
      drawRadial(ctx, p.x, p.y, p.r, a, 'smoke', [[0, '38,34,30', 1], [0.55, '30,28,26', 0.5], [1, '20,20,20', 0]]);
    } else if (p.kind === 'fog') {
      const a = p.a * fade * clamp(fogEff + (C.weather === 'fog' ? C.weatherInt * 0.3 : 0), 0, 1);
      if (a < 0.004) continue;
      drawRadial(ctx, p.x + Math.sin(t * 0.22 + p.ph) * 26, p.y + Math.cos(t * 0.17 + p.ph) * 10, p.r, a, 'fogp', [[0, '170,190,195', 1], [0.5, '140,165,175', 0.55], [1, '110,140,150', 0]]);
    } else if (p.kind === 'dust') {
      const a = p.a * fade * (0.3 + 0.7 * (FX.curDust == null ? C.dust : FX.curDust));
      drawRadial(ctx, p.x, p.y, p.r, a, 'dustp', [[0, '155,132,106', 1], [1, '120,105,90', 0]]);
    } else if (p.kind === 'spark' || p.kind === 'ember') {
      const a = p.a * fade * (p.kind === 'ember' ? clamp(C.hearth * 1.2, 0, 1) : 1);
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      drawRadial(ctx, p.x, p.y, p.r * 4.5, a, 'ember', [[0, '255,205,120', 1], [0.35, '255,140,60', 0.6], [1, '255,90,20', 0]]);
      ctx.restore();
    } else if (p.kind === 'shard') {
      const a = clamp(p.a * fade, 0, 1); if (a < 0.02) continue;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0);
      ctx.fillStyle = p.col || '#d6ecec';
      ctx.fillRect(-p.r * 0.5, -p.r, p.r, p.r * 2);
      if (p.col && p.col.length === 7) { ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(-p.r * 0.5, -p.r, p.r * 0.45, p.r * 0.9); }
      ctx.restore();
    }
  }

  // ---- dust motes
  if (C.dust > 0.02) {
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    for (const d of DUST) {
      if ((Math.sin(d.ph) + 1) * 0.5 > C.dust * 1.15) continue;
      const x = (d.x + Math.sin(t * d.sp + d.ph) * 34 + t * 8) % RENDER_W, y = (d.y + Math.cos(t * d.sp * 0.8 + d.ph) * 18) % RENDER_H;
      const a = 0.14 + 0.24 * C.dust + 0.1 * Math.sin(t * 1.4 + d.ph);
      ctx.fillStyle = `rgba(255,220,170,${clamp(a, 0, 0.65).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, d.r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // ---- smoke / fog sheet veils
  if (C.smoke > 0.02) {
    for (let i = 0; i < 3; i++) {
      const x = (RENDER_W * (0.25 + 0.3 * i) + Math.sin(t * 0.16 + i * 2.1) * 110) % RENDER_W;
      const y = RENDER_H * (0.25 + 0.16 * i) + Math.sin(t * 0.23 + i) * 30;
      drawRadial(ctx, x, y, 440, 0.22 * C.smoke, 'smokebank', [[0, '24,22,21', 1], [0.55, '20,20,20', 0.45], [1, '10,10,10', 0]]);
    }
  }
  if (fogEff > 0.02) {
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 4; i++) {
      const x = (RENDER_W * (0.15 + 0.25 * i) + Math.sin(t * 0.1 + i * 1.8) * 160 + RENDER_W) % RENDER_W;
      const y = RENDER_H * (0.55 + 0.09 * Math.sin(i * 1.7 + t * 0.12));
      drawRadial(ctx, x, y, 360, 0.10 * fogEff, 'fogbank', [[0, '120,145,155', 1], [0.6, '100,125,140', 0.6], [1, '80,110,125', 0]]);
    }
    ctx.restore();
  }

  // ---- weather
  drawWeather(ctx, t, C);
  if (alert > 0.03) {
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    const pulse = 0.55 + 0.45 * Math.sin(t * 2.6);
    drawRadial(ctx, RENDER_W / 2, RENDER_H / 2, 760, 0.22 * alert * pulse, 'alert', [[0, '200,32,28', 0], [0.45, '200,32,28', 0], [1, '200,32,28', 1]]);
    ctx.fillStyle = `rgba(200,28,24,${(0.05 * alert * pulse).toFixed(3)})`; ctx.fillRect(0, 0, RENDER_W, RENDER_H);
    ctx.restore();
  }

  // ---- colour grade veil
  const grade = C.grade;
  if (grade === 'warm') { ctx.fillStyle = 'rgba(255,166,84,0.065)'; ctx.fillRect(0, 0, RENDER_W, RENDER_H); }
  else if (grade === 'cold') { ctx.fillStyle = 'rgba(68,125,178,0.10)'; ctx.fillRect(0, 0, RENDER_W, RENDER_H); }
  else if (grade === 'blood') { ctx.fillStyle = 'rgba(122,10,18,0.15)'; ctx.fillRect(0, 0, RENDER_W, RENDER_H); }
  else if (grade === 'ash') { ctx.fillStyle = 'rgba(95,100,102,0.17)'; ctx.fillRect(0, 0, RENDER_W, RENDER_H); }

  // ---- vignette (cached radial sprite drawn with globalAlpha; no per-frame gradient creation)
  const vg = clamp(0.32 + C.vignette * 0.52 + C.smoke * 0.08, 0, 0.95);
  const vc = grade === 'blood' ? '48,5,9' : grade === 'cold' ? '6,12,20' : '2,5,8';
  const vs = vignetteSprite(vc);
  if (vs) {
    const half = RENDER_W * 0.68;
    ctx.save(); ctx.globalAlpha = clamp(vg, 0, 1);
    ctx.drawImage(vs, RENDER_W / 2 - half, RENDER_H / 2 - half, half * 2, half * 2);
    ctx.restore();
  } else {
    const vgrd = ctx.createRadialGradient(RENDER_W / 2, RENDER_H / 2, RENDER_H * 0.3, RENDER_W / 2, RENDER_H / 2, RENDER_W * 0.68);
    vgrd.addColorStop(0, `rgba(${vc},0)`); vgrd.addColorStop(0.62, `rgba(${vc},${(vg * 0.35).toFixed(3)})`); vgrd.addColorStop(1, `rgba(${vc},${vg.toFixed(3)})`);
    ctx.fillStyle = vgrd; ctx.fillRect(0, 0, RENDER_W, RENDER_H);
  }

  // ---- living-sim speech bubbles (Lab: world-projected pixel speech above the speaker)
  if (S.lab.active && S.bubbles.length) {
    for (let i = S.bubbles.length - 1; i >= 0; i--) if (S.t > S.bubbles[i].until) S.bubbles.splice(i, 1);
    drawSimBubbles(ctx);
  }

  // ---- flash (lightning, impacts, fire)
  let flash = FX.flash;
  if (C.weather === 'storm' && C.weatherInt > 0.25) {
    const ph = (t % 4.7) / 4.7;
    if (ph < 0.035) flash = Math.max(flash, (1 - ph / 0.035) * 0.45 * C.weatherInt);
    else if (ph > 0.06 && ph < 0.085) flash = Math.max(flash, (1 - (ph - 0.06) / 0.025) * 0.3 * C.weatherInt);
  }
  if (flash > 0.004) {
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    const col = FX.flashColor || '#fff';
    const rgb = col === '#ffcf8a' || col === '#ffb05a' ? '255,190,110' : col === '#ffd9a0' ? '255,220,170' : '230,240,255';
    ctx.fillStyle = `rgba(${rgb},${clamp(flash, 0, 0.85).toFixed(3)})`; ctx.fillRect(0, 0, RENDER_W, RENDER_H);
    ctx.restore();
  }
  if (FX.sceneFrame) {
    // subtle darkening outside the formal scene frame, keeps the actors readable
    ctx.fillStyle = 'rgba(2,4,7,0.12)'; ctx.fillRect(0, 0, RENDER_W, RENDER_H);
  }
}

function drawWeather(ctx, t, C) {
  const w = C.weather, I = C.weatherInt;
  if (w !== 'rain' && w !== 'storm' && w !== 'snow') return;
  // The Gilded Ram is an interior: weather is seen through the great gothic window on the left wall.
  // Project that window so rain/snow stays outside as the camera orbits or focuses elsewhere.
  const wp = projectWorld(-5.25, 3.0, -2.9);
  const hasWindow = !!(wp && wp.x > -250 && wp.x < RENDER_W + 250 && wp.y > -250 && wp.y < RENDER_H + 250);
  ctx.save();
  if (hasWindow) {
    const ww = clamp(wp.s * 1.75, 150, 470), wh = clamp(wp.s * 2.5, 220, 660);
    ctx.beginPath(); ctx.rect(wp.x - ww * 0.5, wp.y - wh * 0.42, ww, wh); ctx.clip();
  }
  if (w === 'rain' || w === 'storm') {
    const n = w === 'storm' ? 190 : 130, speed = w === 'storm' ? 1250 : 820;
    ctx.strokeStyle = `rgba(185,215,240,${(0.17 + 0.24 * I).toFixed(3)})`; ctx.lineWidth = S.mobile ? 2.4 : 1.25;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = (i * 73.3 + t * speed * 0.22) % (RENDER_W + 150) - 75;
      const y = (i * 137.9 + t * speed * (0.8 + (i % 4) * 0.1)) % (RENDER_H + 80) - 40;
      ctx.moveTo(x, y); ctx.lineTo(x - 11, y + 24 + (i % 4) * 3);
    }
    ctx.stroke();
  } else if (w === 'snow') {
    for (let i = 0; i < 95; i++) {
      const x = (i * 117.1 + Math.sin(t * 0.6 + i * 1.7) * 36 + t * 20) % RENDER_W;
      const y = (i * 83.9 + t * (32 + (i % 5) * 9)) % RENDER_H;
      ctx.fillStyle = `rgba(235,242,255,${(0.3 + 0.35 * I).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, (1.2 + (i % 3) * 0.7) * (S.mobile ? 2 : 1), 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

// ================================================================ render loop
function computeRenderCam(dt) {
  const cam = S.cam || gameHomeCam();
  if (!S.cam) S.cam = cloneCam(cam);
  // camera tween (focus / reset)
  if (S.camAnim) {
    const a = S.camAnim; a.t += dt;
    const k = ease(clamp(a.t / a.dur, 0, 1));
    S.cam.target = [lerp(a.from.target[0], a.to.target[0], k), lerp(a.from.target[1], a.to.target[1], k), lerp(a.from.target[2], a.to.target[2], k)];
    S.cam.dist = lerp(a.from.dist, a.to.dist, k); S.cam.yaw = lerp(a.from.yaw, a.to.yaw, k); S.cam.pitch = lerp(a.from.pitch, a.to.pitch, k);
    if (a.t >= a.dur) S.camAnim = null;
  }
  if (S.focusReturnAt && S.t >= S.focusReturnAt) { S.focusReturnAt = 0; focusCamera('wide', 0.8, 0); }
  const gfx = gfxState();
  const drift = !S.drag && gfx.drift !== false;
  S.sway += ((S.drag ? 0 : 1) - S.sway) * Math.min(1, dt / 0.18);
  const yawDrift = drift ? Math.sin(S.t * 0.18) * 0.055 * S.sway : 0;
  const pitchDrift = drift ? Math.sin(S.t * 0.13) * 0.008 * S.sway : 0;
  const sh = FX.shake;
  const shakeX = sh ? Math.sin(S.t * 67) * 0.05 * sh : 0, shakeY = sh ? Math.sin(S.t * 53 + 0.8) * 0.04 * sh : 0;
  const view = {
    target: [S.cam.target[0] + shakeX, S.cam.target[1] + shakeY, S.cam.target[2]],
    dist: S.cam.dist, yaw: S.cam.yaw + yawDrift + (sh ? Math.sin(S.t * 71) * 0.006 * sh : 0), pitch: S.cam.pitch + pitchDrift + (sh ? Math.cos(S.t * 59) * 0.005 * sh : 0)
  };
  if (!S.lab.active) clampGameCam(view);
  // first-person vista spaces (the Black Keep, Elyra's hut): the camera is an eye on the spot with free look
  const w = S.world;
  if (w && typeof w.fpCam === 'function' && !S.lab.active) {
    const lim = w.lookLimits || { yaw: 0.32, minPitch: -0.22, maxPitch: 0.32 };
    const ly = clamp(-S.cam.yaw + yawDrift + (sh ? Math.sin(S.t * 71) * 0.004 * sh : 0), -(lim.yaw || 0.32), lim.yaw || 0.32);
    const lp = clamp(-S.cam.pitch + pitchDrift + (sh ? Math.cos(S.t * 59) * 0.004 * sh : 0), lim.minPitch == null ? -0.22 : lim.minPitch, lim.maxPitch == null ? 0.32 : lim.maxPitch);
    return w.fpCam(ly, lp);
  }
  return view;
}

function applyCanvasFilter() {
  const C = FX.C;
  // CSS filters on a WebGL canvas force an extra full-screen compositing pass every frame (very slow in mobile Safari).
  // The 2D overlay already handles dimming/grade veils on phones, so mobile skips the CSS filter entirely.
  if (S.mobile) {
    if (S.lastFilter !== '') { S.lastFilter = ''; if (S.glCanvas && S.glCanvas.style.filter) S.glCanvas.style.filter = ''; }
    return;
  }
  let bright = clamp(0.55 + 0.5 * C.ambient, 0.42, 1.12);
  if (C.weather === 'storm') bright *= 0.93; else if (C.weather === 'fog') bright *= 0.97;
  let sat = 1, contrast = 1, gray = 0, sepia = 0, hue = 0;
  if (C.grade === 'warm') { sepia = 0.22; sat = 1.08; }
  else if (C.grade === 'cold') { sat = 0.86; hue = -12; }
  else if (C.grade === 'ash') { gray = 0.72; bright *= 0.93; }
  else if (C.grade === 'blood') { sat = 1.14; contrast = 1.06; sepia = 0.1; }
  const str = `brightness(${bright.toFixed(3)}) saturate(${sat.toFixed(2)}) contrast(${contrast.toFixed(2)})${gray ? ` grayscale(${gray})` : ''}${sepia ? ` sepia(${sepia})` : ''}${hue ? ` hue-rotate(${hue}deg)` : ''}`;
  if (str !== S.lastFilter) { S.lastFilter = str; if (S.glCanvas) S.glCanvas.style.filter = str; }
}

function updateHud(force) {
  const el = $('eg-lab-status');
  if (!el) return;
  if (!S.lab.active) return;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!force && now - S.lastHud < (S.mobile ? 1000 : 400)) return;
  S.lastHud = now;
  const text = `${S.lab.mode === 'ambient' ? 'Ambient choreography' : 'Stage center'} · splats ${S.worldCount.toLocaleString('en-US')} · ${S.fps.toFixed(0)} fps`;
  if (text !== S.lastHudText) { S.lastHudText = text; el.textContent = text; }
}

// Phone frame-budget guard: resolution never drops below the authored 640x360 art grid. If the display refresh still
// sits under ~55 fps for two seconds after the first-frame settle, trim only optional compositor extras (camera sway,
// edge sprites) once instead of living at 30-45 fps.
function adaptQuality(fps) {
  if (!S.mobile || !S.ready || !S.readyAt || typeof document === 'undefined' || document.visibilityState === 'hidden') return;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  // Let the first paint / poster hand-off / one-time GC settle before judging the steady frame budget.
  if (now - S.readyAt < 1500) { S.lowFps = 0; return; }
  if (fps < 55) S.lowFps++; else S.lowFps = 0;
  if (S.lowFps < 4 || !GFX) return;
  S.lowFps = 0;
  // Keep the authored 640x360/full-DPR resolution on phones no matter what: the scene + character work below carries
  // the frame budget. At worst trim optional compositor extras after a sustained drop.
  if (S.adaptStage === 0) {
    S.adaptStage = 1; S.readyAt = now;
    try { GFX.set({ edges: false, drift: false }); } catch { /* ignore */ }
  }
}

function tick(now) {
  S.raf = 0;
  if (!S.running) return;
  if (!loopWanted()) { S.running = false; return; }
  if (!S.lastTs) S.lastTs = now;
  const rawDt = (now - S.lastTs) / 1000; S.lastTs = now;
  let dt = rawDt > 0 ? Math.min(rawDt, 0.05) : 1 / 60;
  S.t += dt; S.labClock += dt;
  // FPS uses the real frame delta (not the clamped animation step) and ignores long pauses (tab hidden / first shader).
  if (rawDt > 0 && rawDt < 0.25) { S.fpsAcc += rawDt; S.fpsN++; }
  if (S.fpsAcc >= 0.5) {
    S.fps = S.fpsN / S.fpsAcc; S.fpsAcc = 0; S.fpsN = 0;
    adaptQuality(S.fps);
  }
  if (S.lab.active) updateLabTimers();
  if (S.sim && !S.isolated && S.world === S.mainWorld) syncSimToStage(dt);
  if (S.lab.active && S.lab.mode === 'ambient' && S.t - S.lastSimHudAt > 0.25) { S.lastSimHudAt = S.t; updateSimHud(); }
  if (S.world && S.renderer) {
    try {
      let changedRows;
      if (S.world.anim && typeof S.world.anim.update === 'function') {
        S.world.anim.update(dt, S.t);
        const flags = S.world.anim.rows;
        if (flags) { let rows = null; for (let i = 0; i < flags.length; i++) if (flags[i]) { (rows || (rows = [])).push(i); flags[i] = 0; } if (rows) changedRows = rows; }
      }
      if (changedRows === undefined) changedRows = [];
      const cf = S.world.stageFx && S.world.stageFx.chand;
      if (cf && cf.impact) { cf.impact = false; onChandelierImpact(); }
      updateFx(dt);
      const view = computeRenderCam(dt);
      S.renderCam = view;
      const g = gfxState(), out = pixelTarget(), art = artTarget();
      if (S.glCanvas.width !== out.width || S.glCanvas.height !== out.height) { S.glCanvas.width = out.width; S.glCanvas.height = out.height; }
      // Legacy vista scenes (the Black Keep, the herbalist hut) are authored on a native 640x360 art grid: render them
      // at that grid so far splats keep the pixel footprint they were built for; the renderer scales up to the canvas.
      const aw = (S.world.artWidth && S.world.artHeight) ? S.world.artWidth : art.width;
      const ah = (S.world.artWidth && S.world.artHeight) ? S.world.artHeight : art.height;
      const ropts = {
        width: aw, height: ah, outputWidth: out.width, outputHeight: out.height, time: S.t, colored: false,
        dither: S.world.dither == null ? 0 : S.world.dither, damp: false, stepAnimation: false,
        camera: { target: view.target, dist: view.dist, yaw: view.yaw, pitch: view.pitch, ...(view.fov != null ? { fov: view.fov } : {}) },
        ...(S.isolated ? { atmosphere: false, opaque: true, dither: 0 } : { atmosphere: (g.atmosphere || 'full') !== 'off', opaque: g.opaque !== false, dither: S.world.dither == null ? 0 : S.world.dither }),
        cull: g.cull !== false,
        minProjectedRadius: g.minRadius || 0, minAlpha: g.minAlpha || 0, supportRadius: g.supportRadius || 3,
        patterned: g.patterns !== false, lightShape: g.lightShape !== false, edges: g.edges !== false,
        spriteSurfaces: g.surfaces !== false, ...(MOBILE ? {} : { semanticMipmaps: false }),
        ...(changedRows !== undefined ? { changedRows } : {})
      };
      S.renderer.render(S.world, ropts);
      if (!S.ready) { S.ready = true; S.readyAt = now; hideLoading(); revealCanvas(); if (S.lab.active) { S.labEl.classList.remove('building'); updateLabUI(); } }
      if (S.isolated) { S.glCanvas.style.filter = 'none'; }
      else if (S.world === S.mainWorld) { renderFxOverlay(dt, view); applyCanvasFilter(); S.fxWasDrawn = true; }
      else {
        // Non-tavern spaces (square, stables, forest, interior prototypes and the legacy castle/hut vistas) are complete
        // legacy scenes with their own baked lighting: the tavern's 2D overlay (hearth/chandelier/lamp glows projected in
        // tavern world coordinates, weather, vignette, colour grade) does not belong here — it painted a huge orange
        // hearth blotch over the keep and washed the hut.
        if (S.fxWasDrawn) {
          const fx = S.ctx, fc = S.fxCanvas;
          if (fx && fc) { fx.setTransform(1, 0, 0, 1, 0, 0); fx.globalCompositeOperation = 'source-over'; fx.globalAlpha = 1; fx.clearRect(0, 0, fc.width, fc.height); }
          S.fxWasDrawn = false;
        }
        if (S.lastFilter !== '') { S.lastFilter = ''; if (S.glCanvas && S.glCanvas.style.filter) S.glCanvas.style.filter = ''; }
      }
      updateHud();
    } catch (e) { console.error('[tavern-stage] render failed', e); }
  }
  S.raf = requestAnimationFrame(tick);
}

// ================================================================ Lab UI bindings
function bindLabEvents(lab) {
  $('eg-lab-close').addEventListener('click', closeLab);
  $('eg-lab-reset-cam').addEventListener('click', () => { setCameraHome(activeHome()); updateLabUI(); });
  for (const b of lab.querySelectorAll('#eg-lab-actors button')) b.addEventListener('click', () => {
    S.lab.actor = b.dataset.actor;
    for (const x of lab.querySelectorAll('#eg-lab-actors button')) x.classList.toggle('on', x === b);
    updateLabUI();
  });
  for (const b of lab.querySelectorAll('#eg-lab-modes button')) b.addEventListener('click', () => {
    setLabMode(b.dataset.mode);
    for (const x of lab.querySelectorAll('#eg-lab-modes button')) x.classList.toggle('on', x.dataset.mode === S.lab.mode);
  });
  for (const b of lab.querySelectorAll('#eg-lab-venues button')) b.addEventListener('click', () => { setVenue(b.dataset.venue); });
  $('eg-lab-random').addEventListener('click', () => {
    const names = Object.keys((window.EGCast && window.EGCast.DEFAULT_ACTIONS) || {});
    if (!names.length) return;
    const name = names[Math.floor(Math.random() * names.length)];
    chooseLabAction(name);
  });
  $('eg-lab-idle').addEventListener('click', () => chooseLabAction('idle'));
  for (const b of lab.querySelectorAll('#eg-lab-view button')) b.addEventListener('click', () => { setLabIsolated(b.dataset.view === 'studio'); });
  $('eg-lab-rage').addEventListener('click', () => {
    const ids = S.lab.actor === 'both' ? LAB_IDS : [S.lab.actor];
    const on = !ids.some(id => S.lab.rage[id]);
    for (const id of ids) S.lab.rage[id] = on;
    applyRage(); updateLabUI();
  });
  for (const b of lab.querySelectorAll('[data-weather]')) b.addEventListener('click', () => labWeather(b.dataset.weather));
  for (const b of lab.querySelectorAll('[data-grade]')) b.addEventListener('click', () => { FX.T.grade = b.dataset.grade; notify('Colour grade: ' + b.dataset.grade); });
  for (const b of lab.querySelectorAll('[data-cam]')) b.addEventListener('click', () => focusCamera(b.dataset.cam, 0.8, 0));
  for (const b of lab.querySelectorAll('[data-scene]')) b.addEventListener('click', () => { if (b.dataset.scene === 'close') closeSceneFrame(); else openSceneFrame(b.dataset.scene); });
  for (const b of lab.querySelectorAll('[data-fx]')) b.addEventListener('click', () => labFx(b.dataset.fx));
  const sl = { ambient: 'eg-sl-ambient', smoke: 'eg-sl-smoke', fog: 'eg-sl-fog', hearth: 'eg-sl-hearth', lamps: 'eg-sl-lamps', moon: 'eg-sl-moon' };
  for (const [key, id] of Object.entries(sl)) {
    const el = $(id); if (!el) continue;
    el.addEventListener('input', () => { FX.T[key] = clamp(num(parseFloat(el.value), FX.T[key]), 0, 1); if (key === 'ambient') S.lastVisualFocus = S.lastVisualFocus; });
    el.addEventListener('dblclick', () => { const d = defaultFxTarget(); FX.T[key] = d[key]; el.value = String(d[key]); });
  }
  renderActionButtons();
}

function renderActionButtons() {
  const host = $('eg-lab-actions');
  if (!host) return;
  const G = window.EGCast;
  const defs = (G && G.DEFAULT_ACTIONS) || {};
  const byGroup = {};
  for (const [name, def] of Object.entries(defs)) { const g = def.group || 'Other'; (byGroup[g] = byGroup[g] || []).push([name, def]); }
  const order = ACTION_GROUP_ORDER.filter(g => byGroup[g]).concat(Object.keys(byGroup).filter(g => !ACTION_GROUP_ORDER.includes(g)));
  let html = '';
  for (const g of order) {
    html += `<div class="eg-lab-group"><h4>${g}</h4><div class="eg-action-grid">`;
    for (const [name, def] of byGroup[g]) {
      const label = def.label || name.replace(/_/g, ' ');
      html += `<button type="button" class="eg-action-btn${def.loop === false ? ' once' : ''}" data-action="${name}" title="${def.loop === false ? 'one-shot · ' + def.dur + 's' : 'loop'}">${label}</button>`;
    }
    html += '</div></div>';
  }
  host.innerHTML = html;
  for (const b of host.querySelectorAll('[data-action]')) b.addEventListener('click', () => chooseLabAction(b.dataset.action));
}

function chooseLabAction(name) {
  if (!S.world || S.labEl.classList.contains('building')) return;
  const def = actionDef(name); if (!def) return;
  const targets = S.lab.actor === 'both' ? LAB_IDS.slice() : [S.lab.actor];
  for (const id of targets) applyLabAction(id, name);
  updateLabUI();
}

function labWeather(type) {
  if (!WEATHERS.includes(type)) return;
  FX.T.weather = type;
  FX.T.weatherInt = type === 'clear' ? 0 : type === 'storm' ? 0.95 : type === 'fog' ? 0.75 : type === 'snow' ? 0.7 : 0.75;
  notify('Weather: ' + type);
  updateLabUI();
}
function labFx(name) {
  if (!S.world) { if (name === 'chand' || name === 'chandreset') { /* no-op */ } return; }
  const T = FX.T;
  if (name === 'smoke') { T.smoke = Math.min(1, Math.max(0.45, T.smoke + 0.35)); notify('Smoke curls through the room'); }
  else if (name === 'fogbank') { T.fog = Math.min(1, Math.max(0.45, T.fog + 0.35)); notify('Fog rolls in'); }
  else if (name === 'dust') { T.dust = 0.75; const p = projectWorld(0.6, 1.2, 0.2); if (p) spawnBurst(p.x, p.y, 26, 'dust', 1.0); notify('Dust fills the air'); }
  else if (name === 'fire') { startFire(); }
  else if (name === 'resetworld') { resetScene(); }
  else if (name === 'chand') { if (S.lab.active) focusCamera('chandelier', 0.65, 4.4); triggerChandelierFall(); }
  else if (name === 'chandreset') { resetChandelierFx(); }
  else if (name === 'shake') { addShake(0.85); notify('The room shudders'); }
  else if (name === 'restore') {
    const d = defaultFxTarget();
    FX.T.hearth = 1; FX.T.lamps = d.lamps; FX.T.moon = d.moon; FX.T.ambient = 1; FX.T.smoke = 0; FX.T.fog = 0; FX.T.dust = 0; FX.T.vignette = d.vignette; FX.T.grade = 'neutral'; FX.T.weather = 'clear'; FX.T.weatherInt = 0; FX.T.alert = 0;
    notify('Air and light restored');
  }
  updateLabUI();
}

function updateLabUI() {
  if (!S.inited) return;
  const G = window.EGCast;
  const actions = $('eg-lab-actions');
  if (actions) {
    const activeSet = new Set();
    const targets = S.lab.actor === 'both' ? LAB_IDS : [S.lab.actor];
    if (S.lab.mode === 'center') for (const id of targets) activeSet.add(S.lab.current[id]);
    for (const b of actions.querySelectorAll('[data-action]')) b.classList.toggle('on', S.lab.mode === 'center' && activeSet.has(b.dataset.action) && (S.lab.actor === 'both' ? LAB_IDS.every(id => S.lab.current[id] === b.dataset.action) : true));
  }
  const cur = $('eg-lab-current');
  if (cur) {
    const labelOf = n => { const d = actionDef(n); return d ? (d.label || n) : n; };
    if (S.lab.mode === 'ambient') cur.innerHTML = `<b>Living simulation</b> — Mira &amp; Bram keep the tavern, guests mingle, the room reacts to fire. Pick “Stage center” to pose actors.`;
    else cur.innerHTML = `<b>Mira:</b> ${labelOf(S.lab.current.mira)} &nbsp;·&nbsp; <b>Bram:</b> ${labelOf(S.lab.current.bram)}<br><span style="color:#8fa09b">${Object.keys((G && G.DEFAULT_ACTIONS) || {}).length} actions · one-shot marked with a dot</span>`;
  }
  const slMap = { ambient: ['eg-sl-ambient', FX.T.ambient], smoke: ['eg-sl-smoke', FX.T.smoke], fog: ['eg-sl-fog', FX.T.fog], hearth: ['eg-sl-hearth', FX.T.hearth], lamps: ['eg-sl-lamps', FX.T.lamps], moon: ['eg-sl-moon', FX.T.moon] };
  for (const [key, [id, val]] of Object.entries(slMap)) { const el = $(id); if (el && document.activeElement !== el) el.value = String(clamp(val, 0, 1)); }
  for (const b of document.querySelectorAll('#eg-lab-modes button')) b.classList.toggle('on', b.dataset.mode === S.lab.mode);
  const curVenue = S.sim ? S.sim.venueId : (S.lab.venue || 'tavern');
  for (const b of document.querySelectorAll('#eg-lab-venues button')) b.classList.toggle('on', b.dataset.venue === curVenue);
  for (const b of document.querySelectorAll('#eg-lab-view button')) b.classList.toggle('on', (b.dataset.view === 'studio') === !!S.isolated);
  const rb = $('eg-lab-rage');
  if (rb) { const ids = S.lab.actor === 'both' ? LAB_IDS : [S.lab.actor], on = ids.some(id => S.lab.rage[id]); rb.classList.toggle('on', on); rb.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  const st = $('eg-lab-status'); if (st && S.lab.active) st.textContent = `${S.lab.mode === 'ambient' ? (curVenue === 'fight_club' ? 'Fight club' : 'Living sim') : 'Stage center'} · splats ${S.worldCount ? S.worldCount.toLocaleString('en-US') : '…'} · ${S.fps ? S.fps.toFixed(0) + ' fps' : 'loading…'}`;
}

// ================================================================ boot & public API
function init() {
  if (S.inited) return;
  try { createDom(); } catch (e) { sceneStartedError(e); }
  // Warm the deferred scene scripts after the start screen has painted so tapping Lab later skips the download/parse wait.
  setTimeout(() => { if (typeof document === 'undefined' || document.visibilityState !== 'hidden') ensureSceneScripts().catch(() => {}); }, 200);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();

window.EGTavernStage = {
  syncGame, applyVisual, openLab, closeLab,
  isTavernActive: () => !S.lab.active && !!(S.game.active && S.game.shown),
  space: () => (S.world && S.world.spaceId) || null,
  locations: () => Object.keys(STAGE_LOCS).reduce((acc, k) => {
    const L = STAGE_LOCS[k];
    acc.push({ loc: k, space: L.space, builder: L.builder, label: L.label, cached: k === 'tavern' ? !!S.mainWorld : !!spaceCache[L.space] });
    for (const sid of Object.keys(L.subs || {})) acc.push({ loc: k, space: sid, builder: L.subs[sid].builder, label: L.subs[sid].label, sub: true, cached: !!spaceCache[sid] });
    return acc;
  }, []),
  showLocation: (loc, castIds, spaceId) => showLocationDebug(loc, castIds, spaceId),
  enterSpace: spaceId => enterSpace(spaceId),
  applyCue: c => applyCue(c),
  debug: () => ({
    ready: S.ready, running: S.running, lab: { ...S.lab }, game: { active: S.game.active, tavern: S.game.tavern, loc: S.game.loc, shown: S.game.shown, actors: S.game.actors }, worldCount: S.worldCount,
    loc: S.game.loc, space: (S.world && S.world.spaceId) || null, preview: S.previewLoc, cachedSpaces: Object.keys(spaceCache),
    splats: S.world && S.world.count, fps: +S.fps.toFixed(1), t: +S.t.toFixed(2), fxTarget: { ...FX.T }, fxCur: { ...FX.C },
    chand: S.world && S.world.stageFx ? { ...S.world.stageFx.chand } : null, actions: Object.keys((window.EGCast && window.EGCast.DEFAULT_ACTIONS) || {}),
    camera: S.cam ? cloneCam(S.cam) : null, sceneFrame: FX.sceneFrame,
    sim: S.sim ? S.sim.snapshot() : null
  }),
  // living sim / owner / LLM steering API
  sim: () => S.sim,
  simSnapshot: () => (S.sim ? S.sim.snapshot() : null),
  simObserve: id => (S.sim ? S.sim.observe(id) : null),
  simSteer: (id, cmd) => (S.sim ? S.sim.steer(id, cmd) : false),
  simRelease: id => (S.sim ? S.sim.release(id) : false),
  simStimulus: ev => (S.sim ? S.sim.stimulus(ev) : false),
  // M0 body/directive API (LLM minds drive the body through these; no utility decisions run in 'llm'/'mock' mode)
  simBrainMode: () => (S.sim ? S.sim.brainMode : null),
  simSetBrainMode: mode => (S.sim ? S.sim.setBrainMode(mode) : false),
  simPerform: (actorId, program, opts) => (S.sim ? S.sim.perform(actorId, program, opts) : { ok: false, code: 'no_sim' }),
  simStop: (actorId, planId) => (S.sim ? S.sim.stop(actorId, planId) : false),
  simObserveMind: (actorId, sinceSeq) => (S.sim ? S.sim.observeForMind(actorId, sinceSeq) : null),
  simDigest: () => (S.sim ? S.sim.digest() : null),
  simCheckpoint: () => (S.sim ? S.sim.getCheckpoint() : null),
  simApplyCheckpoint: cp => (S.sim ? S.sim.applyCheckpoint(cp) : false),
  simSetBody: (actorId, patch) => (S.sim ? S.sim.setBodyMood(actorId, patch) : false),
  simMotionStyle: (actorId, style) => (S.sim ? S.sim.setMotionStyle(actorId, style) : false),
  simPlayOverlay: (actorId, action, dur, kind) => (S.sim ? S.sim.playOverlay(actorId, action, dur, kind) : false),
  simSetPlayer: p => (S.sim ? S.sim.setPlayer(p) : false),
  simSetFlag: (actorId, flag, on) => (S.sim ? S.sim.setActorFlag(actorId, flag, on) : false),
  simGiveItem: (actorId, item, on) => (S.sim ? S.sim.giveItem(actorId, item, on) : false),
  // model-layer hooks: explicit rig action / timed overlay (cast.js W.model) + action catalog (ActionDescriptor list)
  modelPlay: (actorId, action, o) => { const w = S.world; return !!(w && w.model && w.model.play(actorId, action, o)); },
  modelOverlay: (actorId, action, dur) => { const w = S.world; return !!(w && w.model && w.model.overlay(actorId, action, dur)); },
  modelClear: actorId => { const w = S.world; return !!(w && w.model && w.model.clear(actorId)); },
  describeActions: () => (window.EGLiving && window.EGCast ? window.EGLiving.describeActions(window.EGCast.DEFAULT_ACTIONS) : []),
  speechQueue: () => speechQueueState(),
  setVenue: id => setVenue(id),
  resetScene: () => resetScene(),
  startFire: () => startFire(),
  // lab/test hooks
  labAction: (actor, name) => { S.lab.actor = actor || 'mira'; chooseLabAction(name); },
  labBoth: name => { S.lab.actor = 'both'; chooseLabAction(name); },
  labMode: mode => setLabMode(mode),
  labIsolated: on => setLabIsolated(on),
  labCam: (yaw, pitch, dist, tx, ty, tz) => setLabCam(yaw, pitch, dist, tx, ty, tz),
  labTarget: (id) => { const w = S.world; if (!w || !w.getHotspots) return; const h = w.getHotspots().find(p => p.id === id); if (h && S.cam) { S.cam.target = [h.x, Math.min(h.y || 1.1, 1.2), h.z]; S.camAnim = null; } },
  labRage: (id, on) => { const ids = id === 'both' || id === undefined ? LAB_IDS : [id]; for (const i of ids) S.lab.rage[i] = !!on; applyRage(); updateLabUI(); },
  labFx: name => labFx(name),
  labWeather: type => labWeather(type),
  labGrade: g => { if (GRADES.includes(g)) FX.T.grade = g; },
  labFocus: target => focusCamera(target, 0.7, 0),
  labResetCamera: () => setCameraHome(activeHome()),
  dropChandelier: () => triggerChandelierFall(),
  resetChandelier: () => resetChandelierFx(),
  setFx: patch => { if (patch && typeof patch === 'object') for (const [k, v] of Object.entries(patch)) if (k in FX.T) FX.T[k] = v; },
  world: () => S.world,
  renderCam: () => { const c = S.renderCam || S.cam; return c ? { target: [...c.target], dist: c.dist, yaw: c.yaw, pitch: c.pitch } : null; },
  getCam: () => cloneCam(S.cam),
  renderCam: () => S.renderCam ? { target: [...S.renderCam.target], dist: S.renderCam.dist, yaw: S.renderCam.yaw, pitch: S.renderCam.pitch } : null,
  cameraLimits: () => ({ ...GAME_CAM_LIMITS }),
};
