// The Lord's watch: the Lord rules from the keep and sends the watch after offenders (no personal trips).
// Virtual watchmen are spawned by a capital crime / decree, move to the watch's last-known location each turn,
// challenge a visible culprit once (one turn to flee, hide elsewhere, trap them or break line of sight),
// and seize the culprit deterministically if they are still standing there on the following turn.
// They can be caught by improvised traps (engine/improvised.js includes them as entrants).
'use strict';
const { appendEvent } = require('./world.js');
const Jail = require('./jail.js');

const LOC_LABEL = { tavern: 'the Gilded Ram', village_square: 'the square', stables: 'the stables', herbalist_shack: "the herbalist's shack", lord_castle: 'the keep', forest: 'the forest' };

function ensure(state) {
  if (!state.watch || typeof state.watch !== 'object') state.watch = { hunters: [], lastKnown: null, lastSpawnTurn: null, decreedTurn: null, bounty: 0, outlaw: false };
  const w = state.watch;
  if (!Array.isArray(w.hunters)) w.hunters = [];
  if (w.lastSpawnTurn === undefined) w.lastSpawnTurn = null;
  if (w.bounty === undefined) w.bounty = 0;
  w.outlaw = !!w.outlaw;
  return w;
}
function turnOf(state) { return (state.meta && state.meta.turn) || 0; }
function isActiveHunter(h, t) { return !!(h && h.status === 'alive' && !(Number(h.incapacitatedUntil) > t)); }
function activeHunters(state, turn = null) { const w = ensure(state); const t = turn == null ? turnOf(state) : turn; return w.hunters.filter(h => isActiveHunter(h, t)); }
function hasActiveHunt(state) { return activeHunters(state).length > 0; }

function spawnWatchmen(state, turn = null, n = 2) {
  const w = ensure(state); const t = turn == null ? turnOf(state) : turn;
  let alive = w.hunters.filter(h => h.status === 'alive').length;
  while (alive < n) {
    let num = 1; while (w.hunters.some(h => h.id === 'watch_' + num)) num++;
    w.hunters.push({
      id: 'watch_' + num, name: (w.hunters.length === 0 ? 'Watchman ' : 'Watchman ') + num, archetype: 'watchman', virtual: true,
      status: 'alive', hp: 55, maxHp: 55, location: 'village_square', hidden: false, arrivedTurn: null, incapacitatedUntil: 0, createdTurn: t,
      affect: { trust: 0, anger: 0.4, fear: 0, suspicion: 0.8, desire: 0 }
    });
    alive++;
  }
  w.lastSpawnTurn = t;
  return w.hunters.filter(h => h.createdTurn === t);
}

// A witnessed crime / public outrage: the watch learns where it happened and, for serious offences, marches out.
function reportCrime(state, { location = null, reason = '', severity = 'minor', againstLord = false, turn = null } = {}) {
  const w = ensure(state); const t = turn == null ? turnOf(state) : turn;
  const loc = location || state.player.location;
  w.lastKnown = { location: loc, turn: t, reason: String(reason || 'crime').slice(0, 80) };
  if (!(severity === 'capital' || againstLord)) return w.lastKnown;
  const active = activeHunters(state, t).length;
  const canSpawn = w.lastSpawnTurn == null || (t - w.lastSpawnTurn) >= 2;
  if (active < 2 && canSpawn) spawnWatchmen(state, t, 2);
  return w.lastKnown;
}

// Lord's response to a fresh againstLord warrant: he stays in the keep, signs a decree, sets a bounty and sends the watch.
function decree(state, { turn = null, reason = 'slander against Lord Harmon', location = null } = {}) {
  const w = ensure(state); const t = turn == null ? turnOf(state) : turn;
  const loc = location || state.player.location;
  w.decreedTurn = t; w.outlaw = true;
  w.bounty = Math.min(500, (Number(w.bounty) || 0) + 100);
  w.lastKnown = { location: loc, turn: t, reason };
  if (!hasActiveHunt(state) && (w.lastSpawnTurn == null || (t - w.lastSpawnTurn) >= 2)) spawnWatchmen(state, t, 2);
  return {
    type: 'LORD_DECREES', actor: 'lord_harmon', targets: ['player'], location: loc,
    payload: {
      text: 'Lord Harmon does not leave the keep. He signs a writ of outlawry against you — a ' + w.bounty + ' coin bounty, the gates sealed, and the watch sent out to take you for ' + reason + '; the watchmen are on the road.',
      reason, bounty: w.bounty, lastKnown: loc, turn: t, where: 'lord_castle'
    }, visualCue: null
  };
}

