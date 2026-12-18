'use strict';
// V4 showrunner tests: generated victims/motives/methods, Lord as a first-class killer (uniform odds, political
// execution, hard-mode accusation), prelude history, character cards + director persona, chapter planning,
// sequential dialogue, Act II — The Blast, and the arbitration ledger (story vs mechanics).
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const SC = require('../public/scene/story-core.js');
const CP = require('../engine/counterplay.js');
const D = require('../engine/deduction.js');
const SR = require('../engine/showrunner.js');
const Blast = require('../engine/blast.js');
const { executeTool, executeDirectorTool } = require('../engine/commit.js');
const { buildRollPacket } = require('../engine/rng.js');
const ST = require('../engine/story.js');
const { parseRules } = require('../agents/intent.js');
const { runChapterAgent, SYSTEM_CHAPTER } = require('../agents/chapter.js');
const { runEndingAgent, defaultVerdict, fallbackEnding, endingFacts, SYSTEM_ENDING } = require('../agents/ending.js');
const { runStartAgent, SYSTEM_START } = require('../agents/start.js');
const { buildDirectorContext, SYSTEM_DIRECTOR } = require('../agents/director.js');
const { buildObservation, SYSTEM_CHARACTER, refineSceneDialogue } = require('../agents/character.js');
const { chooseDialogueOrder } = require('../agents/dialogue.js');

function mk(seed, cfg = {}) {
  const s = W.createSkeleton({ maxChars: 6, seed, persona: 'a detective', godEntity: 'Hermes', difficulty: 'standard', ...cfg });
  s.meta.sessionId = 'v4-' + seed; s.meta.turn = 3; s.visual.timeOfDay = 'morning'; s.story.time = 'day'; s.story.gatesOpen.forest = s.story.gatesOpen.forest || 'daylight';
  CP.ensure(s); D.ensure(s); SR.ensure(s); Blast.ensure(s);
  s.agentSessions = {}; for (const id of s.roster) s.agentSessions[id] = { history: [] };
  return s;
}
function rp(s, actor = 'player', rolls = {}) {
  const p = buildRollPacket(s.meta.seed, Math.max(1, s.meta.turn || 1), [actor, ...s.roster]);
  for (const [k, v] of Object.entries(rolls)) if (p.actors[actor]) p.actors[actor][k] = v;
  return p;
}
function act(s, tool, args, rolls = {}, actor = 'player') { return executeTool(s, actor, tool, args, { rollPacket: rp(s, actor, rolls), used: {} }); }
function verify(s, id) { const c = s.clues.find(x => x.id === id); c.found = true; c.verified = true; c.raw = false; c.state = 'found'; return c; }

