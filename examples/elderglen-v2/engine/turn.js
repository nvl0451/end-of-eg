// Turn orchestration: pre-roll -> intent -> player tools -> routines/beliefs/pursuit -> parallel character agents ->
// deterministic commit -> TurnReport -> Director -> chapter/ending. Partial failures are preserved for retry.
'use strict';
const { buildRollPacket } = require('./rng.js');
const { createSkeleton, appendEvent, normalizeLocation, publicView, visualText, str, actorsAlive, TIME_SLOTS } = require('./world.js');
const { executeTool, executeDirectorTool, PRIORITY } = require('./commit.js');
const R = require('./rules.js');
const { parseIntent } = require('../agents/intent.js');
const { buildCharacterContext, buildContextFromObservation, runCharacterBatch, refineSceneDialogue } = require('../agents/character.js');
const Blast = require('./blast.js');
const SR = require('./showrunner.js');
const { runDirector } = require('../agents/director.js');
const { runStartAgent } = require('../agents/start.js');
const { runChapterAgent } = require('../agents/chapter.js');
const { runEndingAgent } = require('../agents/ending.js');
const { patchVisual } = require('./visual.js');
const P = require('./plans.js');
const E = require('./epics.js');
const ST = require('./story.js');
const CP = require('./counterplay.js');
const LW = require('./lifeworld.js');
const CON = require('./consequences.js');
const Gates = require('./gates.js');
const IMP = require('./improvised.js');
const Jail = require('./jail.js');
const Magic = require('./magic.js');
const Watch = require('./watch.js');
const { analyzeRead, neutralRead } = require('../agents/read.js');

