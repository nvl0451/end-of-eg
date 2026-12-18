// Keep gate / closed-space semantics for the main turn engine.
// While the castle_in gate is shut, the keep interior (great hall) is closed to the outside world:
// the Lord and Lady live there, and villagers who took cover on a manhunt (ch.inKeep) are inside too.
// A player who climbed over the wall (player.insideKeep) stands in the hall even with the gate shut;
// a broken gate (state.siege.gate.broken) counts as open until someone repairs it.
'use strict';

function castleGateOpen(state) {
  const s = state && state.story;
  if (s && s.gatesOpen && s.gatesOpen.castle_in) return true;
  return !!(state && state.siege && state.siege.gate && state.siege.gate.broken);
}
// The player has gotten over the wall into the hall while the gate is still shut (or got in before it shut).
function playerInsideKeep(state) {
  return !!(state && state.player && state.player.insideKeep && state.player.location === 'lord_castle' && !castleGateOpen(state));
}
// A character is hidden from the player by the shut keep gate (not when the player is inside the hall too).
function hiddenInKeep(state, ch) {
  return insideKeep(state, ch) && !playerInsideKeep(state);
}
function atClosedCastleGate(state) {
  return !!(state && state.player && state.player.location === 'lord_castle' && !castleGateOpen(state) && !playerInsideKeep(state));
}
function insideKeep(state, ch) {
  if (!ch || ch.location !== 'lord_castle' || castleGateOpen(state)) return false;
  if (ch.id === 'lord_harmon' || ch.id === 'lady_harmon') return true;
  return !!ch.inKeep;
}
function playerSpace(state) {
  const loc = state && state.player ? state.player.location : null;
  const inside = loc === 'lord_castle' ? (castleGateOpen(state) || playerInsideKeep(state)) : null;
  const closedAtGate = atClosedCastleGate(state);
  return { location: loc, atClosedGate: closedAtGate, gate: closedAtGate ? 'castle_in' : null, inside };
}

module.exports = { castleGateOpen, atClosedCastleGate, insideKeep, hiddenInKeep, playerInsideKeep, playerSpace };