test('v4 case generation: the Lord is a first-class killer with equal odds; victims, motives and methods are generated per case', () => {
  const killers = {}, kinds = {}, victims = new Set(), motives = {};
  let political = 0, bad = 0;
  for (let sd = 1; sd <= 600; sd++) {
    const c = SC.generateCase(sd);
    const chk = SC.checkCase(c); if (!chk.ok) bad++;
    killers[c.truth.killer] = (killers[c.truth.killer] || 0) + 1;
    kinds[c.truth.method.kind] = (kinds[c.truth.method.kind] || 0) + 1;
    victims.add(c.truth.victim.alias);
    (motives[c.truth.killer] = motives[c.truth.killer] || new Set()).add(c.truth.motive);
    if (c.political) { political++; assert.equal(c.truth.killer, 'lord_harmon'); assert.match(c.truth.method.label + ' ' + c.publicCaseNote, /execution|warrant|condemned/i); }
    assert.ok(SC.CORE_IDS.includes(c.witness.who), 'principal witness is always a core villager in the roster');
  }
  assert.equal(bad, 0, 'all generated cases pass the coherence validator');
  assert.ok(killers.lord_harmon >= 70, 'the Lord can be the killer at the same rate as anyone: ' + killers.lord_harmon + '/600');
  for (const id of SC.CORE_IDS) assert.ok(killers[id] >= 60, id + ' has comparable odds: ' + killers[id]);
  assert.ok(victims.size > 300, 'victims are generated, not a 4-row table: ' + victims.size + ' distinct in 600 seeds');
  assert.ok(political >= 10, 'political-execution cases exist: ' + political);
  for (const k of ['poison', 'blade', 'blunt', 'fall', 'decree']) assert.ok(kinds[k] > 0, 'method kind ' + k + ' appears');
  for (const id of SC.CORE_IDS) assert.ok((motives[id] || new Set()).size >= 3, id + ' has multiple generated motives');
  // the weapon clue agrees with the means (no nightshade label on a foxglove bottle)
  for (let sd = 1; sd <= 200; sd++) {
    const c = SC.generateCase(sd), c2 = c.clues.find(x => x.id === 'c2');
    assert.ok(c2 && c2.text.fragment && c.source && c.source.id, 'c2 present for ' + sd);
    assert.ok(!/nightshade/i.test(c.truth.method.label) || /nightshade|almond|mortar|stained|wine/i.test(c2.text.fragment + ' ' + c2.text.detail), 'method and weapon clue describe the same means on seed ' + sd);
  }
});

test('showrunner prelude + cards + director persona: the village lived ten days before the player came, voices differ, persona changes style and bias', () => {
  const s = mk(20005);
  const sr = SR.ensure(s);
  assert.equal(sr.prelude.days, 10);
  assert.ok(sr.prelude.events.length >= 8, 'prelude events generated');
  assert.ok(SR.preludeFor(s, 'mira').length >= 1, 'Mira remembers the prelude');
  assert.ok(SR.preludeFor(s, 'bram').length >= 1, 'Bram remembers the prelude');
  const card = sr.cards.mira;
  assert.ok(card.contradiction && card.voice.sample && card.voice.taboo, 'character card has contradiction + voice');
  assert.ok(/quick, casual/.test(card.voice.rhythm));
  assert.notEqual(sr.cards.bram.voice.rhythm, sr.cards.lord_harmon.voice.rhythm, 'core voices are distinct');
  const obs = buildObservation(s, s.characters.mira, rp(s), s.meta.turn);
  assert.ok(Array.isArray(obs.yourPast) && obs.yourPast.length >= 1, 'observation carries the character\'s past');
  const sys = SYSTEM_CHARACTER(s, s.characters.mira);
  assert.match(sys, /Voice guide/); assert.match(sys, /contradiction inside you/i); assert.match(sys, /ten days/i);
  const h = SR.directorBibleFor(s); const a = SR.directorBibleFor(mk(20005, { godEntity: 'Ares' }));
  assert.equal(h.name, 'Hermes'); assert.equal(a.name, 'Ares');
  assert.notEqual(h.style, a.style, 'Director persona changes the style');
  assert.ok(a.bias.includes('TRIGGER_EVENT') && h.bias.includes('SPREAD_RUMOR'), 'Director persona changes mechanical bias');
  const sysH = SYSTEM_DIRECTOR(s); assert.match(sysH, /Hermes/); assert.match(sysH, /SCENE CRAFT/);
  const ctx = buildDirectorContext(s, { turn: 1, intents: [], playerResults: [], characterResults: [], events: [], dialogue: [] });
  assert.ok(ctx.director && ctx.director.name === 'Hermes');
  assert.ok(ctx.plan && Array.isArray(ctx.plan.beats) && ctx.plan.beats.length >= 4, 'Director receives the beat plan');
  assert.ok(ctx.preludeSummary && ctx.preludeSummary.length > 30);
  assert.ok(ctx.styleMemory && Array.isArray(ctx.styleMemory.openers));
  assert.ok(!ctx.validClocks.includes('dawn'));
});

