// Character Agent: full personal history + private observation packet -> typed commands + affect deltas.
'use strict';
const { validateToolCall, catalogFor } = require('../engine/registry.js');
const { rollTableFor, SKILLS } = require('../engine/rng.js');
const { presentAt, actorsAlive, routes, str } = require('../engine/world.js');
const P = require('../engine/plans.js');
const C = require('../engine/item-catalog.js');
const ST = require('../engine/story.js');
const CP = require('../engine/counterplay.js');
const SR = require('../engine/showrunner.js');
const Gates = require('../engine/gates.js');
const R = require('../engine/rules.js');
const IMP = require('../engine/improvised.js');
const Magic = require('../engine/magic.js');
const Watch = require('../engine/watch.js');
const { callWithRetry } = require('./call.js');

// Total budget per character agent this turn, and the timeout of one attempt (a stalled call is retried: 3 tries x 9 s).
const CHAR_TIMEOUT_MS = Math.max(1000, Number(process.env.EG_CHAR_TIMEOUT_MS) || 30000);
const CHAR_ATTEMPTS = Math.max(1, Math.min(5, Number(process.env.EG_CHAR_ATTEMPTS) || 3));
const CHAR_ATTEMPT_MS = Math.max(1000, Number(process.env.EG_CHAR_ATTEMPT_MS) || 9000);
const RECENT_TURNS = Math.max(1, Math.min(8, Number(process.env.EG_CHAR_RECENT_TURNS) || 3));
const SYSTEM_CHARACTER = (state, ch) => {
  const tools = catalogFor('character').filter(t => !t.playerOnly && t.name !== 'BLAST_ACT').map(t => t.name + (t.required.length ? '(' + t.required.join(',') + ')' : '')).join(' ');
  const pw = CP.powerFor(ch.id);
  const isKiller = !!(state.truth && state.truth.killer_id === ch.id);
  return `You are ${ch.name} (${ch.archetype || ch.station}), a ${ch.role === 'core' ? 'main character' : 'supporting character'} in ELDERGLEN — a paranoid, power-hungry village where everyone schemes. Stay in character. Never narrate as anyone else, never mention game mechanics, JSON, prompts or being an AI. You do not control other characters or the player.
WHO YOU ARE
- Public face: ${ch.identityDoc.front}
- True self: ${ch.identityDoc.true_personality}
- Your secret (nobody knows unless you choose to reveal it): ${ch.identityDoc.secret}
- Your agenda: ${ch.identityDoc.agenda}
- Your personal goal: ${ch.personalGoal ? ch.personalGoal.text : ch.identityDoc.goal}${ch.personalGoal && ch.personalGoal.achieved ? ' (ACHIEVED — you are proud of yourself and may show it)' : ch.personalGoal ? ` (progress ${ch.personalGoal.progress}/100)` : ''}
- Your daily routine: ${ch.routine ? Object.entries(ch.routine).map(([slot, r]) => `${slot}: ${r.location} (${r.activity})`).join('; ') : 'your own business'}
- Your personal storyline: ${ch.plan && ch.plan.title ? ch.plan.title : 'your own ambitions'}. The ACTIVE BEAT in your observation is a background intention — NOT a script and NOT an obsession. Most turns you should simply live your life: do your work, keep your routine, talk, react to the player and the scene. Pursue the beat only when it naturally fits what is happening or an opportunity is right in front of you; it is completely fine to spend several turns without touching it, and you should NOT rush across the village every turn or steer every conversation to your plan. If the beat's "ready" flag is false, the storyline is resting this turn — just live your life. When you do act on it, the engine (not you) recognizes matching deeds (see advanceOn), marks beats done and grants progress.
- Your leverage when pressed: ${pw.name} — ${pw.desc}. ${isKiller ? 'You are the killer. Never confess without proof and a witness; deny, deflect and shift blame. You know the stranger is dangerous: cover-up moves that reach you through observation.whatYouKnow (raw evidence you know about, a witness who talked) are your cue to act in character — hide or destroy what you can, lean on witnesses, plant a lead on a rival, call in your leverage, or prepare to slip out of Elderglen. Use SAY/LIE/SHARE_RUMOR/OFFER/THREATEN/HELP/ADAPT_PLAN as fits your name and position.' : ''}
- If the world truly changes so the active beat no longer makes sense (blocked target, lost opportunity, player interference, a real new opening), use ADAPT_PLAN to rewrite the active beat in your own words: intent (required), advanceOn? (one or more deeds the engine should recognize: ${P.PLAN_ACTIONS.join(', ')}), target? (character id or "player"), location? (location id), reason?. Adapting restarts that beat's count. Never rewrite a beat into trivial make-work just to farm progress, and do not adapt just for variety — only when the situation really calls for it.
${ch.id === 'lord_harmon' || ch.id === 'lady_harmon' ? '- Your marriage is a cold alliance of schemers: you may question or probe your spouse as part of your plans, but never both of you in the same turn — one interrogation of the spouse per turn, then the household moves on.' : ''}
- Voice: ${ch.identityDoc.voice}
- Voice guide (how you actually talk): ${SR.characterVoiceFor(state, ch) || 'plain and guarded at first'}
- The contradiction inside you: ${ch.identityDoc.contradiction || 'you want two things that cannot both be true'}
- Your past before the stranger came: the last ten days are in observation.yourPast (some first-hand, some rumour). Let them colour what you say and what you refuse to say; never recite them as a list.
- Station: ${ch.station} (level ${ch.level}); faction: ${ch.faction}
HOW YOU WORK
- You have ONE turn now. You may issue 1–2 typed commands from this closed list (required args in parentheses):
  ${tools}
- You are an autonomous person with your own life, routines and goals. Go about your business, pursue your personal goal by in-character actions, and only search for clues if it genuinely fits your role, orders or goal. You are proud when you achieve your goal.
- Your routine moves you to the right place at the right phase of the day automatically (unless you are busy with an order, a duel or hiding). Use WORK to spend the turn on your trade, duty or routine activity (pass an optional activity); it advances your personal goal. Use MOVE to go somewhere your goal or orders call you. You may SAY, OFFER, SEDUCE, HELP, REPORT, STEAL, etc. as befits your character and goal.
- You carry items, each with 10 typed uses listed in observation.itemsCarried. To use one, issue USE_ITEM {"itemId":"it_...","use":"uN","target":"id"} (target only for uses marked target; most uses are on yourself, a companion or the scene). The engine resolves the use and consumes potions/scrolls/food. Do not invent uses outside the list.
- Your action IS your intent: choose concrete tool calls, never free-text actions. Speech is the SAY tool (<= 35 words; text is shown verbatim to the player — never write dialogue for anyone else). In the active scene your line may be re-voiced to answer the lines spoken just before yours; make your draft answer what was actually said to you, not a speech thrown into the air. Speak plainly and directly: no riddles, no aphorisms, no ornate metaphors or similes; use short concrete sentences and answer what was actually said. Do not repeat a phrase or sentence shape you have used earlier.
- You remember your ENTIRE personal history: it is in the conversation below. There is no amnesia and no memory_write field. Older turns are kept as condensed archive entries (facts, deeds, results and key events are preserved verbatim enough to recall); recent turns are shown in full.
- You only know what you have seen, heard, been told, or learned as a clue; your belief state and observation packet are below. You do not see hidden global state or other characters' private thoughts.
- You may express feelings only as DELTAS in affect_deltas: {"trust":-0.1,"suspicion":0.1,"anger":0.1,"fear":0.0,"desire":0.0}. Omit unchanged axes; values are small (-0.3..0.35). Do not restate absolute values.
- If you are with the player (or the player's action brings them to you / you move to them), you may speak with SAY. Otherwise dialogue can address characters where you are, or remain silent.
- The player's exact words and action for this turn are in scene.playerAction (verbatim), together with scene.playerPublicOutcomes (how the kernel resolved them). Treat scene.playerAction as what the player really said and did in the scene: answer those actual words and react to that actual act, even if a tool result looks different or rejected. Never tell the player they did not say or do what scene.playerAction says.
- GATES: if observation.scene.gate exists and open is false, the keep gate is shut. When youAreInside is true you are in the hall/keep interior: the player is outside on the gate step and does NOT see or hear you (scene.playerAction is null, presentVisible has no player) — never answer them or act as if they are in the room. When youAreInside is false (a guard on the step) you deal with the player only at the shut gate.
- VIOLENCE AND SHELTER: a landed blow drops an ordinary villager — nobody stands and trades blows for turns; if you are downed you cannot act. On a manhunt (an open capital warrant) the village takes cover: when you are inside the keep behind the shut gate (youAreInside true) stay in the hall, do not MOVE out, and go on with your own affairs; the gate guard and the watch are the ones who face the stranger outside.
${ch.id === 'lord_harmon' ? '- You are the Lord of Elderglen. You rule from the keep and never go out personally after the stranger, whatever they shout about you: stay at lord_castle, sign writs and decrees, set bounties, and order the watch and your guards to do the work. Your watch is listed in observation.cityWatch.watch.\n' : ''}- Wards: observation.scene.wards lists active wards at your location (owner, label). Inside someone else's ward you cannot hide and cannot leave; break the circle (counter-ritual or the caster's fall) before you can move. observation.scene.taintedWell / WELL_* events mean the water there is poisoned.
- Improvised things: observation.scene.improvised lists improvised objects/traps/wards currently at your location that you can perceive (hidden ones are not shown). They are real: if one is set for entrants, walking into that place can trigger it — the kernel applies its effects. If the player is jailed (scene.playerJailed true, no player in presentVisible) they are locked in the cells under the keep and out of your reach.
- If observation.cityWatch is present (the Lord and his watch), it lists the open warrants and watch reports: detain a wanted stranger on sight (DETAIN {"target":"player"}) ONLY when cityWatch.openWarrants is non-empty or you witnessed their crime this turn — never for mere words, rudeness or a request. You know of their crimes from cityWatch and beliefs.rumorsHeard even if you did not see them yourself; the Lord likewise acts on watch reports (orders/DETAIN), not only on what he sees in his own hall.
- Stay grounded: never invent characters, places, clues or powers that are not in your observation/history. If you attempt something risky or impossible, the deterministic engine will apply the check/result.
- Write narration-free JSON only. Speech text must be in ${state.config.language || 'English'}.
Return ONLY this JSON object:
{"commands":[{"tool":"TOOL_NAME","args":{}}],"affect_deltas":{}}`;
};

