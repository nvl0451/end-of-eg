// Regenerates public/assets/sfx/*.wav (24 UI sounds). Run: node tools/gen-sfx.cjs
// Generates the UI sound set for End of Eg (late-80s dark-fantasy palette).
// Pure procedural synthesis -> 16-bit mono WAV, 44100 Hz, written to public/assets/sfx/.
const fs = require('fs'); const path = require('path');
const SR = 44100;
const OUT = path.join(__dirname, '..', 'public', 'assets', 'sfx');
fs.mkdirSync(OUT, { recursive: true });

function buf(dur) { return new Float32Array(Math.max(1, Math.ceil(dur * SR))); }
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s / 4294967296) * 2 - 1; }; }

/* ---------- filters ---------- */
function applyBiquad(arr, type, f0, Q) {
  const w0 = 2 * Math.PI * f0 / SR, alpha = Math.sin(w0) / (2 * (Q || 0.7)), cosw = Math.cos(w0);
  let b0, b1, b2; const a0 = 1 + alpha, a1 = -2 * cosw, a2 = 1 - alpha;
  if (type === 'lp') { b0 = (1 - cosw) / 2; b1 = 1 - cosw; b2 = (1 - cosw) / 2; }
  else if (type === 'hp') { b0 = (1 + cosw) / 2; b1 = -(1 + cosw); b2 = (1 + cosw) / 2; }
  else { b0 = alpha; b1 = 0; b2 = -alpha; }
  const B0 = b0 / a0, B1 = b1 / a0, B2 = b2 / a0, A1 = a1 / a0, A2 = a2 / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < arr.length; i++) { const x = arr[i]; const y = B0 * x + B1 * x1 + B2 * x2 - A1 * y1 - A2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; arr[i] = y; }
  return arr;
}

/* ---------- oscillators ---------- */
function addTone(o, opts) {
  const { t0 = 0, dur, f0, f1 = f0, type = 'sine', gain = 0.5, attack = 0.004, tau = 0, release = 0.02, curve = 'exp', vib = null, duty = 0.5, detune = 0, fm = null } = opts;
  const i0 = Math.round(t0 * SR), n = Math.max(1, Math.round(dur * SR));
  const fA = f0 * Math.pow(2, detune / 1200), fB = f1 * Math.pow(2, detune / 1200);
  const attN = Math.max(1, Math.round(attack * SR)), relN = Math.min(n, Math.max(1, Math.round(release * SR)));
  let ph = 0, mph = 0;
  for (let i = 0; i < n; i++) {
    const idx = i0 + i; if (idx < 0 || idx >= o.length) continue;
    const t = i / SR, u = i / n;
    let f = curve === 'lin' ? fA + (fB - fA) * u : fA * Math.pow(Math.max(1e-6, fB / fA), u);
    if (vib) f *= 1 + vib.depth * Math.sin(2 * Math.PI * vib.rate * t + (vib.phase || 0)) * Math.min(1, t / (vib.delay || 0.02));
    const inc = f / SR;
    let v;
    if (fm) { mph += inc * fm.ratio; v = Math.sin(2 * Math.PI * ph + fm.index * Math.exp(-t * (fm.tau || 8)) * Math.sin(2 * Math.PI * mph)); ph += inc; }
    else {
      if (type === 'sine') v = Math.sin(2 * Math.PI * ph);
      else if (type === 'tri') v = 1 - 4 * Math.abs((ph - Math.floor(ph)) - 0.5);
      else if (type === 'saw') v = 2 * (ph - Math.floor(ph)) - 1;
      else if (type === 'sq') v = (ph - Math.floor(ph)) < 0.5 ? 1 : -1;
      else if (type === 'pulse') v = (ph - Math.floor(ph)) < duty ? 1 : -1;
      else v = Math.sin(2 * Math.PI * ph);
      ph += inc;
    }
    let env = 1;
    if (i < attN) env = i / attN;
    if (tau > 0) env *= Math.exp(-Math.max(0, t - attack) / tau);
    if (i > n - relN) env *= (n - i) / relN;
    o[idx] += v * gain * env;
  }
}

