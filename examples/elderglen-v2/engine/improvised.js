// Improvised objects / immediate effects from generic primitives (traps, devices, charms, rituals, stunts).
// The LLM improviser composes the object; this kernel module validates it, rolls the attempt, stores it and triggers it
// deterministically when someone enters its location or immediately ("now").
'use strict';
const { LOCATION_IDS, appendEvent } = require('./world.js');
const { resolveCheck } = require('./rng.js');
const R = require('./rules.js');

const KINDS = ['trap', 'device', 'charm', 'ritual', 'stunt', 'other'];
const EFFECT_TYPES = ['damage', 'incapacitate', 'move', 'affect', 'heat', 'dispel', 'breach'];
const TARGETS = ['entrant', 'all', 'witnesses'];

function ensure(state) { if (!Array.isArray(state.improvised)) state.improvised = []; return state.improvised; }
function str(v, n = 240) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); }
function clampNum(v, min, max) { v = Number(v); if (!Number.isFinite(v)) return min; return Math.max(min, Math.min(max, v)); }

function sanitizeObject(raw, state, ctx = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const actorLoc = (state.player && state.player.location) || 'tavern';
  const kind = KINDS.includes(raw.kind) ? raw.kind : 'other';
  const loc = LOCATION_IDS.includes(raw.location) ? raw.location : actorLoc;
  if (loc !== actorLoc) return null; // you can only improvise where you stand
  const triggerOn = raw.trigger && raw.trigger.on === 'now' ? 'now' : 'enter';
  const effects = [];
  for (const e of (Array.isArray(raw.effects) ? raw.effects : []).slice(0, 3)) {
    if (!e || !EFFECT_TYPES.includes(e.type)) continue;
    const target = TARGETS.includes(e.target) ? e.target : 'entrant';
    if (e.type === 'damage') effects.push({ type: 'damage', target, amount: Math.round(clampNum(e.amount, 1, 25)), lethal: !!e.lethal });
    else if (e.type === 'incapacitate') effects.push({ type: 'incapacitate', target, turns: Math.round(clampNum(e.turns, 1, 5)) });
    else if (e.type === 'move') { if (!LOCATION_IDS.includes(e.to)) continue; effects.push({ type: 'move', target, to: e.to }); }
    else if (e.type === 'affect') { const d = {}; for (const k of ['fear', 'anger', 'trust', 'suspicion']) if (e.deltas && Number.isFinite(Number(e.deltas[k]))) d[k] = Math.round(clampNum(e.deltas[k], -0.25, 0.25) * 100) / 100; if (Object.keys(d).length) effects.push({ type: 'affect', target, deltas: d }); }
    else if (e.type === 'heat') effects.push({ type: 'heat', delta: Math.round(clampNum(e.delta, -2, 2)) });
    else if (e.type === 'dispel') effects.push({ type: 'dispel', target: 'ward' });
    else if (e.type === 'breach') {
      const mode = (e.mode === 'climb' || e.target === 'castle' || e.target === 'wall') ? 'climb' : 'destroy';
      effects.push({ type: 'breach', target: mode === 'climb' ? 'castle' : 'gate', mode, power: Math.round(clampNum(e.power == null ? 1 : e.power, 1, 3)) });
    }
  }
  if (!effects.length) return null;
  ensure(state);
  const t = (state.meta && state.meta.turn) || 0;
  return {
    id: 'imp_' + state.improvised.length + '_' + t + '_' + Math.random().toString(36).slice(2, 6),
    name: str(raw.name || ctx.intent || 'improvised thing', 60) || 'improvised thing',
    description: str(raw.description || '', 220), setupText: str(raw.setupText || '', 240), triggerText: str(raw.triggerText || '', 240),
    kind, location: loc, hidden: !!raw.hidden, trigger: { on: triggerOn }, effects,
    createdBy: ctx.actorId || 'player', createdTurn: t, consumed: false
  };
}

function skillForKind(kind) { return kind === 'trap' ? 'stealth' : kind === 'stunt' ? 'combat' : kind === 'device' ? 'observation' : 'charm'; }