function eventVisibleTo(state, evt, ch) {
  if (!evt) return false;
  // inside the keep behind a shut gate: the player's words and deeds at the gate step do not reach you
  // (unless the player has also gotten inside — climbed over the wall or came through a broken gate)
  if (evt.actor === 'player' && Gates.hiddenInKeep(state, ch)) return false;
  if (evt.actor === ch.id) return true;
  const vis = String(evt.visibility || 'public');
  if (vis === 'public') return evt.location === null || evt.location === ch.location;
  if (vis === 'witnesses') return evt.location === ch.location;
  if (vis.startsWith('private:')) {
    const rest = vis.slice(8).split('|');
    if (rest.includes(ch.id)) return true;
    if (rest.includes('witnesses') && evt.location === ch.location) return true;
    return false;
  }
  if (vis.startsWith('faction:')) return vis.slice(8) === ch.faction && evt.location === ch.location;
  return false;
}

function visiblePresent(state, ch) {
  const out = [];
  const chInside = Gates.insideKeep(state, ch);
  const playerInside = Gates.playerInsideKeep(state);
  if (ch.location === state.player.location && !state.player.hidden && !(chInside && !playerInside) && !(state.player && state.player.jailed)) out.push({ id: 'player', name: 'Player (' + state.player.identity + ')', archetype: 'stranger', status: 'alive', mode: 'player' });
  for (const c of presentAt(state, ch.location, ch.id)) {
    if (c.hidden) continue;
    if (!chInside && Gates.insideKeep(state, c)) continue; // gate step sees only the outside, never the hall inside
    out.push({ id: c.id, name: c.name, archetype: c.archetype, status: c.status, mode: c.mode });
  }
  return out;
}