/* ---------- noise ---------- */
function addNoise(o, opts) {
  const { t0 = 0, dur, gain = 0.5, seed = 1, env = null, attack = 0.002, tau = 0, filters = [], flutter = null, hold = 0 } = opts;
  const n = Math.max(1, Math.round(dur * SR)); const r = rng(seed); const arr = new Float32Array(n);
  let h = 0;
  for (let i = 0; i < n; i++) { if (hold > 0) { if (i % hold === 0) h = r(); arr[i] = h; } else arr[i] = r(); }
  for (const f of filters) applyBiquad(arr, f[0], f[1], f[2] == null ? 0.7 : f[2]);
  const i0 = Math.round(t0 * SR), attN = Math.max(1, Math.round(attack * SR));
  for (let i = 0; i < n; i++) {
    const idx = i0 + i; if (idx < 0 || idx >= o.length) continue;
    const t = i / SR, u = i / n;
    let e = env ? env(u, t) : 1;
    if (i < attN) e *= i / attN;
    if (tau > 0) e *= Math.exp(-t / tau);
    if (flutter) e *= 1 - flutter.depth * (0.5 + 0.5 * Math.sin(2 * Math.PI * flutter.rate * t + (flutter.phase || 0)));
    o[idx] += arr[i] * gain * e;
  }
}

/* ---------- metallic clink ---------- */
function addClink(o, t0, base, gain = 0.3, bright = 1) {
  const parts = [[1, 0.5, 0.032], [2.32, 0.3, 0.022 * bright], [3.47, 0.22, 0.016 * bright], [4.9, 0.14, 0.01 * bright]];
  for (const [ratio, amp, tau] of parts) addTone(o, { t0, dur: Math.min(0.4, tau * 8), f0: base * ratio, gain: gain * amp, type: 'sine', attack: 0.0008, tau, release: 0.006 });
}

