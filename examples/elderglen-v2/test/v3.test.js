'use strict';
// V3 overhaul tests: no shopping list, organic casino social actions, interpretable deduction theory,
// and a village that acts on its own.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../engine/world.js');
const CP = require('../engine/counterplay.js');
const D = require('../engine/deduction.js');
const Social = require('../engine/social.js');
const LW = require('../engine/lifeworld.js');
const { executeTool } = require('../engine/commit.js');
const { buildRollPacket } = require('../engine/rng.js');
const { parseRules } = require('../agents/intent.js');

function mk(seed = 41006, cfg = {}) {
  const s = W.createSkeleton({ maxChars: 6, seed, persona: 'a detective', godEntity: 'Hermes', difficulty: 'standard', ...cfg });
  s.agentSessions = {}; for (const id of s.roster) s.agentSessions[id] = { history: [] };
  s.meta.sessionId = 'v3-' + seed; s.meta.turn = 3; s.visual.timeOfDay = 'morning'; s.story.time = 'day'; s.story.gatesOpen.forest = s.story.gatesOpen.forest || 'daylight';
  CP.ensure(s); D.ensure(s); Social.ensure(s); LW.ensure(s);
  return s;
}
function rp(s, actor = 'player', rolls = {}) { const p = buildRollPacket(s.meta.seed, Math.max(1, s.meta.turn || 1), [actor, ...s.roster]); for (const [k, v] of Object.entries(rolls)) if (p.actors[actor]) p.actors[actor][k] = v; return p; }
function act(s, tool, args, rolls = {}, actor = 'player') { return executeTool(s, actor, tool, args, { rollPacket: rp(s, actor, rolls), used: {} }); }
function verify(s, id) { const c = s.clues.find(x => x.id === id); c.found = true; c.verified = true; c.raw = false; c.state = 'found'; return c; }
function killOf(s) { return s.truth.killer_id; }

test('no shopping list: public view hides unfound clues, locations/categories, witness name, lead ledger and thresholds; only organic notes are shown', () => {
  const s = mk(41006);
  const view = W.publicView(s);
  assert.ok(!('leads' in view.casework), 'no lead ledger');
  assert.ok(Array.isArray(view.casework.notebook) && view.casework.notebook.length >= 2, 'notebook carries what was publicly said');
  assert.ok(view.story.clues.every(c => c.found), 'only found clues are exposed');
  assert.equal(view.story.case.witnessHint, 'Someone in the village saw something — and is afraid to speak.');
  const raw = JSON.stringify({ story: view.story, cw: { raw: view.casework.raw, verified: view.casework.verified, lost: view.casework.lost } });
  assert.ok(!/Still out there|somewhere in|accuse needs|mira saw something/i.test(raw), 'no unfound-location/category/name leak: ' + raw.slice(0, 200));
  assert.ok(!JSON.stringify(view.cluesFound || []).includes('definitive'), 'no meta category labels on evidence');
});

test('search needs context from the notebook: blind search is noisy (1 clue, heat), focused search uses learned words (2 clues, clean)', () => {
  const s = mk(41006); s.player.location = 'forest';
  assert.equal(D.hasContext(s, 'the clearing near the trees'), false);
  const blind = act(s, 'SEARCH', { target: 'the trees', detail: 'search the trees' }, { observation: 1 });
  assert.equal(blind.result.lead, false); assert.equal(blind.result.found.length, 1); assert.ok(s.player.heat > 0);
  const s2 = mk(41006); s2.player.location = 'forest'; const h0 = s2.player.heat;
  D.addNote(s2, 'A fishwife talked about the clearing and a cart track in the trees.', { keywords: ['clearing', 'cart', 'track', 'trees'] });
  const focused = act(s2, 'SEARCH', { target: 'the clearing and the cart track', detail: 'search the clearing for the cart track' }, { observation: 1 });
  assert.equal(focused.result.lead, true); assert.equal(focused.result.found.length, 2); assert.equal(s2.player.heat, h0);
  assert.ok(D.ensure(s2).notes.some(n => /Evidence noted/.test(n.text)), 'clue discovery writes an organic notebook line');
});

