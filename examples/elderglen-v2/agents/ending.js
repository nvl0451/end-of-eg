// Ending Agent v4: the final chapter of the novel — verdict, fates, epilogue written from canonical facts
// (including the prelude, Act II blast, chronicle, arbitration ledger and every surviving stake).
// Reliable: 2 attempts, generous timeout, usage entry; a fallback is explicit and never disguises itself.
'use strict';
const { validateToolCall, catalogFor } = require('../engine/registry.js');
const { patchVisual } = require('../engine/visual.js');
const { appendEvent, str } = require('../engine/world.js');
const SR = require('../engine/showrunner.js');
const Blast = require('../engine/blast.js');

const VERDICTS = ['solved', 'unsolved', 'fallen', 'exiled', 'retaliated', 'slain', 'other'];
const SYSTEM_ENDING = (state) => {
  const menu = catalogFor('ending').map(t => t.name + (t.required.length ? '(' + t.required.join(',') + ')' : '')).join(' ');
  return `You are the ENDING AGENT of ELDERGLEN — the last chapter of a novel. Write in ${state.config.language || 'English'}.
Write the epilogue from the canonical facts only. Do not contradict any status: dead characters cannot act; arrested characters cannot be free; the killer may only be called punished if arrested/dead/exiled; fled characters stay fled. If facts.blast has an outcome, that explosion is canon: what woke, what burned, how the village broke and what the player did in it. If facts.epics.completed is non-empty, weave each epic outcome in; if facts.epics.active is non-empty, leave its threat unresolved as a closing note.
Quality bar: this must read like the end of a book, not a form — in plain, direct prose. State facts and consequences clearly; use names and places. Do NOT use metaphors, similes, rhetorical questions, decorative weather openings, or repeated 'like a...' constructions. Keep every sentence understandable; 3–5 clear paragraphs. SET_VERDICT once (solved|unsolved|fallen|exiled|retaliated|slain|other; it must fit the ending reason and the facts). SET_FATE for each character with a concrete, specific fate (<= 18 words, never a generic 'returns to quiet rhythms' line). WRITE_EPILOGUE {title <= 8 words, paragraphs: 3–5 short paragraphs}: pay off the murder and its truth (facts.truth), the ten days before the stranger came (facts.prelude), the blast if any (facts.blast), what became of the village and what the player leaves with or loses. Use names, places and images from the facts; no boilerplate, no moralising summary. Optional STAGE_ENDING_SCENE.
Allowed tools: ${menu}. Return ONLY JSON: {"commands":[{"tool":"...","args":{}}]}`;
};