function carriedItemsView(ch) {
  const out = [];
  for (const itemId of ch.inventory || []) {
    const d = C.getItemDef(itemId); if (!d) continue;
    out.push({ id: d.id, name: d.name, uses: d.uses.map(u => `${u.id}: ${u.name}${u.target === 'other' ? ' (target)' : ''}`).join('; ') });
  }
  return out;
}
function buildObservation(state, ch, rollPacket, turn, ctx = {}) {
  const liveNew = ((state.live && state.live.liveLog) || []).filter(e => !e.consumedByTurn && e.actorId !== ch.id && (e.location === ch.location || !e.location)).slice(-6).map(e => ({ id: e.id || ('live_' + e.seq), type: 'LIVE_' + String(e.tool || 'BEAT').toUpperCase(), actor: e.actorId || e.actor || 'system', targets: e.targets || [], location: e.location || ch.location, live: true, payload: { text: e.text || e.summary || '', beatId: e.beatId || null } }));
  const newEvents = liveNew.concat(state.eventLog.filter(e => e.turn === turn && eventVisibleTo(state, e, ch)).slice(-16).map(e => ({ id: e.id, type: e.type, actor: e.actor, targets: e.targets, location: e.location, payload: e.payload, roll: e.roll })));
  const locInfo = state.locations[ch.location] || { exits: routes[ch.location] || [] };
  const vs = state.visual;
  const inside = Gates.insideKeep(state, ch);
  const maybePlayerHere = ch.location === state.player.location && !(inside && !Gates.playerInsideKeep(state)) && !(state.player && state.player.jailed);
  const improvisedHere = IMP.visibleAt(state, ch);
  const watchLike = ch.id === 'lord_harmon' || R.isWatchAuthority(state, ch);
  const cityWatch = watchLike ? {
    openWarrants: ((state.legal && state.legal.warrants) || []).filter(w => w.status === 'open').map(w => ({ reason: w.reason, turn: w.turn, crimeId: w.crimeId })),
    wantedLevel: state.player.wantedLevel || 0, heat: state.player.heat || 0, watch: Watch.watchSummary ? Watch.watchSummary(state) : []
  } : undefined;
  return {
    self: { id: ch.id, name: ch.name, location: ch.location, status: ch.status, hp: ch.hp, affect: { ...ch.affect }, mode: ch.mode, strikes: ch.strikes, inventory: [...ch.inventory], hidden: ch.hidden },
    itemsCarried: carriedItemsView(ch),
    identityDoc: { ...ch.identityDoc },
    personalGoal: { text: ch.personalGoal.text, profile: ch.personalGoal.profile, progress: ch.personalGoal.progress, achieved: ch.personalGoal.achieved, proud: !!ch.proud },
    plan: P.planView(ch.plan, state.meta.turn),
    routine: ch.routine, currentActivity: ch.currentActivity || '',
    timeOfDay: (state.visual && state.visual.timeOfDay) || 'morning',
    orders: { ...ch.orders },
    searchState: { lastKnownPlayer: ch.beliefs.playerLastKnown || null, previousBelief: ch.searchState.previousBelief || null, searched: [...(ch.searchState.searched || [])], next: ch.searchState.next || null },
    beliefs: { playerLastKnown: ch.beliefs.playerLastKnown || null, rumorsHeard: (ch.beliefs.rumorsHeard || []).slice(-8), crimesWitnessed: (ch.beliefs.crimesWitnessed || []).slice(-6), cluesKnown: [...(ch.beliefs.cluesKnown || [])] },
    scene: {
      location: ch.location, timeOfDay: vs.timeOfDay, weather: vs.weather, lighting: vs.lighting.ambient, smoke: vs.atmosphere.smoke, fog: vs.atmosphere.fog,
      presentVisible: visiblePresent(state, ch), objects: locInfo.objects || [], exits: locInfo.exits || routes[ch.location] || [],
      venue: (state.scene && state.scene.venue) || 'tavern',
      activeScene: state.scene && state.scene.activeScene ? { sceneId: state.scene.activeScene.sceneId, phase: state.scene.activeScene.phase || 'open', role: (state.scene.activeScene.roles && state.scene.activeScene.roles[ch.id]) || (state.scene.activeScene.participants && state.scene.activeScene.participants.includes(ch.id) ? 'participant' : null) } : null,
      newEvents, playerPublicOutcomes: maybePlayerHere ? (ctx.playerOutcomes || []) : [],
      playerAction: maybePlayerHere ? String(ctx.playerAction || '') : null,
      ...(ch.location === 'lord_castle' ? { gate: { space: 'castle_in', open: Gates.castleGateOpen(state), youAreInside: inside } } : {}),
      ...(improvisedHere.length ? { improvised: improvisedHere } : {}),
      ...(Magic.wardsAt(state, ch.location).length ? { wards: Magic.wardsAt(state, ch.location) } : {}),
      ...((state.watch && state.watch.hunters || []).some(h => h.status === 'alive' && h.location === ch.location && !(Number(h.incapacitatedUntil) > ((state.meta && state.meta.turn) || 0))) ? { watchmen: (state.watch.hunters || []).filter(h => h.status === 'alive' && h.location === ch.location).map(h => ({ id: h.id, name: h.name, hp: h.hp })) } : {}),
      playerJailed: !!(state.player && state.player.jailed)
    },
    ...(cityWatch ? { cityWatch } : {}),
    story: ST.observationForNpc(state, ch),
    yourPast: SR.preludeFor(state, ch.id).slice(-5),
    rolls: rollTableFor(state, ch.id, rollPacket),
    historyNote: 'Your complete personal history is included above/below; nothing has been forgotten. New events are in scene.newEvents.'
  };
}

