// VisualState — logical atmosphere/visual state owned by the engine; clients only interpolate it.
'use strict';
const clamp = (v, a, b) => (v < a ? a : b < v ? b : v);
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

const DEFAULT_VISUAL = {
  sceneId: 'tavern',
  timeOfDay: 'dusk',
  weather: { type: 'clear', intensity: 0, untilTurn: null },
  atmosphere: { fog: 0, smoke: 0, dust: 0, vignette: 0 },
  lighting: { ambient: 1, sources: { hearth: 0.8, lamps: 0.6, moon: 0.2 }, flicker: false },
  props: {},
  colorGrade: 'neutral',
  camera: { focus: 'wide', shake: 0 },
  soundCue: null
};
function defaultVisual() { return JSON.parse(JSON.stringify(DEFAULT_VISUAL)); }
function cleanVisual(v) {
  const out = defaultVisual();
  if (!v || typeof v !== 'object') return out;
  const types = ['clear', 'rain', 'storm', 'fog', 'snow'];
  const times = ['morning', 'noon', 'dusk', 'night'];
  const grades = ['neutral', 'warm', 'cold', 'blood', 'ash'];
  if (types.includes(v.weather && v.weather.type)) out.weather.type = v.weather.type;
  out.weather.intensity = clamp(num(v.weather && v.weather.intensity, 0), 0, 1);
  if (Number.isFinite(v.weather && v.weather.untilTurn)) out.weather.untilTurn = v.weather.untilTurn;
  if (times.includes(v.timeOfDay)) out.timeOfDay = v.timeOfDay;
  if (v.atmosphere && typeof v.atmosphere === 'object') {
    for (const k of ['fog', 'smoke', 'dust', 'vignette']) out.atmosphere[k] = clamp(num(v.atmosphere[k], 0), 0, 1);
  }
  if (v.lighting && typeof v.lighting === 'object') {
    out.lighting.ambient = clamp(num(v.lighting.ambient, out.lighting.ambient), 0, 1);
    out.lighting.flicker = !!v.lighting.flicker;
    if (v.lighting.sources && typeof v.lighting.sources === 'object') {
      for (const [k, val] of Object.entries(v.lighting.sources)) out.lighting.sources[k] = clamp(num(val, 0), 0, 1);
    }
  }
  if (v.props && typeof v.props === 'object') out.props = JSON.parse(JSON.stringify(v.props));
  if (grades.includes(v.colorGrade)) out.colorGrade = v.colorGrade;
  if (v.camera && typeof v.camera === 'object') {
    out.camera.focus = typeof v.camera.focus === 'string' ? v.camera.focus : 'wide';
    out.camera.shake = clamp(num(v.camera.shake, 0), 0, 1);
  }
  if (typeof v.soundCue === 'string' || v.soundCue === null) out.soundCue = v.soundCue;
  return out;
}
function patchVisual(state, patch) {
  if (!patch || typeof patch !== 'object') return [];
  const v = state.visual;
  const cues = [];
  const mergeNum = (obj, patchObj, keys) => {
    for (const k of keys) if (patchObj && patchObj[k] !== undefined) obj[k] = clamp(num(patchObj[k], obj[k]), 0, 1);
  };
  if (patch.weather) {
    const types = ['clear', 'rain', 'storm', 'fog', 'snow'];
    if (types.includes(patch.weather.type)) { v.weather.type = patch.weather.type; cues.push({ type: 'WEATHER', weather: patch.weather.type, intensity: clamp(num(patch.weather.intensity, v.weather.intensity), 0, 1) }); }
    if (patch.weather.intensity !== undefined) v.weather.intensity = clamp(num(patch.weather.intensity, v.weather.intensity), 0, 1);
    if (patch.weather.duration !== undefined) v.weather.untilTurn = state.meta.turn + Math.max(1, Math.round(num(patch.weather.duration, 1)));
  }
  if (patch.atmosphere) { mergeNum(v.atmosphere, patch.atmosphere, ['fog', 'smoke', 'dust', 'vignette']); cues.push({ type: 'ATMOSPHERE', ...patch.atmosphere }); }
  if (patch.timeOfDay && ['morning', 'noon', 'dusk', 'night'].includes(patch.timeOfDay)) { v.timeOfDay = patch.timeOfDay; cues.push({ type: 'TIME', timeOfDay: patch.timeOfDay }); }
  if (patch.lighting) {
    if (patch.lighting.ambient !== undefined) v.lighting.ambient = clamp(num(patch.lighting.ambient, v.lighting.ambient), 0, 1);
    if (patch.lighting.flicker !== undefined) v.lighting.flicker = !!patch.lighting.flicker;
    if (patch.lighting.sources && typeof patch.lighting.sources === 'object') {
      for (const [k, val] of Object.entries(patch.lighting.sources)) v.lighting.sources[k] = clamp(num(val, v.lighting.sources[k] || 0), 0, 1);
    }
    cues.push({ type: 'LIGHT', ambient: v.lighting.ambient, flicker: v.lighting.flicker });
  }
  if (patch.colorGrade && ['neutral', 'warm', 'cold', 'blood', 'ash'].includes(patch.colorGrade)) { v.colorGrade = patch.colorGrade; cues.push({ type: 'COLOR', grade: v.colorGrade }); }
  if (patch.camera) { if (patch.camera.focus) v.camera.focus = String(patch.camera.focus); if (patch.camera.shake !== undefined) v.camera.shake = clamp(num(patch.camera.shake, 0), 0, 1); cues.push({ type: 'CAMERA', ...v.camera }); }
  if (patch.soundCue) { v.soundCue = String(patch.soundCue); cues.push({ type: 'SOUND', cue: v.soundCue }); }
  if (patch.sceneId && typeof patch.sceneId === 'string') v.sceneId = patch.sceneId;
  return cues;
}
function setProp(state, prop, status) {
  state.visual.props[prop] = status;
  if (prop === 'lamp' || prop === 'chandelier' || prop === 'hearth') {
    if (status === 'out') state.visual.lighting.sources[prop === 'hearth' ? 'hearth' : 'lamps'] = 0.05;
    if (status === 'broken' || status === 'dropped') state.visual.lighting.ambient = Math.min(state.visual.lighting.ambient, 0.35);
  }
  return { type: 'PROP', prop, status };
}
module.exports = { defaultVisual, cleanVisual, patchVisual, setProp, DEFAULT_VISUAL };