test('social casino: generic help/chat has patience and cannot be ground; tailored initiative, leverage and deals drive great/ok/snag/backfire with real consequences', () => {
  const s = mk(41006); const mira = s.characters.mira; s.player.location = mira.location;
  // generic "help" works once at best; repeated generic approaches lose patience and sour
  let outcomes = [];
  for (let t = 3; t < 9; t++) { s.meta.turn = t; const soc = Social.resolve(s, { targetId: 'mira', tool: 'HELP', text: 'I help you with whatever.', turn: t }); outcomes.push(soc.outcome); }
  assert.ok(outcomes.includes('snag') || outcomes.includes('backfire'), 'generic grinding gets snags/backfires: ' + outcomes.join(','));
  assert.ok((s.social.patience.mira || 0) >= 2, 'patience accumulates on generic help');
  // tailored to her actual want (freedom/a way out) with initiative changes the odds
  const s2 = mk(41006); const generic = Social.resolve(s2, { targetId: 'mira', tool: 'SAY', text: 'Nice weather today, is it not?', turn: 2 });
  assert.equal(generic.result.tailored, false);
  const sT = mk(41006); const tailored = Social.resolve(sT, { targetId: 'mira', tool: 'SAY', text: 'I can get you a cart seat south and passage out of Elderglen — a real start away from this bar.', turn: 3 });
  assert.equal(tailored.result.tailored, true);
  assert.ok(tailored.result.chance > generic.result.chance + 15, 'tailored chance much higher: ' + tailored.result.chance + ' vs ' + generic.result.chance);
  // a great outcome can make the witness talk or hand over a clue; backfire raises suspicion/heat/rumour/ban
  let sawBackfire = false, sawGain = false;
  for (let seed = 41000; seed < 41020 && (!sawBackfire || !sawGain); seed++) {
    for (let t = 1; t < 18 && (!sawBackfire || !sawGain); t++) {
      const st = mk(seed); const w = Social.ensure(st); w.counters = t * 7; st.meta.turn = t;
      st.characters.mira.location = st.player.location;
      const text = (t % 2) ? 'I can get you a cart seat south and passage out of Elderglen — a real start away from this bar.' : 'You are a fool and this bar is a cage; I will expose you.';
      const soc = Social.resolve(st, { targetId: 'mira', tool: 'SAY', text, turn: t });
      if (soc.outcome === 'backfire') {
        sawBackfire = true;
        assert.ok((st.player.heat || 0) > 0 || (st.characters.mira.affect.suspicion || 0) > 0.1);
        assert.ok((w.banUntil.mira || 0) > t, 'backfire can bar the NPC for a while');
        assert.ok(st.eventLog.some(e => e.type === 'RUMOR'), 'backfire spreads a warning rumour');
      }
      if ((soc.outcome === 'great' || soc.outcome === 'ok') && (soc.result && (soc.result.clueId || soc.result.witnessSpoke))) sawGain = true;
    }
  }
  assert.ok(sawBackfire, 'casino has backfires'); assert.ok(sawGain, 'casino has positive developments (clue or testimony or note)');
});

test('witness must be earned through initiative: generic chat does not break them, a tailored/great opening does', () => {
  const s = mk(41006); const mira = s.characters.mira; s.player.location = mira.location;
  // generic help/socialize several turns: Mira does not just hand over her testimony
  for (let t = 3; t < 9; t++) { s.meta.turn = t; try { act(s, 'STORY_SOCIAL', { target: 'mira', act: 'socialize', text: 'I help with the trays and say I mean to earn your trust.' }); } catch { /* ignore */ } }
  const brokeByGrind = !!(s.story.witnessBroken && s.story.witnessBroken.mira);
  // tailored freedom offer can break her
  let brokeTailored = false;
  for (let t = 20; t < 34 && !brokeTailored; t++) {
    const st = mk(41006); st.meta.turn = t; const m = st.characters.mira; st.player.location = m.location; Social.ensure(st).counters = t * 3;
    const soc = Social.resolve(st, { targetId: 'mira', tool: 'SAY', text: 'I can buy you a cart seat south — a real start and freedom away from the Ram. Tell me what you saw.', turn: t });
    if (soc.witnessSpoke || (st.story.witnessBroken && st.story.witnessBroken.mira)) brokeTailored = true;
  }
  assert.equal(brokeByGrind, false, 'generic grind does not guarantee the witness');
  assert.equal(brokeTailored, true, 'initiative can earn the testimony');
});

