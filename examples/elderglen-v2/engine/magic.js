// Working magic: wards and poisoned wells. Item uses (Grimoire, Scroll of Warding, Spell Tome, Poison Vial)
// register real effects here; the kernel enforces them every turn (no flavor-only spells).
//  - A ward owns a location for its caster: non-owners inside cannot HIDE and cannot MOVE out (the roots hold them);
//    hidden intruders are revealed; the ward breaks when dispelled, when its caster is down, or when it expires.
//  - A poisoned well sickens and hurts characters (not the poisoner) who are at its location on later turns.
'use strict';
const { appendEvent } = require('./world.js');

const LOC_LABEL = { tavern: 'the Gilded Ram', village_square: 'the square', stables: 'the stables', herbalist_shack: "the herbalist's shack", lord_castle: 'the keep', forest: 'the forest' };

function ensure(state) {
  if (!Array.isArray(state.wards)) state.wards = [];
  if (!Array.isArray(state.taintedWells)) state.taintedWells = [];
  return state;
}
function turnOf(state) { return (state.meta && state.meta.turn) || 0; }
function actorOf(state, id) {
  if (id === 'player') return state.player;
  return (state.characters && state.characters[id]) || ((state.watch && state.watch.hunters) || []).find(h => h.id === id) || null;
}
function ownerAlive(state, id, t) {
  const a = actorOf(state, id);
  if (!a) return false;
  if (id === 'player') return (a.hp === undefined || a.hp > 0);
  return a.status === 'alive' && !(Number(a.incapacitatedUntil) > t);
}

function raiseWard(state, { ownerId, location, turn = null, turns = 4, label = null } = {}) {
  ensure(state);
  const t = turn == null ? turnOf(state) : turn;
  const owner = actorOf(state, ownerId);
  const loc = location || (owner && owner.location);
  if (!loc || !ownerId || !owner) return null;
  // one active ward per caster per location (refresh duration)
  const existing = state.wards.find(w => w.status === 'active' && w.location === loc && w.ownerId === ownerId);
  if (existing) { existing.untilTurn = Math.max(existing.untilTurn, t + turns); return existing; }
  const ownerName = ownerId === 'player' ? 'Your' : ((owner.name || ownerId) + "'s");
  const ward = {
    id: 'ward_' + state.wards.length + '_' + t, ownerId, ownerName: owner.name || ownerId,
    location: loc, sinceTurn: t, untilTurn: t + turns, status: 'active', label: label || (ownerName + ' ward')
  };
  state.wards.push(ward);
  // reveal hidden non-owners standing inside
  if (state.player && state.player.location === loc && ownerId !== 'player' && state.player.hidden) state.player.hidden = false;
  for (const ch of (state.roster || []).map(id => state.characters[id]).filter(Boolean)) {
    if (ch.location === loc && ch.id !== ownerId && ch.hidden) ch.hidden = false;
  }
  appendEvent(state, { type: 'WARD_RAISED', actor: ownerId, targets: [], location: loc, payload: { text: ward.label + ' closes over ' + (LOC_LABEL[loc] || loc) + ': the circle stands. Strangers inside it cannot hide, and the roots hold their feet; break the circle to walk free.', wardId: ward.id, ownerId, location: loc, untilTurn: ward.untilTurn }, visualCue: { type: 'WARD', location: loc } });
  return ward;
}

function activeWardAt(state, location, turn = null) {
  ensure(state);
  const t = turn == null ? turnOf(state) : turn;
  return state.wards.find(w => w.status === 'active' && w.location === location && w.untilTurn > t && ownerAlive(state, w.ownerId, t)) || null;
}
function activeWards(state, turn = null) {
  ensure(state);
  const t = turn == null ? turnOf(state) : turn;
  return state.wards.filter(w => w.status === 'active' && w.untilTurn > t && ownerAlive(state, w.ownerId, t));
}
// The ward that holds `actorId` at `location` (null if they are the caster or no ward is active there).
function rootingWard(state, actorId, location) {
  const w = activeWardAt(state, location);
  if (!w || w.ownerId === actorId) return null;
  return w;
}
function breakWard(state, ward, reason = 'broken') {
  if (!ward || ward.status !== 'active') return null;
  ward.status = reason; ward.brokenTurn = turnOf(state);
  appendEvent(state, { type: 'WARD_BROKEN', actor: ward.ownerId, targets: [], location: ward.location, payload: { text: ward.label + ' breaks: the circle gives way and the roots loosen.', wardId: ward.id, reason }, visualCue: null });
  return ward;
}
// Break every hostile ward at a location (dispelled by another caster or improvised counter-ritual). Returns broken wards.
function dispelWards(state, { location, by = 'player', turn = null } = {}) {
  ensure(state);
  const t = turn == null ? turnOf(state) : turn;
  const out = [];
  for (const w of state.wards) {
    if (w.status !== 'active' || w.location !== location || w.ownerId === by) continue;
    if (w.untilTurn <= t) continue;
    breakWard(state, w, 'dispelled'); out.push(w);
  }
  return out;
}

