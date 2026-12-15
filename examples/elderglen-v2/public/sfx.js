// Elderglen v2 — UI sound engine (retro late-80s dark-fantasy sound set).
// Web Audio playback with HTMLAudio fallback, preloading, unlock-on-gesture, mute + volume prefs.
(function () {
  'use strict';
  if (window.EGSfx) return;

  const DIR = '/assets/sfx/';
  // name -> { file, gain, label, group, min (rate-limit ms) }
  const LIB = {
    hover:         { file: 'ui_hover.wav',       gain: 0.45, group: 'clicks',   label: 'Hover tick',        min: 55 },
    click:         { file: 'ui_click.wav',       gain: 0.78, group: 'clicks',   label: 'Button click',      min: 30 },
    confirm:       { file: 'ui_confirm.wav',     gain: 0.82, group: 'clicks',   label: 'Confirm / heavy press', min: 60 },
    back:          { file: 'ui_back.wav',        gain: 0.68, group: 'clicks',   label: 'Close / back',      min: 30 },
    error:         { file: 'ui_error.wav',       gain: 0.72, group: 'clicks',   label: 'Error buzz',        min: 180 },
    stamp:         { file: 'ui_stamp.wav',       gain: 0.85, group: 'clicks',   label: 'Seal stamp (Act)',  min: 80 },
    toggle_on:     { file: 'toggle_on.wav',      gain: 0.72, group: 'clicks',   label: 'Toggle on',         min: 40 },
    toggle_off:    { file: 'toggle_off.wav',     gain: 0.72, group: 'clicks',   label: 'Toggle off',        min: 40 },
    pick:          { file: 'pick.wav',           gain: 0.74, group: 'objects',  label: 'Pick slot / item',  min: 35 },
    page:          { file: 'page.wav',           gain: 0.76, group: 'objects',  label: 'Page flip',         min: 45 },
    paper:         { file: 'paper.wav',          gain: 0.7,  group: 'objects',  label: 'Parchment unfold',  min: 60 },
    journal_open:  { file: 'journal_open.wav',   gain: 0.86, group: 'objects',  label: 'Journal opens',     min: 180 },
    journal_close: { file: 'journal_close.wav',  gain: 0.86, group: 'objects',  label: 'Journal closes',    min: 180 },
    bag_open:      { file: 'bag_open.wav',       gain: 0.9,  group: 'objects',  label: 'Backpack opens',    min: 180 },
    bag_close:     { file: 'bag_close.wav',      gain: 0.86, group: 'objects',  label: 'Backpack closes',   min: 180 },
    log_open:      { file: 'log_open.wav',       gain: 0.8,  group: 'objects',  label: 'Log opens',         min: 140 },
    log_close:     { file: 'log_close.wav',      gain: 0.8,  group: 'objects',  label: 'Log closes',        min: 140 },
    notify:        { file: 'notify.wav',         gain: 0.72, group: 'bells',    label: 'Notice bell',       min: 90 },
    success:       { file: 'success.wav',        gain: 0.78, group: 'bells',    label: 'Test passed',       min: 150 },
    failure:       { file: 'failure.wav',        gain: 0.78, group: 'bells',    label: 'Test failed',       min: 150 },
    achievement:   { file: 'achievement.wav',    gain: 0.82, group: 'bells',    label: 'Achievement',       min: 300 },
    chapter:       { file: 'chapter.wav',        gain: 0.82, group: 'bells',    label: 'Chapter gong',      min: 400 },
    victory:       { file: 'victory.wav',        gain: 0.88, group: 'endings',  label: 'Victory fanfare',   min: 800 },
    defeat:        { file: 'defeat.wav',         gain: 0.9,  group: 'endings',  label: 'Defeat knell',      min: 800 }
  };
  const GROUPS = { clicks: 'Clicks & switches', objects: 'Books, leather & paper', bells: 'Bells & omens', endings: 'Endings' };
  const PREFS_KEY = 'eg2-sfx';
  const VOL_KEY = 'eg2-sfx-vol';

  let ctx = null, master = null, noiseGain = null;
  const raw = {};      // fetched ArrayBuffers (before AudioContext exists)
  const buffers = {};  // decoded AudioBuffers
  const failed = {};
  const lastAt = {};
  const recent = [];   // ring buffer of played names (for debugging / tests)
  let enabled = true, volume = 0.75, unlockBound = false, useFallback = false, gestureSeen = false;

  try {
    const p = localStorage.getItem(PREFS_KEY);
    if (p === 'off') enabled = false; else if (p === 'on') enabled = true;
    const v = Number(localStorage.getItem(VOL_KEY));
    if (Number.isFinite(v) && v > 0 && v <= 1) volume = v;
  } catch (e) { /* storage may be blocked */ }

  function log(name, how) {
    recent.push({ name, how, t: Math.round(performance.now()) });
    if (recent.length > 60) recent.shift();
  }
  function canPlay(name, minGap) {
    const now = performance.now();
    if (lastAt[name] && now - lastAt[name] < (minGap == null ? 30 : minGap)) return false;
    lastAt[name] = now; return true;
  }

  function fetchAll() {
    if (typeof fetch !== 'function') return;
    for (const name of Object.keys(LIB)) {
      if (raw[name] || buffers[name] || failed[name]) continue;
      fetch(DIR + LIB[name].file).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then(ab => { raw[name] = ab; if (ctx) decode(name); })
        .catch(() => { failed[name] = true; });
    }
  }
  function ensureCtx() {
    if (ctx || useFallback) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { useFallback = true; return null; }
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination);
      noiseGain = ctx.createGain(); noiseGain.gain.value = 1; noiseGain.connect(master);
      // A silent 1-sample buffer some browsers need to fully unlock output on iOS.
      try { const b = ctx.createBuffer(1, 1, 22050); const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) { /* ignore */ }
      ctx.onstatechange = () => { if (ctx && ctx.state === 'running') decodeAll(); };
    } catch (e) { ctx = null; useFallback = true; }
    return ctx;
  }
  function decode(name) {
    if (!ctx || buffers[name] || !raw[name]) return;
    try {
      const p = ctx.decodeAudioData(raw[name].slice(0));
      if (p && p.then) p.then(buf => { buffers[name] = buf; delete raw[name]; }).catch(() => { failed[name] = true; delete raw[name]; });
    } catch (e) { failed[name] = true; delete raw[name]; }
  }
  function decodeAll() { for (const name of Object.keys(raw)) decode(name); }

  function unlock() {
    ensureCtx();
    if (ctx && ctx.state !== 'running') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } }
    if (ctx && ctx.state === 'running') decodeAll();
    return !!(ctx && ctx.state === 'running');
  }
  function bindUnlock() {
    if (unlockBound) return; unlockBound = true;
    const h = () => { gestureSeen = true; unlock(); };
    for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'keydown']) window.addEventListener(ev, h, { capture: true, passive: true });
  }

  function fallbackPlay(name, gainScale) {
    try {
      const url = DIR + LIB[name].file;
      const el = fallbackPool[name] || (fallbackPool[name] = []);
      let a = el.find(x => x.paused || x.ended);
      if (!a) { if (el.length >= 3) return false; a = new Audio(url); a.preload = 'auto'; el.push(a); }
      if (!a.src) a.src = url;
      a.volume = Math.max(0, Math.min(1, volume * (LIB[name].gain || 0.7) * (gainScale == null ? 1 : gainScale)));
      try { a.currentTime = 0; } catch (e) { /* ignore */ }
      const p = a.play(); if (p && p.catch) p.catch(() => {});
      return true;
    } catch (e) { return false; }
  }
  const fallbackPool = {};

  function play(name, opts) {
    if (!LIB[name] || !enabled) return false;
    const o = opts || {};
    const def = LIB[name];
    if (!o.force && !canPlay(name, o.min == null ? def.min : o.min)) return false;
    const gain = (o.gain == null ? 1 : o.gain);
    // Never create an AudioContext before a real user gesture (browsers block and warn about it).
    if (ctx || gestureSeen) ensureCtx();
    if (ctx && ctx.state === 'running') {
      const buf = buffers[name];
      if (buf) {
        try {
          const now = ctx.currentTime;
          const src = ctx.createBufferSource(); src.buffer = buf;
          if (o.rate) src.playbackRate.value = o.rate;
          else if (o.jitter !== false) src.playbackRate.value = 1 + (Math.random() * 0.03 - 0.015);
          const g = ctx.createGain(); g.gain.value = def.gain * gain;
          src.connect(g); g.connect(o.bus === 'noise' && noiseGain ? noiseGain : master);
          src.start(now);
          log(name, 'webaudio'); return true;
        } catch (e) { /* fall through to HTMLAudio */ }
      } else { decode(name); }
    }
    const ok = fallbackPlay(name, gain);
    if (ok) log(name, 'htmlaudio');
    return ok;
  }

  function setEnabled(on) {
    enabled = !!on;
    try { localStorage.setItem(PREFS_KEY, enabled ? 'on' : 'off'); } catch (e) { /* ignore */ }
    return enabled;
  }
  function setVolume(v) { volume = Math.max(0, Math.min(1, Number(v) || 0)); try { localStorage.setItem(VOL_KEY, String(volume)); } catch (e) { /* ignore */ } if (master) master.gain.value = volume; return volume; }
  function toggle() { return setEnabled(!enabled); }

  // never let missing sound files break the game: report state for tests
  function state() {
    let ready = 0, total = 0;
    for (const k of Object.keys(LIB)) { total++; if (buffers[k]) ready++; }
    return { enabled, volume, unlocked: !!(ctx && ctx.state === 'running'), gesture: gestureSeen, ctx: ctx ? ctx.state : 'none', ready, total, fetched: Object.keys(raw).length, failed: Object.keys(failed), fallback: useFallback, recent: recent.slice(-12) };
  }

  window.EGSfx = {
    LIB, GROUPS, play, unlock, setEnabled, setVolume, toggle, state,
    isEnabled: () => enabled, getVolume: () => volume,
    list: () => Object.keys(LIB).map(name => ({ name, file: DIR + LIB[name].file, gain: LIB[name].gain, group: LIB[name].group, groupLabel: GROUPS[LIB[name].group] || LIB[name].group, label: LIB[name].label })),
    last: () => (recent.length ? recent[recent.length - 1].name : null),
    recent: () => recent.slice(),
    clearRecent: () => { recent.length = 0; }
  };

  fetchAll();
  bindUnlock();
})();
