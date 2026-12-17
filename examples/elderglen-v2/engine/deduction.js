// Deduction layer: the player interprets evidence into a theory.
// No shopping list is exposed: the notebook only keeps what the player actually heard/saw, and insights are
// formed by the player with DEDUCE (suspect + claim). Accusation needs a complete theory (presence + method + motive).
'use strict';

const STOP = new Set(['the', 'and', 'that', 'this', 'with', 'from', 'into', 'about', 'have', 'were', 'what', 'when', 'where', 'which', 'your', 'yours', 'they', 'them', 'their', 'there', 'here', 'would', 'could', 'should', 'been', 'being', 'after', 'before', 'over', 'under', 'near', 'some', 'someone', 'something', 'stranger', 'detective', 'village', 'really', 'does', 'did', 'doesn', 'didn', 'wasn', 'weren', 'isn', 'aren', 'because', 'while', 'then', 'than', 'also', 'just', 'like', 'more', 'most', 'very', 'much', 'many', 'only', 'said', 'says', 'tell', 'told', 'ask', 'asked']);
const SLOT_LABEL = { presence: 'Presence / Opportunity', method: 'Method / Means', motive: 'Motive / Concealment' };
const SLOTS = ['presence', 'method', 'motive'];

function ensure(state) {
  if (!state.deduction) state.deduction = { notes: [], insights: [], attempts: 0, wrong: 0, credibility: 2 };
  const d = state.deduction;
  if (!Array.isArray(d.notes)) d.notes = [];
  if (!Array.isArray(d.insights)) d.insights = [];
  if (!Number.isFinite(Number(d.credibility))) d.credibility = 2;
  if (!d.seeded) {
    d.seeded = true;
    const cs = state.case || {};
    const site = cs.murder && cs.murder.placeLabel || 'the scene of the murder';
    addNote(state, 'The body was found at ' + site + '.', { source: 'case', keywords: ['body', 'murder', 'dead', 'killed'] });
    addNote(state, 'The village is whispering: someone saw something, and is afraid to speak.', { source: 'rumour', keywords: ['witness', 'saw', 'speak', 'whisper'] });
  }
  return d;
}
function significant(text) {
  const out = [];
  for (const w of String(text || '').toLowerCase().replace(/[^a-z0-9' -]+/g, ' ').split(/\s+/)) {
    const k = w.replace(/^[-']+|[-']+$/g, ''); if (k.length < 4) continue;
    if (STOP.has(k)) continue;
    if (!out.includes(k)) out.push(k);
  }
  return out.slice(0, 24);
}
function addNote(state, text, opts = {}) {
  const d = ensure(state); const txt = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 240);
  if (!txt) return null;
  if (d.notes.some(n => n.text === txt)) return null;
  const note = { id: 'note_' + (d.notes.length + 1), text: txt, keywords: Array.from(new Set([...(opts.keywords || []).map(x => String(x).toLowerCase()), ...significant(txt)])).slice(0, 28), source: opts.source || 'talk', turn: (state.meta && state.meta.turn) || 0 };
  d.notes.push(note); if (d.notes.length > 28) d.notes.shift();
  return note;
}
function hasContext(state, text) {
  const d = ensure(state); const words = significant(text); if (!words.length) return false;
  const hay = new Set();
  for (const n of d.notes.slice(-18)) for (const k of (n.keywords || significant(n.text))) if (k.length >= 4) hay.add(k);
  for (const c of (state.clues || []).filter(c => c.found)) for (const k of significant(c.fragment + ' ' + (c.detail || ''))) hay.add(k);
  const cs = state.case || {}; if (cs.murder && cs.murder.placeLabel) for (const k of significant(cs.murder.placeLabel)) hay.add(k);
  let hits = 0; for (const w of words) if (hay.has(w)) hits++;
  return hits >= 1;
}
function slotFromText(text) {
  const t = String(text || '').toLowerCase();
  if (/\b(how|method|means|weapon|killed|kill|struck|blade|poison|weight|step|axe|strap|track|tread|boots?|thread|seal|ledger)\b/.test(t)) return 'method';
  if (/\b(why|motive|reason|wanted|feared|hated|owed|debt|money|silence|silenced|hide|hid|cover|lied|lie|lies|planted|frame|framed|afraid)\b/.test(t)) return 'motive';
  if (/\b(where|there|present|opportunity|place|place|saw|seen|access|keys?|hatch|cellar|well|stalls?|hearth|hall|clearing|garden)\b/.test(t)) return 'presence';
  return null;
}
function verifiedGenuine(state) {
  return (state.clues || []).filter(c => c.found && c.verified && !c.plantedExposed && !c.falseLead && c.state !== 'destroyed' && !c.lost && !c.planted);
}
function witnessStanding(state) {
  const d = ensure(state); const run = state.story || {}; const cs = state.case || {};
  const ids = [cs.witness && cs.witness.who, cs.witness2 && cs.witness2.who].filter(id => id && state.characters && state.characters[id]);
  return ids.some(id => run.witnessBroken && run.witnessBroken[id] && state.characters[id].status === 'alive');
}
function exposedLeads(state) { return (state.clues || []).filter(c => c.found && (c.plantedExposed || c.falseLead)); }
function hasInsight(state, suspectId, slot) { return ensure(state).insights.some(i => i.suspectId === suspectId && i.slot === slot); }
function insightsFor(state, suspectId) { return ensure(state).insights.filter(i => i.suspectId === suspectId); }
function theoryComplete(state, suspectId) { return SLOTS.every(slot => hasInsight(state, suspectId, slot)); }

function insightText(state, suspect, slot, used, witness) {
  const nm = suspect.name || suspect.id;
  const frag = c => '“' + String(c.fragment || c.id).replace(/^A |^An |^The /, '').slice(0, 90) + '”';
  if (slot === 'presence') {
    const a = used[0] ? frag(used[0]) : 'the traces';
    const b = used[1] ? frag(used[1]) : null;
    return 'You fit it together: ' + nm + ' had the run of the place. ' + a + (b ? ' and ' + b : '') + (witness ? ' — and ' + witness + ' puts them there' : '') + '. No one else had both the place and the moment.';
  }
  if (slot === 'method') {
    const w = used[0]; const extra = used[1] ? ' It matches ' + frag(used[1]) + '.' : '';
    return 'This is how it was done: ' + (w ? frag(w) : 'the method') + ' — a hand that knew ' + nm + '’s work, not a stranger passing through.' + extra;
  }
  const bits = [];
  if (witness) bits.push(witness + '’s account');
  if (used.some(c => c.plantedExposed)) bits.push('the planted decoy');
  if (used.some(c => c.falseLead)) bits.push('the salted false lead');
  const proof = bits.length ? bits.join(' and ') : 'the little lies around them';
  return 'Now you see why: ' + nm + ' needed the dead silenced and the blame pushed elsewhere. ' + proof.charAt(0).toUpperCase() + proof.slice(1) + ' give the motive a shape — this was concealment, not chance.';
}

function deduce(state, { suspectId, slot, claim, evidenceIds, turn }) {
  const d = ensure(state); d.attempts++;
  const suspect = suspectId && state.characters && state.characters[suspectId];
  if (!suspect || suspectId === 'player') return { ok: false, why: 'name someone you can actually accuse' };
  let useSlot = String(slot || '').toLowerCase();
  if (!SLOTS.includes(useSlot)) useSlot = slotFromText(claim) || 'presence';
  if (hasInsight(state, suspectId, useSlot)) return { ok: false, already: true, why: 'you already established that about ' + suspect.name };
  const killerId = state.truth && state.truth.killer_id;
  const verified = verifiedGenuine(state);
  const def = verified.filter(c => !!c.definitive && Array.isArray(c.implicates) ? c.implicates.includes(suspectId) : false);
  const imp = verified.filter(c => (Array.isArray(c.implicates) && c.implicates.includes(suspectId)) || c.definitive);
  const witness = witnessStanding(state);
  const exposed = exposedLeads(state);
  const events = [];
  const turnNo = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  const cs = state.case || {};
  const witnessName = (() => { const w = [cs.witness, cs.witness2].find(w => w && state.characters[w.who] && state.story && state.story.witnessBroken && state.story.witnessBroken[w.who]); return w ? state.characters[w.who].name : null; })();
  // wrong suspect: a public leap that costs credibility and tips off the real culprit
  if (suspectId !== killerId) {
    d.wrong = (d.wrong || 0) + 1; d.credibility = Math.max(0, (d.credibility || 0) - 1);
    state.player.heat = Math.min(5, (state.player.heat || 0) + 1);
    const text = 'You lay it out against ' + suspect.name + ' — and the pieces refuse to close. ' + suspect.name + '’s answer comes too easily, and the room remembers that you pointed a finger on a hunch.';
    events.push(mk('FALSE_DEDUCTION', 'player', [suspectId], state.player.location, { suspect: suspectId, slot: useSlot, claim: String(claim || '').slice(0, 140), text }));
    if (Array.isArray(state.journal)) state.journal.push('A theory against ' + suspect.name + ' falls apart in public.');
    return { ok: true, success: false, falseDeduction: true, events, result: { suspect: suspectId, slot: useSlot, success: false, ok: false, falseDeduction: true, credibility: d.credibility } };
  }
  // evidence sufficiency per slot
  const vBase = verified.filter(c => !c.epic);
  let ok = false, why = '';
  let used = [];
  if (useSlot === 'presence') {
    const defCount = vBase.filter(c => Array.isArray(c.implicates) && c.implicates.includes(suspectId)).length;
    ok = defCount >= 2 || (defCount >= 1 && witness);
    if (!ok) why = 'you lack verified traces tying ' + suspect.name + ' to the scene (or one solid trace and a standing witness)';
    used = vBase.filter(c => Array.isArray(c.implicates) && c.implicates.includes(suspectId)).slice(0, 2);
  } else if (useSlot === 'method') {
    const weapon = vBase.find(c => c.category === 'weapon' || /weapon|blade|knife|weight|step|strap|track|clubs?|poison|vial|bottle/i.test(c.fragment || ''));
    const tie = vBase.filter(c => Array.isArray(c.implicates) && c.implicates.includes(suspectId));
    ok = !!weapon && tie.length >= 1 && (vBase.length >= 2 || witness);
    if (!ok) why = 'you cannot show how it was done — you need verified evidence of the means, tied to ' + suspect.name;
    used = weapon ? [weapon].concat(vBase.filter(c => c.id !== weapon.id).slice(0, 1)) : [];
  } else {
    ok = (!!witness || exposed.length > 0) && vBase.length >= 1;
    if (!ok) why = 'you have not shown why ' + suspect.name + ' would do it — a standing witness or an exposed false lead, backed by verified evidence, is missing';
    used = exposed.slice(0, 1).concat(vBase.slice(0, 1));
  }
  if (!ok) return { ok: false, why };
  const text = insightText(state, suspect, useSlot, used, witness ? witnessName : null);
  const insight = { id: 'ins_' + (d.insights.length + 1), slot: useSlot, label: SLOT_LABEL[useSlot], suspectId, suspectName: suspect.name, evidence: used.map(c => c.id), witness: witness ? witnessName : null, text, turn: turnNo };
  d.insights.push(insight);
  events.push(mk('INSIGHT', 'player', [suspectId], state.player.location, { slot: useSlot, suspect: suspectId, evidence: insight.evidence, text: text + ' [' + SLOT_LABEL[useSlot] + ' established]' }));
  if (Array.isArray(state.journal)) state.journal.push('Deduction - ' + SLOT_LABEL[useSlot] + ': ' + text.slice(0, 150));
  return { ok: true, success: true, insight, events, result: { suspect: suspectId, slot: useSlot, success: true, evidence: insight.evidence, insight: text, theoryComplete: theoryComplete(state, suspectId) } };
}
function mk(type, actor, targets, location, payload, visualCue) { return { type, actor: actor || 'system', targets: targets || [], location: location || 'tavern', payload: payload || {}, visualCue: visualCue === undefined ? null : visualCue }; }

function publicView(state) {
  const d = ensure(state);
  return {
    notes: d.notes.slice(-10).map(n => ({ text: n.text, source: n.source, turn: n.turn })),
    insights: d.insights.map(i => ({ slot: i.slot, label: i.label, suspectId: i.suspectId, suspectName: i.suspectName, text: i.text, turn: i.turn })),
    credibility: d.credibility, wrong: d.wrong || 0, completeFor: [...new Set(d.insights.filter(i => theoryComplete(state, i.suspectId)).map(i => i.suspectId))]
  };
}
module.exports = { ensure, addNote, hasContext, significant, slotFromText, deduce, hasInsight, insightsFor, theoryComplete, witnessStanding, verifiedGenuine, exposedLeads, publicView, SLOTS, SLOT_LABEL };
