// Active-scene dialogue: speaking order + sequential re-voicing, so characters answer each other
// instead of throwing parallel lines into the air.
'use strict';
const ST = require('../engine/story.js');
const SR = require('../engine/showrunner.js');
const { callWithRetry } = require('./call.js');
const Gates = require('../engine/gates.js');
const str = (v, n = 240) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
// One dialogue re-voicing call: total budget, per-attempt timeout; the whole refinement pass has its own cap.
const DLG_TIMEOUT_MS = Math.max(1000, Number(process.env.EG_DIALOGUE_TIMEOUT_MS) || 10000);
const DLG_ATTEMPT_MS = Math.max(1000, Number(process.env.EG_DIALOGUE_ATTEMPT_MS) || 6000);
const DLG_TOTAL_MS = Math.max(2000, Number(process.env.EG_DIALOGUE_TOTAL_MS) || 20000);

function sayDraftOf(success) {
  if (!success || !Array.isArray(success.commands)) return null;
  const c = success.commands.find(x => x.tool === 'SAY');
  return c ? { cmd: c, text: String((c.args && c.args.text) || '') } : null;
}
function chooseDialogueOrder(state, successes) {
  const present = new Map();
  for (const s of (successes || [])) {
    const ch = state.characters && state.characters[s.id];
    if (ch && ch.status === 'alive' && ch.location === state.player.location && !ch.hidden && !Gates.hiddenInKeep(state, ch)) present.set(s.id, s);
  }
  const turn = state.meta && state.meta.turn;
  const playerSay = (state.eventLog || []).slice().reverse().find(e => e.turn === turn && e.type === 'SAY' && e.actor === 'player');
  const targetId = playerSay && playerSay.payload && playerSay.payload.target && present.has(playerSay.payload.target) ? playerSay.payload.target : null;
  const order = [];
  if (targetId && sayDraftOf(present.get(targetId))) order.push(targetId);
  for (const id of (state.roster || [])) {
    if (order.length >= 3) break;
    if (!order.includes(id) && present.has(id) && sayDraftOf(present.get(id))) order.push(id);
  }
  return { order, present, playerSay: playerSay ? String((playerSay.payload && playerSay.payload.text) || '') : '', targetId };
}

async function refineSceneDialogue({ state, client, successes, turn }) {
  if (!client || !Array.isArray(successes) || !successes.length) return successes;
  let plan; try { plan = chooseDialogueOrder(state, successes); } catch { return successes; }
  if (!plan.order.length) return successes;
  const transcript = [];
  if (plan.playerSay) transcript.push({ speaker: 'player', name: 'You (the stranger)', text: plan.playerSay });
  const lang = (state.config && state.config.language) || 'English';
  const deadline = Date.now() + DLG_TOTAL_MS;
  for (const id of plan.order) {
    const stageLeft = deadline - Date.now();
    if (stageLeft < 800) break; // out of refinement time: keep the remaining drafts as they are
    const s = successes.find(x => x.id === id); const ch = state.characters[id]; const draft = sayDraftOf(s);
    if (!ch || !draft) continue;
    const present = (state.roster || []).filter(x => { const c = state.characters[x]; return c && c.status === 'alive' && c.location === state.player.location && !c.hidden && !Gates.hiddenInKeep(state, c); }).map(x => state.characters[x].name + ' (' + x + ')');
    let storyBits = {}; try { storyBits = ST.observationForNpc(state, ch); } catch { storyBits = {}; }
    const system = 'You are ' + ch.name + ' (' + (ch.station || ch.archetype) + ') in Elderglen — a paranoid village where everyone schemes. You are in a live conversation and you speak IN TURN. Speak plainly and directly: answer the question, state the fact, or refuse in clear words. No riddles, no aphorisms, no ornate metaphors or similes; use short concrete sentences.\n' + SR.characterVoiceFor(state, ch) + '\nRULES: Reply to the last line spoken, not to the air. If you were addressed or have a real reason to answer, speak (<= 35 words, ' + lang + '); if someone else already answered for you or you would only repeat yourself, return speak:false. Never quote or describe game mechanics, never write another character\'s line, never reveal a secret you would not reveal here. Your line replaces the draft below. Return ONLY JSON: {"speak":true|false,"text":"..."}';
    const user = JSON.stringify({ scene: state.player && state.player.location, present, transcript, yourDraft: draft.text, youAreAddressed: plan.targetId === id, yourPast: SR.preludeFor(state, id).slice(-3), whatYouKnow: { cluesKnown: storyBits.whatYouKnow || [], youSaw: storyBits.youSaw || null, yourLeverage: storyBits.yourLeverage || null } });
    const left = deadline - Date.now();
    try {
      const res = await callWithRetry(client, { kind: 'dialogue', agent: 'voice:' + id, system, user, maxTokens: 130, temperature: 0.8, sessionKey: (state.meta.sessionId || 'eg') + ':voice:' + id, reasoningEffort: 'none' }, { totalMs: Math.min(DLG_TIMEOUT_MS, left), attemptMs: Math.min(DLG_ATTEMPT_MS, left), attempts: 2 });
      const raw = res && res.json && typeof res.json === 'object' ? res.json : null;
      if (raw && raw.speak === false) {
        s.commands = s.commands.filter(c => c.tool !== 'SAY');
      } else if (raw && typeof raw.text === 'string' && raw.text.trim()) {
        const text = str(raw.text, 220);
        draft.cmd.args.text = text;
        transcript.push({ speaker: id, name: ch.name, text });
      } else if (draft.text) transcript.push({ speaker: id, name: ch.name, text: draft.text });
    } catch (e) { if (draft.text) transcript.push({ speaker: id, name: ch.name, text: draft.text }); }
    try {
      const hist = state.agentSessions[id] && state.agentSessions[id].history;
      const last = hist && hist[hist.length - 1];
      if (last && last.turn === turn) last.commands = s.commands.slice();
    } catch { /* ignore */ }
  }
  return successes;
}
module.exports = { chooseDialogueOrder, refineSceneDialogue, sayDraftOf };