function taintWell(state, { by = 'player', location, turn = null, turns = 3 } = {}) {
  ensure(state);
  const t = turn == null ? turnOf(state) : turn;
  const loc = location || (actorOf(state, by) && actorOf(state, by).location) || 'tavern';
  const existing = state.taintedWells.find(w => w.location === loc && w.untilTurn > t);
  if (existing) { existing.untilTurn = Math.max(existing.untilTurn, t + turns); return existing; }
  const byName = by === 'player' ? 'You' : ((actorOf(state, by) && actorOf(state, by).name) || by);
  const well = { location: loc, by, sinceTurn: t, untilTurn: t + turns, poisoned: [] };
  state.taintedWells.push(well);
  appendEvent(state, { type: 'WELL_TAINTED', actor: by, targets: [], location: loc, payload: { text: byName + ' pour a black vial into the well at ' + (LOC_LABEL[loc] || loc) + '. The water is poisoned for ' + turns + ' turns.', by, location: loc, untilTurn: well.untilTurn }, visualCue: { type: 'POISON', location: loc } });
  return well;
}

function tick(state, turn = null) {
  ensure(state);
  const t = turn == null ? turnOf(state) : turn;
  const out = { events: [] };
  // 1) wards: caster down -> break; expiry -> break; reveal hidden intruders; alert the caster's side
  for (const w of state.wards) {
    if (w.status !== 'active') continue;
    if (!ownerAlive(state, w.ownerId, t)) { breakWard(state, w, 'owner_down'); continue; }
    if (w.untilTurn <= t) { breakWard(state, w, 'expired'); continue; }
    if (state.player && state.player.location === w.location && w.ownerId !== 'player' && state.player.hidden) {
      state.player.hidden = false;
      out.events.push({ type: 'WARD_REVEALS', actor: w.ownerId, targets: ['player'], location: w.location, payload: { text: w.label + ' strips the shadows away: you stand exposed inside the circle.', wardId: w.id }, visualCue: null });
    }
  }
  // 2) poisoned wells sicken everyone at the location except the poisoner (once per victim per taint)
  for (const well of state.taintedWells) {
    if (well.untilTurn < t) continue; // active through untilTurn
    const victims = [];
    if (state.player && state.player.location === well.location && well.by !== 'player') victims.push(state.player);
    for (const ch of (state.roster || []).map(id => state.characters[id]).filter(Boolean)) {
      if (ch.status === 'alive' && ch.location === well.location && ch.id !== well.by) victims.push(ch);
    }
    for (const v of victims) {
      const vid = v.id || 'player';
      if (well.poisoned.includes(vid)) continue;
      well.poisoned.push(vid);
      if (!Array.isArray(v.conditions)) v.conditions = [];
      if (!v.conditions.includes('poisoned')) v.conditions.push('poisoned');
      const before = Number.isFinite(v.hp) ? v.hp : 100;
      v.hp = Math.max(vid === 'player' ? 1 : 1, before - 4);
      out.events.push({ type: 'WELL_POISONED', actor: 'system', targets: [vid], location: well.location, payload: { text: (v.name || (vid === 'player' ? 'You' : vid)) + ' drinks from the poisoned well at ' + (LOC_LABEL[well.location] || well.location) + ' and doubles over, sick and shaking (-4 hp, poisoned).', victim: vid }, visualCue: null });
    }
  }
  // 3) drop expired wells (keep history one turn for readability)
  state.taintedWells = state.taintedWells.filter(w => w.untilTurn >= t - 1);
  return out;
}

function publicView(state) {
  ensure(state);
  const t = turnOf(state);
  return {
    wards: activeWards(state, t).map(w => ({ id: w.id, ownerId: w.ownerId, ownerName: w.ownerName, location: w.location, untilTurn: w.untilTurn, label: w.label })),
    taintedWells: state.taintedWells.filter(w => w.untilTurn >= t - 1).map(w => ({ location: w.location, by: w.by, untilTurn: w.untilTurn, poisoned: w.poisoned.slice() }))
  };
}
function wardsAt(state, location, turn = null) { return activeWards(state, turn).filter(w => w.location === location).map(w => ({ ownerId: w.ownerId, ownerName: w.ownerName, label: w.label, untilTurn: w.untilTurn })); }

module.exports = { ensure, raiseWard, activeWardAt, activeWards, rootingWard, breakWard, dispelWards, taintWell, tick, publicView, wardsAt };