/* ---------- post ---------- */
function crush(o, bits = 11, hold = 1) {
  const steps = Math.pow(2, bits - 1); let h = 0;
  for (let i = 0; i < o.length; i++) {
    if (hold > 1) { if (i % hold !== 0) { o[i] = h; continue; } }
    const v = Math.round(o[i] * steps) / steps; o[i] = v; h = v;
  }
}
function echo(o, { time = 0.1, feedback = 0.25, mix = 0.2, lp = 2400 } = {}) {
  const d = Math.max(1, Math.round(time * SR)); const line = new Float32Array(d); let p = 0, z = 0;
  const a = Math.exp(-2 * Math.PI * lp / SR);
  const wet = new Float32Array(o.length);
  for (let i = 0; i < o.length; i++) {
    const delayed = line[p]; z = delayed * (1 - a) + z * a;
    line[p] = o[i] + z * feedback; p = (p + 1) % d; wet[i] = z;
  }
  for (let i = 0; i < o.length; i++) o[i] += wet[i] * mix;
}
function finish(o, peak) {
  // trim trailing silence (keep 10ms pad)
  let last = o.length - 1; while (last > 0 && Math.abs(o[last]) < 0.0008) last--;
  const end = Math.min(o.length, last + Math.round(0.02 * SR));
  const arr = o.subarray(0, Math.max(1, end));
  // safety fades
  const fin = Math.min(arr.length, Math.round(0.0015 * SR)), fout = Math.min(arr.length, Math.round(0.006 * SR));
  for (let i = 0; i < fin; i++) arr[i] *= i / fin;
  for (let i = 0; i < fout; i++) arr[arr.length - 1 - i] *= i / fout;
  // soft-clip transients, then normalize to the exact target peak
  let mx = 0; for (const v of arr) mx = Math.max(mx, Math.abs(v));
  if (mx > 0) {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.tanh(arr[i] / mx * 1.25);
    let m2 = 0; for (const v of arr) m2 = Math.max(m2, Math.abs(v));
    const g2 = peak / (m2 || 1);
    for (let i = 0; i < arr.length; i++) arr[i] *= g2;
  }
  return arr;
}
function writeWav(name, arr) {
  const n = arr.length; const data = Buffer.alloc(44 + n * 2);
  data.write('RIFF', 0); data.writeUInt32LE(36 + n * 2, 4); data.write('WAVE', 8); data.write('fmt ', 12);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(SR, 24);
  data.writeUInt32LE(SR * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(n * 2, 40);
  let peak = 0, rms = 0;
  for (let i = 0; i < n; i++) { let v = Math.max(-1, Math.min(1, arr[i])); const s = Math.round(v * 32767); data.writeInt16LE(s, 44 + i * 2); peak = Math.max(peak, Math.abs(v)); rms += v * v; }
  fs.writeFileSync(path.join(OUT, name + '.wav'), data);
  return { name, dur: +(n / SR).toFixed(3), kb: +(data.length / 1024).toFixed(1), peak: +peak.toFixed(2), rms: +Math.sqrt(rms / n).toFixed(3) };
}

/* ============================================================================
   SOUND DEFINITIONS
   ============================================================================ */
const builders = {};

// --- hover tick: barely-there wooden tick
builders.ui_hover = () => { const o = buf(0.05); addNoise(o, { dur: 0.02, gain: 0.5, seed: 3, env: u => Math.exp(-u * 8), filters: [['bp', 2600, 1.4]] }); addTone(o, { dur: 0.035, f0: 1400, f1: 1200, gain: 0.25, type: 'sine', attack: 0.001, tau: 0.008 }); crush(o, 10); return finish(o, 0.5); };

// --- click: stone/wood press
builders.ui_click = () => {
  const o = buf(0.11);
  addNoise(o, { dur: 0.03, gain: 0.85, seed: 11, env: u => Math.exp(-u * 9), filters: [['bp', 1600, 0.9]] });
  addNoise(o, { dur: 0.06, gain: 0.4, seed: 12, env: u => Math.exp(-u * 5), filters: [['lp', 850, 0.7]] });
  addTone(o, { dur: 0.095, f0: 220, f1: 115, gain: 0.8, type: 'sine', attack: 0.0015, tau: 0.026 });
  addTone(o, { dur: 0.045, f0: 640, f1: 500, gain: 0.16, type: 'tri', attack: 0.001, tau: 0.012 });
  crush(o, 11); return finish(o, 0.8);
};

// --- confirm: heavier press with brass glint
builders.ui_confirm = () => {
  const o = buf(0.3);
  addTone(o, { dur: 0.22, f0: 130, f1: 62, gain: 0.9, type: 'sine', attack: 0.002, tau: 0.06 });
  addNoise(o, { dur: 0.06, gain: 0.55, seed: 21, env: u => Math.exp(-u * 6), filters: [['bp', 900, 0.8]] });
  addNoise(o, { dur: 0.02, gain: 0.5, seed: 22, env: u => Math.exp(-u * 8), filters: [['bp', 2400, 1.0]] });
  for (const [r, a, tau] of [[1, 0.5, 0.09], [2, 0.22, 0.06], [3.01, 0.16, 0.04], [4.23, 0.08, 0.025]]) addTone(o, { t0: 0.012, dur: tau * 6, f0: 349.23 * r, gain: 0.5 * a, type: 'sine', attack: 0.003, tau });
  addTone(o, { t0: 0.01, dur: 0.13, f0: 174.6, gain: 0.25, type: 'tri', attack: 0.004, tau: 0.05 });
  return finish(o, 0.82);
};

// --- back / close: soft descending wooden tock
builders.ui_back = () => {
  const o = buf(0.14);
  addTone(o, { dur: 0.12, f0: 260, f1: 130, gain: 0.75, type: 'sine', attack: 0.002, tau: 0.032 });
  addNoise(o, { dur: 0.05, gain: 0.4, seed: 31, env: u => Math.exp(-u * 6), filters: [['bp', 1100, 0.8]] });
  addNoise(o, { dur: 0.015, gain: 0.3, seed: 32, env: u => Math.exp(-u * 8), filters: [['bp', 2200, 1.2]] });
  crush(o, 11); return finish(o, 0.72);
};

// --- toggle on/off: latch click + two-tone square blip
function buildToggle(up) {
  const o = buf(0.17);
  addNoise(o, { dur: 0.025, gain: 0.6, seed: 41, env: u => Math.exp(-u * 9), filters: [['bp', 2000, 1.1]] });
  addTone(o, { dur: 0.05, f0: 300, f1: 180, gain: 0.45, type: 'sine', attack: 0.001, tau: 0.014 });
  const f1 = up ? 660 : 660, f2 = up ? 990 : 440;
  addTone(o, { t0: 0.012, dur: 0.055, f0: f1, gain: 0.22, type: 'sq', attack: 0.002, tau: 0.04, release: 0.008 });
  addTone(o, { t0: 0.075, dur: 0.075, f0: f2, gain: 0.26, type: 'sq', attack: 0.002, tau: 0.05, release: 0.014 });
  addTone(o, { t0: 0.075, dur: 0.075, f0: f2 * 2, gain: 0.07, type: 'sine', attack: 0.002, tau: 0.035 });
  crush(o, 9); applyBiquad(o, 'lp', up ? 3200 : 2800, 0.7);
  return finish(o, 0.62);
}
builders.toggle_on = () => buildToggle(true);
builders.toggle_off = () => buildToggle(false);

// --- error: low double tritone buzz
builders.ui_error = () => {
  const o = buf(0.36);
  const buzz = (t0, dur, gain, tau) => { for (const [f, g] of [[138, 0.5], [196, 0.36]]) addTone(o, { t0, dur, f0: f, gain: gain * g, type: 'sq', attack: 0.004, tau, release: 0.015, vib: { rate: 28, depth: 0.012, delay: 0 } }); };
  buzz(0.0, 0.075, 0.5, 0.2); buzz(0.095, 0.075, 0.5, 0.2); buzz(0.19, 0.12, 0.55, 0.06);
  addTone(o, { dur: 0.15, f0: 120, f1: 70, gain: 0.7, type: 'sine', attack: 0.002, tau: 0.05 });
  addNoise(o, { dur: 0.04, gain: 0.35, seed: 51, env: u => Math.exp(-u * 8), filters: [['bp', 700, 0.8]] });
  applyBiquad(o, 'lp', 1800, 0.8); crush(o, 10); return finish(o, 0.78);
};

// --- stamp: quill scratch + heavy seal stamp (submit action)
builders.ui_stamp = () => {
  const o = buf(0.3);
  addNoise(o, { dur: 0.07, gain: 0.16, seed: 61, env: u => Math.sin(Math.PI * u), filters: [['bp', 3400, 0.9]], flutter: { rate: 70, depth: 0.5 } });
  addTone(o, { t0: 0.06, dur: 0.2, f0: 120, f1: 58, gain: 0.9, type: 'sine', attack: 0.002, tau: 0.055 });
  addNoise(o, { t0: 0.06, dur: 0.07, gain: 0.6, seed: 62, env: u => Math.exp(-u * 6), filters: [['lp', 1000, 0.7]] });
  addNoise(o, { t0: 0.06, dur: 0.025, gain: 0.45, seed: 63, env: u => Math.exp(-u * 8), filters: [['bp', 2100, 1.0]] });
  addTone(o, { t0: 0.062, dur: 0.06, f0: 330, f1: 250, gain: 0.22, type: 'tri', attack: 0.002, tau: 0.02 });
  crush(o, 11); return finish(o, 0.82);
};

// --- pick: select slot / item (paper tap + metal clink)
builders.pick = () => {
  const o = buf(0.2);
  addNoise(o, { dur: 0.03, gain: 0.3, seed: 71, env: u => Math.exp(-u * 8), filters: [['bp', 3200, 0.9]] });
  addTone(o, { dur: 0.09, f0: 300, f1: 170, gain: 0.5, type: 'sine', attack: 0.0015, tau: 0.025 });
  addClink(o, 0.006, 1850, 0.42, 1);
  addClink(o, 0.032, 2470, 0.2, 1.2);
  return finish(o, 0.72);
};

// --- page: parchment flip (journal clue row)
builders.page = () => {
  const o = buf(0.26);
  addNoise(o, { dur: 0.16, gain: 0.55, seed: 81, env: u => (u < 0.3 ? u / 0.3 : Math.exp(-(u - 0.3) * 4.5)), filters: [['bp', 2300, 0.55]], flutter: { rate: 58, depth: 0.45 } });
  addNoise(o, { t0: 0.01, dur: 0.12, gain: 0.28, seed: 82, env: u => Math.sin(Math.PI * u), filters: [['hp', 3800, 0.7]], flutter: { rate: 74, depth: 0.5 } });
  addTone(o, { t0: 0.15, dur: 0.07, f0: 190, f1: 120, gain: 0.45, type: 'sine', attack: 0.002, tau: 0.022 });
  addNoise(o, { t0: 0.15, dur: 0.04, gain: 0.3, seed: 83, env: u => Math.exp(-u * 7), filters: [['lp', 1400, 0.7]] });
  return finish(o, 0.68);
};

// --- paper: parchment card unfold (tooltip pin / dossier)
builders.paper = () => {
  const o = buf(0.28);
  addNoise(o, { dur: 0.18, gain: 0.5, seed: 91, env: u => (u < 0.35 ? u / 0.35 : Math.exp(-(u - 0.35) * 4)), filters: [['bp', 2900, 0.6]], flutter: { rate: 66, depth: 0.5 } });
  addNoise(o, { t0: 0.02, dur: 0.12, gain: 0.2, seed: 92, env: u => Math.sin(Math.PI * u), filters: [['bp', 1400, 0.8]] });
  addTone(o, { t0: 0.14, dur: 0.08, f0: 230, f1: 150, gain: 0.35, type: 'sine', attack: 0.002, tau: 0.024 });
  return finish(o, 0.62);
};

// --- journal_open: leather cover + creak + paper flutter + settle
builders.journal_open = () => {
  const o = buf(0.7);
  addTone(o, { dur: 0.18, f0: 105, f1: 68, gain: 0.6, type: 'sine', attack: 0.003, tau: 0.05 });
  addNoise(o, { dur: 0.08, gain: 0.3, seed: 101, env: u => Math.exp(-u * 5), filters: [['lp', 800, 0.7]] });
  addNoise(o, { t0: 0.02, dur: 0.24, gain: 0.22, seed: 102, env: u => Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(u * 40)), filters: [['bp', 520, 3.5]] });
  addTone(o, { t0: 0.06, dur: 0.18, f0: 120, f1: 160, gain: 0.12, type: 'tri', attack: 0.03, release: 0.06 });
  addNoise(o, { t0: 0.14, dur: 0.3, gain: 0.5, seed: 103, env: u => Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 1.2), filters: [['bp', 2500, 0.5]], flutter: { rate: 46, depth: 0.5 } });
  addNoise(o, { t0: 0.2, dur: 0.22, gain: 0.22, seed: 104, env: u => Math.sin(Math.PI * u), filters: [['hp', 4200, 0.7]], flutter: { rate: 62, depth: 0.55 } });
  addTone(o, { t0: 0.47, dur: 0.12, f0: 200, f1: 120, gain: 0.42, type: 'sine', attack: 0.002, tau: 0.03 });
  addNoise(o, { t0: 0.47, dur: 0.05, gain: 0.3, seed: 105, env: u => Math.exp(-u * 6), filters: [['lp', 1300, 0.7]] });
  return finish(o, 0.8);
};

