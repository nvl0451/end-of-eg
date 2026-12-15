// The Dungeon Master / orchestrator: boots the truth, validates the cast, rules each turn, writes chapter interludes and the ending.
'use strict';
const DATA = require('./data.js');
const K = require('./kernel.js');
const P = require('./prompts.js');
const { runCast } = require('./cast.js');

async function bootWorld({ client, state }) {
  const warnings = [];
  let boot = null, attempts = 0, lastErrors = [];
  const { system, user } = P.bootPrompt(state.config, state.seed);
  for (let attempt = 0; attempt < 2 && !boot; attempt++) {
    attempts++;
    const ask = attempt === 0 ? user : user + `\n\nYOUR PREVIOUS BOOT WAS REJECTED by the engine validation:\n${lastErrors.map(e => '- ' + e).join('\n')}\nReturn the complete corrected JSON object only.`;
    try {
      const res = await client.call({ kind: 'boot', agent: 'dm', system, user: ask, maxTokens: 5200, temperature: 0.85, timeoutMs: 200000, sessionKey: state.sessionId + ':dm', reasoningEffort: 'none' });
      const checked = K.validateBoot(res.json, state.config);
      if (checked.ok) { boot = checked.boot; warnings.push(...checked.warnings); }
      else { lastErrors = checked.errors; warnings.push(...checked.errors.map(e => 'boot attempt ' + attempts + ': ' + e)); }
    } catch (e) {
      lastErrors = [e.message]; warnings.push('boot attempt ' + attempts + ' failed: ' + K.str(e.message, 140));
    }
  }
  if (!boot) {
    boot = K.validateBoot(K.fallbackBoot(state.config), state.config).boot;
    warnings.push('The DM boot could not be validated, so the engine used its deterministic fallback world.');
  }
  K.applyBoot(state, boot);
  state.bootWarnings = warnings;
  return { boot, warnings, attempts };
}

async function takeTurn({ client, state, action }) {
  if (state.phase !== 'playing') throw new Error('The story is over. Start a new game.');
  const turnNo = state.turn + 1;
  const rolls = K.turnRolls(state, turnNo, 4);
  // 1) cast first: parallel character agents
  const cast = await runCast({ client, state, action, turn: turnNo });
  // 2) DM rules and validates
  const res = await client.call({
    kind: 'dm', agent: 'dm', system: P.dmSystem(state), user: P.dmTurnUser(state, { action, rolls, proposals: cast.proposals }),
    maxTokens: 3000, temperature: 0.6, timeoutMs: 150000, sessionKey: state.sessionId + ':dm', reasoningEffort: 'none'
  });
  const report = K.applyTurn(state, { action, dm: res.json, cast: cast.proposals, rolls });
  if (!report.ok) throw new Error(report.error || 'The engine rejected the turn.');
  report.castFailures = cast.failures;
  report.rolls = rolls;
  report.actors = cast.actors;
  report.actorCount = cast.actors.length;

  // 3) chapter interlude every 10 turns
  if (state.flags.chapterDue && state.phase === 'playing') {
    state.flags.chapterDue = false;
    report.chapter = await runChapter({ client, state });
  } else if (state.flags.chapterDue) {
    state.flags.chapterDue = false;
  }
  // 4) ending when the phase flipped
  if (state.phase === 'ending') report.ending = await runEnding({ client, state });
  return report;
}

