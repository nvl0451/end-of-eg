// Cells under the keep: a successful detention jails the player instead of ending the story.
// The player can serve the sentence (release on untilTurn) or try to escape each turn (stealth / combat / charm roll).
'use strict';
const R = require('./rules.js');
const { resolveCheck } = require('./rng.js');
const { appendEvent } = require('./world.js');

function isJailed(state) { return !!(state.player && state.player.jailed); }
// A serious (capital) charge means the rope: assault, slander against the Lord, jail-break, murder/sedition.
function isCapitalCharge(state) {
  const openW = ((state.legal && state.legal.warrants) || []).some(w => w.status === 'open' && (w.againstLord || w.severity === 'capital'));
  const t = (state.meta && state.meta.turn) || 0;
  const freshCapital = ((state.legal && state.legal.crimes) || []).some(c => c.actor === 'player' && (c.againstLord || c.severity === 'capital') && c.turn === t);
  return openW || freshCapital;
}

function jailPlayer(state, { by = 'the watch', byId = null, reason = 'your crimes', turn = null, nights = 3, text = null, capital = undefined } = {}) {
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  const n = Math.max(1, Math.min(8, Number(nights) || 3));
  const death = capital === undefined ? isCapitalCharge(state) : !!capital;
  const openBefore = ((state.legal && state.legal.warrants) || []).find(w => w.status === 'open');
  let why = String(reason || '').trim();
  if (!why || /^(detained|detain|your crimes)$/i.test(why)) why = (openBefore && openBefore.reason) || 'your crimes';
  why = why.slice(0, 120);
  state.player.jailed = { sinceTurn: t, untilTurn: t + n, by: byId || by, byName: by, reason: why, nights: n, sentence: death ? 'death' : 'release', executionTurn: death ? t + n : null };
  state.player.arrested = true;
  state.flags.playerArrested = true;
  state.player.location = 'lord_castle';
  state.player.insideKeep = false;
  // the cell clears the open warrants for the offences already judged
  for (const w of ((state.legal && state.legal.warrants) || [])) if (w.status === 'open') { w.status = 'served'; w.servedTurn = t; }
  const msg = text || (death
    ? ('You are taken by ' + by + ' for ' + why + ' and locked in the cells under the keep. The Lord\'s court has sentenced you to hang: on turn ' + (t + n) + ' you will be taken to the square and executed, unless you get out before then.')
    : ('You are taken by ' + by + ' for ' + why + ' and locked in the cells under the keep. The cell door opens on turn ' + (t + n) + '; the sentence is ' + n + ' nights.'));
  appendEvent(state, { type: 'JAILED', actor: byId || 'system', targets: ['player'], location: state.player.location, payload: { text: msg, untilTurn: t + n, reason: state.player.jailed.reason, by: byId, byName: by, sentence: state.player.jailed.sentence, executionTurn: state.player.jailed.executionTurn }, visualCue: { type: 'ARREST', target: 'player' } });
  try { state.journal.push(msg); } catch { /* ignore */ }
  // a deathmatch cannot continue once the watch has dragged the player down to the cells
  try {
    if (state.duel && state.duel.active) {
      state.duel.active = false; state.duel.result = 'interrupted'; state.duel.resolvedTurn = t;
      appendEvent(state, { type: 'DUEL_END', actor: 'system', targets: [], location: state.player.location, payload: { result: 'interrupted', text: 'The deathmatch breaks off as the watch takes the stranger down to the cells.' }, visualCue: null });
    }
  } catch { /* ignore */ }
  return { ok: true, jailed: true, untilTurn: t + n, sentence: state.player.jailed.sentence }; 
}