test('hard mode: accusing the Lord unprepared is crushed on the spot; with a complete backed theory the Lord falls and shouts he knows the culprit', () => {
  let seed = 0, cs = null;
  for (let sd = 1; sd < 400; sd++) { const c = SC.generateCase(sd); if (c.truth.killer === 'lord_harmon') { seed = sd; cs = c; break; } }
  assert.ok(seed, 'a Lord-killer seed exists');
  // unprepared accusation
  const s = mk(seed); s.player.location = s.characters.lord_harmon.location; s.clues.find(c => c.id === 'c1').found = true;
  const crush = act(s, 'ACCUSE', { target: 'lord_harmon', evidence: ['c1'], reason: 'you did it' });
  assert.equal(crush.ok, true); assert.equal(crush.result.crushed, true); assert.equal(crush.result.arrested, false);
  assert.ok(s.pendingEnding && s.pendingEnding.reason === 'crushed_by_lord');
  assert.ok(s.eventLog.some(e => e.type === 'LORD_CRUSHES'));
  assert.ok(s.showrunner.arbitrations.some(a => a.winner === 'story' && /Lord cannot be accused without backing/.test(a.topic)));
  assert.equal(defaultVerdict(s), 'retaliated');
  assert.equal(fallbackEnding(s).title, 'The Lord\'s Justice');
  // prepared accusation: complete theory + sworn/backed testimony
  const s2 = mk(seed); const lord = s2.characters.lord_harmon; s2.player.location = lord.location;
  ['c1', 'c2', 'c3'].forEach(id => { const c = verify(s2, id); c.definitive = true; if (!c.implicates.includes('lord_harmon')) c.implicates.push('lord_harmon'); });
  const w = s2.case.witness.who; s2.story.witnessBroken[w] = true; s2.characters[w].location = 'village_square';
  CP.ensure(s2).witness[w] = { spoken: true, secured: true, retracted: false, lockUntil: 0, known: false };
  CP.ensure(s2).nextSabotageTurn = 99; CP.ensure(s2).killer = 'lord_harmon';
  for (const slot of ['presence', 'method', 'motive']) {
    const d = act(s2, 'DEDUCE', { suspect: 'lord_harmon', slot, claim: slot === 'method' ? 'how it was done' : slot === 'motive' ? 'why he did it' : 'he was there' });
    assert.equal(d.result.success, true, slot + ' ' + JSON.stringify(d.rejected || d.result));
  }
  const ok = act(s2, 'ACCUSE', { target: 'lord_harmon', evidence: ['c1', 'c2', 'c3'], reason: 'the writ, the means and the lie' });
  assert.equal(ok.ok, true, JSON.stringify(ok.rejected || ok.result));
  assert.equal(ok.result.arrested, true);
  assert.ok(s2.eventLog.some(e => e.type === 'LORD_FALLS' && /knows who really did it/i.test(e.payload.text)), 'the Lord is dragged off shouting he knows the culprit');
  ST.afterTurn(s2, 4);
  assert.equal(s2.pendingEnding, undefined, 'the verdict does not end Act I');
  assert.equal(s2.blast.active, true, 'it ignites Act II — The Blast');
  assert.ok(s2.eventLog.some(e => e.type === 'BLAST_IGNITES'));
  assert.ok(s2.showrunner.arbitrations.some(a => a.winner === 'story' && /powder keg/.test(a.topic)));
});