function eventText(e) {
  const p = e.payload || {};
  switch (e.type) {
    case 'SAY': return `${p.name || e.actor}: "${p.text || ''}"`;
    case 'MOVE': return `${e.actor} moves to ${e.location}.`;
    case 'ROUTINE': return `${e.actor} goes about the day's routine at ${e.location}: ${p.activity || 'daily work'}.`;
    case 'SEARCH': return `${e.actor} searches ${p.target || 'the area'}${p.success ? '' : ' — nothing found'}${p.found && p.found.length ? ' — found ' + p.found.join(', ') : ''}.`;
    case 'WORK': return `${e.actor} is busy at ${e.location}: ${p.activity || 'daily work'}${p.onRoutine === false ? ' (off routine)' : ''}.`;
    case 'TAKE_ITEM': return `${e.actor} takes ${p.itemName || p.clueId || p.itemId || 'an item'}.`;
    case 'ITEM_USED': return `${e.actor === 'player' ? 'You use' : e.actor + ' uses'} ${p.itemName || p.itemId} — ${p.useName}: ${p.outcome || p.desc || ''}${p.target ? ' → ' + p.target : ''}${p.consumed ? ' (used up)' : ''}.`;
    case 'PLAN_BEAT': return `${e.actor} completes a storyline beat: "${p.intent}"${p.next ? ' — next: ' + p.next : ' — storyline complete'}.`;
    case 'PLAN_COMPLETE': return `${e.actor} completes their personal storyline: ${p.title}.`;
    case 'PLAN_ADAPTED': return `${e.actor} adapts their plan: "${p.intent}" (${(p.advanceOn || []).join('/')}${p.target ? ' → ' + p.target : ''})${p.reason ? ' — ' + p.reason : ''}.`;
    case 'EPIC_TRIGGER': return `An epic event begins: ${p.title}${p.text ? ' — ' + p.text : ''}`;
    case 'EPIC_STAGE': return `${p.title} — stage ${p.stage + 1}: ${p.stageTitle || p.stageId || ''}`;
    case 'EPIC_COMPLETE': return `Epic event concludes: ${p.title}`;
    case 'CLUE_FOUND': return `Clue found: ${p.fragment || p.clueId}`;
    case 'ATTACK': return `${e.actor === 'player' ? 'You attack' : e.actor + ' attacks'} ${p.target || (e.targets || [])[0]}: ${p.hit ? 'hit for ' + p.damage : 'miss'}${p.dead ? ' — killed' : p.downed ? ' — down' : ''}.`;
    case 'ARREST': {
      const who = p.target || (e.targets || [])[0];
      if (who === 'player') return p.text || `You are arrested (${p.reason || 'by the law'}).`;
      return `${who} is arrested (${p.reason || 'by the law'}).`;
    }
    case 'IMPROVISE_SET': return p.text || `You set up: ${p.name || 'something'}.`;
    case 'IMPROVISE_FAILED': return p.text || `The attempt to improvise ${p.name || 'something'} fails.`;
    case 'IMPROVISED': return p.text || `${p.name || 'An improvised act'} happens.`;
    case 'IMPROVISED_TRIGGERED': return p.text || `The improvised ${p.name || 'thing'} goes off.`;
    case 'LORD_COMES': return p.text || 'Lord Harmon comes at once with the watch.';
    case 'LORD_DECREES': return p.text || 'Lord Harmon signs a decree against you and sends the watch.';
    case 'WATCH_MOVES': return p.text || 'A watchman follows the watch report.';
    case 'WATCH_CHALLENGE': return p.text || 'A watchman spots you and orders you to stand still.';
    case 'WATCH_MUSTER': return p.text || 'The keep calls for more watchmen and two fresh men take the road.';
    case 'WATCH_FINDS_YOU': return p.text || 'A watchman finds your hiding place.';
    case 'HIDDEN_FOUND': return p.text || 'Someone searches out your hiding place.';
    case 'GATE_HIT': return p.text || 'The keep gate shudders under the blow.';
    case 'GATE_BREACHED': return p.text || 'The keep gate is broken open.';
    case 'KEEP_CLIMBED': return p.text || 'You climb over the keep wall into the hall.';
    case 'VILLAGERS_TAKE_COVER': return p.text || 'Ordinary villagers hurry into the keep and the gate bars behind them.';
    case 'VILLAGERS_EMERGE': return p.text || 'With the watch stood down, the villagers come back out.';
    case 'WARD_RAISED': return p.text || 'A ward closes over the room.';
    case 'WARD_BROKEN': return p.text || 'A ward breaks.';
    case 'WARD_REVEALS': return p.text || 'The ward strips your hiding place away.';
    case 'WELL_TAINTED': return p.text || 'The well is poisoned.';
    case 'WELL_POISONED': return p.text || 'Someone drinks from the poisoned well.';
    case 'JAILED': return p.text || 'You are locked in the cells under the keep.';
    case 'RELEASED': return p.text || 'You are released from the cells.';
    case 'JAIL_ESCAPE': return p.text || 'You escape from the cells.';
    case 'JAIL_ESCAPE_FAILED': return p.text || 'The escape attempt fails.';
    case 'JAIL_WAIT': return p.text || 'You stay in the cell.';
    case 'EXECUTED': return p.text || 'Your sentence is carried out in the square.';
    case 'DETAIN_FAILED': return p.text || `${e.actor} fails to detain ${(e.targets || [])[0]}.`;
    case 'ROOM_REACTS': return p.text || 'The room reacts to your words.';
    case 'WARNING': return p.text || `${e.actor} warns you.`;
    case 'EJECTED': return p.text || 'You are thrown out.';
    case 'GATE_BLOCKED': return p.text || 'The keep gate is shut; a guard bars the step.';
    case 'GATE_TURNED_AWAY': return p.text || 'The gate guard walks you back down into the square.';
    case 'WARRANT': return p.text || 'A warrant is sworn against you.';
    case 'MURDER_SOLVED': return `The case is solved — ${p.killer} has paid for the murder.`;
    case 'RUMOR': return `Whispers move through the village: "${p.text || ''}"`;
    case 'REPORT': return `${e.actor} sends word to ${p.to}${p.subject ? ': ' + p.subject : ''}.`;
    case 'CRIME': return `Crime witnessed: ${p.crime || 'offence'}.`;
    case 'GOAL_ACHIEVED': return `${e.actor} achieves a personal goal: ${p.goal || ''}`;
    case 'DUEL_START': return `Deathmatch begins against ${p.opponent}.`;
    case 'DUEL_ROUND': return `Duel round ${p.round}: ${p.text}`;
    case 'DUEL_END': return `Duel ends: ${p.result || ''}.`;
    case 'TRIGGERED_EVENT': return p.text || p.eventId || 'An event occurs.';
    case 'WEATHER': return `Weather turns ${p.type}.`;
    case 'LIGHT': return `Light shifts (${Math.round((p.ambient || 0) * 100)}%).`;
    case 'SMOKE': return `Smoke fills the air (${Math.round((p.density || 0) * 100)}%).`;
    case 'PROP': return `${p.prop} is ${p.state || p.mode || ''}.`;
    case 'ORDER': return `${p.npc} receives a new order: ${p.order}.`;
    case 'PATROL': return `Patrol dispatched to ${e.location}.`;
    case 'CLOCK': return `Clock ${p.clock}: ${p.value}/${p.max}.`;
    case 'CHAPTER': return `Chapter ${p.number}: ${p.title}`;
    case 'ENDING': return `Ending: ${p.title} (${p.verdict})`;
    case 'VENUE': return `Venue shifts to ${p.venue}${p.reason ? ' — ' + p.reason : ''}.`;
    case 'SCENE_OPEN': return `Scene opens at ${e.location}: ${p.sceneId} (${(p.participants || []).length} participants).`;
    case 'SCENE_CLOSE': return `Scene ${p.sceneId} closes${p.outcome ? ': ' + p.outcome : ''}.`;
    case 'DIRECT_BEAT': return `[${p.sceneId || 'scene'}] ${p.beat}`;
    case 'CLUE_DESTROYED': return `A clue is destroyed by fire: ${p.fragment || p.clueId}`;
    case 'GATE_CLOSED': return `Gate closed — ${p.label || p.gate}.`;
    case 'TRIGGERED_EVENT': return p.text || p.eventId || 'An event occurs.';
    case 'GATE_ATTEMPT': return p.opened ? `The way is open${p.gate ? ' (' + p.gate + ')' : ''}: ${p.text || p.method || ''}` : `The way stays shut${p.gate ? ' (' + p.gate + ')' : ''}: ${p.text || p.why || 'refused'}`;
    case 'GATE_OPEN': return `Gate opened — ${p.label || p.gate} (${p.method}).`;
    case 'HEAT': return `Heat ${p.delta > 0 ? 'rises' : 'falls'} to ${p.heat}.`;
    case 'WITNESS_SPEAKS': return `${p.name || e.actor}: "${p.text || ''}"`;
    case 'SOURCE_SPEAKS': return `${p.name || e.actor}: "${p.text || ''}"`;
    case 'CLEARED': return `${p.name || e.actor} is cleared — the lead pointing at them was planted.`;
    case 'CONFESSION': return `${p.name || e.actor} confesses: "${p.text || ''}"`;
    case 'OMEN_READ': return `You read the omen at ${p.place}: "${p.fragment || ''}"`;
    case 'STORY_VERDICT': return p.text || `Case verdict: ${p.verdict}`;
    case 'STORY_SOCIAL': return `You ${p.act === 'socialize' ? 'spend time with' : p.act === 'favor' ? 'do a favour for' : p.act === 'pay' ? 'pay' : p.act === 'threaten' ? 'threaten' : p.act === 'present' ? 'show evidence to' : 'approach'} ${p.target ? (state.characters[p.target] ? state.characters[p.target].name : p.target) : 'them'}.${p.text ? ' ' + p.text : ''}`;
    case 'ERRAND': return p.text || `You run an errand (${p.kind}).`;
    case 'STORY_OVER_MECHANICS': case 'MECHANICS_OVER_STORY': case 'COMPROMISE':
    case 'BLAST_IGNITES': case 'BLAST_STAGE': case 'BLAST_BOSS': case 'BLAST_PEAK': case 'BLAST_DAMAGE': case 'BLAST_ACTION': case 'BLAST_OUTCOME':
      return p.text || `${e.actor}: ${e.type}`;
    default: return p.text || `${e.actor}: ${e.type}`;
  }
}

