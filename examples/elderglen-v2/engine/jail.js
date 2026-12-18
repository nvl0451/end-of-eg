// Cells under the keep: a successful detention jails the player instead of ending the story.
// The player can serve the sentence (release on untilTurn) or try to escape each turn (stealth / combat / charm roll).
'use strict';
const R = require('./rules.js');
const { resolveCheck } = require('./rng.js');
const { appendEvent } = require('./world.js');

function isJailed(state) { return !!(state.player && state.player.jailed); }

function jailPlayer(state, { by = 'the watch', byId = null, reason = 'your crimes', turn = null, nights = 3, text = null } = {}) {
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  const n = Math.max(1, Math.min(8, Number(nights) || 3));
  state.player.jailed = { sinceTurn: t, untilTurn: t + n, by: byId || by, byName: by, reason: String(reason || '').slice(0, 120), nights: n };
  state.player.arrested = true;
  state.flags.playerArrested = true;
  state.player.location = 'lord_castle';
  // the cell clears the open warrants for the offences already judged
  for (const w of ((state.legal && state.legal.warrants) || [])) if (w.status === 'open') { w.status = 'served'; w.servedTurn = t; }
  const msg = text || ('You are taken by ' + by + ' for ' + state.player.jailed.reason + ' and locked in the cells under the keep. The cell door opens on turn ' + (t + n) + ' unless you get out sooner.');
  appendEvent(state, { type: 'JAILED', actor: byId || 'system', targets: ['player'], location: state.player.location, payload: { text: msg, untilTurn: t + n, reason: state.player.jailed.reason, by: byId, byName: by }, visualCue: { type: 'ARREST', target: 'player' } });
  try { state.journal.push(msg); } catch { /* ignore */ }
  return { ok: true, jailed: true, untilTurn: t + n };
}

function attemptEscape(state, { approach = 'stealth', rollPacket = null, turn = null } = {}) {
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  if (!isJailed(state)) return { ok: false, escaped: false, why: 'not_jailed' };
  const skill = ['stealth', 'combat', 'charm'].includes(approach) ? approach : 'stealth';
  const check = resolveCheck(state, rollPacket, 'player', skill, 'standard');
  const j = state.player.jailed;
  if (check && check.success) {
    const by = j.byName || j.by || 'the watch';
    state.player.jailed = null; state.player.arrested = false; state.flags.playerArrested = false;
    state.player.location = 'village_square';
    const msg = 'You get out of the cells under the keep (' + skill + ') and slip into the square before ' + by + ' notices.';
    const ev = appendEvent(state, { type: 'JAIL_ESCAPE', actor: 'player', targets: [], location: 'village_square', payload: { text: msg, approach: skill, by, from: 'lord_castle', roll: check.roll, chance: check.chance }, visualCue: { type: 'RUN', actor: 'player' } });
    try { state.journal.push(msg); } catch { /* ignore */ }
    if (!Array.isArray(state.legal.warrants)) state.legal.warrants = [];
    state.legal.warrants.push({ id: 'warrant_' + (state.legal.warrants.length + 1), crimeId: null, type: 'jail_escape', turn: t, status: 'open', reason: 'escaping the cells under the keep' });
    appendEvent(state, { type: 'WARRANT', actor: 'system', location: 'village_square', payload: { text: 'A warrant is sworn against you for escaping the cells under the keep.', reason: 'jail_escape', turn: t } });
    try { R.tellTheWatch(state, 'Watch report: the stranger escaped the cells under the keep (' + skill + ') and is in the square.', { source: 'watch', aboutPlayer: true, location: 'village_square' }); } catch { /* ignore */ }
    return { ok: true, escaped: true, approach: skill, eventId: ev.id, text: msg, check: { roll: check.roll, chance: check.chance, skill } };
  }
  j.untilTurn = (j.untilTurn || t) + 1;
  const msg = 'The escape attempt fails (' + skill + '). The guards drag you back to the cell and add a night to your stay; release now on turn ' + j.untilTurn + '.';
  const ev = appendEvent(state, { type: 'JAIL_ESCAPE_FAILED', actor: 'player', targets: [], location: state.player.location, payload: { text: msg, approach: skill, untilTurn: j.untilTurn, roll: check ? check.roll : null, chance: check ? check.chance : null }, visualCue: null });
  return { ok: true, escaped: false, approach: skill, untilTurn: j.untilTurn, eventId: ev.id, text: msg, check: check ? { roll: check.roll, chance: check.chance, skill } : null };
}

function tickJail(state, turn) {
  const out = { events: [], released: false };
  if (!isJailed(state)) return out;
  const j = state.player.jailed;
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  if (t >= j.untilTurn) {
    const msg = 'The cell door opens after ' + j.nights + ' nights. The watch lets you out into the square; the sentence is served.';
    state.player.jailed = null; state.player.arrested = false; state.flags.playerArrested = false;
    state.player.location = 'village_square';
    out.released = true;
    out.events.push({ type: 'RELEASED', actor: 'system', targets: ['player'], location: 'village_square', payload: { text: msg, untilTurn: j.untilTurn, reason: j.reason }, visualCue: null });
    try { state.journal.push(msg); } catch { /* ignore */ }
    // serving the sentence cools the heat a little
    state.player.heat = Math.max(0, (state.player.heat || 0) - 1);
  }
  return out;
}

module.exports = { isJailed, jailPlayer, attemptEscape, tickJail };
