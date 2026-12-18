// The Lord's watch: the Lord rules from the keep and sends the watch after offenders (no personal trips).
// Virtual watchmen are spawned by a capital crime / decree. They march on the last reported scene, chase a
// culprit they saw bolt from a scene they were standing in (one hop per turn, never losing a visible runner),
// search a hiding place at the scene they reach, challenge once (one turn to obey, fight or break contact),
// and seize the culprit deterministically on the following tick if they are still there.
// With an open capital warrant the village is on alert: ordinary villagers take cover inside the keep and the
// shut gate makes them unreachable until the watch stands down or the player gets the gate opened.
// Watchmen are virtual: traps (engine/improvised.js) catch them as entrants and ATTACK can target them.
'use strict';
const { appendEvent } = require('./world.js');
const Jail = require('./jail.js');
const R = require('./rules.js');
const Gates = require('./gates.js');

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
function openWarrant(state) { return (((state.legal && state.legal.warrants) || []).some(w => w.status === 'open')); }

function spawnWatchmen(state, turn = null, n = 2) {
  const w = ensure(state); const t = turn == null ? turnOf(state) : turn;
  let alive = w.hunters.filter(h => h.status === 'alive').length;
  while (alive < n) {
    let num = 1; while (w.hunters.some(h => h.id === 'watch_' + num)) num++;
    w.hunters.push({
      id: 'watch_' + num, name: 'Watchman ' + num, archetype: 'watchman', virtual: true,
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

// Walking into waiting watchmen while wanted: they take you on the spot (no free blow, no free exit).
// Called after the player's MOVE / FLEE changes location. Returns null or { event, untilTurn, sentence }.
function intercept(state, actorId = 'player', turn = null) {
  if (actorId !== 'player' || !state || !state.player) return null;
  const t = turn == null ? turnOf(state) : turn;
  const w = ensure(state);
  if (state.pendingEnding || Jail.isJailed(state)) return null;
  if (!openWarrant(state)) return null;
  if (state.player.hidden) return null;
  const here = activeHunters(state, t).filter(h => h.location === state.player.location);
  if (!here.length) return null;
  const h = here[0];
  const reason = (w.lastKnown && w.lastKnown.reason) || 'your crimes';
  const jr = Jail.jailPlayer(state, { by: h.name, byId: h.id, reason, turn: t, nights: 3 });
  for (const o of w.hunters) o.arrivedTurn = null;
  return {
    event: {
      type: 'ARREST', actor: h.id, targets: ['player'], location: state.player.location,
      payload: { target: 'player', reason, text: h.name + ' has your arms before you can take another step: you walked straight onto the watch on the Lord\'s warrant.' },
      visualCue: { type: 'ARREST', target: 'player' }
    },
    untilTurn: jr.untilTurn, sentence: jr.sentence
  };
}

// Called after all moves/commands of the turn (from engine/consequences.js tick).
function tick(state, turn = null) {
  const w = ensure(state); const t = turn == null ? turnOf(state) : turn;
  const out = { events: [], jailed: false };
  if (!w.hunters.length && !isAlert(state, t)) return out;
  if (state.pendingEnding) return out;
  // the Lord does not run out of watchmen: when the whole watch is dead or gone and the warrant still stands,
  // two fresh men take the road after a full turn
  if (!w.hunters.some(h => h.status === 'alive') && isAlert(state, t) && (w.lastSpawnTurn == null || (t - w.lastSpawnTurn) >= 2)) {
    const fresh = spawnWatchmen(state, t, 2);
    if (fresh.length) out.events.push({ type: 'WATCH_MUSTER', actor: 'lord_harmon', targets: [], location: 'lord_castle', payload: { text: 'The keep calls for more men: ' + fresh.map(h => h.name).join(' and ') + ' take the road on the same warrant.', names: fresh.map(h => h.name) }, visualCue: null });
  }
  const player = state.player; const ploc = player.location;
  const lk = w.lastKnown ? w.lastKnown.location : null;
  const start = state.meta && state.meta.playerStart && state.meta.playerStart.turn === t ? state.meta.playerStart : null;
  for (const h of w.hunters) {
    if (h.status !== 'alive') continue;
    if (Number(h.incapacitatedUntil) > t) continue;
    // A visible culprit breaking from a scene where the watch stands is chased to where they went:
    // simply running off and hiding does not lose men who watched you leave. A prisoner slipping out of the cells
    // below the keep was NOT seen leaving by the men standing in the yard (the jail break is quiet until reported).
    const sawFlight = !!(start && !start.hidden && !start.jailed && start.location === h.location && ploc !== h.location && !Jail.isJailed(state));
    const dest = sawFlight ? ploc : lk;
    if (dest && h.location !== dest) {
      const from = h.location; h.location = dest; h.arrivedTurn = null;
      const where = LOC_LABEL[dest] || dest;
      out.events.push({
        type: 'WATCH_MOVES', actor: h.id, targets: [], location: dest,
        payload: {
          text: sawFlight ? (h.name + ' sees you break and comes after you, lantern swinging, and catches up at ' + where + '.') : (h.name + ' follows the watch report and arrives at ' + where + '.'),
          hunterId: h.id, hunterName: h.name, from, to: dest, pursuing: !!sawFlight
        }, visualCue: null
      });
    }
    if (h.location !== ploc) { h.arrivedTurn = null; continue; }
    if (Jail.isJailed(state)) { h.arrivedTurn = null; continue; }
    // the watch on the gate step cannot see a player who is inside the hall behind the shut gate
    if (Gates.playerInsideKeep(state)) continue;
    if (player.hidden) {
      // they are searching the place they came to, but ordinary watchmen are no bloodhounds:
      // hiding at the scene works until they stumble on you (spies are the ones who find hiders)
      let found = false;
      try { found = require('./hide.js').watchFindsHidden(state, h, t); } catch { found = false; }
      if (!found) continue;
      player.hidden = false;
      out.events.push({ type: 'WATCH_FINDS_YOU', actor: h.id, targets: ['player'], location: ploc, payload: { text: h.name + ' searches the scene, finds your hiding place and hauls you out into the open.', hunterId: h.id, hunterName: h.name }, visualCue: null });
    }
    // the watch has eyes on the culprit here: later reports and fresh watchmen point at this scene
    if (!w.lastKnown || w.lastKnown.location !== ploc) w.lastKnown = { location: ploc, turn: t, reason: (w.lastKnown && w.lastKnown.reason) || 'your crimes' };
    if (h.arrivedTurn == null) {
      h.arrivedTurn = t;
      out.events.push({ type: 'WATCH_CHALLENGE', actor: h.id, targets: ['player'], location: ploc, payload: { text: h.name + ' spots you: "In the Lord\'s name! Stand where you are — one more step and the watch takes you!"', hunterId: h.id, hunterName: h.name }, visualCue: null });
      continue;
    }
    if (h.arrivedTurn < t) {
      // face to face for a full turn: seized on the Lord's warrant (no dice: the only escapes are to move before they
      // catch you, drop them with a trap/weapon, or already be locked up)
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

// A capital warrant / outlawry / active hunt puts the village on alert: every ordinary villager (and anyone
// downed) is hurried behind the keep gate, which is sealed; fighters, guards and spies stay out on the watch.
function isAlert(state, turn = null) {
  const t = turn == null ? turnOf(state) : turn;
  const w = ensure(state);
  if (w.outlaw || activeHunters(state, t).length) return true;
  const ws = (state.legal && state.legal.warrants) || [];
  return ws.some(x => x.status === 'open' && (x.severity === 'capital' || x.againstLord));
}
function takesCover(ch) {
  if (!ch || ch.status !== 'alive') return false;
  if (ch.id === 'lord_harmon' || ch.id === 'lady_harmon') return false;
  if (ch.inKeep) return false;
  if (ch.location === 'lord_castle') return false;
  if (R.isFighterChar(ch)) return false;
  return true;
}
function shelter(state, turn = null) {
  const t = turn == null ? turnOf(state) : turn;
  const out = { events: [] };
  if (state.pendingEnding) return out;
  const alert = isAlert(state, t);
  if (alert) {
    // the keep seals behind the villagers — unless the gate has been broken open (a broken gate stays open)
    let gateBrokenNow = false; try { gateBrokenNow = require('./siege.js').gateBroken(state); } catch { /* ignore */ }
    if (state.story && state.story.gatesOpen && state.story.gatesOpen.castle_in && !gateBrokenNow) {
      delete state.story.gatesOpen.castle_in;
      out.events.push({ type: 'GATE_CLOSED', actor: 'system', targets: [], location: 'lord_castle', payload: { gate: 'castle_in', label: 'the keep gate', text: 'The keep gate slams shut and the bar drops behind the guard.' }, visualCue: null });
    }
    const moved = [];
    // anyone under shelter who somehow slipped out of the keep is pulled straight back behind the gate
    for (const id of (state.roster || [])) {
      const ch = state.characters[id];
      if (!ch || ch.status !== 'alive' || !ch.inKeep || ch.location === 'lord_castle') continue;
      ch.location = 'lord_castle'; ch.hidden = false;
      ch.orders = { duty: 'shelter', assignedBy: 'lord_harmon', target: null, reason: 'manhunt in the village', priority: 3 };
      moved.push(ch.name || id);
    }
    for (const id of (state.roster || [])) {
      const ch = state.characters[id];
      if (!takesCover(ch)) continue;
      ch.inKeep = true; ch.location = 'lord_castle'; ch.hidden = false;
      ch.orders = { duty: 'shelter', assignedBy: 'lord_harmon', target: null, reason: 'manhunt in the village', priority: 3 };
      moved.push(ch.name || id);
    }
    if (moved.length) {
      out.events.push({ type: 'VILLAGERS_TAKE_COVER', actor: 'lord_harmon', targets: [], location: 'lord_castle', payload: { text: 'Word of the violence runs door to door: ' + moved.join(', ') + ' hurry up the keep road and the gate bars behind them. The watch has the village.', names: moved, to: 'lord_castle' }, visualCue: null });
    }
  } else {
    const emerged = [];
    for (const id of (state.roster || [])) {
      const ch = state.characters[id]; if (!ch || ch.status !== 'alive' || !ch.inKeep) continue;
      ch.inKeep = false; ch.location = 'village_square';
      if (ch.orders && ch.orders.duty === 'shelter') ch.orders = { duty: 'none', assignedBy: null, target: null, reason: '', priority: 0 };
      emerged.push(ch.name || id);
    }
    if (emerged.length) out.events.push({ type: 'VILLAGERS_EMERGE', actor: 'system', targets: [], location: 'village_square', payload: { text: 'With the watch stood down and the warrants settled, ' + emerged.join(', ') + ' come back out into the village.', names: emerged }, visualCue: null });
  }
  return out;
}

function publicView(state) {
  const w = ensure(state); const t = turnOf(state);
  return {
    hunters: w.hunters.map(h => ({ id: h.id, name: h.name, location: h.location, status: h.status, hp: h.hp, active: isActiveHunter(h, t), arrivedTurn: h.arrivedTurn })),
    lastKnown: w.lastKnown ? { ...w.lastKnown } : null,
    bounty: w.bounty || 0, outlaw: !!w.outlaw, decreedTurn: w.decreedTurn || null, alert: isAlert(state, t)
  };
}
function watchSummary(state) {
  const w = ensure(state); const t = turnOf(state);
  return w.hunters.filter(h => h.status === 'alive').map(h => ({ name: h.name, location: h.location, hp: h.hp, down: Number(h.incapacitatedUntil) > t }));
}

module.exports = { ensure, reportCrime, decree, tick, intercept, shelter, isAlert, openWarrant, activeHunters, hasActiveHunt, spawnWatchmen, publicView, watchSummary };