test('Act II — The Blast: stages fire, BLAST_ACT steering decides the outcome, the blast resolves into an ending, not before', () => {
  const s = mk(20005); s.meta.turn = 10; s.player.location = 'village_square';
  s.story.verdict = 'solved'; s.story.reason = 'evidence'; s.progress.murderSolved = true; s.characters[s.truth.killer_id].status = 'arrested';
  ST.afterTurn(s, 10);
  assert.equal(s.blast.active, true); assert.equal(s.blast.cause, 'solved'); assert.ok(s.blast.boss && s.blast.boss.name);
  // ignition turn itself: no tick event
  const t0 = Blast.tick(s, 10); assert.equal(t0.events.length, 0);
  // ride out via natural language -> maps to BLAST_ACT
  s.meta.turn = 11;
  const parsed = parseRules('I ride out of Elderglen before the blast takes the rest', s);
  assert.ok(parsed.some(i => i.tool === 'BLAST_ACT' && i.args.action === 'ride'), JSON.stringify(parsed));
  const r = act(s, 'BLAST_ACT', { action: 'ride' }); assert.equal(r.ok, true); assert.equal(s.blast.request, 'rode_out');
  s.meta.turn = 12; const t1 = Blast.tick(s, 12); assert.ok(t1.events.some(e => e.type === 'BLAST_STAGE' && e.payload.step === 1));
  s.meta.turn = 13; const t2 = Blast.tick(s, 13); assert.ok(t2.events.some(e => e.type === 'BLAST_BOSS'), 'the waking power appears at step 2');
  s.meta.turn = 14; const t3 = Blast.tick(s, 14); assert.ok(t3.events.some(e => e.type === 'BLAST_OUTCOME' && e.payload.outcome === 'rode_out'), JSON.stringify(t3.events.map(e => e.type)));
  assert.ok(s.pendingEnding && s.pendingEnding.reason === 'blast_rode_out');
  assert.equal(s.blast.active, false); assert.equal(s.blast.outcome, 'rode_out');
  assert.equal(defaultVerdict(s), 'solved');
  const fb = fallbackEnding(s); assert.match(fb.epilogue, /ride out|road|truth/i);
  assert.ok(endingFacts(s).blast && endingFacts(s).blast.outcome === 'rode_out', 'ending facts carry the blast');
  // a sheltered survivor with a beaten boss and rallied village earns 'ruled'
  const s2 = mk(20005); s2.meta.turn = 1; s2.story.verdict = 'solved'; s2.story.reason = 'evidence'; s2.progress.murderSolved = true; s2.characters[s2.truth.killer_id].status = 'arrested'; s2.meta.turn = 2; Blast.ignite(s2, 'solved');
  Blast.ensure(s2).flags.bossBeaten = true; Blast.ensure(s2).scores.rally = 2; Blast.ensure(s2).scores.help = 1; s2.player.hp = 80;
  s2.blast.startTurn = 1; for (const t of [2, 3]) { s2.meta.turn = t; Blast.tick(s2, t); }
  s2.meta.turn = 4; const out = Blast.tick(s2, 4); assert.equal(out.pendingEnding && out.pendingEnding.reason, 'blast_ruled');
  assert.equal(Blast.ensure(s2).outcome, 'ruled'); assert.equal(defaultVerdict(s2), 'solved');
  // hp 0 death is mechanics winning over the story
  const s3 = mk(20005); Blast.ensure(s3).active = true; Blast.ensure(s3).startTurn = 0; Blast.ensure(s3).step = 2; s3.meta.turn = 5; s3.player.hp = 0;
  s3.blast.boss = Blast.pickBoss(s3); const dead = Blast.tick(s3, 5);
  assert.equal(dead.pendingEnding && dead.pendingEnding.reason, 'blast_died'); assert.equal(defaultVerdict(s3), 'fallen');
});