function playerVisibleEvent(state, e) {
  if (e.type === 'WAIT') return false;
  // Rumours are the village's backstage undercurrent: the player should feel the tension, not read the rumour machinery.
  if (e.type === 'RUMOR' || e.type === 'RUMOR_RIPPLE') return false;
  if (e.type === 'LOOK' && e.actor !== 'player') return false;
  // words and deeds of characters inside the keep behind a shut gate do not reach the player on the step
  if (e.actor !== 'player' && e.actor !== 'director' && e.actor !== 'system' && state.characters && state.characters[e.actor] && Gates.hiddenInKeep(state, state.characters[e.actor])) return false;
  if (e.actor === 'player' || e.actor === 'director' || e.actor === 'system') return true;
  if (e.visibility && e.visibility.startsWith('private:') && !e.visibility.includes('player')) return false;
  return e.location === state.player.location;
}

function presentTurn(state, turn) {
  const allEvents = state.eventLog.filter(e => e.turn === turn);
  const playerLoc = state.player.location;
  return {
    dialogue: allEvents.filter(e => e.type === 'SAY' && e.location === playerLoc && !(state.characters && state.characters[e.actor] && Gates.hiddenInKeep(state, state.characters[e.actor]))).map(e => ({
      id: e.actor, name: e.actor === 'player' ? 'You' : (e.payload.name || (state.characters[e.actor] && state.characters[e.actor].name) || e.actor),
      text: e.payload.text, target: e.payload.target, volume: e.payload.volume
    })),
    events: allEvents.filter(e => playerVisibleEvent(state, e)).map(e => ({ id: e.id, type: e.type, actor: e.actor, targets: e.targets, location: e.location, text: eventText(e), payload: e.payload, visualCue: e.visualCue }))
  };
}

function addUsage(state, kind, entry, target) {
  if (!state.meta.usage) state.meta.usage = { calls: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0, cachedTokens: 0, estimateUSD: 0, latencyMs: 0, byKind: {} };
  const u = state.meta.usage; const tgt = target || null;
  const add = (obj) => {
    if (!obj) return;
    obj.calls = (obj.calls || 0) + 1;
    if (!entry) return;
    obj.promptTokens = (obj.promptTokens || 0) + (entry.promptTokens || 0);
    obj.completionTokens = (obj.completionTokens || 0) + (entry.completionTokens || 0);
    obj.totalTokens = (obj.totalTokens || 0) + (entry.totalTokens || 0);
    obj.cachedTokens = (obj.cachedTokens || 0) + (entry.cachedTokens || 0);
    obj.latencyMs = (obj.latencyMs || 0) + (entry.latencyMs || 0);
    obj.estimateUSD = Math.round(((obj.estimateUSD || 0) + (entry.estimate || 0)) * 1e6) / 1e6;
  };
  add(u); const gb = u.byKind[kind] || (u.byKind[kind] = {}); add(gb);
  if (target) { add(target); if (target.byKind) { const tb = target.byKind[kind] || (target.byKind[kind] = {}); add(tb); } }
  return u;
}
async function startSession(config, { client = null, sessionId = null } = {}) {
  const t0 = Date.now();
  const state = createSkeleton(config);
  state.meta.sessionId = sessionId || ('eg2-' + Math.random().toString(36).slice(2, 10));
  state.bootExtraPool = state.bootExtraPool || [];
  const startRes = await runStartAgent({ state, client });
  addUsage(state, 'start', startRes && startRes.entry || null, null);
  state.bootMs = Date.now() - t0;
  return { state, start: startRes, bootMs: state.bootMs, view: publicView(state) };
}

function applyQueuedBeats(state, turn) {
  const out = { results: [], cues: [], events: [] };
  const queue = state.queuedBeats || [];
  const keep = [];
  for (const item of queue) {
    if ((item.forTurn || turn) > turn) { keep.push(item); continue; }
    if (!item || !item.tool) continue;
    const r = executeDirectorTool(state, item.tool, item.args || {});
    out.results.push(r);
    if (r.ok) { out.events.push(...r.events); out.cues.push(...(r.visualCues || [])); }
  }
  state.queuedBeats = keep;
  return out;
}

