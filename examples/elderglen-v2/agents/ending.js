// Ending Agent: canonical facts -> verdict, fates, epilogue, ending scene (validated against kernel state).
'use strict';
const { validateToolCall, catalogFor } = require('../engine/registry.js');
const { patchVisual } = require('../engine/visual.js');
const { appendEvent, str } = require('../engine/world.js');

const VERDICTS = ['solved', 'unsolved', 'fallen', 'exiled', 'retaliated', 'slain', 'other'];
const SYSTEM_ENDING = (state) => {
  const menu = catalogFor('ending').map(t => t.name + (t.required.length ? '(' + t.required.join(',') + ')' : '')).join(' ');
  return `You are the ENDING AGENT of ELDERGLEN. Write the epilogue from the canonical engine facts only. Do not contradict any status: dead characters cannot act freely; arrested characters cannot be free/cleared; the killer can only be called punished if arrested/dead/exiled; dead/fled relationships stay consistent. If facts.epics.completed is non-empty, weave each epic outcome into the epilogue as canon; if facts.epics.active is non-empty, leave its threat unresolved as a closing note. Write in ${state.config.language || 'English'}.
Allowed tools: ${menu}. Use SET_VERDICT once (verdict allowed: solved|unsolved|fallen|exiled|retaliated|slain|other; it must match the ending reason and progress), SET_FATE for each roster character (short fate <= 12 words), WRITE_EPILOGUE {title<=7 words, paragraphs 2-4 short paragraphs}, optional STAGE_ENDING_SCENE {weather,timeOfDay,lighting,fog,smoke,colorGrade,focus}.
Return ONLY JSON: {"commands":[{"tool":"...","args":{}}]}`;
};

function endingFacts(state) {
  const cwv = (() => { try { return require('../engine/counterplay.js').publicView(state); } catch { return null; } })();
  return {
    reason: state.endingReason, turn: state.meta.turn, progress: state.progress, flags: state.flags,
    casework: cwv ? { failedAccusations: cwv.failedAccusations, verified: cwv.verifiedCount, lost: cwv.lostCount, witnesses: cwv.witnesses, fled: cwv.fled, powerUsed: cwv.powerUsed } : null,
    player: { identity: state.player.identity, location: state.player.location, hp: state.player.hp, skills: state.player.skills, inventory: state.player.inventory, wantedLevel: state.player.wantedLevel },
    truth: { killer_id: state.truth.killer_id, killerName: state.characters[state.truth.killer_id].name, motive: state.truth.motive, method: state.truth.method, frame: state.truth.frame, victim: state.truth.mask },
    cluesFound: state.clues.filter(c => c.found).map(c => ({ id: c.id, fragment: c.fragment })),
    characters: state.roster.map(id => { const c = state.characters[id]; return { id, name: c.name, status: c.status, location: c.location, trust: c.affect.trust, mode: c.mode, role: c.role }; }),
    story: state.story ? { verdict: state.story.verdict, reason: state.story.reason, truthTold: !!state.story.truthTold, confession: !!state.story.confession, gatesOpen: Object.keys(state.story.gatesOpen || {}), witnessesBroken: Object.keys(state.story.witnessBroken || {}), heat: state.story.heat } : null,
    caseTruth: state.case ? { layers: (state.case.layers || []).map(l => l.title), witness: state.case.witness ? state.case.witness.name : null, omen: !!state.case.omenClue } : null,
    epics: { active: (state.epics && state.epics.active || []).map(e => ({ id: e.id, title: e.title, stageTitle: e.stageTitle, stageText: e.stageText, boss: e.boss ? { name: e.boss.name, resolve: e.boss.resolve } : null })), completed: (state.epics && state.epics.completed || []).slice(-4).map(e => ({ id: e.id, title: e.title, outcome: e.outcome || null, outcomeText: e.outcomeText || '' })) },
    keyEvents: state.eventLog.filter(e => ['CRIME', 'ARREST', 'MURDER_SOLVED', 'TRUTH', 'ATTACK', 'DUEL_WON', 'DUEL_LOST', 'INSTA_KILL', 'TAVERN_OWNED', 'VILLAGE_STEP', 'CLUE_FOUND', 'CONFESSION', 'WITNESS_SPEAKS', 'OMEN_READ', 'CLUE_DESTROYED'].includes(e.type)).slice(-30).map(e => ({ turn: e.turn, type: e.type, actor: e.actor, targets: e.targets, location: e.location }))
  };
}