test('chapters actually plan: SET_CHAPTER_PLAN feeds the next beat sheet; failures are retried, logged as arbitration and never disguised', async () => {
  const s = mk(20005); s.meta.sessionId = 'v4-ch'; s.meta.turn = 10; s.meta.turnsPerChapter = 10;
  let seen = null;
  const client = { async call(req) { seen = req; return { json: { commands: [
    { tool: 'WRITE_CHAPTER', args: { title: 'Chapter 4: The Salted Road', summary: 'The stranger followed a false chit to the lane.', highlights: ['false lead exposed'], teaser: 'A witness waits by the well.' } },
    { tool: 'SET_CHAPTER_PLAN', args: { beats: [{ title: 'The witness by the well', goal: 'Let the witness be approached at a price.' }, { title: 'A door left open', goal: 'Force the culprit to react.' }] } }
  ] } }; } };
  const res = await runChapterAgent({ state: s, client });
  assert.ok(seen && seen.timeoutMs >= 15000, 'chapter call gets a real timeout: ' + (seen && seen.timeoutMs));
  assert.equal(res.chapter.number, 1, 'numbering follows chapters.length, not a skipped floor(turn/10) index');
  assert.equal(res.chapter.title, 'The Salted Road'); assert.equal(res.chapter.writtenBy, 'llm');
  assert.ok(SR.ensurePlan(s).beats.some(b => b.title === 'The witness by the well'), 'chapter plan became the active beat sheet');
  assert.ok(s.showrunner.arbitrations.some(a => a.winner === 'story' && /chapter agent set the next chapter plan/.test(a.topic)));
  assert.match(s.chronicle.storySoFar, /false chit/);
  // failure path: retries twice, uses explicit fallback, records mechanics win
  const s2 = mk(20005); s2.meta.sessionId = 'v4-ch2'; s2.meta.turn = 10;
  let attempts = 0;
  const bad = { async call() { attempts++; throw new Error('upstream timeout'); } };
  const res2 = await runChapterAgent({ state: s2, client: bad });
  assert.equal(attempts, 2, 'the chapter call is retried');
  assert.equal(res2.chapter.writtenBy, 'fallback'); assert.match(res2.chapter.error, /upstream timeout/);
  assert.ok(res2.chapter.title.length <= 48 && !/^Chapter \d/i.test(res2.chapter.title), 'fallback title is compact and not double-prefixed: ' + res2.chapter.title);
  assert.ok(s2.showrunner.arbitrations.some(a => a.winner === 'mechanics' && /chapter drafting failed/.test(a.topic)));
  assert.ok(SR.ensurePlan(s2).beats.length >= 3, 'fallback beats still plan the next chapter');
  assert.match(SYSTEM_CHAPTER(s), /SET_CHAPTER_PLAN/);
});

test('ending agent: generous timeout + retries, rich book-like facts (prelude, blast, chronicle), explicit fallback on failure', async () => {
  const s = mk(20005); s.meta.sessionId = 'v4-end'; s.meta.turn = 18;
  s.story.verdict = 'solved'; s.story.reason = 'evidence'; s.progress.murderSolved = true; s.characters[s.truth.killer_id].status = 'arrested';
  s.endingReason = { reason: 'blast_rode_out', text: 'You rode out while the village broke behind you.' };
  s.blast = Object.assign(Blast.ensure(s), { active: false, outcome: 'rode_out', outcomeText: 'You ride out while the village breaks behind you.', boss: Blast.pickBoss(s), scores: { fight: 0, rally: 0, bargain: 0, ride: 1, hide: 0, help: 0 }, actions: [{ turn: 18, kind: 'ride' }] });
  s.endingReason.reason = 'blast_rode_out';
  s.meta.phase = 'ending';
  let seen = null;
  const client = { async call(req) { seen = req; return { json: { commands: [
    { tool: 'SET_VERDICT', args: { verdict: 'solved' } },
    { tool: 'SET_FATE', args: { npc: s.truth.killer_id, fate: s.truth.killer_id + ' was taken from the hall in chains.' } },
    { tool: 'WRITE_EPILOGUE', args: { title: 'The Road South', paragraphs: ['The truth was named at last.', 'The blast took the keep roof and a good part of the square.', 'The stranger rode south with the truth and no home.'] } }
  ] } }; } };
  const res = await runEndingAgent({ state: s, client });
  assert.ok(seen && seen.maxTokens >= 1200 && seen.timeoutMs >= 30000, 'ending call has a real budget: ' + JSON.stringify({ maxTokens: seen && seen.maxTokens, timeout: seen && seen.timeoutMs }));
  const facts = res.facts || {};
  assert.ok(facts.prelude && facts.prelude.events.length >= 6, 'facts carry the prelude');
  assert.ok(facts.blast && facts.blast.outcome === 'rode_out', 'facts carry the blast');
  assert.ok(facts.arbitration && facts.arbitration.total >= 0);
  assert.equal(res.ending.writtenBy, 'llm'); assert.equal(res.ending.title, 'The Road South'); assert.equal(res.ending.verdict, 'solved');
  // failure: retry twice then explicit fallback, logged
  const s2 = mk(20005); s2.meta.sessionId = 'v4-end2'; s2.meta.phase = 'ending'; s2.story.verdict = 'solved'; s2.progress.murderSolved = true; s2.endingReason = { reason: 'blast_died', text: 'The blast takes you.' };
  s2.blast = Object.assign(Blast.ensure(s2), { active: false, outcome: 'died', outcomeText: 'The blast takes you. Elderglen will tell it for years.', boss: Blast.pickBoss(s2) });
  let n = 0; const bad = { async call() { n++; const e = new Error('timeout'); throw e; } };
  const r2 = await runEndingAgent({ state: s2, client: bad });
  assert.equal(n, 2, 'ending retried');
  assert.equal(r2.ending.failed, true); assert.equal(r2.ending.writtenBy, 'fallback');
  assert.equal(r2.ending.verdict, 'fallen', 'the blast death cannot be talked into a solved verdict');
  assert.ok(s2.showrunner.arbitrations.some(a => a.winner === 'mechanics' && /ending call failed/.test(a.topic)));
});