function targetsFor(state, effect, { entrant = null, creatorId = 'player', location = null } = {}) {
  const loc = location || (entrant && entrant.location) || state.player.location;
  const t = (state.meta && state.meta.turn) || 0;
  const presentChars = (state.roster || []).map(id => state.characters[id]).filter(c => c && c.status === 'alive' && c.location === loc && c.id !== creatorId && !(Number(c.incapacitatedUntil) > t));
  // virtual watchmen standing here are people too: a dropped awning or blast catches them as well as villagers
  const watchHere = ((state.watch && state.watch.hunters) || []).filter(h => h && h.status === 'alive' && h.location === loc && h.id !== creatorId && !(Number(h.incapacitatedUntil) > t));
  if (effect.target === 'entrant') {
    if (entrant && entrant.id !== creatorId && entrant.status === 'alive') return [entrant];
    if (!entrant) return presentChars.concat(watchHere); // "now" effect: entrant means the people present
    return [];
  }
  if (effect.target === 'witnesses') return presentChars.filter(c => !entrant || c.id !== entrant.id).concat(entrant ? [] : watchHere);
  const all = presentChars.slice().concat(watchHere);
  if (entrant && entrant.id !== creatorId && entrant.status === 'alive' && !all.some(x => x.id === entrant.id)) all.push(entrant);
  return all;
}

function applyEffects(state, obj, { entrant = null, turn = null, creatorId = 'player', location = null } = {}) {
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  const loc = location || obj.location;
  const log = [];
  for (const e of obj.effects || []) {
    if (e.type === 'heat') { state.player.heat = Math.max(0, Math.min(5, (state.player.heat || 0) + (Number(e.delta) || 0))); log.push('heat ' + (e.delta >= 0 ? '+' : '') + e.delta); continue; }
    if (e.type === 'dispel') {
      try { const magic = require('./magic.js'); const broken = magic.dispelWards(state, { location: loc, by: creatorId, turn: t }); if (broken.length) log.push('the ward breaks'); else log.push('no ward gives way'); } catch { /* ignore */ }
      continue;
    }
    if (e.type === 'breach') {
      try { const S = require('./siege.js'); const r = S.applyImprovisedBreach(state, { effect: e, by: creatorId, location: loc, turn: t }); if (r && r.log) log.push(r.log); } catch { /* ignore */ }
      continue;
    }
    const targets = targetsFor(state, e, { entrant, creatorId, location: loc });
    for (const ch of targets) {
      if (!ch || ch.id === creatorId) continue;
      if (e.type === 'damage') {
        const hp0 = Number.isFinite(ch.hp) ? ch.hp : 100;
        const dmg = Math.max(1, Number(e.amount) || 1);
        let hp = hp0 - dmg; if (!e.lethal && hp < 1) hp = 1;
        ch.hp = Math.max(0, hp);
        if (ch.hp <= 0) { ch.status = 'dead'; ch.mode = 'dead'; ch.hidden = false; log.push(ch.name + ' is killed'); try { state.journal.push(ch.name + ' is killed.'); } catch { /* ignore */ } }
        else {
          log.push(ch.name + ' takes ' + dmg + ' damage');
          // watchmen are fighters: badly hurt, they go down (same 25% threshold as in combat)
          if (ch.virtual && ch.hp <= Math.max(1, Math.round((Number(ch.maxHp) || 55) * 0.25))) {
            ch.incapacitatedUntil = Math.max(Number(ch.incapacitatedUntil) || 0, t + 3);
            log.push(ch.name + ' is knocked out');
          }
        }
      } else if (e.type === 'incapacitate') {
        const turns = Math.max(1, Math.min(5, Number(e.turns) || 1));
        ch.incapacitatedUntil = Math.max(Number(ch.incapacitatedUntil) || 0, t + turns);
        log.push(ch.name + ' is knocked out until turn ' + ch.incapacitatedUntil);
      } else if (e.type === 'move') {
        ch.location = e.to; ch.hidden = false; log.push(ch.name + ' is moved to ' + e.to);
      } else if (e.type === 'affect') {
        try { R.addAffect(state, ch.id, e.deltas); } catch { /* ignore */ }
        log.push(ch.name + ' ' + Object.entries(e.deltas).map(([k, v]) => k + (v >= 0 ? '+' : '') + v).join(' '));
      }
    }
  }
  return log;
}