function endingFacts(state) {
  const cwv = (() => { try { return require('../engine/counterplay.js').publicView(state); } catch { return null; } })();
  const facts = {
    reason: state.endingReason, turn: state.meta.turn, progress: state.progress, flags: state.flags,
    casework: cwv ? { failedAccusations: cwv.failedAccusations, verified: cwv.verifiedCount, lost: cwv.lostCount, witnesses: cwv.witnesses, fled: cwv.fled, powerUsed: cwv.powerUsed } : null,
    player: { identity: state.player.identity, location: state.player.location, hp: state.player.hp, skills: state.player.skills, inventory: state.player.inventory, wantedLevel: state.player.wantedLevel, heat: state.player.heat, suspicion: state.player.suspicion },
    truth: { killer_id: state.truth.killer_id, killerName: state.characters[state.truth.killer_id].name, motive: state.truth.motive, method: state.truth.method, frame: state.truth.frame, victim: state.truth.mask, political: (state.case && state.case.political) || null },
    cluesFound: state.clues.filter(c => c.found).map(c => ({ id: c.id, fragment: c.fragment, verified: !!c.verified, falseLead: !!c.falseLead, plantedExposed: !!c.plantedExposed })),
    characters: state.roster.map(id => { const c = state.characters[id]; return { id, name: c.name, status: c.status, location: c.location, trust: c.affect.trust, mode: c.mode, role: c.role, station: c.station, goal: c.personalGoal ? c.personalGoal.text : '' }; }),
    story: state.story ? { verdict: state.story.verdict, reason: state.story.reason, truthTold: !!state.story.truthTold, confession: !!state.story.confession, gatesOpen: Object.keys(state.story.gatesOpen || {}), witnessesBroken: Object.keys(state.story.witnessBroken || {}), heat: state.story.heat } : null,
    caseTruth: state.case ? { layers: (state.case.layers || []).map(l => l.title), witness: state.case.witness ? state.case.witness.name : null, witnessSaw: state.case.witness ? state.case.witness.saw : null, omen: !!state.case.omenClue, publicCaseNote: state.case.publicCaseNote || null, site: state.case.murder && state.case.murder.placeLabel, magic: !!(state.case.magic && state.case.magic.active) } : null,
    epics: { active: (state.epics && state.epics.active || []).map(e => ({ id: e.id, title: e.title, stageTitle: e.stageTitle, stageText: e.stageText, boss: e.boss ? { name: e.boss.name, resolve: e.boss.resolve } : null })), completed: (state.epics && state.epics.completed || []).slice(-4).map(e => ({ id: e.id, title: e.title, outcome: e.outcome || null, outcomeText: e.outcomeText || '' })) },
    keyEvents: state.eventLog.filter(e => ['CRIME', 'ARREST', 'MURDER_SOLVED', 'TRUTH', 'ATTACK', 'DUEL_WON', 'DUEL_LOST', 'INSTA_KILL', 'TAVERN_OWNED', 'VILLAGE_STEP', 'CLUE_FOUND', 'CONFESSION', 'WITNESS_SPEAKS', 'OMEN_READ', 'CLUE_DESTROYED', 'INSIGHT', 'TRIAL_DEFENSE', 'TRIAL_FAILED', 'LORD_FALLS', 'LORD_CRUSHES', 'BLAST_IGNITES', 'BLAST_STAGE', 'BLAST_BOSS', 'BLAST_OUTCOME'].includes(e.type)).slice(-40).map(e => ({ turn: e.turn, type: e.type, actor: e.actor, targets: e.targets, location: e.location, text: e.payload && (e.payload.text || e.payload.fragment) ? str(e.payload.text || e.payload.fragment, 110) : undefined }))
  };
  try {
    const sr = SR.ensure(state);
    facts.prelude = { days: 10, summary: (sr.prelude && sr.prelude.summary) || '', events: ((sr.prelude && sr.prelude.events) || []).slice(0, 8).map(e => e.text) };
    facts.director = { name: (sr.directorBible && sr.directorBible.name) || (state.config && state.config.godEntity) || 'The Director' };
    facts.arbitration = SR.arbitrationCounts(state);
  } catch { /* ignore */ }
  try { facts.blast = Blast.endingFacts(state); } catch { facts.blast = null; }
  try { facts.chronicle = { chapters: ((state.chronicle && state.chronicle.chapters) || []).map(c => ({ number: c.number, title: c.title, summary: str(c.summary, 220) })), storySoFar: (state.chronicle && state.chronicle.storySoFar) || '' }; } catch { facts.chronicle = null; }
  return facts;
}