// --- journal_close: swish then heavy cover shut
builders.journal_close = () => {
  const o = buf(0.42);
  addNoise(o, { dur: 0.13, gain: 0.4, seed: 111, env: u => Math.sin(Math.PI * u), filters: [['bp', 2700, 0.55]], flutter: { rate: 50, depth: 0.4 } });
  addTone(o, { t0: 0.1, dur: 0.28, f0: 120, f1: 56, gain: 0.95, type: 'sine', attack: 0.002, tau: 0.06 });
  addNoise(o, { t0: 0.1, dur: 0.08, gain: 0.55, seed: 112, env: u => Math.exp(-u * 6), filters: [['lp', 900, 0.7]] });
  addNoise(o, { t0: 0.1, dur: 0.025, gain: 0.45, seed: 113, env: u => Math.exp(-u * 8), filters: [['bp', 1900, 1.0]] });
  addTone(o, { t0: 0.105, dur: 0.09, f0: 230, f1: 140, gain: 0.3, type: 'tri', attack: 0.002, tau: 0.026 });
  return finish(o, 0.84);
};

// --- bag_open: strap creak + fabric + buckle jingle
builders.bag_open = () => {
  const o = buf(0.55);
  addTone(o, { dur: 0.14, f0: 92, f1: 64, gain: 0.45, type: 'sine', attack: 0.003, tau: 0.045 });
  addNoise(o, { t0: 0.03, dur: 0.24, gain: 0.26, seed: 121, env: u => Math.sin(Math.PI * u), filters: [['bp', 430, 3.2]] });
  addTone(o, { t0: 0.05, dur: 0.16, f0: 100, f1: 138, gain: 0.12, type: 'tri', attack: 0.03, release: 0.05 });
  addNoise(o, { t0: 0.08, dur: 0.26, gain: 0.34, seed: 122, env: u => Math.sin(Math.PI * u), filters: [['bp', 1700, 0.7]], flutter: { rate: 38, depth: 0.4 } });
  addClink(o, 0.17, 2260, 0.24, 1.1); addClink(o, 0.235, 2680, 0.18, 1.2); addClink(o, 0.3, 3120, 0.13, 1.3);
  echo(o, { time: 0.07, feedback: 0.15, mix: 0.12, lp: 3000 });
  return finish(o, 0.78);
};