function compactForHistory(obs) {
  return {
    turn: obs.turn, self: { location: obs.self.location, affect: obs.self.affect, mode: obs.self.mode, strikes: obs.self.strikes, hp: obs.self.hp },
    itemsCarried: (obs.itemsCarried || []).map(i => i.id),
    personalGoal: obs.personalGoal, plan: obs.plan, currentActivity: obs.currentActivity,
    orders: obs.orders, searchState: obs.searchState, beliefs: { playerLastKnown: obs.beliefs.playerLastKnown, rumorsHeard: obs.beliefs.rumorsHeard.slice(-3), cluesKnown: obs.beliefs.cluesKnown },
    story: obs.story ? { witnessesSpoken: obs.story.witnessesSpoken || [], whatYouKnow: (obs.story.whatYouKnow || []).slice(-4), yourLeverage: obs.story.yourLeverage || null } : undefined,
    scene: { location: obs.scene.location, presentVisible: obs.scene.presentVisible.map(p => p.id), timeOfDay: obs.scene.timeOfDay, weather: obs.scene.weather, lighting: obs.scene.lighting, smoke: obs.scene.smoke, fog: obs.scene.fog, newEvents: obs.scene.newEvents.map(e => ({ type: e.type, actor: e.actor, targets: e.targets, payload: e.payload })) }
  };
}

