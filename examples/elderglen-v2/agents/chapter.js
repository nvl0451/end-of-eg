// Chapter Agent: compact chapter digest -> WRITE_CHAPTER / QUEUE_NEXT_BEAT / SET_CHAPTER_ATMOSPHERE.
'use strict';
const { validateToolCall, catalogFor } = require('../engine/registry.js');
const { executeDirectorTool } = require('../engine/commit.js');
const { patchVisual } = require('../engine/visual.js');
const { appendEvent } = require('../engine/world.js');
const { str } = require('../engine/world.js');

const SYSTEM_CHAPTER = (state) => {
  const menu = catalogFor('chapter').map(t => t.name + (t.required.length ? '(' + t.required.join(',') + ')' : '')).join(' ');
  return `You are the CHAPTER AGENT (chronicler) of ELDERGLEN. Turn the completed chapter's structured events into a compact chapter card, and optionally queue 1 director beat + atmosphere for the next chapter. Write in ${state.config.language || 'English'}. Never reveal hidden truth/clues the player has not learned; do not contradict events.
Allowed tools: ${menu}. WRITE_CHAPTER{title<=6 words, summary 2-4 sentences past tense, highlights 2-4 short strings, teaser 1 sentence}; QUEUE_NEXT_BEAT{command: one valid Director tool call}; SET_CHAPTER_ATMOSPHERE{weather?, lighting?, colorGrade?}.
Return ONLY JSON: {"commands":[{"tool":"...","args":{}}]}`;
};

function chapterDigest(state, number) {
  const from = (number - 1) * state.meta.turnsPerChapter + 1, to = number * state.meta.turnsPerChapter;
  const events = state.eventLog.filter(e => e.turn >= from && e.turn <= to && e.type !== 'WAIT').map(e => ({ turn: e.turn, type: e.type, actor: e.actor, targets: e.targets, location: e.location, payload: { ...e.payload, text: e.payload && e.payload.text ? str(e.payload.text, 180) : undefined } }));
  return {
    chapter: number, turns: [from, to], player: { identity: state.player.identity, location: state.player.location, suspicion: state.player.suspicion, heat: state.player.heat },
    progress: state.progress, flags: state.flags, cluesFound: state.clues.filter(c => c.found).map(c => c.id),
    characters: state.roster.map(id => ({ id, name: state.characters[id].name, status: state.characters[id].status, location: state.characters[id].location, trust: state.characters[id].affect.trust, mode: state.characters[id].mode })),
    events: events.slice(-40), threads: state.threads, clocks: state.clocks, atmosphereText: state.visual && state.visual.timeOfDay
  };
}

function titleCaseSite(label) {
  const small = new Set(['at', 'in', 'on', 'of', 'a', 'an', 'and', 'by']);
  return String(label || 'the village').replace(/\b([a-z])([a-z']*)/g, (m, a, b, off) => (off > 0 && small.has(a + b) ? a + b : a.toUpperCase() + b));
}
function fallbackChapter(state, number, digest) {
  const locals = digest.characters.filter(c => c.status !== 'alive').map(c => `${c.name} (${c.status})`);
  const found = digest.cluesFound.length;
  const site = state.case && state.case.murder && state.case.murder.placeLabel;
  const firstTitle = site ? `The Body at ${titleCaseSite(site)}` : 'The Body in the Square';
  return {
    title: `Chapter ${number}: ${number === 1 ? firstTitle : 'The Village Stirs'}`,
    summary: `The tale of ${state.player.identity} continued through turns ${(number - 1) * state.meta.turnsPerChapter + 1}-${number * state.meta.turnsPerChapter}. ${found} clues are known, and the village has not stopped watching.${locals.length ? ' ' + locals.join(', ') + '.' : ''}`,
    highlights: [`${found} clues found`, `${digest.events.length} events recorded`],
    teaser: 'The next turn will demand a choice.'
  };
}

async function runChapterAgent({ state, client, force = false }) {
  const n = state.meta.chapter;
  const chapterNumber = Math.floor(state.meta.turn / state.meta.turnsPerChapter);
  if (!force && chapterNumber < 1) return null;
  if (!force && state.chronicle.chapters.length >= chapterNumber) return null;
  const num = force ? state.chronicle.chapters.length + 1 : chapterNumber;
  if (num > 5) return null;
  const digest = chapterDigest(state, num);
  let commands = [], failed = false, error = null;
  if (client) {
    try {
      const res = await client.call({ kind: 'chapter', agent: 'chapter', system: SYSTEM_CHAPTER(state), user: JSON.stringify({ ...digest, chapter: num }), maxTokens: 400, temperature: 0.7, timeoutMs: 3500, maxRetries: 0, sessionKey: state.meta.sessionId + ':chapter', reasoningEffort: 'none' });
      const raw = res && res.json && typeof res.json === 'object' ? res.json : {};
      commands = Array.isArray(raw.commands) ? raw.commands.slice(0, 3) : [];
    } catch (e) { failed = true; error = str(e && e.message ? e.message : String(e), 160); }
  } else { failed = true; error = 'no client'; }
  const valid = [], rejected = [];
  for (const cmd of commands) {
    const v = validateToolCall(cmd, 'chapter');
    if (!v.ok) { rejected.push({ tool: cmd && (cmd.tool || cmd.op), reason: v.reason }); continue; }
    valid.push({ tool: v.name, args: v.args });
  }
  const chapter = { number: num, title: '', summary: '', highlights: [], teaser: '' };
  let queued = null, visualCues = [], events = [];
  for (const cmd of valid) {
    if (cmd.tool === 'WRITE_CHAPTER') {
      const a = cmd.args;
      chapter.title = str(a.title, 80) || chapter.title;
      chapter.summary = str(a.summary, 700) || chapter.summary;
      chapter.highlights = Array.isArray(a.highlights) ? a.highlights.map(x => str(x, 120)).filter(Boolean).slice(0, 4) : chapter.highlights;
      chapter.teaser = str(a.teaser, 200) || chapter.teaser;
    } else if (cmd.tool === 'QUEUE_NEXT_BEAT') {
      const dv = validateToolCall(cmd.args.command || {}, 'director');
      if (dv.ok) { queued = { tool: dv.name, args: dv.args }; state.queuedBeats = state.queuedBeats || []; state.queuedBeats.push(queued); }
      else rejected.push({ tool: 'QUEUE_NEXT_BEAT', reason: 'invalid queued director command: ' + dv.reason });
    } else if (cmd.tool === 'SET_CHAPTER_ATMOSPHERE') {
      const cues = patchVisual(state, cmd.args);
      visualCues.push(...cues);
    }
  }
  if (!chapter.title) { const fb = fallbackChapter(state, num, digest); Object.assign(chapter, fb); }
  chapter.error = failed ? error : undefined;
  state.chronicle.chapters.push(chapter);
  state.chronicle.storySoFar = chapter.summary.slice(0, 500);
  state.meta.chapter = Math.min(5, num + 1);
  const ev = appendEvent(state, { type: 'CHAPTER', actor: 'system', location: state.player.location, payload: { number: num, title: chapter.title, summary: chapter.summary, highlights: chapter.highlights, teaser: chapter.teaser }, visualCue: { type: 'CHAPTER_CARD', ...chapter } });
  events.push(ev.id);
  state.journal.push(`Chapter ${num}: ${chapter.title}`);
  return { chapter, queued, rejected, failed, error, visualCues, events };
}

module.exports = { runChapterAgent, chapterDigest, fallbackChapter, SYSTEM_CHAPTER };
