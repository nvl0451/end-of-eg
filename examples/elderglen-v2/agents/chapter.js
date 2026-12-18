// Chapter Agent v4: chronicler + plotter. Turns the completed chapter's structured events into a chapter card,
// plans the NEXT chapter's beats (fed to Director / Showrunner), and queues an optional director beat + atmosphere.
// Reliable: 2 attempts, generous timeout, usage entry, and no silent pretending that a fallback card was written by the model.
'use strict';
const { validateToolCall, catalogFor } = require('../engine/registry.js');
const { executeDirectorTool } = require('../engine/commit.js');
const { patchVisual } = require('../engine/visual.js');
const { appendEvent, str } = require('../engine/world.js');
const SR = require('../engine/showrunner.js');
const Blast = require('../engine/blast.js');

const SYSTEM_CHAPTER = (state) => {
  const menu = catalogFor('chapter').map(t => t.name + (t.required.length ? '(' + t.required.join(',') + ')' : '')).join(' ');
  return `You are the CHAPTER AGENT — chronicler and plotter — of ELDERGLEN. A chapter of the living mystery has just ended. You do two jobs in ${state.config.language || 'English'}:
1) WRITE_CHAPTER: title (<= 6 words, a short descriptive phrase, do NOT prefix "Chapter N:"), summary (2–4 plain past-tense sentences naming what actually happened and to whom), highlights (2–4 short strings), teaser (1 sentence stating what question or danger comes next). Write plainly: no metaphors, no rhetorical flourishes. Never reveal hidden truth the player has not learned; never contradict the digest.
2) SET_CHAPTER_PLAN: beats (3–5 objects {title, goal}) that give the NEXT chapter its shape: the active beat sheet the Director and village play toward (not a checklist shown to the player). State each goal in plain language: what should surface, which pressure turns, what choice or collision should be forced. Tie them to unresolved stakes in the digest — a dead witness, a debt, a trial, the laughing killer, the powder keg. If blast.active is true, plan the next beats of the explosion.
Allowed tools: ${menu}. Return ONLY JSON: {"commands":[{"tool":"...","args":{}}]}`;
};

function chapterDigest(state, number) {
  const from = (number - 1) * state.meta.turnsPerChapter + 1, to = number * state.meta.turnsPerChapter;
  const recent = (state.recent || []).filter(r => r.turn >= from && r.turn <= to || (state.recent || []).length <= 4 && r.turn >= 1).slice(-6).map(r => ({ turn: r.turn, location: r.loc, narration: r.narration }));
  const events = state.eventLog.filter(e => e.turn >= from && e.turn <= to && e.type !== 'WAIT').map(e => ({ turn: e.turn, type: e.type, actor: e.actor, targets: e.targets, location: e.location, text: e.payload && (e.payload.text || e.payload.fragment || '') ? str(e.payload.text || e.payload.fragment, 150) : undefined })).slice(-36);
  const sr = SR.ensure(state); const plan = SR.ensurePlan(state);
  const cs = state.case || {}; const story = state.story || {};
  return {
    chapter: number, turns: [from, to],
    player: { identity: state.player.identity, location: state.player.location, hp: state.player.hp, heat: state.player.heat, suspicion: state.player.suspicion },
    publicCase: { victim: cs.truth && cs.truth.victim && cs.truth.victim.alias, occupation: cs.truth && cs.truth.victim && cs.truth.victim.occupation, site: cs.murder && cs.murder.placeLabel, publicNote: cs.publicCaseNote || null, verdict: story.verdict || null },
    progress: state.progress, flags: state.flags, cluesFound: (state.clues || []).filter(c => c.found).map(c => ({ id: c.id, fragment: str(c.fragment, 90), verified: !!c.verified, falseLead: !!c.falseLead, plantedExposed: !!c.plantedExposed })),
    characters: (state.roster || []).map(id => { const c = state.characters[id]; return { id, name: c.name, status: c.status, location: c.location, trust: c.affect && c.affect.trust, mode: c.mode }; }),
    preludeSummary: sr.prelude && sr.prelude.summary,
    storySoFar: (state.chronicle && state.chronicle.storySoFar) || '',
    plan: { act: plan.act, beats: (plan.beats || []).map(b => ({ title: b.title, goal: b.goal, done: !!b.done })), completed: (plan.completed || []).slice(-8) },
    blast: Blast.publicView(state), arbitration: SR.arbitrationCounts(state),
    recentNarrations: recent, events, threads: state.threads, clocks: state.clocks
  };
}

