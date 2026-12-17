// M6 backlog #23: cross-turn gossip propagation from live-mind speech.
// When a live mind says something that contradicts the case (denial/alibi/frame-up words, or any lie/rumour tool),
// the kernel seeds a shadow rumour and shifts the suspicion of everyone who heard it, weighted by how much they
// trust the speaker. Deterministic; runs inside POST /api/live/commit after the live commands are applied.
'use strict';
const R = require('./rules.js');

const CONTRADICTION = /\b(wasn't|was not|didn't|did not|never|innocent|not me|lied|liar|forged|planted|framed|false|swear|on my (?:life|name)|nothing to do with)\b/i;
const CASE_TERMS = /\b(murder|murderer|killed|killer|dead|death|poison|poisoned|clue|evidence|witness|body|guilt|guilty|cellar|hearth|serpent|wyrm|lake|spirit|bell|church)\b/i;

function isContradictorySpeech(tool, text) {
  if (tool === 'LIE' || tool === 'SHARE_RUMOR') return true;
  return CONTRADICTION.test(text) || CASE_TERMS.test(text);
}

function noteLiveSpeech(state, actorId, commands, opts = {}) {
  const actor = state.characters && state.characters[actorId];
  if (!actor) return { rumor: null, events: [], listeners: [] };
  const speakerName = actor.name || actorId;
  const texts = (Array.isArray(commands) ? commands : []).map(c => ({
    tool: String(c && (c.tool || c.op) || '').toUpperCase(),
    text: String(c && c.args && c.args.text || '').trim()
  })).filter(x => ['SAY', 'LIE', 'SHARE_RUMOR'].includes(x.tool) && x.text);
  if (!texts.length) return { rumor: null, events: [], listeners: [] };
  const loc = actor.location || 'tavern';
  const listeners = (state.roster || []).map(id => state.characters[id]).filter(c => c && c.status === 'alive' && c.id !== actorId && !c.hidden && c.location === loc);
  let rumor = null;
  const made = [], listenersOut = [];
  for (const { tool, text } of texts) {
    if (!isContradictorySpeech(tool, text)) continue;
    const beforeEv = (state.eventLog || []).length;
    rumor = R.addRumor(state, actorId, text, { truthValue: tool === 'LIE' ? 0.1 : 0.25, location: loc, targets: listeners.map(l => l.id) });
    for (const l of listeners) {
      const rel = R.relationFor(state, l.id, actorId);
      const trust = rel ? (Number(rel.trust) || 0) : 0;
      // witness trust weight: trusting listeners believe the spin more; hostile listeners discount it
      const weight = Math.round(Math.max(0.15, Math.min(1, 0.5 + 0.5 * trust)) * 100) / 100;
      const before = l.affect.suspicion;
      l.affect.suspicion = Math.round(Math.max(0, Math.min(1, before + 0.06 * weight)) * 100) / 100;
      const delta = Math.round((l.affect.suspicion - before) * 100) / 100;
      l.beliefs = l.beliefs || { rumorsHeard: [], cluesKnown: [], crimesWitnessed: [] };
      l.beliefs.shadowRumor = { source: actorId, speaker: speakerName, text: text.slice(0, 140), weight, turn: state.meta.turn || 0, seen: false };
      const ev = { type: 'SHADOW_RUMOR', actor: actorId, targets: [l.id], location: loc, payload: { source: actorId, speaker: speakerName, listener: l.id, weight, suspicionDelta: delta, text: text.slice(0, 120) }, visualCue: null };
      const appended = require('./world.js').appendEvent(state, ev);
      listenersOut.push({ id: l.id, name: l.name, weight, suspicionDelta: delta });
      made.push(appended);
    }
    // include the appended RUMOR event from addRumor and every shadow event
    for (const e of (state.eventLog || []).slice(beforeEv)) if (!made.includes(e)) made.push(e);
  }
  if (!rumor) return { rumor: null, events: [], listeners: [] };
  return {
    rumor: { id: rumor.id, text: rumor.text, source: rumor.source, truthValue: rumor.truthValue },
    events: made.map(e => ({ id: e.id, type: e.type, actor: e.actor, targets: e.targets, location: e.location, text: '', payload: e.payload, live: true })),
    listeners: listenersOut
  };
}

module.exports = { noteLiveSpeech, isContradictorySpeech, CONTRADICTION, CASE_TERMS };