// Called from the turn loop for a player's IMPROVISE hint: one LLM improviser call, one skill roll, literal execution.
async function improvise(state, { intent, action = '', target = null, location = null, client = null, turn = null, rollPacket = null } = {}) {
  ensure(state);
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  const actorId = 'player'; const loc = state.player.location;
  const out = { ok: false, actor: actorId, tool: 'IMPROVISE', events: [], visualCues: [], result: null, rejected: null };
  const intentText = str(intent || action || '', 300);
  if (!intentText) { out.rejected = 'empty improvise intent'; return out; }
  const imp = await require('../agents/improvise.js').runImproviser(state, { intent: intentText, action, target, location: location || loc }, { client });
  if (imp && imp.entry) out.entry = imp.entry;
  if (!imp || !imp.ok || !imp.object) { out.rejected = (imp && imp.reason) || 'improviser could not build it'; return out; }
  const obj = sanitizeObject(imp.object, state, { actorId, intent: intentText });
  if (!obj) { out.rejected = 'improvised thing has no usable primitives'; return out; }
  const skill = skillForKind(obj.kind);
  // player improvisation is reliable: a planned trap/device/charm/ritual/stunt is built exactly as authored (no dice gate on clever prep)
  const check = { success: true, roll: null, chance: 1, skill, auto: true };
  if (!check || !check.success) {
    const text = (obj.setupText || ('You try to set up: ' + obj.name + '.')) + ' It does not come off: the attempt fails.';
    const ev = appendEvent(state, { type: 'IMPROVISE_FAILED', actor: 'player', targets: [], location: loc, payload: { text, skill, roll: check ? check.roll : null, chance: check ? check.chance : null, name: obj.name, kind: obj.kind }, visualCue: null });
    out.events.push(ev.id); out.result = { name: obj.name, kind: obj.kind, created: false, check: check ? { roll: check.roll, chance: check.chance, skill } : null };
    return out;
  }
  if (obj.trigger.on === 'now') {
    const log = applyEffects(state, obj, { entrant: null, turn: t, creatorId: actorId, location: loc });
    obj.consumed = true; obj.triggeredTurn = t; state.improvised.push(obj);
    const text = (obj.triggerText || obj.setupText || obj.name) + (log.length ? ' (' + log.join('; ') + ')' : '');
    const ev = appendEvent(state, { type: 'IMPROVISED', actor: 'player', targets: [], location: loc, payload: { text, setupText: obj.setupText, name: obj.name, kind: obj.kind, effects: obj.effects, log, roll: check.roll, chance: check.chance, skill }, visualCue: { type: 'IMPROVISED', kind: obj.kind } });
    out.events.push(ev.id); out.ok = true;
    out.result = { name: obj.name, kind: obj.kind, created: true, triggered: true, effectLog: log, effects: obj.effects, check: { roll: check.roll, chance: check.chance, skill } };
    return out;
  }
  // waiting object: triggers when someone other than the creator arrives at its location after this turn
  const initialPresent = (state.roster || []).map(id => state.characters[id]).filter(c => c && c.status === 'alive' && !c.hidden && c.location === obj.location && c.id !== actorId).map(c => c.id);
  obj.initialPresent = initialPresent; obj.armedTurn = t; obj.createdCheck = { roll: check.roll, chance: check.chance, skill };
  state.improvised.push(obj);
  const text = obj.setupText || ('You set up: ' + obj.name + '.');
  const ev = appendEvent(state, { type: 'IMPROVISE_SET', actor: 'player', targets: [], location: obj.location, payload: { text, name: obj.name, kind: obj.kind, hidden: !!obj.hidden, objectId: obj.id, skill }, visualCue: { type: 'IMPROVISED_SET', kind: obj.kind } });
  out.ok = true; out.events.push(ev.id);
  out.result = { name: obj.name, kind: obj.kind, created: true, armed: true, triggerOn: 'enter', objectId: obj.id, check: { roll: check.roll, chance: check.chance, skill }, initialPresent };
  return out;
}

