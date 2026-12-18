// The Black Keep gate as a physical obstacle: it can be battered, burned, blown or melted open (3 points),
// or bypassed by climbing the wall. A broken gate stays broken (shelter cannot bar it again); climbing puts
// the player inside the hall while the gate stays shut. Both are loud crimes and bring the watch.
'use strict';
const R = require('./rules.js');
const Gates = require('./gates.js');
const { appendEvent } = require('./world.js');

const GATE_MAX = 3;
// Typed item uses that act on the shut keep gate when used by the player at lord_castle.
const GATE_USE = {
  'it_alchemists_acid:u6': { mode: 'destroy', power: 2, how: 'acid thrown on the gate hinges' },
  'it_scroll_fireball:u2': { mode: 'destroy', power: 3, how: 'a fireball bursting against the gate' },
  'it_scroll_fireball:u8': { mode: 'destroy', power: 2, how: 'a wall of fire roaring over the gate' },
  'it_fire_bomb:u2': { mode: 'destroy', power: 2, how: 'a fire bomb bursting against the gate' },
  'it_fire_bomb:u8': { mode: 'destroy', power: 1, how: 'melting the gate lock' },
  'it_warhammer:u6': { mode: 'destroy', power: 2, how: 'shattering the gate lock' },
  'it_elixir_strength:u4': { mode: 'destroy', power: 2, how: 'bending the gate bars' },
  'it_elixir_strength:u2': { mode: 'destroy', power: 1, how: 'forcing the gate door' },
  'it_crossbow:u3': { mode: 'destroy', power: 1, how: 'shooting off the gate lock' },
  'it_grappling_hook:u1': { mode: 'climb', power: 0, how: 'hooking the keep wall and climbing over' },
  'it_grappling_hook:u2': { mode: 'climb', power: 0, how: 'hooking the window sill and climbing in' },
  'it_grappling_hook:u5': { mode: 'climb', power: 0, how: 'dragging a plank across and climbing over' },
  'it_rope_coil:u1': { mode: 'climb', power: 0, how: 'climbing down the keep wall into the yard' },
  'it_rope_coil:u4': { mode: 'climb', power: 0, how: 'throwing a line across the gap and climbing in' }
};

function ensure(state) {
  if (!state.siege || typeof state.siege !== 'object') state.siege = {};
  if (!state.siege.gate || typeof state.siege.gate !== 'object') state.siege.gate = { hp: GATE_MAX, max: GATE_MAX, broken: false };
  const g = state.siege.gate;
  if (g.max == null) g.max = GATE_MAX;
  if (g.hp == null) g.hp = g.max;
  g.broken = !!g.broken || g.hp <= 0;
  return state.siege;
}
function gateBroken(state) { return !!ensure(state).gate.broken; }
function gateHp(state) { const g = ensure(state).gate; return g.broken ? 0 : Math.max(0, Number(g.hp) || 0); }
function gateUseFor(itemId, useId) { return GATE_USE[String(itemId) + ':' + String(useId)] || null; }