function processTurnStart(state, turn) {
  const cues = [], events = [];
  // weather expiry
  if (state.visual.weather.untilTurn !== null && state.visual.weather.untilTurn !== undefined && turn >= state.visual.weather.untilTurn) {
    patchVisual(state, { weather: { type: 'clear', intensity: 0, duration: undefined } });
    state.visual.weather.untilTurn = null;
    cues.push({ type: 'WEATHER', weather: 'clear', intensity: 0 });
  }
  // deterministic day clock + personal routines
  // a full day wraps to the next morning instead of pinning the world in endless night
  if (state.clocks && state.clocks.dawn) {
    const dc = state.clocks.dawn;
    dc.value = dc.value >= dc.max ? 0 : dc.value + 1;
  }
  const dawnValue = state.clocks && state.clocks.dawn ? state.clocks.dawn.value : 1;
  const slot = TIME_SLOTS[Math.min(3, Math.floor(dawnValue / 3))] || 'morning';
  state.visual.timeOfDay = slot;
  for (const ch of actorsAlive(state)) {
    if (ch.plan) P.refreshPlanForTurn(state, ch);
    const entry = ch.routine && ch.routine[slot] ? ch.routine[slot] : null;
    ch.currentActivity = entry ? entry.activity : 'about their business';
    if (ch.hidden) continue;
    const busyOrder = ch.orders && ['search', 'arrest', 'follow', 'hunt', 'duel', 'shelter'].includes(ch.orders.duty);
    // sheltered villagers (and the downed), and anyone inside the shut keep, stay behind the gate; routine does not drag them out
    if (busyOrder || ch.inKeep || ch.hidden || Gates.insideKeep(state, ch) || ch.mode === 'fighting' || (state.duel && state.duel.active && state.duel.opponent === ch.id)) continue;
    if (ch.plan && P.isAtPlanOpportunity(state, ch)) continue; // where their storyline needs them — routine does not drag them away
    if (entry && entry.location && entry.location !== ch.location) {
      const from = ch.location; ch.location = entry.location;
      const e = appendEvent(state, { type: 'ROUTINE', actor: ch.id, location: entry.location, payload: { from, to: entry.location, activity: entry.activity, slot }, visualCue: { type: 'NPC_ROUTINE', actor: ch.id, location: entry.location, activity: entry.activity } });
      events.push(e.id); if (e.visualCue) cues.push(e.visualCue);
    }
  }
  // scheduled arrivals (override routine; never pulls someone out of a shut keep while sheltering)
  const due = (state.scheduled || []).filter(s => s.dueTurn <= turn);
  state.scheduled = (state.scheduled || []).filter(s => s.dueTurn > turn);
  for (const s of due) {
    const ch = state.characters[s.npc];
    if (ch && ch.status === 'alive' && !ch.inKeep && !Gates.insideKeep(state, ch)) {
      const from = ch.location; ch.location = s.location; ch.hidden = false;
      const e = appendEvent(state, { type: 'ARRIVE', actor: ch.id, location: s.location, payload: { from, to: s.location, reason: s.reason || '' }, visualCue: { type: 'NPC_ARRIVE', actor: ch.id, location: s.location } });
      events.push(e.id); cues.push({ type: 'NPC_ARRIVE', actor: ch.id, location: s.location });
      if (from !== s.location) { try { const SR = require('./showrunner.js'); const arb = SR.arbitrate(state, 'story', 'a story beat pulled ' + ch.name + ' off the daily routine', (s.reason ? s.reason + ': ' : '') + from + ' -> ' + s.location); if (arb) { const ae = appendEvent(state, arb); events.push(ae.id); } } catch { /* ignore */ } }
    }
  }
  for (const id of state.roster) { const c = state.characters[id]; if (Array.isArray(c.conditions) && c.conditions.includes('defending')) c.conditions = c.conditions.filter(x => x !== 'defending'); }
  if (Array.isArray(state.player.conditions)) state.player.conditions = state.player.conditions.filter(x => x !== 'defending');
  return { cues, events };
}

function pendingEndingCheck(state, turn) {
  if (state.pendingEnding) {
    state.endingReason = { reason: state.pendingEnding.reason, text: state.pendingEnding.text, npc: state.pendingEnding.npc || null };
    return true;
  }
  if (turn >= state.meta.maxTurns) {
    state.endingReason = { reason: 'time', text: `${state.meta.maxTurns} turns have passed.` };
    return true;
  }
  return false;
}

function buildReportFromPending(state, pending) {
  const all = state.eventLog.filter(e => e.turn === pending.turn);
  return {
    turn: pending.turn, action: str(pending.action, 600), intentParser: pending.intentParser, intents: pending.intents,
    playerResults: pending.playerResults, characterResults: pending.characterResults,
    events: all.map(e => ({ id: e.id, type: e.type, actor: e.actor, targets: e.targets, location: e.location, text: eventText(e), payload: e.payload })),
    dialogue: all.filter(e => e.type === 'SAY' && e.location === state.player.location).map(e => ({ id: e.actor, text: e.payload.text, name: e.payload.name, target: e.payload.target, volume: e.payload.volume })),
    rolls: pending.rollPacket, progress: { ...state.progress }, flags: { ...state.flags }
  };
}

function commitCharacterSuccesses(state, pending, successes, rollPacket) {
  const charResults = [], cues = [];
  const ro = state.roster;
  const commandsToRun = [];
  for (const s of successes) {
    const ch = state.characters[s.id];
    if (!ch || ch.status !== 'alive') continue;
    s.commands.forEach((cmd, idx) => commandsToRun.push({ actor: s.id, cmd, idx, order: ro.indexOf(s.id), prio: PRIORITY[cmd.tool] || 70 }));
  }
  commandsToRun.sort((a, b) => a.prio - b.prio || a.order - b.order || a.idx - b.idx);
  const ctxChars = { rollPacket, used: {} };
  for (const item of commandsToRun) {
    if (state.pendingEnding) break;
    const r = executeTool(state, item.actor, item.cmd.tool, item.cmd.args, ctxChars);
    charResults.push(r);
    if (r.visualCues) cues.push(...r.visualCues);
  }
  for (const s of successes) {
    const ch = state.characters[s.id]; if (!ch) continue;
    if (Object.keys(s.affect_deltas || {}).length) R.addAffect(state, s.id, s.affect_deltas);
    const hist = state.agentSessions[s.id] && state.agentSessions[s.id].history;
    if (hist && hist.length && hist[hist.length - 1].turn === pending.turn) {
      hist[hist.length - 1].results = charResults.filter(r => r.actor === s.id).map(r => ({ tool: r.tool, ok: r.ok, result: r.result, rejected: r.rejected || null }));
      hist[hist.length - 1].affect_applied = s.affect_deltas;
    }
  }
  R.updateProgress(state);
  pending.characterResults.push(...charResults.map(r => ({ actor: r.actor, tool: r.tool, ok: r.ok, result: r.result, rejected: r.rejected || null })));
  pending.cues.push(...cues);
  return { charResults, cues };
}