// --- bag_close: fabric shift + buckle clack + thump
builders.bag_close = () => {
  const o = buf(0.36);
  addNoise(o, { dur: 0.13, gain: 0.34, seed: 131, env: u => Math.sin(Math.PI * u), filters: [['bp', 1300, 0.7]], flutter: { rate: 42, depth: 0.4 } });
  addClink(o, 0.07, 1950, 0.3, 1.0);
  addNoise(o, { t0: 0.078, dur: 0.02, gain: 0.45, seed: 132, env: u => Math.exp(-u * 8), filters: [['bp', 2400, 1.1]] });
  addTone(o, { t0: 0.08, dur: 0.2, f0: 140, f1: 72, gain: 0.7, type: 'sine', attack: 0.002, tau: 0.04 });
  addNoise(o, { t0: 0.08, dur: 0.05, gain: 0.35, seed: 133, env: u => Math.exp(-u * 6), filters: [['lp', 1000, 0.7]] });
  return finish(o, 0.78);
};

// --- log_open: paper slide with a wooden click at the end
builders.log_open = () => {
  const o = buf(0.32);
  addNoise(o, { dur: 0.2, gain: 0.32, seed: 141, env: u => (u < 0.55 ? Math.pow(u / 0.55, 1.4) : Math.exp(-(u - 0.55) * 14)), filters: [['bp', 1600, 0.7]], flutter: { rate: 30, depth: 0.3 } });
  addNoise(o, { t0: 0.04, dur: 0.16, gain: 0.16, seed: 142, env: u => Math.sin(Math.PI * u), filters: [['hp', 4000, 0.7]] });
  addTone(o, { t0: 0.2, dur: 0.09, f0: 320, f1: 210, gain: 0.42, type: 'tri', attack: 0.002, tau: 0.024 });
  addNoise(o, { t0: 0.2, dur: 0.025, gain: 0.3, seed: 143, env: u => Math.exp(-u * 8), filters: [['bp', 2100, 1.0]] });
  return finish(o, 0.66);
};