async function runChapter({ client, state }) {
  const chapterNumber = state.chronicle.chapters.length + 1;
  const from = (chapterNumber - 1) * state.turnsPerChapter + 1, to = chapterNumber * state.turnsPerChapter;
  const entries = state.log.filter(e => e.turn >= from && e.turn <= to && e.turn > 0).map(e => ({ turn: e.turn, loc: e.location, action: e.action, narration: e.narration.slice(0, 300) }));
  let chapter;
  try {
    const { system, user } = P.chapterPrompt(state, chapterNumber, entries);
    const res = await client.call({ kind: 'chapter', agent: 'chronicler', system, user, maxTokens: 900, temperature: 0.7, timeoutMs: 60000, sessionKey: state.sessionId + ':dm', reasoningEffort: 'none' });
    const o = res.json || {};
    chapter = { number: chapterNumber, title: K.str(o.title, 60) || 'Chapter ' + chapterNumber, summary: K.str(o.summary, 600), highlights: K.arr(o.highlights).map(x => K.str(x, 120)).filter(Boolean).slice(0, 4), teaser: K.str(o.teaser, 180) };
  } catch (e) {
    chapter = { number: chapterNumber, title: 'Chapter ' + chapterNumber, summary: 'The tale of ' + state.player.identity + ' in Elderglen continued through turn ' + to + '.', highlights: [], teaser: '', error: K.str(e.message, 120) };
  }
  state.chronicle.chapters.push(chapter);
  state.chronicle.storySoFar = chapter.summary.slice(0, 420);
  state.chapter = Math.min(5, chapterNumber + 1);
  return chapter;
}

async function runEnding({ client, state }) {
  let ending;
  try {
    const { system, user } = P.endingPrompt(state);
    const res = await client.call({ kind: 'ending', agent: 'chronicler', system, user, maxTokens: 2800, temperature: 0.75, timeoutMs: 150000, sessionKey: state.sessionId + ':dm', reasoningEffort: 'none' });
    const o = res.json || {};
    ending = { title: K.str(o.title, 70) || 'The End of the Tale', epilogue: K.str(o.epilogue, 1800), fates: K.arr(o.fates).filter(K.isObj).map(f => ({ id: K.str(f.id, 30), fate: K.str(f.fate, 80) })).filter(f => state.characters[f.id]).slice(0, 16), verdict: K.str(o.verdict, 20) || 'other' };
    if (!ending.epilogue) ending = null;
  } catch (e) {
    ending = null;
    globalThis.__endingError = K.str(e.message, 160);
  }
  if (!ending) {
    const reason = state.endingReason || {}, k = reason.retaliation ? state.characters[reason.retaliation.npc] : (reason.npc ? state.characters[reason.npc] : null);
    const name = k ? k.name : 'The village';
    if (reason.reason === 'insta_kill') {
      ending = { title: name + ' Ends the Tale', epilogue: `${name} does not give you a fourth warning.\n\n"Three times," ${k ? name : 'they'} says, and for one cold breath the tavern, the dice and the god above it all go quiet. "Three times you mistook this for a game that would protect you. It does not. It never did."\n\nThe story closes on your terms, not the ones you were grinning at. The Gilded Ram pours another round; the village keeps its secrets a little longer.`, fates: [], verdict: 'retaliated', error: globalThis.__endingError || null };
    } else if (reason.reason === 'deathmatch') {
      ending = { title: 'Fallen in the Duel', epilogue: `${reason.text || 'You fall in the deathmatch.'} The circle of watchers is silent, then loud with someone else's name. Whatever you came to Elderglen to prove, the cobbles keep the answer now.`, fates: [], verdict: 'slain', error: globalThis.__endingError || null };
    } else {
      ending = { title: 'The End of the Tale', epilogue: 'The chronicle of ' + state.player.identity + ' closes here in Elderglen. The village keeps its secrets a little longer.', fates: [], verdict: 'other', error: globalThis.__endingError || null };
      globalThis.__endingError = null;
    }
  } else globalThis.__endingError = null;
  const prog = K.progress(state);
  ending.progress = prog;
  ending.truth = { killer: state.truth.killer_id, killerName: state.characters[state.truth.killer_id].name, motive: state.truth.motive, method: state.truth.method, frame: state.truth.frame };
  ending.reason = state.endingReason || null;
  ending.turn = state.turn;
  state.ending = ending;
  state.phase = 'over';
  return ending;
}

module.exports = { bootWorld, takeTurn, runChapter, runEnding };