test('active-scene dialogue is sequential: the target answers the player, then the next speaker hears that answer', async () => {
  const s = mk(20005); s.player.location = 'tavern'; s.meta.turn = 4;
  s.characters.mira.location = 'tavern'; s.characters.bram.location = 'tavern'; s.characters.igan.location = 'stables';
  s.eventLog.push({ id: 'evt_say_p', turn: 4, type: 'SAY', actor: 'player', targets: ['mira'], location: 'tavern', payload: { text: 'Mira, what did you see at the hearth?', target: 'mira' } });
  const successes = [
    { id: 'bram', commands: [{ tool: 'SAY', args: { text: 'Draft Bram line about the bar.' } }, { tool: 'WORK', args: {} }], affect_deltas: {}, rejected: [] },
    { id: 'mira', commands: [{ tool: 'SAY', args: { text: 'Draft Mira line about cups.' } }], affect_deltas: {}, rejected: [] },
    { id: 'igan', commands: [{ tool: 'SAY', args: { text: 'Igan is not here.' } }], affect_deltas: {}, rejected: [] }
  ];
  for (const id of ['bram', 'mira', 'igan']) s.agentSessions[id].history.push({ turn: 4, observation: {}, commands: successes.find(x => x.id === id).commands, affect_deltas: {} });
  const order = chooseDialogueOrder(s, successes);
  assert.deepEqual(order.order, ['mira', 'bram'], 'target first, absent Igan excluded, capped to present speakers with drafts');
  const calls = [];
  const client = { async call(req) { calls.push(req); const u = JSON.parse(req.user); const id = req.agent.replace('voice:', '');
    if (id === 'mira') return { json: { speak: true, text: 'I saw a lantern and a cloak, and I will not say whose.' } };
    if (id === 'bram') return { json: { speak: true, text: 'That is enough out of you, Mira. Another word and the bar closes early.' } };
    return { json: { speak: false } }; } };
  await refineSceneDialogue({ state: s, client, successes, rollPacket: rp(s), turn: 4 });
  assert.equal(calls.length, 2, 'only present speakers with a draft are voiced');
  const u1 = JSON.parse(calls[0].user), u2 = JSON.parse(calls[1].user);
  assert.equal(calls[0].agent, 'voice:mira');
  assert.ok(u1.transcript.some(t => t.speaker === 'player' && /what did you see/.test(t.text)), 'Mira hears the player');
  assert.equal(u2.transcript.some(t => /lantern and a cloak/.test(t.text)), true, 'Bram hears Mira\'s answer');
  assert.equal(u2.transcript.some(t => /Draft Mira/.test(t.text)), false, 'the raw draft is not what the next speaker hears');
  assert.match(successes.find(x => x.id === 'mira').commands[0].args.text, /lantern and a cloak/);
  assert.ok(successes.find(x => x.id === 'bram').commands.some(c => c.tool === 'SAY' && /Another word/.test(c.args.text)));
  const hist = s.agentSessions.mira.history[0]; assert.match(hist.commands[0].args.text, /lantern and a cloak/, 'history stores the re-voiced line');
  // start agent: canon clue/mystery commands are rejected from the creative pass; opening is kept
  const s2 = mk(20005); s2.meta.sessionId = 'v4-start'; const pre = s2.clues.find(c => c.id === 'c2').fragment;
  const fakeStart = { async call() { return { json: { commands: [
    { tool: 'SET_PLAYER_SKILLS', args: { observation: 2, charm: 1, stealth: 1, combat: 1 } },
    { tool: 'SET_OPENING', args: { text: 'The Ram is loud with debts and the square is loud with the Lord\'s name.' } },
    { tool: 'SET_CLUE_TEXT', args: { clues: [{ id: 'c2', fragment: 'A nightshade bottle from the Ram.', detail: 'Contradicts the case.' }] } },
    { tool: 'SET_MYSTERY', args: { motive: 'A different motive', method: 'nightshade' } }
  ] } }; } };
  await runStartAgent({ state: s2, client: fakeStart });
  assert.match(s2.opening, /loud with debts/);
  assert.equal(s2.clues.find(c => c.id === 'c2').fragment, pre, 'clue coherence protected from Start Agent rewrites');
  assert.match(SYSTEM_START(s2.config), /the key MUST be "extras"/);
  // arbitration ledger records both directions and emits event types
  const ev1 = SR.arbitrate(s2, 'story', 'story took a turn', 'test'); const ev2 = SR.arbitrate(s2, 'mechanics', 'mechanics held', 'test');
  assert.equal(ev1.type, 'STORY_OVER_MECHANICS'); assert.equal(ev2.type, 'MECHANICS_OVER_STORY');
  const counts = SR.arbitrationCounts(s2); assert.ok(counts.story >= 1 && counts.mechanics >= 1);
});