// --- log_close
builders.log_close = () => {
  const o = buf(0.26);
  addNoise(o, { dur: 0.14, gain: 0.3, seed: 151, env: u => Math.exp(-u * 3.2) * (0.6 + 0.4 * Math.sin(u * 22)), filters: [['bp', 1100, 0.7]] });
  addTone(o, { t0: 0.02, dur: 0.11, f0: 280, f1: 160, gain: 0.5, type: 'sine', attack: 0.002, tau: 0.03 });
  addNoise(o, { t0: 0.02, dur: 0.04, gain: 0.3, seed: 152, env: u => Math.exp(-u * 7), filters: [['lp', 1300, 0.7]] });
  return finish(o, 0.66);
};

// --- notify: single bronze bell (neutral)
builders.notify = () => {
  const o = buf(0.75); const f = 587.33;
  for (const [r, a, tau] of [[0.5, 0.18, 0.42], [1, 0.5, 0.34], [1.19, 0.2, 0.2], [1.5, 0.16, 0.18], [2.0, 0.22, 0.15], [2.74, 0.11, 0.09], [4.07, 0.05, 0.05]]) {
    addTone(o, { dur: Math.min(0.72, tau * 6), f0: f * r, gain: a * 0.6, type: 'sine', attack: 0.002, tau });
    addTone(o, { dur: Math.min(0.72, tau * 6), f0: f * r * 1.003, gain: a * 0.22, type: 'sine', attack: 0.003, tau: tau * 0.9 });
  }
  addNoise(o, { dur: 0.03, gain: 0.3, seed: 161, env: u => Math.exp(-u * 8), filters: [['lp', 1600, 0.8]] });
  echo(o, { time: 0.11, feedback: 0.22, mix: 0.16, lp: 2400 });
  return finish(o, 0.7);
};

// --- success: rising two-note bell/pluck (A4 -> D5)
builders.success = () => {
  const o = buf(0.95);
  const note = (t0, f, gain, tau) => {
    addTone(o, { t0, dur: Math.min(0.8, tau * 6), f0: f, gain, type: 'sine', attack: 0.003, tau });
    addTone(o, { t0, dur: Math.min(0.8, tau * 6), f0: f * 2, gain: gain * 0.35, type: 'sine', attack: 0.003, tau: tau * 0.6 });
    addTone(o, { t0, dur: Math.min(0.5, tau * 5), f0: f * 3.01, gain: gain * 0.14, type: 'sine', attack: 0.003, tau: tau * 0.35 });
    addTone(o, { t0, dur: Math.min(0.3, tau * 4), f0: f, gain: gain * 0.3, type: 'tri', attack: 0.004, tau: tau * 0.3 });
  };
  note(0.0, 440, 0.42, 0.16); note(0.13, 587.33, 0.46, 0.3);
  echo(o, { time: 0.12, feedback: 0.25, mix: 0.18, lp: 2600 });
  return finish(o, 0.72);
};