function partialResponse(state, pending, stage, failedIds, error) {
  pending.stage = stage; pending.error = error || pending.error || null;
  state.meta.pendingTurn = pending;
  const pres = presentTurn(state, pending.turn);
  return {
    ok: true, partial: true, pending: true, retryable: true, stage, failedCharacters: failedIds || [],
    error: pending.error, turn: pending.turn, durationMs: Date.now() - pending.startedAt, action: str(pending.action, 600),
    intent: { parser: pending.intentParser, intents: pending.intents },
    narration: null, dialogue: pres.dialogue, events: pres.events, visualCues: [...pending.cues],
    director: null, playerResults: pending.playerResults, characterResults: pending.characterResults,
    chapter: null, ending: null, progress: { ...state.progress }, flags: { ...state.flags },
    visual: state.visual, atmosphereText: visualText(state), view: publicView(state)
  };
}

async function finalizeTurnWithDirector(state, pending, client) {
  if (state.story) ST.afterTurn(state, pending.turn);
  // Living world first: agendas, rumours, the culprit's unprompted moves, openings and diversions
  if (state.story && state.case) {
    const lwOut = LW.tick(state, pending.turn);
    for (const evt of (lwOut.events || [])) {
      const ev = appendEvent(state, evt);
      if (ev && ev.visualCue) pending.cues.push(ev.visualCue);
    }
    const cpOut = CP.afterTurn(state, pending.turn);
    for (const evt of (cpOut.events || [])) {
      const ev = appendEvent(state, evt);
      if (ev && ev.visualCue) pending.cues.push(ev.visualCue);
    }
    if (cpOut.ending && !state.pendingEnding) state.pendingEnding = cpOut.ending;
    // Act II — The Blast: the powder keg keeps ticking after the verdict
    const blastOut = Blast.tick(state, pending.turn);
    for (const evt of (blastOut.events || [])) {
      const ev = appendEvent(state, evt);
      if (ev && ev.visualCue) pending.cues.push(ev.visualCue);
    }
    // story beats observation (logs arbitration when a planned beat is won or lost)
    try { const ob = SR.observe(state, pending.turn); for (const evt of (ob.events || [])) { const ev = appendEvent(state, evt); if (ev && ev.visualCue) pending.cues.push(ev.visualCue); } } catch { /* ignore */ }
  }
  // Epic events are evaluated by the kernel after this turn's consequences are committed (before the report/Director/ending see them).
  const epicFx = E.evaluateEpics(state, { turn: pending.turn });
  for (const evt of (epicFx.events || [])) {
    const ev = appendEvent(state, evt);
    if (ev.visualCue) pending.cues.push(ev.visualCue);
  }
  // Act I consequences: room reactions, tavern ejection, warrants and the watch's arrest attempt
  const consFx = CON.tick(state, pending.turn);
  for (const evt of (consFx.events || [])) {
    const ev = appendEvent(state, evt);
    if (ev.visualCue) pending.cues.push(ev.visualCue);
  }
  // working magic: wards reveal/expire, poisoned wells sicken, then improvised objects fire
  const magicFx = Magic.tick(state, pending.turn);
  for (const evt of (magicFx.events || [])) {
    const ev = appendEvent(state, evt);
    if (ev && ev.visualCue) pending.cues.push(ev.visualCue);
  }
  const impFx = IMP.tick(state, pending.turn);
  for (const evt of (impFx.events || [])) {
    const ev = appendEvent(state, evt);
    if (ev && ev.visualCue) pending.cues.push(ev.visualCue);
  }
  const report = buildReportFromPending(state, pending);
  // live mind events that happened between turns are part of this TurnReport (and of the Director's context)
  const liveEvents = (pending.liveEvents || []).map(e => ({ id: e.id || ('live_' + (e.beatId || e.seq || '0')), type: 'LIVE_' + String(e.tool || 'BEAT').toUpperCase(), actor: e.actorId || e.actor || 'system', targets: Array.isArray(e.targets) ? e.targets : [], location: e.location || null, text: e.text || e.summary || '', payload: e, live: true }));
  if (liveEvents.length) report.events = liveEvents.concat(report.events || []);
  const willEnd = pendingEndingCheck(state, pending.turn);
  pending.willEnd = willEnd;
  if (willEnd) pending.endingReason = state.endingReason || { reason: 'other', text: 'The story ends.' };
  state.meta.phase = willEnd ? 'ending' : 'playing';
  const tDir = Date.now();
  let dir;
  try {
    dir = await runDirector({ state, report, client, bodyDigest: pending.bodyDigest || null });
  } catch (e) {
    pending.phase = 'director';
    pending.timing = { ...(pending.timing || {}), directorMs: Date.now() - tDir };
    state.meta.phase = willEnd ? 'ending' : 'playing';
    return partialResponse(state, pending, 'director', [], str(e && e.message ? e.message : String(e), 500));
  }
  pending.timing = { ...(pending.timing || {}), directorMs: Date.now() - tDir };
  addUsage(state, 'director', dir.entry || null, pending.usage);
  state.recent.push({ turn: pending.turn, loc: state.player.location, narration: dir.narration });
  if (state.recent.length > 30) state.recent.shift();
  pending.cues.push(...(dir.cues || []));
  pending.directorResult = { applied: dir.applied, rejected: dir.rejected, failed: false, error: null };

  let ending = null, chapter = null, endingRes = null, chapterRes = null;
  if (willEnd) {
    const tEnd = Date.now();
    state.meta.phase = 'ending';
    endingRes = await runEndingAgent({ state, client });
    addUsage(state, 'ending', endingRes && endingRes.entry || null, pending.usage);
    pending.timing.endingMs = Date.now() - tEnd;
    ending = endingRes.ending;
    pending.cues.push(...(endingRes.visualCues || []));
    state.meta.phase = 'over';
  } else if (pending.turn % state.meta.turnsPerChapter === 0) {
    const tChap = Date.now();
    chapterRes = await runChapterAgent({ state, client });
    addUsage(state, 'chapter', chapterRes && chapterRes.entry || null, pending.usage);
    pending.timing.chapterMs = Date.now() - tChap;
    if (chapterRes) { chapter = chapterRes.chapter; pending.cues.push(...(chapterRes.visualCues || []), { type: 'CHAPTER_CARD', ...chapter }); }
  }

  const pres = presentTurn(state, pending.turn);
  const liveEventViews = liveEvents.map(e => ({ id: e.id, type: e.type, actor: e.actor, targets: e.targets, location: e.location, text: eventText(e), payload: e.payload, live: true }));
  if (liveEventViews.length) pres.events = liveEventViews.concat(pres.events);
  // mark live beats as consumed by this turn
  if (state.live && Array.isArray(state.live.liveLog)) for (const ev of (pending.liveEvents || [])) { const src = state.live.liveLog.find(x => (x.id && x.id === ev.id) || (x.beatId && x.beatId === ev.beatId && x.seq === ev.seq)); if (src) src.consumedByTurn = pending.turn; }
  const timing = { turn: pending.turn, ...(pending.timing || {}), usage: pending.usage || null, totalMs: Date.now() - pending.startedAt };
  try { const rl = (state.runLog || []).slice(-1)[0]; if (rl && rl.turn === pending.turn) { rl.narration = dir.narration; rl.loc = state.player.location; rl.director = { applied: (dir.applied || []).map(a => a.tool), rejected: (dir.rejected || []).map(r => r.tool + ': ' + r.reason) }; rl.chapter = chapter ? { number: chapter.number, title: chapter.title } : null; rl.ending = ending ? { title: ending.title, verdict: ending.verdict } : null; rl.totalMs = timing.totalMs; rl.usage = pending.usage || null; } } catch { /* ignore */ }
  state.meta.lastTiming = timing;
  state.meta.pendingTurn = null;                 // clear BEFORE publicView so a completed turn never advertises pending
  const response = {
    ok: true, partial: false, pending: false, retryable: false, turn: pending.turn, durationMs: timing.totalMs, timing, action: str(pending.action, 600),
    intent: { parser: pending.intentParser, intents: pending.intents },
    narration: dir.narration, dialogue: pres.dialogue, events: pres.events, visualCues: [...pending.cues],
    director: pending.directorResult, playerResults: pending.playerResults, characterResults: pending.characterResults,
    chapter, ending, progress: { ...state.progress }, flags: { ...state.flags },
    visual: state.visual, atmosphereText: visualText(state), view: publicView(state),
    liveEvents: liveEventViews, sceneDigest: state.sceneDigest || null, usage: pending.usage || null, usageTotals: state.meta.usage || null,
    report: { events: report.events.filter(e => playerVisibleEvent(state, e)), dialogue: report.dialogue, progress: report.progress, flags: report.flags, liveEvents: liveEventViews }
  };
  return response;
}