function pickHunter(state, turn) {
  const hs = activeHunters(state, turn);
  return hs[0] || null;
}

// Called after all moves/commands of the turn (from engine/consequences.js tick).
function tick(state, turn = null) {
  const w = ensure(state); const t = turn == null ? turnOf(state) : turn;
  const out = { events: [], jailed: false };
  if (!w.hunters.length) return out;
  if (state.pendingEnding) return out;
  const player = state.player; const ploc = player.location;
  const lk = w.lastKnown ? w.lastKnown.location : null;
  for (const h of w.hunters) {
    if (h.status !== 'alive') continue;
    if (Number(h.incapacitatedUntil) > t) continue;
    if (lk && h.location !== lk) {
      const from = h.location; h.location = lk; h.arrivedTurn = null;
      out.events.push({ type: 'WATCH_MOVES', actor: h.id, targets: [], location: lk, payload: { text: h.name + ' follows the watch report and arrives at ' + (LOC_LABEL[lk] || lk) + '.', hunterId: h.id, hunterName: h.name, from, to: lk }, visualCue: null });
    }
    if (h.location !== ploc) { h.arrivedTurn = null; continue; }
    if (Jail.isJailed(state)) { h.arrivedTurn = null; continue; }
    if (player.hidden) {
      // they are searching the place named in the watch report: hiding in the reported scene does not save you
      player.hidden = false;
      out.events.push({ type: 'WATCH_FINDS_YOU', actor: h.id, targets: ['player'], location: ploc, payload: { text: h.name + ' searches the scene from the watch report and hauls you out of your hiding place. You are standing in the open.', hunterId: h.id, hunterName: h.name }, visualCue: null });
    }
    if (h.arrivedTurn == null) {
      h.arrivedTurn = t;
      out.events.push({ type: 'WATCH_CHALLENGE', actor: h.id, targets: ['player'], location: ploc, payload: { text: h.name + ' spots you: "In the Lord\'s name! Stand where you are — one more step and the watch takes you!"', hunterId: h.id, hunterName: h.name }, visualCue: null });
      continue;
    }
    if (h.arrivedTurn < t) {
      // face to face for a full turn: seized on the Lord's warrant (no dice: the only escape is to move/hide elsewhere, trap or drop them first)
      const reason = (w.lastKnown && w.lastKnown.reason) || 'your crimes';
      const jr = Jail.jailPlayer(state, { by: h.name, byId: h.id, reason, turn: t, nights: 3 });
      for (const o of w.hunters) o.arrivedTurn = null;
      out.events.push({ type: 'ARREST', actor: h.id, targets: ['player'], location: ploc, payload: { target: 'player', reason, text: h.name + ' takes you by the arms on the Lord\'s warrant.' }, visualCue: { type: 'ARREST', target: 'player' } });
      out.jailed = true; out.untilTurn = jr.untilTurn; out.sentence = jr.sentence;
      return out;
    }
  }
  return out;
}

function publicView(state) {
  const w = ensure(state); const t = turnOf(state);
  return {
    hunters: w.hunters.map(h => ({ id: h.id, name: h.name, location: h.location, status: h.status, hp: h.hp, active: isActiveHunter(h, t), arrivedTurn: h.arrivedTurn })),
    lastKnown: w.lastKnown ? { ...w.lastKnown } : null,
    bounty: w.bounty || 0, outlaw: !!w.outlaw, decreedTurn: w.decreedTurn || null
  };
}
function watchSummary(state) {
  const w = ensure(state); const t = turnOf(state);
  return w.hunters.filter(h => h.status === 'alive').map(h => ({ name: h.name, location: h.location, hp: h.hp, down: Number(h.incapacitatedUntil) > t }));
}

module.exports = { ensure, reportCrime, decree, tick, activeHunters, hasActiveHunt, spawnWatchmen, publicView, watchSummary };
