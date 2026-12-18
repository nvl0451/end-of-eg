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

// While castle_in is closed, the keep interior (great hall) is closed to the outside world:
// the Lord and Lady live there, and villagers who took cover on a manhunt (ch.inKeep) are inside too.
// A guard standing on the gate step is NOT inside (his gate.duty is handled by consequences.js).
function insideKeep(state, ch) {
  if (!ch || ch.location !== 'lord_castle' || castleGateOpen(state)) return false;
  if (ch.id === 'lord_harmon' || ch.id === 'lady_harmon') return true;
  return !!ch.inKeep;
}

function playerSpace(state) {
  const loc = state && state.player ? state.player.location : null;
  const closed = atClosedCastleGate(state);
  return { location: loc, atClosedGate: closed, gate: closed ? 'castle_in' : null, inside: loc === 'lord_castle' ? !closed : null };
}

module.exports = { castleGateOpen, atClosedCastleGate, insideKeep, playerSpace };
