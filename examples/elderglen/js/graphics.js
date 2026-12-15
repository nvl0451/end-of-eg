// Elderglen graphics settings — shared by the start screen and the in-game Graphics modal.
// Persists to localStorage; the stage and the scene builders read the live values.
(function (root) {
  'use strict';
  const KEY = 'elderglen-graphics-v2';
  // Internal WebGL drawing-buffer sizes. The primary target is fixed 1280x720; CSS scales the canvas and
  // devicePixelRatio is never used for 3D rendering. Smaller sizes are only optional adaptive fallbacks.
  const RESOLUTIONS = [
    { value: 480, width: 480, height: 270, label: '480×270 — light' },
    { value: 640, width: 640, height: 360, label: '640×360 — crisp pixel art' },
    { value: 960, width: 960, height: 540, label: '960×540 — sharp' },
    { value: 1280, width: 1280, height: 720, label: '1280×720 — 720p (max)' }
  ];
  const DETAILS = {
    low: { label: 'Low — fewest splats (fastest)', scale: 1.7 },
    medium: { label: 'Medium — balanced', scale: 1.25 },
    high: { label: 'High — authored density', scale: 1.0 }
  };
  const ATMOS = {
    off: 'Off — flat, fastest',
    fog: 'Fog only — no haze sphere or shafts',
    full: 'Full — fog, haze sphere and light shafts'
  };
  const ALPHAS = [
    { value: 0, label: 'Off — draw every splat', key: '0' },
    { value: 1 / 255, label: '1/255 — negligible opacity', key: '1/255' },
    { value: 1 / 128, label: '1/128', key: '1/128' },
    { value: 1 / 64, label: '1/64', key: '1/64' }
  ];
  const RADII = [
    { value: 0, label: 'Off — draw subpixel splats', key: '0' },
    { value: 0.25, label: '0.25 px', key: '0.25' },
    { value: 0.5, label: '0.5 px', key: '0.5' },
    { value: 0.75, label: '0.75 px', key: '0.75' }
  ];
  const SUPPORTS = [
    { value: 3, label: '3.0 σ — full support', key: '3' },
    { value: 2.5, label: '2.5 σ — tighter quads', key: '2.5' }
  ];
  const FALLBACKS = RESOLUTIONS.map(r => r.width);
  const PRESET_LABELS = { performance: 'Performance', balanced: 'Balanced', quality: 'Quality', custom: 'Custom' };
  const PRESETS = {
    performance: { resolution: 480, detail: 'low', atmosphere: 'off', opaque: true, fps: 60, drift: true },
    balanced: { resolution: 640, detail: 'medium', atmosphere: 'fog', opaque: true, fps: 60, drift: true },
    quality: { resolution: 1280, detail: 'high', atmosphere: 'full', opaque: true, fps: 60, drift: true }
  };
  const DEFAULTS = { ...PRESETS.balanced, cull: true, minRadius: 0, minAlpha: 0, supportRadius: 3, profile: false, adaptive: false, patterns: true, lightShape: true, edges: true, surfaces: true, preset: 'balanced' };
  const sameNum = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-6;

  function clean(raw) {
    // Presets define the visual/quality knobs; debug + adaptive state persists independently of the preset name.
    const base = { ...DEFAULTS };
    if (raw && typeof raw === 'object') {
      const res = RESOLUTIONS.find(r => sameNum(r.width, raw.resolution) || sameNum(r.value, raw.resolution));
      if (res) base.resolution = res.width;
      if (Object.hasOwn(DETAILS, raw.detail)) base.detail = raw.detail;
      if (Object.hasOwn(ATMOS, raw.atmosphere)) base.atmosphere = raw.atmosphere;
      if (typeof raw.opaque === 'boolean') base.opaque = raw.opaque;
      if (Number(raw.fps) === 30 || Number(raw.fps) === 60) base.fps = Number(raw.fps);
      if (typeof raw.drift === 'boolean') base.drift = raw.drift;
      if (typeof raw.cull === 'boolean') base.cull = raw.cull;
      if (RADII.some(r => sameNum(r.value, raw.minRadius))) base.minRadius = RADII.find(r => sameNum(r.value, raw.minRadius)).value;
      if (ALPHAS.some(a => sameNum(a.value, raw.minAlpha))) base.minAlpha = ALPHAS.find(a => sameNum(a.value, raw.minAlpha)).value;
      if (SUPPORTS.some(s => sameNum(s.value, raw.supportRadius))) base.supportRadius = SUPPORTS.find(s => sameNum(s.value, raw.supportRadius)).value;
      if (typeof raw.profile === 'boolean') base.profile = raw.profile;
      if (typeof raw.adaptive === 'boolean') base.adaptive = raw.adaptive;
      if (typeof raw.patterns === 'boolean') base.patterns = raw.patterns;
      if (typeof raw.lightShape === 'boolean') base.lightShape = raw.lightShape;
      if (typeof raw.edges === 'boolean') base.edges = raw.edges;
      if (typeof raw.surfaces === 'boolean') base.surfaces = raw.surfaces;
    }
    base.preset = detect(base, raw);
    return base;
  }
  function detect(s, raw) {
    for (const [name, preset] of Object.entries(PRESETS)) {
      if (Object.entries(preset).every(([k, v]) => typeof v === 'number' ? sameNum(s[k], v) : s[k] === v)) return name;
    }
    return 'custom';
  }
  function load() {
    try { return clean(JSON.parse(root.localStorage.getItem(KEY) || 'null')); } catch { return { ...DEFAULTS }; }
  }
  let state = load();
  const listeners = new Set();
  const snapshot = () => ({ ...state });
  const persist = () => { try { root.localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ } };
  function emit(prev) {
    const cur = snapshot();
    for (const fn of listeners) { try { fn(cur, prev); } catch (err) { console.error('graphics listener failed', err); } }
  }
  function swap(next, { keepPreset = false } = {}) {
    const prev = snapshot();
    state = next;
    persist();
    emit(prev);
  }
  function set(patch) {
    const next = clean({ ...state, ...(patch || {}) });
    swap(next);
  }
  // Adaptive quality changes only the resolution; keep the quality preset label intact.
  function setResolution(width) {
    const res = RESOLUTIONS.find(r => sameNum(r.width, width));
    if (!res) return;
    swap({ ...state, resolution: res.width });
  }
  function applyPreset(name) {
    const preset = PRESETS[name];
    if (!preset) return;
    // Keep debug/adaptive toggles when switching presets; reset quality knobs to the preset.
    const keep = { profile: state.profile, adaptive: state.adaptive, patterns: state.patterns, lightShape: state.lightShape, edges: state.edges, surfaces: state.surfaces, cull: state.cull ?? true, minRadius: state.minRadius ?? 0, minAlpha: state.minAlpha ?? 0, supportRadius: state.supportRadius ?? 3 };
    swap({ ...preset, ...keep, preset: name });
  }
  function reset() {
    const prev = snapshot();
    state = { ...DEFAULTS, profile: prev.profile, adaptive: prev.adaptive, patterns: prev.patterns, lightShape: prev.lightShape, edges: prev.edges, surfaces: prev.surfaces };
    state.preset = 'balanced';
    persist(); emit(prev);
  }
  function pixels() {
    const r = RESOLUTIONS.find(row => sameNum(row.width, state.resolution)) || RESOLUTIONS[0];
    return { width: r.width, height: r.height, label: r.label };
  }
  function detailScale() { return (DETAILS[state.detail] || DETAILS.high).scale; }
  function summary() {
    const px = pixels();
    return `${PRESET_LABELS[state.preset] || 'Custom'} · ${px.width}×${px.height} · ${state.detail} detail`;
  }
  root.EGGraphics = {
    KEY, RESOLUTIONS, DETAILS, ATMOS, ALPHAS, RADII, SUPPORTS, PRESET_LABELS, PRESETS, FALLBACKS,
    get state() { return snapshot(); },
    set, setResolution, applyPreset, reset, pixels, detailScale, summary,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