function defaultVerdict(state) {
  const reason = (state.endingReason && state.endingReason.reason) || 'other';
  if (reason === 'killer_fled') return 'unsolved';
  if (reason === 'crushed_by_lord') return 'retaliated';
  if (reason === 'insta_kill') return 'retaliated';
  if (reason === 'arrested' || reason === 'jailed') return 'retaliated';
  if (reason === 'executed') return 'slain';
  if (reason === 'deathmatch') return 'slain';
  if (reason && reason.startsWith('blast_')) {
    const outcome = reason.slice(6);
    if (outcome === 'died') return 'fallen';
    if (outcome === 'exiled') return 'exiled';
    return (state.story && state.story.verdict === 'solved') || state.progress.murderSolved ? 'solved' : 'unsolved';
  }
  if (state.story && state.story.verdict === 'solved') return 'solved';
  if (state.progress.murderSolved) return 'solved';
  if (/exile/i.test(reason)) return 'exiled';
  if (/death|kill/i.test(reason)) return 'fallen';
  return 'unsolved';
}
function fateConsistent(ch, fate, state, verdict) {
  if (!ch || !fate) return false;
  const f = String(fate).toLowerCase();
  if (ch.status === 'dead' && /\b(alive|free|rules|reigns|lives|walks free|drinks|leads|returns to)\b/.test(f)) return false;
  if (ch.status === 'arrested' && /\b(free|cleared|acquitted|walks free|rules|reigns|inherits)\b/.test(f)) return false;
  if (ch.status === 'fled' && /\b(dead|hanged|executed|hanging|in prison|arrested)\b/.test(f)) return false;
  if (ch.id === state.truth.killer_id && verdict === 'solved' && !['dead', 'arrested', 'exiled', 'fled'].includes(ch.status)) return false;
  return true;
}
function fallbackFate(ch, state, verdict) {
  const reason = (state.endingReason && state.endingReason.reason) || '';
  if (ch.id === state.truth.killer_id) {
    if (ch.status === 'dead') return 'The killer died before the village could pass sentence.';
    if (ch.status === 'arrested') return verdict === 'solved' ? (evidence_word(ch.id, state) + ' The verdict stands; the cells under the keep are cold.') : 'Held in the Lord\'s cells, still swearing the case was never proved.';
    if (ch.status === 'exiled') return 'Driven past the ward-line with nothing but the truth.';
    if (ch.status === 'fled') return 'Slipped out of Elderglen in the dark; the road kept its secret.';
    return 'Never answered for the murder in this life.';
  }
  if (ch.status === 'dead') return 'Died in the night the powder keg went up.';
  if (ch.status === 'arrested') return 'Taken to the keep cells when the blast settled.';
  if (ch.status === 'exiled') return 'Cast out of Elderglen when the counting was done.';
  if (ch.status === 'fled') return 'Left Elderglen before the smoke cleared.';
  if (reason === 'blast_died' && /lord_harmon|guard|bram|mira|igan|elyra|lady_harmon/.test(ch.id)) return 'Survived the blast and tells the story with a different ending each year.';
  if (ch.affect.trust > 0.4) return 'Stands by the stranger when the tale is told.';
  if (ch.affect.trust < -0.2) return 'Spits at the stranger\'s name and keeps the door bolted.';
  return 'Returns to the old work, and watches the roads differently now.';
}
function evidence_word(id, state) {
  const s = state.story || {}; const reason = state.story && state.story.reason;
  return reason === 'confession_and_evidence' ? 'Confessed before the village.' : 'Convicted on the evidence.';
}