function fallbackChapter(state, number, digest) {
  if (!digest || !digest.turns) { try { digest = chapterDigest(state, number); } catch { digest = { turns: [1, state.meta.turnsPerChapter || 10] }; } }
  const site = state.case && state.case.murder && state.case.murder.placeLabel;
  const victim = state.case && state.case.truth && state.case.truth.victim && state.case.truth.victim.alias;
  const found = (state.clues || []).filter(c => c.found);
  const spoken = Object.keys((state.story && state.story.witnessBroken) || {}).filter(k => state.story.witnessBroken[k]);
  const down = (state.roster || []).filter(id => state.characters[id].status !== 'alive').map(id => state.characters[id].name + ' (' + state.characters[id].status + ')');
  const part = number === 1 ? 'What the stranger found' : state.blast && state.blast.active ? 'While the village burns' : 'What the village hid';
  const title = (number === 1 && site ? (part + ' at ' + site.replace(/^the /i, '')) : part).slice(0, 48).trim();
  const sentences = [];
  sentences.push(`Turns ${digest.turns[0]}–${digest.turns[1]} in Elderglen: the stranger ${found.length ? 'put ' + found.length + ' piece' + (found.length === 1 ? '' : 's') + ' of the ' + (victim || 'murder') + ' case on the table' : 'asked questions in a village that did not want them'}.`);
  if (spoken.length) sentences.push('A witness finally spoke: ' + spoken.map(id => state.characters[id] ? state.characters[id].name : id).join(', ') + '.');
  if (down.length) sentences.push('The village already counts its losses: ' + down.join(', ') + '.');
  if (state.blast && state.blast.active) sentences.push('The powder keg has caught, and something old is stirring under the noise.');
  return { title: title.slice(0, 60), summary: sentences.join(' ').slice(0, 700), highlights: [found.length + ' clues in hand', spoken.length ? spoken.length + ' witness(es) speaking' : 'no witness yet'], teaser: state.blast && state.blast.active ? 'The blast is not done with the village.' : 'Someone is still lying.' };
}
function fallbackBeats(state) {
  const plan = SR.ensurePlan(state); const open = (plan.beats || []).filter(b => !b.done).map(b => ({ title: b.title, goal: b.goal }));
  const bid = state.blast || null;
  if (bid && bid.active) return [
    { title: 'The square splits', goal: 'Force the village to choose sides while the blast spreads; an old debt or writ becomes a weapon.' },
    { title: 'What the ash hides', goal: 'Bring the waking power into the open and make the player face it.' },
    { title: 'The last road out', goal: 'Force the player\'s final choice: ride, rule, bargain or be buried.' }
  ];
  return open.length ? open : [
    { title: 'The loose thread', goal: 'Let the next real trace or testimony surface, at a cost of initiative.' },
    { title: 'The village answers', goal: 'Make the culprit or a faction push back visibly.' },
    { title: 'A door opens', goal: 'Reveal what was behind the ward, the gate or the locked cellar.' },
    { title: 'The reckoning', goal: 'Force the player toward forming a complete theory or making a public choice.' }
  ];
}