async function playTurn(state, { action = '', intents = null, client = null, turnId = null, digest = null } = {}) {
  if (state.meta.pendingTurn) throw new Error('The previous turn is awaiting retry. Use /api/turn/retry first.');
  if (state.meta.phase !== 'playing') throw new Error('The story is over. Start a new session.');
  if (state.meta.turn >= state.meta.maxTurns) throw new Error('The story is over.');
  const started = Date.now();
  state.meta.turn += 1;
  state.meta.phase = 'playing';
  const turn = state.meta.turn;
  // what the watch (and the room) could see at the start of the turn: hidden culprits can slip out unseen
  state.meta.playerStart = { turn, location: state.player.location, hidden: !!state.player.hidden, jailed: !!state.player.jailed };
  const timing = { turn };
  // persistent per-turn run log (raw action + narration + results) for post-run dissection
  state.runLog = Array.isArray(state.runLog) ? state.runLog : [];
  const runEntry = { turn, at: new Date().toISOString(), action: str(action, 800) };
  state.runLog.push(runEntry); if (state.runLog.length > 120) state.runLog.shift();
  // 0) pre-roll ALL dice before any LLM call
  const rollPacket = buildRollPacket(state.meta.seed, turn, ['player', ...state.roster]);
  state.rolls = rollPacket;
  timing.rollsMs = Date.now() - started;
  // 1) the player acts on the world as it was shown at the end of the previous turn; the world tick follows
  let startFx = { cues: [], events: [] }, queued = { cues: [], events: [] }, preCues = [];
  // 2) player intent parsing
  const tIntent = Date.now();
  let parsed;
  const structured = Array.isArray(intents) && intents.length > 0;
  const readPromise = (!structured && client && String(action || '').trim()) ? analyzeRead(state, action, { client }) : Promise.resolve({ read: neutralRead(state), entry: null });
  if (structured) {
    const list = intents.map(x => ({ tool: String(x.tool || x.op || '').toUpperCase(), args: x.args && typeof x.args === 'object' ? x.args : {} })).slice(0, 4);
    parsed = { intents: list, parser: 'structured' };
  } else parsed = await parseIntent(action, state, { client });
  const readRes = await readPromise;
  const read = readRes.read || neutralRead(state);
  timing.intentMs = Date.now() - tIntent;
  runEntry.read = read && read.source === 'llm' ? { hostile: read.hostile, approach: read.approach, defamesLord: read.defamesLord, jail: read.jail } : undefined;
  // 3) execute player actions immediately using pre-rolled dice
  const tPlayer = Date.now();
  const playerResults = [];
  const impEntries = [];
  const ctxPlayer = { rollPacket, used: {}, read };
  if (Jail.isJailed(state)) {
    // locked in the cells: only an escape attempt has a mechanic; anything else is waiting/talking in the cell
    const wantEscape = !!(read && read.jail && read.jail.action === 'escape');
    if (wantEscape) {
      const esc = Jail.attemptEscape(state, { approach: read.jail.approach, rollPacket, turn });
      playerResults.push({ ok: true, actor: 'player', tool: 'JAIL_ESCAPE', events: esc.eventId ? [esc.eventId] : [], visualCues: [], result: esc, rejected: esc.ok ? null : esc.why });
    } else {
      const jj = state.player.jailed || {};
      const waitText = jj.sentence === 'death' ? ('You wait in the cell under the keep. The hangman comes on turn ' + jj.untilTurn + ' unless you escape before then.') : ('You stay in the cell under the keep. The door opens on turn ' + (jj.untilTurn || '?') + '.');
      const ev = appendEvent(state, { type: 'JAIL_WAIT', actor: 'player', targets: [], location: state.player.location, payload: { text: waitText, sentence: jj.sentence || 'release', untilTurn: jj.untilTurn || null } });
      playerResults.push({ ok: true, actor: 'player', tool: 'WAIT', events: [ev.id], visualCues: [], result: { jailed: true, untilTurn: state.player.jailed ? state.player.jailed.untilTurn : null } });
    }
  } else {
    for (const item of parsed.intents) {
      if (state.pendingEnding) break;
      if (item.tool === 'IMPROVISE') {
        const ir = await IMP.improvise(state, { intent: item.args && item.args.intent, action, target: item.args && item.args.target, location: item.args && item.args.location, client, turn, rollPacket });
        if (ir.entry) impEntries.push(ir.entry);
        // an immediate violent improvisation (burst, blast, collapse) also commits the player to the spot
        if (ir && ir.ok && ir.result && ir.result.triggered && Array.isArray(ir.result.effects) && ir.result.effects.some(e => e.type === 'damage' || e.type === 'incapacitate')) ctxPlayer.used.playerStruck = true;
        playerResults.push(ir);
        continue;
      }
      playerResults.push(executeTool(state, 'player', item.tool, item.args, ctxPlayer));
    }
  }
  const playerOutcomes = playerResults.map(r => ({ tool: r.tool, ok: r.ok, result: r.result, rejected: r.rejected || null }));
  runEntry.parser = parsed.parser; runEntry.intents = (parsed.intents || []).map(i => ({ tool: i.tool, args: i.args })); runEntry.playerResults = playerOutcomes;
  timing.playerMs = Date.now() - tPlayer;
  // world tick: weather expiry, day clock, routines, scheduled arrivals, queued beats (after the player's action, so targets seen at the end of the previous turn are still where the player saw them)
  startFx = processTurnStart(state, turn);
  if (state.story) ST.onTurnStart(state, state.visual.timeOfDay || 'dusk');
  queued = applyQueuedBeats(state, turn);
  preCues = [...startFx.cues, ...queued.cues];
  // 4) deterministic beliefs + search/pursuit
  const beliefCues = R.updateBeliefsForTurn(state, turn);

  state.live = state.live || { liveLog: [], beats: {}, commitsThisTurn: 0, turn: 0, paused: false, lastSeq: 0 };
  state.live.turn = turn; state.live.commitsThisTurn = 0;
  const liveBetween = (state.live.liveLog || []).filter(e => !e.consumedByTurn).slice(-10);
  const pending = {
    turn, action: str(action, 600), intentParser: parsed.parser, intents: parsed.intents, bodyDigest: digest && typeof digest === 'object' ? digest : null, liveEvents: liveBetween,
    usage: { calls: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0, cachedTokens: 0, estimateUSD: 0, latencyMs: 0, byKind: {} },
    playerResults: playerResults.map(r => ({ tool: r.tool, ok: r.ok, result: r.result, rejected: r.rejected || null })),
    rollPacket, cues: [...preCues, ...playerResults.flatMap(r => r.visualCues || []), ...(beliefCues || [])],
    characterResults: [], failedCharacters: {}, stage: 'characters', error: null, startedAt: started,
    willEnd: false, endingReason: null, phase: 'characters',
    timing: { rollsMs: timing.rollsMs, intentMs: timing.intentMs, playerMs: timing.playerMs }
  };
  if (parsed.entry) addUsage(state, 'intent', parsed.entry, pending.usage);
  if (readRes.entry) addUsage(state, 'read', readRes.entry, pending.usage);
  for (const en of impEntries) addUsage(state, 'improvise', en, pending.usage);

  // 5) parallel character agents (successful outputs are preserved immediately; failures are retryable)
  const tChars = Date.now();
  const contexts = actorsAlive(state).map(ch => buildCharacterContext(state, ch, rollPacket, turn, playerOutcomes, action));
  const batch = await runCharacterBatch({ state, client, contexts, turn });
  pending.failedCharacters = Object.fromEntries(batch.failures.map(f => [f.id, { observation: f.observation, error: f.error }]));
  // active-scene dialogue is sequential: each speaker hears the player and the speakers before them
  if (client) { try { await refineSceneDialogue({ state, client, successes: batch.successes, rollPacket, turn, playerOutcomes }); } catch { /* keep draft lines */ } }
  commitCharacterSuccesses(state, pending, batch.successes, rollPacket);
  for (const s of batch.successes) addUsage(state, 'character', s.entry || null, pending.usage);
  pending.timing.charsMs = Date.now() - tChars;
  pending.timing.commitMs = 0;
  if (Object.keys(pending.failedCharacters).length) {
    const failedIds = Object.keys(pending.failedCharacters);
    const err = 'Character agent(s) failed: ' + failedIds.map(id => `${id}: ${pending.failedCharacters[id].error}`).join('; ');
    return partialResponse(state, pending, 'characters', failedIds, str(err, 600));
  }
  pending.phase = 'director';
  return finalizeTurnWithDirector(state, pending, client);
}