function isGuardChar(state, ch) { const tag = String(ch.id || '') + ' ' + String(ch.archetype || '') + ' ' + String(ch.role || ''); return /guard|captain|watch(?:man)?|sergeant|soldier|officer/i.test(tag) && !/spy/i.test(String(ch.archetype || '')); }

// Runs after all moves/commands of the turn: waiting improvised objects fire on the first entrant who was not present at setup.
function tick(state, turn) {
  ensure(state);
  const out = { events: [], triggered: [] };
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  for (const obj of state.improvised) {
    if (obj.consumed || !obj.trigger || obj.trigger.on !== 'enter') continue;
    // initialPresent = who was already here when it was set; anyone else here now arrived after setup (same turn or later)
    const initial = Array.isArray(obj.initialPresent) ? obj.initialPresent : [];
    const rosterEntrants = (state.roster || []).map(id => state.characters[id]).filter(c => c && c.status === 'alive' && c.location === obj.location && c.id !== obj.createdBy && !initial.includes(c.id) && !(Number(c.incapacitatedUntil) > t));
    const watchEntrants = ((state.watch && state.watch.hunters) || []).filter(h => h && h.status === 'alive' && h.location === obj.location && h.id !== obj.createdBy && !initial.includes(h.id) && !(Number(h.incapacitatedUntil) > t));
    const entrants = rosterEntrants.concat(watchEntrants);
    if (!entrants.length) continue;
    const entrant = entrants[0];
    const log = applyEffects(state, obj, { entrant, turn: t, creatorId: obj.createdBy || 'player', location: obj.location });
    obj.consumed = true; obj.triggeredTurn = t; obj.triggeredBy = entrant.id;
    const text = (obj.triggerText || ('The improvised ' + obj.name + ' goes off.')) + (log.length ? ' (' + log.join('; ') + ')' : '');
    const evt = { type: 'IMPROVISED_TRIGGERED', actor: entrant.id, targets: [entrant.id], location: obj.location, payload: { text, name: obj.name, kind: obj.kind, objectId: obj.id, entrant: entrant.id, entrantName: entrant.name, effects: obj.effects, log, quiet: !!obj.hidden }, visualCue: { type: 'IMPROVISED_TRIGGERED', target: entrant.id, kind: obj.kind } };
    out.events.push(evt); out.triggered.push({ objectId: obj.id, entrant: entrant.id, name: obj.name });
  }
  return out;
}

function visibleAt(state, ch) {
  ensure(state);
  return state.improvised.filter(o => !o.consumed && o.location === ch.location && (!o.hidden || o.createdBy === ch.id)).map(o => ({ name: o.name, description: o.description, kind: o.kind, hidden: !!o.hidden }));
}
function directorView(state) {
  ensure(state);
  return state.improvised.filter(o => !o.consumed).map(o => ({ name: o.name, description: o.description, kind: o.kind, location: o.location, hidden: !!o.hidden, triggerOn: o.trigger && o.trigger.on, effects: o.effects, createdBy: o.createdBy, armedTurn: o.armedTurn }));
}
function recentDone(state, n = 4) {
  ensure(state);
  return state.improvised.slice(-n).map(o => ({ name: o.name, kind: o.kind, location: o.location, consumed: !!o.consumed, triggeredTurn: o.triggeredTurn || null, triggeredBy: o.triggeredBy || null }));
}

module.exports = { ensure, sanitizeObject, improvise, tick, applyEffects, visibleAt, directorView, recentDone, skillForKind, KINDS, EFFECT_TYPES };
