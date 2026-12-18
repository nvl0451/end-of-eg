// Deterministic RNG and pre-rolled dice packets. No LLM ever produces randomness or decides outcomes.
'use strict';
const DATA = require('../../elderglen/lib/data.js');

function hash32(...parts) {
  let h = 2166136261 >>> 0;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  }
  h ^= 0xff; h = Math.imul(h, 16777619);
  return h >>> 0;
}
function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rngFor = (...parts) => mulberry(hash32(...parts));
const d100 = r => 1 + Math.floor(r() * 100);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const SKILLS = ['observation', 'charm', 'stealth', 'combat'];
const DIFFS = ['easy', 'standard', 'hard', 'extreme'];

// All rolls for a turn are generated BEFORE any LLM call: one d100 for every actor x every parameter
// (plus global fortune dice). Cheap, deterministic, replayable from (seed, turn).
function buildRollPacket(seed, turn, actorIds) {
  const r = rngFor(seed, 'rollpacket', turn);
  const actors = {};
  for (const id of actorIds) {
    actors[id] = {};
    for (const sk of SKILLS) actors[id][sk] = d100(r);
  }
  return {
    turn, seed, stream: 'turn:' + turn, actors,
    global: { initiative: d100(r), chaos: d100(r), reaction: d100(r), encounter: d100(r) }
  };
}

const DIFFICULTY_BASE = { easy: 0.85, standard: 0.65, hard: 0.45, extreme: 0.25 };

// Visual/atmosphere modifiers that feed deterministic checks.
function visualMods(state, actorId) {
  const v = (state.visual && state.visual.atmosphere) || {};
  const weather = (state.visual && state.visual.weather) || {};
  const light = (state.visual && state.visual.lighting && Number.isFinite(state.visual.lighting.ambient)) ? state.visual.lighting.ambient : 1;
  let stealth = 0, observation = 0;
  if (light < 0.35) { stealth += 0.12; observation -= 0.10; }
  else if (light < 0.6) { stealth += 0.05; observation -= 0.04; }
  if ((v.smoke || 0) >= 0.5) { observation -= 0.12; stealth += 0.08; }
  if ((v.fog || 0) >= 0.5) { observation -= 0.10; stealth += 0.06; }
  if (weather.type === 'rain' || weather.type === 'storm') { stealth += 0.06; observation -= 0.03; }
  if (weather.type === 'snow') { observation -= 0.05; }
  // A hunter who has lost sight relies on stale beliefs; handled by searchState, not a dice hack.
  return { stealth, observation, combat: 0, charm: 0 };
}

function chanceFor(state, actorId, skill, difficulty) {
  const actor = actorId === 'player' ? state.player : state.characters[actorId];
  if (!actor) return 0;
  const lvl = (actor.skills && actor.skills[skill]) || 0;
  const cfgDiff = (state.config && state.config.difficulty) || 'standard';
  const diffMod = cfgDiff === 'forgiving' ? 0.08 : cfgDiff === 'hardboiled' ? -0.07 : 0;
  const mod = visualMods(state, actorId)[skill] || 0;
  // a crime spree's notoriety does not make the player worse at everything: strategy beats stat penalties
  return clamp((DIFFICULTY_BASE[difficulty] ?? 0.65) + lvl * 0.07 + diffMod + mod, actorId === 'player' ? 0.35 : 0.05, 0.97);
}

// Resolve a check using ONLY the pre-rolled value from this turn's RollPacket.
function resolveCheck(state, rollPacket, actorId, skill, difficulty = 'standard', extra = 0) {
  if (!rollPacket || !rollPacket.actors[actorId] || !SKILLS.includes(skill)) return null;
  const roll = rollPacket.actors[actorId][skill];
  const chance = clamp(chanceFor(state, actorId, skill, difficulty) + (extra || 0), 0.05, 0.97);
  return { actor: actorId, skill, difficulty, roll, chance: Math.round(chance * 1000) / 1000, success: roll <= Math.round(chance * 100) };
}

function rollTableFor(state, actorId, rollPacket) {
  const out = {};
  for (const sk of SKILLS) {
    out[sk] = { rolled: rollPacket.actors[actorId] ? rollPacket.actors[actorId][sk] : null, vs: {} };
    for (const d of DIFFS) out[sk].vs[d] = rollPacket.actors[actorId] ? (rollPacket.actors[actorId][sk] <= Math.round(chanceFor(state, actorId, sk, d) * 100)) : null;
  }
  return out;
}

module.exports = { hash32, mulberry, rngFor, d100, clamp, buildRollPacket, chanceFor, resolveCheck, visualMods, rollTableFor, SKILLS, DIFFS, DIFFICULTY_BASE };