// Retry only the failed parts of the pending turn: failed character agents first, then Director if needed.
// Successful character answers, committed events and histories are never deleted or re-run.
async function retryTurn(state, { client = null } = {}) {
  const pending = state.meta.pendingTurn;
  if (!pending) throw new Error('No pending turn to retry.');
  let failedIds = Object.keys(pending.failedCharacters || {});
  if (failedIds.length) {
    const t0 = Date.now();
    const contexts = [];
    for (const id of failedIds) {
      const ch = state.characters[id];
      if (!ch || ch.status !== 'alive') { delete pending.failedCharacters[id]; continue; }
      const saved = pending.failedCharacters[id];
      contexts.push(buildContextFromObservation(state, ch, saved.observation));
    }
    if (contexts.length) {
      const batch = await runCharacterBatch({ state, client, contexts, turn: pending.turn });
      pending.failedCharacters = Object.fromEntries(batch.failures.map(f => [f.id, { observation: f.observation, error: f.error }]));
      commitCharacterSuccesses(state, pending, batch.successes, pending.rollPacket);
      for (const s of batch.successes) addUsage(state, 'character', s.entry || null, pending.usage || null);
    }
    pending.timing.retryCharsMs = (pending.timing.retryCharsMs || 0) + (Date.now() - t0);
    failedIds = Object.keys(pending.failedCharacters || {});
    if (failedIds.length) {
      const err = 'Character agent(s) failed: ' + failedIds.map(id => `${id}: ${pending.failedCharacters[id].error}`).join('; ');
      return partialResponse(state, pending, 'characters', failedIds, str(err, 600));
    }
  }
  pending.phase = 'director';
  return finalizeTurnWithDirector(state, pending, client);
}