// --- failure: thud + dead low brass cadence with tritone
builders.failure = () => {
  const o = buf(0.75);
  addTone(o, { dur: 0.18, f0: 120, f1: 65, gain: 0.8, type: 'sine', attack: 0.002, tau: 0.05 });
  addNoise(o, { dur: 0.06, gain: 0.4, seed: 171, env: u => Math.exp(-u * 6), filters: [['lp', 800, 0.7]] });
  addTone(o, { t0: 0.02, dur: 0.55, f0: 110, gain: 0.42, type: 'saw', attack: 0.02, tau: 0.22, release: 0.12, vib: { rate: 5.2, depth: 0.008 } });
  addTone(o, { t0: 0.02, dur: 0.5, f0: 110, gain: 0.3, type: 'pulse', duty: 0.35, attack: 0.02, tau: 0.16, release: 0.1 });
  addTone(o, { t0: 0.16, dur: 0.45, f0: 155.56, gain: 0.3, type: 'saw', attack: 0.03, tau: 0.18, release: 0.12 });
  applyBiquad(o, 'lp', 900, 0.8); crush(o, 11); return finish(o, 0.76);
};

// --- achievement: short brass fanfare in D minor (D4 F4 A4 D5) + drums
builders.achievement = () => {
  const o = buf(1.45);
  const brass = (t0, f, gain, tau) => {
    const dur = Math.min(1.1, tau * 6);
    addTone(o, { t0, dur, f0: f, gain: gain * 0.5, type: 'saw', attack: 0.012, tau, release: 0.07, vib: { rate: 5.5, depth: 0.006, delay: 0.08 } });
    addTone(o, { t0, dur, f0: f, gain: gain * 0.34, type: 'pulse', duty: 0.32, attack: 0.012, tau: tau * 0.85, release: 0.07 });
    addTone(o, { t0, dur, f0: f * 2, gain: gain * 0.14, type: 'sine', attack: 0.01, tau: tau * 0.7, release: 0.06 });
  };
  brass(0.0, 293.66, 0.55, 0.14); brass(0.11, 349.23, 0.58, 0.14); brass(0.22, 440.0, 0.62, 0.16); brass(0.34, 587.33, 0.66, 0.42);
  brass(0.34, 440.0, 0.4, 0.4); brass(0.34, 293.66, 0.34, 0.4);
  const drum = (t0, g) => { addTone(o, { t0, dur: 0.22, f0: 95, f1: 52, gain: g, type: 'sine', attack: 0.002, tau: 0.07 }); addNoise(o, { t0, dur: 0.06, gain: g * 0.45, seed: 181 + Math.round(t0 * 100), env: u => Math.exp(-u * 6), filters: [['bp', 650, 0.8]] }); };
  drum(0.0, 0.55); drum(0.34, 0.7);
  addTone(o, { t0: 0.35, dur: 0.7, f0: 1174.66, gain: 0.12, type: 'sine', attack: 0.004, tau: 0.28 });
  addTone(o, { t0: 0.35, dur: 0.6, f0: 1174.66 * 2.74, gain: 0.04, type: 'sine', attack: 0.004, tau: 0.12 });
  applyBiquad(o, 'lp', 3600, 0.7);
  echo(o, { time: 0.13, feedback: 0.22, mix: 0.16, lp: 2400 });
  return finish(o, 0.82);
};

// --- chapter: low gong / bronze bell of a new chapter
builders.chapter = () => {
  const o = buf(1.95); const f = 82.41;
  for (const [r, a, tau] of [[0.5, 0.35, 1.3], [1, 0.5, 1.15], [1.19, 0.3, 0.9], [1.5, 0.2, 0.75], [2.01, 0.26, 0.8], [2.74, 0.15, 0.55], [3.6, 0.1, 0.4], [5.1, 0.05, 0.25]]) {
    addTone(o, { dur: Math.min(1.9, tau * 6), f0: f * r, gain: a * 0.6, type: 'sine', attack: 0.004, tau });
    addTone(o, { dur: Math.min(1.9, tau * 6), f0: f * r * 1.004 + 0.4, gain: a * 0.2, type: 'sine', attack: 0.01, tau: tau * 0.85 });
  }
  addNoise(o, { dur: 0.05, gain: 0.35, seed: 191, env: u => Math.exp(-u * 7), filters: [['lp', 1800, 0.7]] });
  addTone(o, { dur: 1.6, f0: 41.2, gain: 0.35, type: 'sine', attack: 0.05, tau: 0.8 });
  echo(o, { time: 0.17, feedback: 0.28, mix: 0.22, lp: 1600 });
  return finish(o, 0.78);
};