test('plain style guard: every prose prompt bans poetic slop and the Kojima/other director bibles give direct examples', () => {
  const s = mk(20005, { godEntity: 'Hideo Kojima' });
  const b = SR.directorBibleFor(s);
  assert.match(b.style, /direct/i); assert.doesNotMatch(b.style, /self-aware|manifestos|memes/i);
  assert.doesNotMatch(b.sample, /like a |as though|held breath/i);
  const dir = SYSTEM_DIRECTOR(s);
  assert.match(dir, /WRITE PLAINLY/); assert.match(dir, /Do NOT use metaphors/); assert.match(dir, /plain, direct/i);
  assert.match(SYSTEM_CHARACTER(s, s.characters.mira), /Speak plainly and directly/);
  assert.match(SYSTEM_START(s.config), /No metaphors/);
  assert.match(SYSTEM_CHAPTER(s), /no metaphors/i);
  assert.match(SYSTEM_ENDING(s), /Do NOT use metaphors/); assert.match(SYSTEM_ENDING(s), /plain, direct prose/i);
  assert.doesNotMatch(SR.ensure(s).cards.mira.voice.sample, /held breath|like a |as though/i);
  for (const k of ['Zeus', 'Hermes', 'Ares', 'Hades']) { const bb = SR.bibleFor(k, 1); assert.doesNotMatch(bb.style + ' ' + bb.sample, /self-aware|manifesto|held breath|like a /i, k); }
});