function fallbackEnding(state) {
  const reason = state.endingReason || { reason: 'other', text: 'The story ends.' };
  const verdict = defaultVerdict(state);
  const killer = state.characters[state.truth.killer_id];
  const victim = state.truth.mask || {};
  const titles = { solved: 'The Case Is Closed', retaliated: 'The Last Warning', slain: 'Fallen in the Duel', fallen: 'Buried by the Truth', exiled: 'The Road Out', unsolved: 'The Cold Case', other: 'The End of the Tale' };
  let title = titles[verdict] || titles.other;
  if (reason.reason === 'crushed_by_lord') title = 'The Lord\'s Justice';
  else if (reason.reason === 'arrested' || reason.reason === 'jailed') title = 'The Cells Under the Keep';
  else if (reason.reason === 'executed') title = 'Hanged in the Square';
  else if (reason.reason === 'blast_rode_out') title = 'The Road South';
  else if (reason.reason === 'blast_ruled') title = 'What the Village Became';
  else if (reason.reason === 'blast_pact') title = 'The Old Bargain';
  else if (reason.reason === 'blast_survived') title = 'After the Blast';
  let epilogue = `${reason.text || 'The story ends here.'} `;
  if (state.progress.murderSolved) epilogue += `${killer.name} answered for the murder of ${victim.alias || 'the dead'} — ${state.truth.motive || 'the truth came out'} `;
  else epilogue += `The murder of ${victim.alias || 'the dead'} remains ${killer.status === 'fled' ? 'unresolved after ' + killer.name + ' slipped away' : 'unanswered'}. `;
  let blast = null; try { blast = Blast.endingFacts(state); } catch { blast = null; }
  if (blast && blast.outcomeText) epilogue += blast.outcomeText + ' ';
  if (blast && blast.boss && blast.boss.name) epilogue += `Something old stirred that night: ${blast.boss.name} answered the blast, and the village has not been the same since. `;
  try { const p = SR.ensure(state).prelude; if (p && p.events && p.events.length) epilogue += 'It began ten days before the stranger came: ' + p.events[0].text.replace(/^Day -?\d+: /, '') + ' '; } catch { /* ignore */ }
  for (const e of ((state.epics && state.epics.completed) || []).slice(-4)) if (e.outcomeText) epilogue += ' ' + e.outcomeText;
  for (const e of ((state.epics && state.epics.active) || [])) if (e.title) epilogue += ' Yet ' + e.title.toLowerCase() + ' is not finished.';
  epilogue += ' Elderglen remembers, and keeps its secrets a little differently now.';
  const fates = state.roster.map(id => ({ id, fate: fallbackFate(state.characters[id], state, verdict) }));
  return { title, epilogue, fates, verdict };
}