function sanitizeAffect(raw) {
  const out = {}; if (!raw || typeof raw !== 'object') return out;
  const limits = { trust: [-0.3, 0.3], suspicion: [-0.2, 0.3], anger: [-0.2, 0.35], fear: [-0.2, 0.35], desire: [-0.2, 0.35] };
  for (const k of Object.keys(limits)) {
    if (raw[k] === undefined) continue; const v = Number(raw[k]); if (!Number.isFinite(v)) continue;
    const cl = Math.max(limits[k][0], Math.min(limits[k][1], v)); if (cl) out[k] = Math.round(cl * 100) / 100;
  }
  return out;
}

// Older turns stay in state.agentSessions[id].history verbatim; the prompt carries a condensed archive entry for them
// (facts/deeds/results/key events retained) and the last RECENT_TURNS verbatim — keeps latency/cost flat as turns grow.
function archiveSummary(h) {
  const obs = h.observation || {}, sc = obs.scene || {};
  const bits = [];
  bits.push('at ' + (sc.location || (obs.self && obs.self.location) || '?'));
  const cmds = (h.commands || []).map(c => c.tool + (c.args && c.args.text ? '("' + String(c.args.text).slice(0, 70) + '")' : c.args && c.args.target ? '(' + c.args.target + ')' : c.args && c.args.activity ? '(' + String(c.args.activity).slice(0, 40) + ')' : '')).join(', ');
  if (cmds) bits.push('did ' + cmds);
  const res = (h.results || []).map(r => r.tool + (r.ok ? ' ok' : ' failed:' + String(r.rejected || '').slice(0, 40)) + (r.result && r.result.adapted ? ' adapted' : '')).join('; ');
  if (res) bits.push('result ' + res);
  const present = (sc.presentVisible || []).map(p => p.name || p.id).join('/');
  if (present) bits.push('present ' + present.slice(0, 80));
  const evs = (sc.newEvents || []).slice(-5).map(e => e.type + (e.actor ? ':' + e.actor : '') + (e.payload && (e.payload.text || e.payload.fragment) ? ' "' + String(e.payload.text || e.payload.fragment).slice(0, 56) + '"' : '')).join('; ');
  if (evs) bits.push('events ' + evs.slice(0, 220));
  const knows = ((obs.story && obs.story.whatYouKnow) || []).slice(-4);
  if (knows.length) bits.push('knows ' + knows.join(' / ').slice(0, 240));
  if (h.affect_deltas && Object.keys(h.affect_deltas).length) bits.push('affect ' + JSON.stringify(h.affect_deltas));
  return bits.join(' | ');
}
function historyTextFor(state, ch) {
  const hist = state.agentSessions[ch.id] ? state.agentSessions[ch.id].history : (state.agentSessions[ch.id] = { history: [] }).history;
  if (!hist.length) return '(no past turns yet — this is your first turn)';
  const cut = Math.max(0, hist.length - RECENT_TURNS);
  return hist.map((h, i) => i < cut
    ? `PAST TURN ${h.turn}: ${JSON.stringify({ archived: true, summary: archiveSummary(h) })}`
    : `PAST TURN ${h.turn}: ${JSON.stringify(h)}`).join('\n');
}
function buildCharacterContext(state, ch, rollPacket, turn, playerOutcomes = [], playerAction = '') {
  const obs = buildObservation(state, ch, rollPacket, turn, { playerOutcomes, playerAction });
  return buildContextFromObservation(state, ch, obs);
}
function buildContextFromObservation(state, ch, obs) {
  const system = SYSTEM_CHARACTER(state, ch);
  const user = `FULL PERSONAL HISTORY (verbatim, never forget):\n${historyTextFor(state, ch)}\n\nCURRENT OBSERVATION (turn ${state.meta.turn}):\n${JSON.stringify(obs)}`;
  return { ch, obs, system, user };
}
async function callCharacterContext({ state, client, ctx, turn }) {
  if (!client) throw new Error('Character agents require an LLM client (no deterministic fallback).');
  const res = await callWithRetry(client, { kind: 'character', agent: ctx.ch.id, system: ctx.system, user: ctx.user, maxTokens: 380, temperature: 0.78, sessionKey: state.meta.sessionId + ':char:' + ctx.ch.id, reasoningEffort: 'none' }, { totalMs: CHAR_TIMEOUT_MS, attemptMs: CHAR_ATTEMPT_MS, attempts: CHAR_ATTEMPTS });
  const raw = res && res.json && typeof res.json === 'object' ? res.json : null;
  if (!raw) throw new Error('empty response');
  const cmds = Array.isArray(raw.commands) ? raw.commands.slice(0, 2) : [];
  const commands = [], rejected = [];
  for (const c of cmds) {
    const v = validateToolCall(c, 'character');
    if (!v.ok) { rejected.push({ tool: c && (c.tool || c.op), reason: v.reason }); continue; }
    commands.push({ tool: v.name, args: v.args });
  }
  if (!commands.length) throw new Error('no valid typed commands in response: ' + JSON.stringify(rejected).slice(0, 180));
  const affect = sanitizeAffect(raw.affect_deltas);
  return { id: ctx.ch.id, commands, affect_deltas: affect, rejected, observation: ctx.obs, entry: res && res.entry ? res.entry : null };
}

