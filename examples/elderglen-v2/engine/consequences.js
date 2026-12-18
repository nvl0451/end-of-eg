// Act I consequences: the room reacts, the Ram throws trouble out, warrants become arrests.
// Deterministic kernel layer: runs once per turn after all committed actions, before the Director sees the report.
'use strict';
const Gates = require('./gates.js');
const Jail = require('./jail.js');
const Watch = require('./watch.js');
const LOC_LABEL = { tavern: 'the Gilded Ram', village_square: 'the square', stables: 'the stables', herbalist_shack: "the herbalist's shack", lord_castle: 'the keep', forest: 'the forest' };

function ensure(state) {
  if (!state.consequences || typeof state.consequences !== 'object') state.consequences = {};
  const c = state.consequences;
  if (!c.tavern) c.tavern = { warnedTurn: null, bannedUntil: 0, ejections: 0 };
  if (!c.arrest) c.arrest = { attempts: 0, lastAttemptTurn: null };
  if (!c.gate) c.gate = { arrivedTurn: null, lastSeenTurn: null, guardId: null, guardHome: null };
  c.tavern.warnedTurn = c.tavern.warnedTurn == null ? null : Number(c.tavern.warnedTurn);
  c.tavern.bannedUntil = Number(c.tavern.bannedUntil) || 0;
  c.tavern.ejections = Number(c.tavern.ejections) || 0;
  c.arrest.attempts = Number(c.arrest.attempts) || 0;
  c.arrest.lastAttemptTurn = c.arrest.lastAttemptTurn == null ? null : Number(c.arrest.lastAttemptTurn);
  return c;
}

function tavernBanUntil(state) { return ensure(state).tavern.bannedUntil || 0; }
function isBarredFromTavern(state, turn) {
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  return tavernBanUntil(state) > t;
}

function isGuardChar(state, ch) {
  if (!ch || ch.id === 'player') return false;
  const tag = String(ch.id || '') + ' ' + String(ch.archetype || '') + ' ' + String(ch.role || '');
  return /guard|captain|watch(?:man)?|sergeant|soldier|officer/i.test(tag) && !/spy/i.test(String(ch.archetype || ''));
}

function mkEvent(type, actor, targets, location, payload) {
  return { type, actor: actor || 'system', targets: targets || [], location: location || null, payload: payload || {} };
}

