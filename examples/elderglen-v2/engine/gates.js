// Keep gate / closed-space semantics for the main turn engine.
// While the castle_in gate is closed, a player at lord_castle stands at the gate/approach, NOT in the great hall:
// Lord and Lady Harmon are inside the keep, cannot see or hear the player, and cannot be targeted by the player.
'use strict';

function castleGateOpen(state) {
  const s = state && state.story;
  return !!(s && s.gatesOpen && s.gatesOpen.castle_in);
}

function atClosedCastleGate(state) {
  return !!(state && state.player && state.player.location === 'lord_castle' && !castleGateOpen(state));
}

function insideKeep(state, ch) {
  return !!(ch && ch.location === 'lord_castle' && !castleGateOpen(state) && (ch.id === 'lord_harmon' || ch.id === 'lady_harmon'));
}

function playerSpace(state) {
  const loc = state && state.player ? state.player.location : null;
  const closed = atClosedCastleGate(state);
  return { location: loc, atClosedGate: closed, gate: closed ? 'castle_in' : null, inside: loc === 'lord_castle' ? !closed : null };
}

module.exports = { castleGateOpen, atClosedCastleGate, insideKeep, playerSpace };