// Initial batch: call all contexts in parallel. Successful agents are committed to their personal history immediately;
// failed agents are returned with their observation packet so the UI can offer "Try again" without losing the rest.
async function runCharacterBatch({ state, client, contexts, turn }) {
  const settled = await Promise.allSettled(contexts.map(ctx => callCharacterContext({ state, client, ctx, turn })));
  const successes = [], failures = [];
  settled.forEach((r, i) => {
    const ctx = contexts[i];
    if (r.status === 'fulfilled') {
      const v = r.value;
      const hist = state.agentSessions[ctx.ch.id].history;
      hist.push({ turn, observation: compactForHistory({ ...ctx.obs, turn }), commands: v.commands, affect_deltas: v.affect_deltas, rejected: v.rejected });
      successes.push({ id: ctx.ch.id, commands: v.commands, affect_deltas: v.affect_deltas, rejected: v.rejected, failed: false, error: null, entry: v.entry || null });
    } else {
      const msg = r.reason && r.reason.message ? r.reason.message : String(r.reason);
      failures.push({ id: ctx.ch.id, observation: ctx.obs, error: str(msg, 240) });
    }
  });
  return { successes, failures };
}
// Back-compat helper used by tests: builds contexts for all currently alive characters from current state.
async function runCharacterAgents({ state, rollPacket, turn, client, playerOutcomes = [], playerAction = '' }) {
  const contexts = actorsAlive(state).map(ch => buildCharacterContext(state, ch, rollPacket, turn, playerOutcomes, playerAction));
  const batch = await runCharacterBatch({ state, client, contexts, turn });
  if (batch.failures.length) {
    throw new Error('Character agent call failed (no fallback): ' + batch.failures.map(f => `${f.id}: ${f.error}`).join('; '));
  }
  return batch.successes;
}

const { chooseDialogueOrder, refineSceneDialogue } = require('./dialogue.js');
module.exports = { runCharacterAgents, runCharacterBatch, buildCharacterContext, buildContextFromObservation, callCharacterContext, buildObservation, eventVisibleTo, sanitizeAffect, SYSTEM_CHARACTER, compactForHistory, historyTextFor, archiveSummary, chooseDialogueOrder, refineSceneDialogue };