function defaultVerdict(state) {
  const reason = (state.endingReason && state.endingReason.reason) || 'other';
  if (reason === 'killer_fled') return 'unsolved';
  if (reason === 'insta_kill') return 'retaliated';
  if (reason === 'deathmatch') return 'slain';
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
  if (ch.id === state.truth.killer_id && verdict === 'solved' && !['dead', 'arrested', 'exiled'].includes(ch.status)) return false;
  return true;
}
function fallbackFate(ch, state, verdict) {
  if (ch.id === state.truth.killer_id) {
    if (ch.status === 'dead') return 'Killer died before the final reckoning.';
    if (ch.status === 'arrested') return 'Killer arrested; awaits the village\'s justice.';
    if (ch.status === 'exiled') return 'Killer exiled from Elderglen.';
    if (ch.status === 'fled') return 'Killer escaped; the case remains open.';
    return 'The killer was never brought to justice.';
  }
  if (ch.status === 'dead') return 'Died in the violence that followed.';
  if (ch.status === 'arrested') return 'Held in the Lord\'s cells.';
  if (ch.status === 'exiled') return 'Exiled from Elderglen.';
  if (ch.status === 'fled') return 'Fled before the end.';
  if (ch.affect.trust > 0.4) return 'Stands by the player when the tale closes.';
  if (ch.affect.trust < -0.2) return 'Remembers the player with cold suspicion.';
  return 'Returns to the quiet rhythms of the village.';
}
function fallbackEnding(state) {
  const reason = state.endingReason || { reason: 'other', text: 'The story ends.' };
  const verdict = defaultVerdict(state);
  const killer = state.characters[state.truth.killer_id];
  const title = verdict === 'solved' ? 'The Case Is Closed' : verdict === 'retaliated' ? 'The Last Warning' : verdict === 'slain' ? 'Fallen in the Duel' : 'The End of the Tale';
  let epilogue = `${reason.text || 'The story ends here.'} ${state.flags && state.flags.killerFled ? 'The culprit slipped out of Elderglen before the case could be closed; the village remembers the stranger who let them go.' : state.progress.murderSolved ? `${killer.name} has answered for the murder of ${state.truth.mask.alias}.` : `The murder of ${state.truth.mask.alias} remains ${killer.status === 'fled' ? 'unresolved after ' + killer.name + ' slipped away' : 'unsolved'}.`} The village of Elderglen keeps its secrets a little longer.`;
  for (const e of ((state.epics && state.epics.completed) || []).slice(-4)) if (e.outcomeText) epilogue += ' ' + e.outcomeText;
  for (const e of ((state.epics && state.epics.active) || [])) if (e.title) epilogue += ' Yet ' + e.title.toLowerCase() + ' is not finished.';
  const fates = state.roster.map(id => ({ id, fate: fallbackFate(state.characters[id], state, verdict) }));
  return { title, epilogue, fates, verdict };
}