// --- victory: D minor heroic fanfare with timpani and bell
builders.victory = () => {
  const o = buf(2.5);
  const brass = (t0, f, gain, tau, dur) => {
    addTone(o, { t0, dur, f0: f, gain: gain * 0.5, type: 'saw', attack: 0.015, tau, release: 0.14, vib: { rate: 5.4, depth: 0.008, delay: 0.12 } });
    addTone(o, { t0, dur, f0: f, gain: gain * 0.32, type: 'pulse', duty: 0.3, attack: 0.015, tau: tau * 0.9, release: 0.14 });
    addTone(o, { t0, dur, f0: f * 2, gain: gain * 0.14, type: 'sine', attack: 0.015, tau: tau * 0.8, release: 0.1 });
    addTone(o, { t0, dur, f0: f * 3, gain: gain * 0.06, type: 'tri', attack: 0.015, tau: tau * 0.6, release: 0.1 });
  };
  const drum = (t0, g, f) => { addTone(o, { t0, dur: 0.34, f0: f, f1: f * 0.55, gain: g, type: 'sine', attack: 0.002, tau: 0.1 }); addNoise(o, { t0, dur: 0.07, gain: g * 0.4, seed: 201 + Math.round(t0 * 100), env: u => Math.exp(-u * 6), filters: [['bp', 620, 0.8]] }); };
  brass(0.0, 146.83, 0.5, 0.2, 0.36); brass(0.0, 293.66, 0.45, 0.22, 0.36);
  brass(0.18, 349.23, 0.52, 0.2, 0.3); brass(0.34, 440.0, 0.56, 0.22, 0.3);
  brass(0.52, 587.33, 0.64, 0.55, 1.55); brass(0.52, 440.0, 0.44, 0.55, 1.55); brass(0.52, 293.66, 0.42, 0.55, 1.55); brass(0.52, 349.23, 0.38, 0.55, 1.55);
  drum(0.0, 0.6, 90); drum(0.52, 0.85, 82); drum(0.8, 0.4, 82);
  addNoise(o, { t0: 0.52, dur: 0.9, gain: 0.14, seed: 205, env: u => Math.exp(-u * 4), filters: [['hp', 4500, 0.7]] });
  addTone(o, { t0: 0.53, dur: 1.2, f0: 1174.66, gain: 0.1, type: 'sine', attack: 0.004, tau: 0.45 });
  applyBiquad(o, 'lp', 3800, 0.7);
  echo(o, { time: 0.14, feedback: 0.24, mix: 0.18, lp: 2200 });
  return finish(o, 0.84);
};

// --- defeat: low boom + descending horn fall + dissonant bell
builders.defeat = () => {
  const o = buf(2.8);
  addTone(o, { dur: 1.2, f0: 62, f1: 36, gain: 1.0, type: 'sine', attack: 0.004, tau: 0.45 });
  addNoise(o, { dur: 0.5, gain: 0.45, seed: 211, env: u => Math.exp(-u * 5), filters: [['lp', 380, 0.7]] });
  const horn = (t0, f, gain, dur) => {
    addTone(o, { t0, dur, f0: f, gain: gain * 0.55, type: 'saw', attack: 0.04, tau: 10, release: 0.28, vib: { rate: 4.6, depth: 0.012, delay: 0.2 } });
    addTone(o, { t0, dur, f0: f, gain: gain * 0.3, type: 'tri', attack: 0.05, tau: 10, release: 0.28 });
    addTone(o, { t0, dur, f0: f * 0.5, gain: gain * 0.25, type: 'sine', attack: 0.05, tau: 10, release: 0.28 });
  };
  horn(0.12, 220.0, 0.5, 0.55); horn(0.62, 174.61, 0.52, 0.55); horn(1.1, 146.83, 0.6, 1.35); horn(1.1, 110.0, 0.4, 1.35);
  addTone(o, { t0: 1.15, dur: 1.3, f0: 311.13, gain: 0.16, type: 'sine', attack: 0.004, tau: 0.6 });
  addTone(o, { t0: 1.15, dur: 1.0, f0: 311.13 * 2.74, gain: 0.05, type: 'sine', attack: 0.004, tau: 0.3 });
  applyBiquad(o, 'lp', 1100, 0.7);
  echo(o, { time: 0.19, feedback: 0.3, mix: 0.22, lp: 1400 });
  return finish(o, 0.86);
};

/* ---------- build all ---------- */
let total = 0; const rows = [];
for (const [name, fn] of Object.entries(builders)) {
  const arr = fn();
  for (const v of arr) if (!Number.isFinite(v)) throw new Error('non-finite sample in ' + name);
  const info = writeWav(name, arr); total += info.kb; rows.push(info);
}
console.log(rows.map(r => `${r.name.padEnd(16)} ${String(r.dur).padStart(5)}s  ${String(r.kb).padStart(5)} KB  peak ${r.peak}  rms ${r.rms}`).join('\n'));
console.log(`TOTAL ${rows.length} files, ${total.toFixed(1)} KB`);