test('deduction: no theory without verified support; presence/method/motive need interpreting the right evidence; wrong leaps cost credibility and heat', () => {
  const s = mk(41006); const killer = killOf(s);
  // too early: nothing verified
  const tooEarly = D.deduce(s, { suspectId: killer, slot: 'presence', claim: 'they were there' });
  assert.equal(tooEarly.ok, false); assert.match(tooEarly.why, /lack verified traces|verified/);
  // wrong suspect leap is a public error
  const innocent = Object.keys(s.characters).find(id => id !== killer && s.characters[id].role === 'core');
  const c0 = D.ensure(s).credibility, h0 = s.player.heat;
  const wrong = D.deduce(s, { suspectId: innocent, slot: 'presence', claim: innocent + ' was there' });
  assert.equal(wrong.success, false); assert.equal(D.ensure(s).credibility, c0 - 1); assert.ok(s.player.heat > h0);
  assert.ok((wrong.events || []).some(e => e.type === 'FALSE_DEDUCTION'));
  // verify c1,c2,c3 and have the witness speak quietly; then all three insights can be formed
  ['c1', 'c2', 'c3'].forEach(id => verify(s, id));
  s.characters.mira.location = 'village_square'; s.story.witnessBroken.mira = true; s.meta.turn = 6; CP.ensure(s).nextSabotageTurn = 99; CP.afterTurn(s, 6);
  assert.equal(D.theoryComplete(s, killer), false);
  const pres = D.deduce(s, { suspectId: killer, slot: 'presence', claim: killer + ' was there' });
  assert.equal(pres.success, true);
  const meth = D.deduce(s, { suspectId: killer, slot: 'method', claim: 'this is how it was done' });
  assert.equal(meth.success, true);
  assert.equal(D.theoryComplete(s, killer), false, 'motive still missing');
  const mot = D.deduce(s, { suspectId: killer, slot: 'motive', claim: 'this is why they did it' });
  assert.equal(mot.success, true);
  assert.equal(D.theoryComplete(s, killer), true);
  assert.ok(D.ensure(s).insights.every(i => i.text.length > 60 && /fit it together|how it was done|why|silenced/i.test(i.text)), 'insight texts read like detective realisations');
  // parser maps natural language to DEDUCE
  const p = parseRules('I deduce that Bram did it — I can show how the cellar hatch and the threads fit together, evidence c1 and c2', s);
  assert.ok(p.some(i => i.tool === 'DEDUCE'));
});

test('living world: the village moves without the player — agendas fire, NPCs move, notes appear, culprit plants a decoy proactively, all deterministic by seed', () => {
  const s = mk(74431); const events = [];
  for (let t = 1; t <= 12; t++) { s.meta.turn = t; const out = LW.tick(s, t); for (const e of out.events) events.push(e); }
  const kinds = events.filter(e => e.type === 'WORLD').map(e => e.payload.kind);
  assert.ok(kinds.includes('mira_errand'), 'Mira gets out from under Bram: ' + kinds.join(','));
  assert.ok(kinds.includes('lord_writ'), 'the Lord posts a writ');
  assert.ok(kinds.includes('lady_intrigue'), 'the Lady moves letters');
  assert.ok(kinds.includes('igan_brawl'), 'Igan and Bram brawl, creating a diversion');
  assert.ok(kinds.includes('elyra_forest'), 'Elyra goes into the forest');
  assert.ok(kinds.includes('killer_move'), 'the culprit moves unprompted');
  assert.ok(s.lifeworld.diversionTurn || s.lifeworld.flags.lordWrit);
  const w = LW.ensure(s); assert.ok(w.news.length > 0);
  // deterministic replay on a second identical state
  const s2 = mk(74431); const ev2 = []; for (let t = 1; t <= 12; t++) { s2.meta.turn = t; ev2.push(...LW.tick(s2, t).events.map(e => e.type === 'WORLD' ? e.payload.kind : e.type)); }
  assert.deepEqual(ev2, events.map(e => e.type === 'WORLD' ? e.payload.kind : e.type), 'world schedule is seeded/deterministic');
});

test('full turn loop: world events, social outcomes and deduction flow through playTurn without a checklist', async () => {
  const { playTurn } = require('../engine/turn.js');
  const s = mk(74431); s.meta.turn = 0; s.visual.timeOfDay = 'night';
  const client = { async call(req) {
    if (req.kind === 'character') return { json: { commands: [{ tool: 'WORK', args: { activity: 'keeping busy' } }], affect_deltas: {} } };
    if (req.kind === 'director') return { json: { narration: 'The village goes about its business.', commands: [] } };
    return { json: {} };
  } };
  let res;
  for (let i = 0; i < 6; i++) res = await playTurn(s, { action: i === 0 ? 'I ask Mira what she saw at the cellar hatch — I can offer her a way out and a cart seat south.' : 'I wait and watch the village.', client });
  assert.equal(res.ok, true);
  assert.ok(res.events.some(e => e.type === 'WORLD'), 'world events appear in the turn report');
  assert.ok(res.view.casework.world && res.view.casework.world.news.length > 0);
  assert.ok(res.view.casework.notebook && res.view.casework.notebook.length > 0);
  assert.ok(!('leads' in res.view.casework));
});