async function runEndingAgent({ state, client }) {
  const facts = endingFacts(state);
  let commands = [], failed = false, error = null;
  if (client) {
    try {
      const res = await client.call({ kind: 'ending', agent: 'ending', system: SYSTEM_ENDING(state), user: JSON.stringify(facts), maxTokens: 800, temperature: 0.75, timeoutMs: 7000, maxRetries: 0, sessionKey: state.meta.sessionId + ':ending', reasoningEffort: 'none' });
      const raw = res && res.json && typeof res.json === 'object' ? res.json : {};
      commands = Array.isArray(raw.commands) ? raw.commands.slice(0, 20) : [];
    } catch (e) { failed = true; error = str(e && e.message ? e.message : String(e), 160); }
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
      const fate = str(cmd.args.fate, 120);
      if (!ch || !fate) { rejected.push({ tool: 'SET_FATE', reason: 'unknown npc or empty fate' }); continue; }
      if (!fateConsistent(ch, fate, state, verdict || defaultVerdict(state))) { rejected.push({ tool: 'SET_FATE', reason: `inconsistent fate for ${ch.id} (${ch.status}): ${fate}` }); continue; }
      fates.push({ id: ch.id, fate });
    } else if (cmd.tool === 'WRITE_EPILOGUE') {
      const p = Array.isArray(cmd.args.paragraphs) ? cmd.args.paragraphs.map(x => str(x, 1200)).filter(Boolean).slice(0, 4) : [];
      if (p.length) paragraphs = p;
      if (cmd.args.title) title = str(cmd.args.title, 90);
    } else if (cmd.tool === 'STAGE_ENDING_SCENE') {
      const cues = patchVisual(state, cmd.args); visualCues.push(...cues);
    }
  }
  const forced = defaultVerdict(state);
  if (forced === 'retaliated' || forced === 'slain') verdict = forced; // kernel overrides for lethal/deathmatch endings
  // the story referee verdict is canonical: a lost case can never be 'solved', a solved case stays solved
  if (state.story && state.story.verdict === 'unsolved' && verdict === 'solved' && !['retaliated', 'slain'].includes(forced)) { rejected.push({ tool: 'SET_VERDICT', reason: 'story referee verdict is unsolved; engine downgraded solved → unsolved' }); verdict = 'unsolved'; }
  if (!verdict) verdict = forced;
  // Kernel consistency: solved requires progress.murderSolved; otherwise downgrade.
  if (verdict === 'solved' && !state.progress.murderSolved) { rejected.push({ tool: 'SET_VERDICT', reason: 'verdict solved requires progress.murderSolved; engine downgraded to unsolved' }); verdict = 'unsolved'; }
  // fill missing fates with validated fallback
  const byId = Object.fromEntries(fates.map(f => [f.id, f]));
  for (const id of state.roster) {
    const ch = state.characters[id];
    if (!byId[id]) byId[id] = { id, fate: fallbackFate(ch, state, verdict) };
    else if (!fateConsistent(ch, byId[id].fate, state, verdict)) { rejected.push({ tool: 'SET_FATE', reason: `inconsistent final fate for ${id}; engine replaced it` }); byId[id] = { id, fate: fallbackFate(ch, state, verdict) }; }
  }
  const finalFates = state.roster.map(id => byId[id]);
  const epilogue = paragraphs.length ? paragraphs.join('\n\n') : fb.epilogue;
  const ending = {
    title, epilogue, fates: finalFates, verdict,
    truth: { killer: state.truth.killer_id, killerName: state.characters[state.truth.killer_id].name, motive: state.truth.motive, method: state.truth.method, frame: state.truth.frame, victim: state.truth.mask },
    progress: { ...state.progress }, reason: state.endingReason, turn: state.meta.turn, failed, error: failed ? error : undefined
  };
  state.ending = ending;
  state.meta.phase = 'over';
  state.journal.unshift('Game Over: ' + ((state.endingReason && state.endingReason.text) || ending.title));
  state.finalVisualCues = visualCues;
  appendEvent(state, { type: 'ENDING', actor: 'system', location: state.player.location, payload: { verdict, title, reason: state.endingReason }, visualCue: { type: 'ENDING', verdict, title } });
  return { ending, applied: valid.map(v => v.tool), rejected, failed, error, visualCues, facts };
}

module.exports = { runEndingAgent, endingFacts, fallbackEnding, fateConsistent, defaultVerdict, VERDICTS, SYSTEM_ENDING };