async function runChapterAgent({ state, client, force = false }) {
  const num = ((state.chronicle && state.chronicle.chapters.length) || 0) + 1;
  if (num > 6) return null;
  const digest = chapterDigest(state, num);
  let commands = [], failed = false, error = null, entry = null;
  const timeout = Math.max(4000, Number(process.env.EG_CHAPTER_TIMEOUT_MS) || 15000);
  if (client) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await client.call({ kind: 'chapter', agent: 'chapter', system: SYSTEM_CHAPTER(state), user: JSON.stringify(digest), maxTokens: 900, temperature: 0.75, timeoutMs: timeout, maxRetries: 0, sessionKey: state.meta.sessionId + ':chapter:' + num, reasoningEffort: 'none' });
        if (res && res.entry) entry = res.entry;
        const raw = res && res.json && typeof res.json === 'object' ? res.json : {};
        commands = Array.isArray(raw.commands) ? raw.commands.slice(0, 5) : [];
        if (commands.length) { failed = false; error = null; break; }
        failed = true; error = 'empty chapter response';
      } catch (e) { failed = true; error = str(e && e.message ? e.message : String(e), 200); }
    }
  } else { failed = true; error = 'no client'; }
  const valid = [], rejected = [];
  for (const cmd of commands) {
    const v = validateToolCall(cmd, 'chapter');
    if (!v.ok) { rejected.push({ tool: cmd && (cmd.tool || cmd.op), reason: v.reason }); continue; }
    valid.push({ tool: v.name, args: v.args });
  }
  const chapter = { number: num, title: '', summary: '', highlights: [], teaser: '', planned: false, writtenBy: 'fallback' };
  let queued = null, visualCues = [], events = [], nextBeats = null;
  for (const cmd of valid) {
    if (cmd.tool === 'WRITE_CHAPTER') {
      const a = cmd.args;
      chapter.title = str(a.title, 80).replace(/^chapter\s*\d+\s*[:.\-–—]\s*/i, '').trim() || chapter.title;
      chapter.summary = str(a.summary, 700) || chapter.summary;
      chapter.highlights = Array.isArray(a.highlights) ? a.highlights.map(x => str(x, 120)).filter(Boolean).slice(0, 4) : chapter.highlights;
      chapter.teaser = str(a.teaser, 200) || chapter.teaser;
      if (chapter.title) chapter.writtenBy = 'llm';
    } else if (cmd.tool === 'SET_CHAPTER_PLAN') {
      const rawBeats = Array.isArray(cmd.args.beats) ? cmd.args.beats : [];
      const beats = rawBeats.map((b, i) => typeof b === 'string' ? { id: 'beat_' + (i + 1), title: b.slice(0, 60), goal: b } : { id: String(b.id || ('beat_' + (i + 1))).slice(0, 24), title: str(b.title || b.intent || b, 70), goal: str(b.goal || b.intent || '', 240) }).filter(b => b.title).slice(0, 6);
      if (beats.length) nextBeats = beats;
    } else if (cmd.tool === 'QUEUE_NEXT_BEAT') {
      const dv = validateToolCall(cmd.args.command || {}, 'director');
      if (dv.ok) { queued = { tool: dv.name, args: dv.args }; state.queuedBeats = state.queuedBeats || []; state.queuedBeats.push(queued); }
      else rejected.push({ tool: 'QUEUE_NEXT_BEAT', reason: 'invalid queued director command: ' + dv.reason });
    } else if (cmd.tool === 'SET_CHAPTER_ATMOSPHERE') {
      const cues = patchVisual(state, cmd.args);
      visualCues.push(...cues);
    }
  }
  if (!chapter.title) { const fb = fallbackChapter(state, num, digest); chapter.title = fb.title; chapter.summary = fb.summary; chapter.highlights = fb.highlights; chapter.teaser = fb.teaser; }
  if (!chapter.summary) chapter.summary = fallbackChapter(state, num, digest).summary;
  if (!chapter.highlights.length) chapter.highlights = [((state.clues || []).filter(c => c.found).length + ' clues in hand')];
  if (!chapter.teaser) chapter.teaser = 'Someone in the village is still lying.';
  const blastActive = !!(state.blast && state.blast.active);
  if (blastActive) {
    const beats = nextBeats && nextBeats.length ? nextBeats : fallbackBeats(state);
    SR.setPlan(state, beats, { act: 'blast', chapter: num + 1, note: nextBeats ? 'Chapter agent planned the blast beats.' : 'Fallback blast beats.' });
    chapter.planned = true;
  } else if (nextBeats && nextBeats.length) {
    SR.setPlan(state, nextBeats, { act: 'fuse', chapter: num + 1, note: 'Chapter agent planned the next chapter.' });
    chapter.planned = true; chapter.planBeats = nextBeats.map(b => b.title);
    const arb = SR.arbitrate(state, 'story', 'chapter agent set the next chapter plan', nextBeats.map(b => b.title).join(' / ').slice(0, 180)); if (arb) appendEvent(state, arb);
  } else if (failed) {
    const beats = fallbackBeats(state); SR.setPlan(state, beats, { act: 'fuse', chapter: num + 1, note: 'Fallback beats after the chronicler call failed.' });
    const arb2 = SR.arbitrate(state, 'mechanics', 'chapter drafting failed — deterministic card and beats used', 'the LLM chapter call failed after retries (' + (error || 'unknown') + '); the fallback card took over');
    if (arb2) appendEvent(state, arb2);
  } else {
    const beats = fallbackBeats(state); SR.setPlan(state, beats, { act: 'fuse', chapter: num + 1, note: 'Fallback beats (no plan returned).' });
  }
  if (failed) { chapter.error = error; chapter.writtenBy = 'fallback'; }
  state.chronicle.chapters.push(chapter);
  state.chronicle.storySoFar = chapter.summary.slice(0, 500);
  state.meta.chapter = num + 1;
  const ev = appendEvent(state, { type: 'CHAPTER', actor: 'system', location: state.player.location, payload: { number: num, title: chapter.title, summary: chapter.summary, highlights: chapter.highlights, teaser: chapter.teaser, plan: chapter.planBeats || null }, visualCue: { type: 'CHAPTER_CARD', ...chapter } });
  events.push(ev.id);
  state.journal.push('Chapter ' + num + ': ' + chapter.title);
  return { chapter, queued, rejected, failed, error, visualCues, events, entry };
}
module.exports = { runChapterAgent, chapterDigest, fallbackChapter, fallbackBeats, SYSTEM_CHAPTER };