// Can the player act against the keep gate / wall right now? Only from the gate step of a shut, unbroken keep.
function canActAtGate(state, by = 'player') {
  if (by !== 'player') return false;
  if (!state.player || state.player.location !== 'lord_castle') return false;
  if (state.player.jailed) return false;
  if (Gates.castleGateOpen(state)) return false;
  if (Gates.playerInsideKeep(state)) return false;
  return true;
}
function markGateOpen(state, method) {
  ensure(state).gate.broken = true; ensure(state).gate.hp = 0;
  try {
    const ST = require('./story.js');
    const run = ST.story(state);
    if (run) { run.gatesOpen = run.gatesOpen || {}; run.gatesOpen.castle_in = method || 'breached'; }
  } catch { /* story layer absent in some bare states */ }
}
function addBreachCrime(state, type, reason) {
  try {
    let wit = [];
    try { wit = R.witnessedBy(state, 'lord_castle', 'player'); } catch { /* ignore */ }
    R.addCrime(state, 'player', type, 'lord_castle', wit, { warrant: true, severity: 'capital', reason });
  } catch { /* ignore */ }
}
// Damage the shut keep gate. power 1..3; at 0 hp the gate is broken open for good.
function damageGate(state, { power = 1, method = 'force', by = 'player', turn = null, crime = true } = {}) {
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  const g = ensure(state).gate;
  const out = { ok: false, log: '', hit: 0, hp: gateHp(state), broken: gateBroken(state), events: [] };
  if (!canActAtGate(state, by)) { out.log = 'there is no shut keep gate here to break'; return out; }
  if (g.broken) { out.log = 'the keep gate already hangs broken'; return out; }
  const p = Math.max(1, Math.min(3, Math.round(Number(power) || 1)));
  g.hp = Math.max(0, g.hp - p);
  out.ok = true; out.hit = p; out.hp = g.hp;
  const hitEv = appendEvent(state, {
    type: 'GATE_HIT', actor: 'player', targets: [], location: 'lord_castle',
    payload: {
      text: (String(method || 'The blow').replace(/\s+/g, ' ').slice(0, 80)) + ' strikes the keep gate — timbers crack and the bar shudders (' + g.hp + '/' + g.max + ' left).',
      hp: g.hp, max: g.max, power: p, method: String(method || 'force').slice(0, 80)
    }, visualCue: { type: 'SHAKE', intensity: 0.3 }
  });
  out.events.push(hitEv);
  if (g.hp <= 0) {
    markGateOpen(state, 'breached');
    out.broken = true; out.hp = 0;
    const brEv = appendEvent(state, {
      type: 'GATE_BREACHED', actor: 'player', targets: [], location: 'lord_castle',
      payload: { text: 'The keep gate gives way with a crash of splintering oak and torn iron; the bar drops, the gate hangs broken, and the Black Keep stands open to the hall.', method: String(method || 'force').slice(0, 80), hp: 0, max: g.max },
      visualCue: { type: 'SHAKE', intensity: 0.8 }
    });
    out.events.push(brEv);
    out.log = 'the keep gate is broken open';
  } else {
    out.log = 'the keep gate takes ' + p + ' damage (' + g.hp + '/' + g.max + ' left)';
  }
  if (crime) addBreachCrime(state, 'sedition', 'breaking the keep gate (' + String(method || 'force').slice(0, 40) + ')');
  return out;
}
// Get over the wall into the hall while the gate stays shut. Requires the player at the gate step.
function climbKeep(state, { method = 'climb', by = 'player', turn = null, crime = true } = {}) {
  const out = { ok: false, log: '', events: [] };
  if (!canActAtGate(state, by)) { out.log = 'there is no shut keep wall here to climb'; return out; }
  state.player.insideKeep = true; state.player.hidden = false;
  const ev = appendEvent(state, {
    type: 'KEEP_CLIMBED', actor: 'player', targets: [], location: 'lord_castle',
    payload: { text: String(method || 'You').replace(/\s+/g, ' ').slice(0, 120) + ' — you haul yourself over the keep wall and drop into the hall shadows inside the shut gate.', method: String(method || 'climb').slice(0, 80) },
    visualCue: { type: 'RUN', actor: 'player' }
  });
  out.events.push(ev); out.ok = true; out.log = 'you are over the keep wall, inside the hall';
  if (crime) addBreachCrime(state, 'trespass', 'climbing over the keep wall into the hall');
  return out;
}
// Entry point for the IMPROVISE breach primitive.
function applyImprovisedBreach(state, { effect, by = 'player', location = null, turn = null } = {}) {
  if (!effect) return { ok: false, log: '' };
  const loc = location || (state.player && state.player.location);
  if (loc !== 'lord_castle') return { ok: false, log: '' };
  if (effect.mode === 'climb') return climbKeep(state, { method: 'An improvised climbing route', by, turn });
  return damageGate(state, { power: effect.power || 1, method: 'An improvised breach', by, turn });
}

module.exports = { ensure, gateBroken, gateHp, gateUseFor, canActAtGate, damageGate, climbKeep, applyImprovisedBreach, GATE_MAX, GATE_USE };