// Full saved transcript (turn 1..now) for UI resume and inspection: raw action, narration, dialogue, key events.
function buildHistory(state, { limit = 200 } = {}) {
  const maxTurn = Number(state && state.meta && state.meta.turn) || 0;
  const byTurn = {};
  for (const e of (state.eventLog || [])) (byTurn[e.turn] = byTurn[e.turn] || []).push(e);
  const runByTurn = {}; for (const r of (state.runLog || [])) runByTurn[r.turn] = r;
  const recByTurn = {}; for (const r of (state.recent || [])) recByTurn[r.turn] = r;
  const noise = new Set(['WORK', 'ROUTINE', 'LOOK', 'WAIT', 'PLAN_BEAT', 'PLAN_COMPLETE', 'STORY_OVER_MECHANICS', 'MECHANICS_OVER_STORY', 'BOOT', 'START']);
  const turns = [];
  for (let t = 1; t <= maxTurn; t++) {
    const rl = runByTurn[t] || {}; const rec = recByTurn[t] || {};
    const evs = byTurn[t] || [];
    const loc = rl.loc || rec.loc || null;
    const narration = rl.narration || rec.narration || '';
    const dialogue = evs.filter(e => e.type === 'SAY' && (!loc || e.location === loc) && !(state.characters && state.characters[e.actor] && Gates.hiddenInKeep(state, state.characters[e.actor]))).map(e => ({
      id: e.actor, name: e.actor === 'player' ? 'You' : ((state.characters && state.characters[e.actor] && state.characters[e.actor].name) || (e.payload && e.payload.name) || e.actor),
      text: (e.payload && e.payload.text) || '', target: (e.payload && e.payload.target) || null
    })).filter(d => d.text);
    const events = evs.filter(e => e.type !== 'SAY' && !noise.has(e.type)).filter(e => {
      if (e.actor !== 'player' && e.actor !== 'director' && e.actor !== 'system' && state.characters && state.characters[e.actor] && Gates.hiddenInKeep(state, state.characters[e.actor])) return false;
      if (e.actor === 'player' || e.actor === 'director' || e.actor === 'system') return true;
      if (!loc) return true;
      return e.location === loc;
    }).map(e => ({ type: e.type, actor: e.actor, text: eventText(e) })).slice(-8);
    const action = rl.action || null;
    const intents = rl.intents || null;
    if (!narration && !dialogue.length && !events.length && !action) continue;
    turns.push({ turn: t, location: loc, action, intents, narration, dialogue, events, chapter: rl.chapter || null });
  }
  return turns.slice(-Math.max(1, limit));
}

module.exports = { startSession, playTurn, retryTurn, eventText, processTurnStart, applyQueuedBeats, pendingEndingCheck, addUsage, buildHistory, presentTurn };