function attemptEscape(state, { approach = 'stealth', rollPacket = null, turn = null } = {}) {
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  if (!isJailed(state)) return { ok: false, escaped: false, why: 'not_jailed' };
  const skill = ['stealth', 'combat', 'charm'].includes(approach) ? approach : 'stealth';
  const check = resolveCheck(state, rollPacket, 'player', skill, 'easy');
  const j = state.player.jailed;
  if (check && check.success) {
    const by = j.byName || j.by || 'the watch';
    state.player.jailed = null; state.player.arrested = false; state.flags.playerArrested = false;
    state.player.location = 'village_square';
    state.player.insideKeep = false;
    // you slip out into the shadows: no one standing in the square can grab you the same instant you come up
    state.player.hidden = true;
    const msg = 'You get out of the cells under the keep (' + skill + ') and slip into the shadows of the square before ' + by + ' notices.';
    const ev = appendEvent(state, { type: 'JAIL_ESCAPE', actor: 'player', targets: [], location: 'village_square', payload: { text: msg, approach: skill, by, from: 'lord_castle', hidden: true, roll: check.roll, chance: check.chance }, visualCue: { type: 'RUN', actor: 'player' } });
    try { state.journal.push(msg); } catch { /* ignore */ }
    try { R.addCrime(state, 'player', 'jail_escape', 'lord_castle', [], { warrant: true, severity: 'capital', reason: 'escaping the cells under the keep' }); } catch { /* ignore */ }
    try { R.tellTheWatch(state, 'Watch report: the stranger escaped the cells under the keep (' + skill + ') and is in the square.', { source: 'watch', aboutPlayer: true, location: 'village_square' }); } catch { /* ignore */ }
    return { ok: true, escaped: true, approach: skill, eventId: ev.id, text: msg, check: { roll: check.roll, chance: check.chance, skill } };
  }
  // a failed attempt costs the turn, not extra nights: the sentence and deadline stay as they were
  const msg = j.sentence === 'death'
    ? ('The escape attempt fails (' + skill + '). The guards haul you back to the cell; the hangman still comes on turn ' + j.untilTurn + ' — try another way before then.')
    : ('The escape attempt fails (' + skill + '). The guards haul you back to the cell; the door still opens on turn ' + j.untilTurn + '.');
  const ev = appendEvent(state, { type: 'JAIL_ESCAPE_FAILED', actor: 'player', targets: [], location: state.player.location, payload: { text: msg, approach: skill, sentence: j.sentence || 'release', untilTurn: j.untilTurn, executionTurn: j.sentence === 'death' ? j.untilTurn : null, roll: check ? check.roll : null, chance: check ? check.chance : null, retryable: true }, visualCue: null });
  return { ok: true, escaped: false, approach: skill, untilTurn: j.untilTurn, eventId: ev.id, text: msg, check: check ? { roll: check.roll, chance: check.chance, skill } : null };
}

function tickJail(state, turn) {
  const out = { events: [], released: false, executed: false };
  if (!isJailed(state)) return out;
  const j = state.player.jailed;
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  if (t >= j.untilTurn && j.sentence === 'death') {
    // the sentence is carried out at dawn: the story ends with the player's execution
    const msg = 'At dawn the guards drag you from the cells to the square and hang you for ' + j.reason + '. The rope does what the Lord\'s court ordered; the village watches in silence.';
    state.player.jailed = null; state.player.arrested = true; state.flags.playerArrested = true; state.player.location = 'village_square';
    state.pendingEnding = { reason: 'executed', text: msg, npc: j.byId || null };
    state.endingReason = state.pendingEnding;
    out.executed = true;
    out.events.push({ type: 'EXECUTED', actor: 'system', targets: ['player'], location: 'village_square', payload: { text: msg, reason: j.reason, sentence: 'death', executionTurn: j.untilTurn, by: j.byId || null }, visualCue: { type: 'ENDING', verdict: 'slain', title: 'Hanged in the Square' } });
    try { state.journal.push(msg); } catch { /* ignore */ }
    return out;
  }
  if (t >= j.untilTurn) {
    const msg = 'The cell door opens after ' + j.nights + ' nights. The watch lets you out into the square; the sentence is served.';
    state.player.jailed = null; state.player.arrested = false; state.flags.playerArrested = false;
    state.player.location = 'village_square';
    state.player.insideKeep = false;
    out.released = true;
    out.events.push({ type: 'RELEASED', actor: 'system', targets: ['player'], location: 'village_square', payload: { text: msg, untilTurn: j.untilTurn, reason: j.reason }, visualCue: null });
    try { state.journal.push(msg); } catch { /* ignore */ }
    // serving the sentence cools the heat a little
    state.player.heat = Math.max(0, (state.player.heat || 0) - 1);
  }
  return out;
}

module.exports = { isJailed, isCapitalCharge, jailPlayer, attemptEscape, tickJail };
