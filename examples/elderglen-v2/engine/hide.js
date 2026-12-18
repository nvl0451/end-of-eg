// Looking for a hidden player: guards, watchmen and ordered pursuers search; spies are far better at it.
// Deterministic seeded rolls (rngFor seed 'search-hidden' turn searcherId) so runs are replayable.
'use strict';
const { appendEvent } = require('./world.js');
const { rngFor, d100 } = require('./rng.js');
const R = require('./rules.js');

function isSpyTag(ch) {
  const tag = [ch.id, ch.archetype, ch.station].filter(Boolean).join(' ');
  return /\bspy\b/i.test(tag) || (/serpent'?s eye/i.test(tag) && !/guard/i.test(tag));
}
// Chance that this searcher notices a hidden player at the same location this tick.
function searcherChance(state, ch) {
  const spy = isSpyTag(ch);
  const obs = Number(ch.skills && ch.skills.observation) || 1;
  const stealth = Number(state.player && state.player.skills && state.player.skills.stealth) || 0;
  const duty = ch.orders && ch.orders.duty;
  const searching = ['search', 'arrest', 'patrol', 'hunt'].includes(duty);
  // guards grub about by routine; spies read a room and its shadows for a living
  let p = spy ? 0.55 : 0.20;
  p += 0.12 * ((spy ? 2 : 0) + obs - stealth);
  if (searching) p += 0.15;
  return Math.max(0.05, Math.min(0.95, Math.round(p * 100) / 100));
}
function rollFind(state, turn, sid, chance) {
  const seed = (state.meta && state.meta.seed) || 1;
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  const roll = d100(rngFor(seed, 'search-hidden', t, sid));
  return { roll, chance, found: roll <= Math.round(chance * 100) };
}
// A pair of ordinary watchmen (observation 1, actively searching) versus the player's stealth.
function watchChance(state) {
  const stealth = Number(state.player && state.player.skills && state.player.skills.stealth) || 0;
  return Math.max(0.05, Math.min(0.8, Math.round((0.35 + 0.10 * (1 - stealth)) * 100) / 100));
}
function watchFindsHidden(state, h, turn) {
  return rollFind(state, turn, (h && h.id) || 'watch', watchChance(state)).found;
}
function searchForHidden(state, turn) {
  const out = { events: [] };
  const p = state.player;
  if (!p || !p.hidden || p.jailed) return out;
  const loc = p.location;
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  for (const id of (state.roster || [])) {
    const ch = state.characters[id];
    if (!ch || ch.status !== 'alive' || ch.location !== loc || ch.hidden) continue;
    if (Number(ch.incapacitatedUntil) > t) continue;
    const duty = ch.orders && ch.orders.duty;
    const isSearcher = R.isPatrolGuard(ch) || ['search', 'arrest', 'patrol', 'hunt'].includes(duty);
    if (!isSearcher) continue;
    const chance = searcherChance(state, ch);
    const res = rollFind(state, t, ch.id, chance);
    if (!res.found) continue;
    p.hidden = false;
    const spy = isSpyTag(ch);
    const ev = appendEvent(state, {
      type: 'HIDDEN_FOUND', actor: ch.id, targets: ['player'], location: loc,
      payload: {
        text: spy
          ? (ch.name + ' reads the shadows like a page and plucks you out of your hiding place.')
          : (ch.name + ' spots the scuff of a boot and the breath you kept too loud, and hauls you out of hiding.'),
        searcher: ch.id, searcherName: ch.name, spy, roll: res.roll, chance: res.chance
      }, visualCue: null
    });
    out.events.push(ev);
    break; // one finder is enough; the player is in the open now
  }
  return out;
}

module.exports = { isSpyTag, searcherChance, watchChance, watchFindsHidden, searchForHidden };