// Returns { events, ending }. Events are plain objects the caller appends to the event log (they are not yet appended here).
function tick(state, turn) {
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  const out = { events: [], ending: null };
  if (!state.meta || state.meta.phase !== 'playing') return out;
  const c = ensure(state);
  if (!state.legal) state.legal = { warrants: [], crimes: [], witnesses: [] };
  if (!Array.isArray(state.legal.warrants)) state.legal.warrants = [];
  if (!Array.isArray(state.legal.crimes)) state.legal.crimes = [];
  if (state.pendingEnding) return out;
  // in the cells under the keep: only the release clock runs; the outside world is skipped
  if (Jail.isJailed(state)) {
    const jr = Jail.tickJail(state, t);
    out.events.push(...jr.events);
    // the village stays on alert (or comes back out when the watch stands down and no warrant is open)
    try { const sh = Watch.shelter(state, t); for (const evt of (sh.events || [])) out.events.push(evt); } catch { /* ignore */ }
    return out;
  }

  let loc = state.player.location;
  const heat = Number(state.player.heat) || 0;

  // 0) The Black Keep gate: while castle_in is shut the player stays on the step and a guard holds it.
  const gate = c.gate;
  if (Gates.atClosedCastleGate(state)) {
    let guard = gate.guardId ? state.characters[gate.guardId] : null;
    if (!guard || guard.status !== 'alive') {
      const guards = (state.roster || []).map(id => state.characters[id]).filter(ch => ch && ch.status === 'alive' && isGuardChar(state, ch));
      guard = guards.find(ch => ch.location === 'lord_castle') || guards[0] || null;
      if (guard) {
        gate.guardId = guard.id;
        gate.guardHome = guard.location !== 'lord_castle' ? guard.location : null;
        guard.location = 'lord_castle';
        guard.hidden = false;
        guard.orders = { duty: 'guard', assignedBy: 'lord_harmon', target: null, reason: 'keep gate', priority: 2 };
      }
    }
    const gname = guard ? guard.name : 'The keep gate guard';
    if (gate.arrivedTurn == null) {
      gate.arrivedTurn = t;
      out.events.push(mkEvent('GATE_BLOCKED', guard ? guard.id : 'gate_guard', ['player'], 'lord_castle', { text: `The gate of the Black Keep is shut. ${gname} bars the step: "Hold. The keep is closed to strangers. State your business from there."`, gate: 'castle_in', guardId: guard ? guard.id : null }));
    } else if (gate.arrivedTurn < t) {
      // a full turn spent on the shut gate step without opening it: the guard marches the player back to the square
      const away = `${gname} has had enough of you on the keep step and walks you back down into the square. "The keep is closed. Come back with a summons, a report or an invitation."`;
      state.player.location = 'village_square';
      out.events.push(mkEvent('GATE_TURNED_AWAY', guard ? guard.id : 'gate_guard', ['player'], 'village_square', { text: away, gate: 'castle_in', to: 'village_square' }));
      try { state.journal.push(away); } catch { /* ignore */ }
      gate.arrivedTurn = null;
      if (guard && gate.guardHome) {
        guard.location = gate.guardHome;
        if (guard.orders && guard.orders.reason === 'keep gate') guard.orders = { duty: 'none', assignedBy: null, target: null, reason: '', priority: 0 };
        gate.guardId = null; gate.guardHome = null;
      }
    }
    gate.lastSeenTurn = t;
  } else if (gate.guardId) {
    // the gate opened or the player left: release the borrowed guard back to his post
    const guard = state.characters[gate.guardId];
    if (guard && guard.status === 'alive' && guard.location === 'lord_castle' && gate.guardHome) {
      guard.location = gate.guardHome;
      if (guard.orders && guard.orders.reason === 'keep gate') guard.orders = { duty: 'none', assignedBy: null, target: null, reason: '', priority: 0 };
    }
    gate.guardId = null; gate.guardHome = null; gate.arrivedTurn = null; gate.lastSeenTurn = null;
  }
  loc = state.player.location;

  // 1) Gilded Ram: first warning, then ejection and a bar ban when the player keeps disturbing the room.
  const tv = c.tavern;
  // a dead tavern-keeper cannot warn anyone, bar the door or have the player thrown out
  const tavernKeeperAlive = !!(state.characters && state.characters.bram && state.characters.bram.status === 'alive');
  if (loc === 'tavern' && tavernKeeperAlive) {
    const recentHostile = (state.social && Array.isArray(state.social.outbursts) ? state.social.outbursts : []).filter(o => o.hostile && o.location === 'tavern' && o.turn >= t - 3).length;
    const angryHosts = ['bram', 'mira'].some(id => state.characters[id] && state.characters[id].affect && Number(state.characters[id].affect.anger) >= 0.55);
    if (tv.bannedUntil > t) {
      // already barred: put them out on the square
      state.player.location = 'village_square';
      out.events.push(mkEvent('EJECTED', 'bram', ['player'], 'village_square', { text: `Bram bars the door. "You were told. The Ram is closed to you until turn ${tv.bannedUntil}."`, bannedUntil: tv.bannedUntil, to: 'village_square', from: 'tavern' }));
      try { require('./rules.js').tellTheWatch(state, 'Watch report: the stranger was thrown out of the Gilded Ram for cursing and disturbing the room.', { source: 'watch', aboutPlayer: true, location: 'village_square' }); } catch { /* ignore */ }
    } else {
      const hot = heat >= 2 || recentHostile >= 1 || (angryHosts && heat >= 1);
      if (hot) {
        const warned = tv.warnedTurn != null && (t - tv.warnedTurn) <= 4;
        if (!warned) {
          tv.warnedTurn = t;
          out.events.push(mkEvent('WARNING', 'bram', ['player'], 'tavern', { text: 'Bram puts both hands on the bar. "That is enough. One more outburst tonight and you are out that door."', source: 'tavern' }));
          if (state.characters.bram && state.characters.bram.affect) state.characters.bram.affect.anger = Math.min(1, (state.characters.bram.affect.anger || 0) + 0.05);
        } else {
          tv.ejections += 1;
          tv.bannedUntil = t + 3 + (tv.ejections - 1) * 2;
          tv.warnedTurn = null;
          state.player.location = 'village_square';
          const text = `Bram and the regulars walk you out of the Gilded Ram and bar the door. You are not welcome back for ${tv.bannedUntil - t} turns.`;
          out.events.push(mkEvent('EJECTED', 'bram', ['player'], 'village_square', { text, bannedUntil: tv.bannedUntil, to: 'village_square', from: 'tavern', ejections: tv.ejections }));
          try { state.journal.push(text); } catch { /* ignore */ }
          try { require('./rules.js').tellTheWatch(state, 'Watch report: Bram and the regulars threw the stranger out of the Gilded Ram for cursing, threats and disturbing the room.', { source: 'watch', aboutPlayer: true, location: 'village_square' }); } catch { /* ignore */ }
        }
      }
    }
  }

  // 2) Warrants: every witnessed player crime must have an open warrant (old saves get one here too).
  const playerCrimes = state.legal.crimes.filter(cr => cr.actor === 'player');
  for (const cr of playerCrimes) {
    if (!(cr.witnesses || []).length) continue;
    if (state.legal.warrants.some(w => w.crimeId === cr.id)) continue;
    const w = { id: 'warrant_' + (state.legal.warrants.length + 1), crimeId: cr.id, type: cr.type, turn: t, status: 'open', reason: cr.type + ' at ' + (cr.location || loc), witnesses: (cr.witnesses || []).slice(0, 6) };
    state.legal.warrants.push(w);
    out.events.push(mkEvent('WARRANT', 'system', ['player'], loc, { text: 'A warrant is sworn against you for ' + w.reason + '. The watch will arrest you on sight.', warrantId: w.id, reason: w.reason }));
  }

  // 3) Lord patience threshold: prolonged defiance turns into an arrest order.
  const patience = state.clocks && state.clocks.lord_patience ? Number(state.clocks.lord_patience.value) || 0 : 0;
  if (patience >= 6 && !state.flags.lordArrestOrder && (heat >= 2 || Number(state.player.wantedLevel) >= 1)) {
    state.flags.lordArrestOrder = true;
    const w = { id: 'warrant_' + (state.legal.warrants.length + 1), crimeId: null, type: 'defiance', turn: t, status: 'open', reason: 'defying Lord Harmon and disturbing his village', issuedBy: 'lord_harmon' };
    state.legal.warrants.push(w);
    out.events.push(mkEvent('WARRANT', 'lord_harmon', ['player'], loc, { text: 'Lord Harmon has run out of patience. He orders the watch to arrest you on sight.', warrantId: w.id, by: 'lord_harmon', reason: w.reason }));
  }

  // 3b) Slander against the Lord: he stays in the keep and sends the watch — a decree, a bounty, writs and patrols.
  const lordWarrant = state.legal.warrants.find(w => w.status === 'open' && w.againstLord && !w.summoned);
  if (lordWarrant) {
    lordWarrant.summoned = true;
    try {
      out.events.push(Watch.decree(state, { turn: t, reason: lordWarrant.reason || 'slander against Lord Harmon', location: state.player.location }));
      // the Lord rules from the keep and never chases anyone himself
      const lord = state.characters.lord_harmon;
      if (lord && lord.status === 'alive' && lord.location !== 'lord_castle' && !(Number(lord.incapacitatedUntil) > t)) lord.location = 'lord_castle';
    } catch { /* ignore */ }
  }

  // 4) The watch enforces open warrants when face to face with the player (one attempt per turn).
  const eligible = state.legal.warrants.filter(w => w.status === 'open' && (w.turn < t || (w.issuedBy === 'lord_harmon' && w.turn <= t)));
  if (eligible.length && c.arrest.lastAttemptTurn !== t && !state.pendingEnding) {
    const guardsHere = (state.roster || []).map(id => state.characters[id]).filter(ch => ch && ch.status === 'alive' && !ch.hidden && ch.location === state.player.location && isGuardChar(state, ch) && !(Number(ch.incapacitatedUntil) > t));
    if (guardsHere.length) {
      const guard = guardsHere[0];
      const warrant = eligible[0];
      c.arrest.lastAttemptTurn = t;
      c.arrest.attempts += 1;
      let r = null;
      try {
        const { executeTool } = require('./commit.js');
        let rp = state.rolls;
        if (!rp || !rp.actors) rp = require('./rng.js').buildRollPacket((state.meta && state.meta.seed) || 1, t, ['player', ...(state.roster || [])]);
        r = executeTool(state, guard.id, 'DETAIN', { target: 'player', reason: warrant.reason || warrant.type || 'your crimes' }, { rollPacket: rp, used: {} });
      } catch (e) { r = null; }
      if (r && r.ok && r.result && r.result.arrested) {
        warrant.status = 'served'; warrant.servedTurn = t;
        for (const w of state.legal.warrants) if (w.status === 'open') { w.status = 'served'; w.servedTurn = t; }
        out.ending = null;
        return out;
      }
      // on a failed attempt executeTool already logged DETAIN_FAILED (with text); the warrant stays open for next turn.
    } else if (Gates.atClosedCastleGate(state)) {
      // no roster guard to station at the keep: the gate watch itself takes the wanted player on the step
      const warrant = eligible[0];
      c.arrest.lastAttemptTurn = t;
      c.arrest.attempts += 1;
      const reason = warrant.reason || warrant.type || 'your crimes';
      const jr = Jail.jailPlayer(state, { by: 'the keep gate guard', byId: 'gate_guard', reason, turn: t, nights: 3 });
      out.events.push(mkEvent('ARREST', 'gate_guard', ['player'], 'lord_castle', { target: 'player', reason, text: 'The gate guard seizes you on the keep step.' }));
      out.ending = null;
      return out;
    }
  }
  // 5) The Lord's watch: moves on the last-known location (or chases a culprit seen bolting), searches, challenges, seizes.
  let watchJailed = false;
  try {
    const wfx = Watch.tick(state, t);
    for (const evt of (wfx.events || [])) out.events.push(evt);
    watchJailed = !!wfx.jailed;
  } catch { /* ignore */ }
  // 5b) Searchers (spies, guards, ordered pursuers) look for a hidden player: spies read a room, guards grope.
  try {
    const hfx = require('./hide.js').searchForHidden(state, t);
    for (const evt of (hfx.events || [])) out.events.push(evt);
  } catch { /* ignore */ }
  // 6) Village alert: on a capital warrant / manhunt, ordinary villagers and the downed take cover inside the keep.
  try {
    const sh = Watch.shelter(state, t);
    for (const evt of (sh.events || [])) out.events.push(evt);
  } catch { /* ignore */ }
  if (watchJailed) { out.ending = null; out.jailed = true; return out; }
  return out;
}

module.exports = { ensure, tick, tavernBanUntil, isBarredFromTavern, isGuardChar };