async function runEndingAgent({ state, client }) {
  const facts = endingFacts(state);
  let commands = [], failed = false, error = null, entry = null;
  const timeout = Math.max(5000, Number(process.env.EG_ENDING_TIMEOUT_MS) || 30000);
  if (client) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await client.call({ kind: 'ending', agent: 'ending', system: SYSTEM_ENDING(state), user: JSON.stringify(facts), maxTokens: 1800, temperature: 0.8, timeoutMs: timeout, maxRetries: 0, sessionKey: state.meta.sessionId + ':ending', reasoningEffort: 'none' });
        if (res && res.entry) entry = res.entry;
        const raw = res && res.json && typeof res.json === 'object' ? res.json : {};
        commands = Array.isArray(raw.commands) ? raw.commands.slice(0, 24) : [];
        if (commands.length) { failed = false; error = null; break; }
        failed = true; error = 'empty ending response';
      } catch (e) { failed = true; error = str(e && e.message ? e.message : String(e), 200); }
    }
  } else { failed = true; error = 'no client'; }
  const valid = [], rejected = [];
  for (const cmd of commands) {
    const v = validateToolCall(cmd, 'ending');
    if (!v.ok) { rejected.push({ tool: cmd && (cmd.tool || cmd.op), reason: v.reason }); continue; }
    valid.push({ tool: v.name, args: v.args });
  }
  const fb = fallbackEnding(state);
  let verdict = null, title = fb.title, paragraphs = [], fates = [], visualCues = [];
  for (const cmd of valid) {
    if (cmd.tool === 'SET_VERDICT') {
      const v = cmd.args.verdict;
      if (VERDICTS.includes(v)) verdict = v; else rejected.push({ tool: 'SET_VERDICT', reason: 'invalid verdict ' + v });
    } else if (cmd.tool === 'SET_FATE') {
      const ch = state.characters[cmd.args.npc];
      const fate = str(cmd.args.fate, 200);
      if (!ch || !fate) { rejected.push({ tool: 'SET_FATE', reason: 'unknown npc or empty fate' }); continue; }
      if (!fateConsistent(ch, fate, state, verdict || defaultVerdict(state))) { rejected.push({ tool: 'SET_FATE', reason: `inconsistent fate for ${ch.id} (${ch.status}): ${fate}` }); continue; }
      fates.push({ id: ch.id, fate });
    } else if (cmd.tool === 'WRITE_EPILOGUE') {
      const p = Array.isArray(cmd.args.paragraphs) ? cmd.args.paragraphs.map(x => str(x, 1400)).filter(Boolean).slice(0, 5) : [];
      if (p.length) paragraphs = p;
      if (cmd.args.title) title = str(cmd.args.title, 90).replace(/^chapter\s*\d+\s*[:.\-–—]\s*/i, '').trim() || title;
    } else if (cmd.tool === 'STAGE_ENDING_SCENE') {
      const cues = patchVisual(state, cmd.args); visualCues.push(...cues);
    }
  }
  const forced = defaultVerdict(state);
  if (forced === 'retaliated' || forced === 'slain') verdict = forced; // kernel overrides for lethal / Lord / crushed endings
  const reason = (state.endingReason && state.endingReason.reason) || '';
  // blast and crushed-by-Lord endings are canon: the model cannot relabel a solved case as unsolved or a death as a victory
  if (reason === 'crushed_by_lord' || reason === 'killer_fled' || reason === 'arrested' || reason === 'jailed' || reason.startsWith('blast_')) verdict = forced;
  if (state.story && state.story.verdict === 'unsolved' && verdict === 'solved' && !['retaliated', 'slain', 'fallen'].includes(forced)) { rejected.push({ tool: 'SET_VERDICT', reason: 'story referee verdict is unsolved; engine downgraded solved → unsolved' }); verdict = 'unsolved'; }
  if (!verdict) verdict = forced;
  if (verdict === 'solved' && !state.progress.murderSolved) { rejected.push({ tool: 'SET_VERDICT', reason: 'verdict solved requires progress.murderSolved; engine downgraded to unsolved' }); verdict = 'unsolved'; }
  const byId = Object.fromEntries(fates.map(f => [f.id, f]));
  for (const id of state.roster) {
    const ch = state.characters[id];
    if (!byId[id]) byId[id] = { id, fate: fallbackFate(ch, state, verdict) };
    else if (!fateConsistent(ch, byId[id].fate, state, verdict)) { rejected.push({ tool: 'SET_FATE', reason: `inconsistent final fate for ${id}; engine replaced it` }); byId[id] = { id, fate: fallbackFate(ch, state, verdict) }; }
  }
  const finalFates = state.roster.map(id => byId[id]);
  const epilogue = paragraphs.length ? paragraphs.join('\n\n') : fb.epilogue;
  if (failed && !paragraphs.length) {
    try { const arb = SR.arbitrate(state, 'mechanics', 'ending call failed — deterministic epilogue used', 'the literary finale failed after retries (' + (error || 'unknown') + '); the fallback epilogue took its place'); if (arb) appendEvent(state, arb); } catch { /* ignore */ }
  }
  const ending = {
    title, epilogue, fates: finalFates, verdict,
    truth: { killer: state.truth.killer_id, killerName: state.characters[state.truth.killer_id].name, motive: state.truth.motive, method: state.truth.method, frame: state.truth.frame, victim: state.truth.mask },
    progress: { ...state.progress }, reason: state.endingReason, turn: state.meta.turn, failed, error: failed ? error : undefined,
    writtenBy: paragraphs.length ? 'llm' : 'fallback'
  };
  try { ending.blast = Blast.endingFacts(state); } catch { /* ignore */ }
  state.ending = ending;
  state.meta.phase = 'over';
  state.journal.unshift('Game Over: ' + ((state.endingReason && state.endingReason.text) || ending.title));
  state.finalVisualCues = visualCues;
  appendEvent(state, { type: 'ENDING', actor: 'system', location: state.player.location, payload: { verdict, title, reason: state.endingReason }, visualCue: { type: 'ENDING', verdict, title } });
  const applied = valid.map(v => v.tool);
  return { ending, applied, rejected, failed, error, visualCues, facts, entry };
}

module.exports = { runEndingAgent, endingFacts, fallbackEnding, fateConsistent, defaultVerdict, VERDICTS, SYSTEM_ENDING };
