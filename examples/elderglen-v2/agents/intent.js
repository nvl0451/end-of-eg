// Player intent classification is done by the LLM only. There is NO keyword/regex action parser.
// One quick LLM call turns the player's raw action into typed tool hints (1-4 tools); the kernel validates every
// hint (required args, ids) and, when something is missing, asks the LLM again with the concrete validation errors.
// The raw action is also passed verbatim to the character, Director and referee agents.
'use strict';
const { LOCATION_IDS, normalizeLocation } = require('../engine/world.js');
const { catalogFor, validateToolCall } = require('../engine/registry.js');
const C = require('../engine/item-catalog.js');
const Gates = require('../engine/gates.js');
const { callWithRetry } = require('./call.js');

const PLAYER_TOOLS = catalogFor('character').filter(t => ['GATE', 'STORY_ERRAND', 'STORY_SOCIAL', 'READ_OMEN', 'MOVE', 'LOOK', 'SEARCH', 'SAY', 'INTERACT', 'USE_ITEM', 'TAKE_ITEM', 'GIVE_CLUE', 'SHARE_RUMOR', 'LIE', 'DROP_PROP', 'FOLLOW', 'HIDE', 'REPORT', 'DETAIN', 'ATTACK', 'DEFEND', 'CHALLENGE_DUEL', 'FLEE', 'STEAL', 'OFFER', 'SEDUCE', 'HELP', 'THREATEN', 'ACCUSE', 'CONFESS', 'WAIT', 'EPIC_ACT', 'VERIFY_CLUE', 'SECURE_WITNESS', 'WATCH_SCENE', 'DEDUCE', 'BLAST_ACT', 'IMPROVISE'].includes(t.name)).map(t => t.name);
const TARGETED = ['ATTACK', 'OFFER', 'SEDUCE', 'HELP', 'THREATEN', 'DETAIN', 'STEAL', 'CHALLENGE_DUEL', 'FOLLOW', 'SECURE_WITNESS', 'ACCUSE'];

// Exact id or exact character full name (case-insensitive). Anything else stays unresolved so the repair round asks the LLM for a real id.
function findCharacter(text, state) {
  const s = String(text || '').trim().toLowerCase();
  if (!s || !state || !state.characters) return null;
  const roster = Array.isArray(state.roster) ? state.roster : Object.keys(state.characters);
  for (const id of roster) {
    const ch = state.characters[id]; if (!ch) continue;
    if (s === String(id).toLowerCase() || s === String(ch.name || '').trim().toLowerCase()) return id;
  }
  // plain whole-name mention in a longer phrase (no aliases, no fuzzy word lists)
  const lower = String(text || '').toLowerCase();
  const hits = [];
  for (const id of roster) {
    const ch = state.characters[id]; if (!ch || !ch.name) continue;
    const full = String(ch.name).toLowerCase(); const idx = lower.indexOf(full);
    if (idx < 0) continue;
    const before = idx > 0 ? lower[idx - 1] : ' '; const after = idx + full.length < lower.length ? lower[idx + full.length] : ' ';
    if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) hits.push({ id, idx, len: full.length });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => (a.idx - b.idx) || (b.len - a.len));
  return hits[0].id;
}
function resolveCharArg(value, state) {
  const s = String(value == null ? '' : value).trim();
  if (!s) return null;
  if (s === 'player') return 'player';
  if (state.characters && state.characters[s]) return s;
  return findCharacter(s, state);
}

const SYSTEM_INTENT = `You classify the player's action in Elderglen (deterministic RPG kernel + LLM agents). Return typed tool hints; the raw action is also sent to the agents. Be literal: what the player says is what they do.
Tools (required args; optional in ?): MOVE{to:locationId}; LOOK{target}; SEARCH{target,detail?}; SAY{text,target?,volume?}; INTERACT{target,verb}; USE_ITEM{itemId,use?,target?}; TAKE_ITEM{itemId}; GIVE_CLUE{to,clueId}; SHARE_RUMOR{text}; LIE{text}; DROP_PROP{prop,mode?}; FOLLOW{target}; HIDE{spot}; REPORT{to,subject,info?}; DETAIN{target}; ATTACK{target}; DEFEND{stance}; CHALLENGE_DUEL{target,stakes?}; FLEE{to?}; STEAL{target,itemId}; OFFER{target,terms}; SEDUCE{target}; HELP{target}; THREATEN{target,demand?}; ACCUSE{target,evidence[]}; CONFESS{crime?}; WAIT{reason?}; GATE{space?,method?}; STORY_ERRAND{kind}; STORY_SOCIAL{target,act}; READ_OMEN{}; EPIC_ACT{approach}; BLAST_ACT{action}; VERIFY_CLUE{clueId?,with?}; SECURE_WITNESS{target}; WATCH_SCENE{location?}; DEDUCE{suspect,slot?,claim,evidenceIds?}; IMPROVISE{intent,target?,location?}.
Rules:
- Up to 4 intents, in the order the player does them. Omit anything with no mechanical weight (laughter, smiles, stage directions).
- Every call MUST include all required args. SEARCH needs target = the concrete thing, place or area searched (never empty). INTERACT needs target = the object acted on. MOVE needs a valid locationId. Tools with {target} need a character id from the Roster (or "player"), never a title or nickname.
- Speech/questions/insults/shouts/rants are SAY. SAY.text must be the player's own words (trim "I say"/"I ask X", never invent a line the player did not write). Target = the person addressed (only if present at the location); no listener named -> SAY without target. A question is SAY, never LOOK. Never copy a description of the player's actions into SAY.text: indirect reported speech ("remind the guard that X", "demand the gate be opened", "tell him to leave") is NOT SAY unless the player gives the actual words spoken; if the player only describes what they do (walk, show, demand, stab), emit the action tool(s) and no SAY.
- Violence (punch, kick, shove, knock out, stab, shoot, kill, attack...) is ATTACK{target}. If the player also speaks/insults, return SAY first, then ATTACK. ATTACK is one landed blow per call: a landed blow drops an ordinary villager, and a second ATTACK on the same target in the same turn finishes a downed or helpless victim (at most 2 ATTACK calls). A blow commits the turn: the attacker stays where they struck while the room and the watch react. If the player's action also says they run, hide or leave after the blow, still emit those MOVE/FLEE/HIDE hints after ATTACK in the order described — the kernel will refuse them and the report will carry the refusal, so the Director narrates the truth.
- Resolve names, roles, nicknames and typos to roster ids from "Roster (name=id)" in the context ("the lord"->lord_harmon, "the guard/captain/King Cobra"->guard_cobra, "the barmaid"->mira, "the innkeeper"->bram, "the herbalist"->elyra, "the stablemaster"->igan, "Redback"->spy_red). Use ids from the context only; never invent ids.
- Continuous actions ("keep insulting", "continue to solve the crime") -> the concrete tool for that action (SAY / SEARCH / DEDUCE / ...).
- MOVE only for changing location to a listed id. LOOK only for pure looking/observing. SEARCH for searching/examining a place or thing. INTERACT for opening/lighting/manipulating objects. TAKE_ITEM only with a ground item id from the context. USE_ITEM ONLY for the item's own listed uses (use = u1..u10 from the item's uses in context; never invent a use description); hitting, stabbing or swinging any object or tool at a person is ATTACK{target}, not USE_ITEM.
- HIDE when the player simply ducks out of sight, sneaks into cover or vanishes; use IMPROVISE only when the player builds, sets or performs something substantive (a trap, device, charm, ritual, spectacle, trick) — not for plain hiding or plain walking.
- GATES: walking to the keep is only MOVE{to:"lord_castle"} and stops at the gate step while the keep gate is shut. Trying to get in / show a pass or report / demand a summons / offer service / use an invitation or disguise / sneak past the ward is GATE{space:"castle_in", method?} with method one of report|service|summons|lady_invite|disguise; hut entry is GATE{space:"hut_in"} (offering|invite|night|token|stealth); the night forest road is GATE{space:"forest"} (daylight|elyra_token).
- STORY_ERRAND when the player gathers herbs or rowan, gets a spy cloak, works a shift for coin, files a report lead, or waits for day/night (kind: forest_herb|rowan_twig|spy_cloak|coin|report|wait). STORY_SOCIAL for a deliberate social approach with a target (act: socialize|favor|pay|threaten|present|ask). READ_OMEN when the player reads an omen.
- If the context says the keep gate is SHUT, Lord and Lady Harmon are inside and NOT present: speaking to them from the gate is SAY without target (the gate guard hears it). When the gate is open they are present normally.
- EPIC_ACT is ONLY for an active epic boss confrontation (EG_EPICS); otherwise epic stunts/performances go to IMPROVISE.
- FORCING THE BLACK KEEP: a shut keep gate can be broken open or climbed over — blowing/burning/smashing the gate (ram, hammer, fire, acid, explosive, collapsing arch, ritual) is IMPROVISE{intent:'break down the keep gate with ...'}; getting over the wall (rope, grappling hook, ladder, climbing route) is IMPROVISE{intent:'climb over the keep wall into the hall'}. Using a suitable carried item for the same purpose stays USE_ITEM with its listed gate/escape use (e.g. grappling hook u1, fire bomb u2, scroll of fireball u2, alchemist's acid u6). A wanted stranger cannot GATE his way in during a manhunt: GATE is the formal way in only, refused while wanted; don't emit GATE for breaking or climbing.
- Breaking, tearing, scratching out or dispelling a magical ward/circle is IMPROVISE{intent:'break the ward'} (the improviser adds the dispel primitive). Watchmen are valid ATTACK targets by their ids from 'Watchmen here' (watch_1, watch_2).
- The Lord stays in his keep; never emit MOVE for lord_harmon.
- IMPROVISE{intent, target?, location?}: use when the player tries to create, set, build, rig, perform or improvise something not covered by the other tools — a trap, snare, lure, ward, charm, ritual, barricade, distraction, spectacle, acrobatic stunt, trick, a clever device. Put the player's own intent in one concrete sentence ("set a hidden trap on the square for the guards", "perform a triple backflip to impress the room"). The kernel's improviser will compose the actual object/effect from generic primitives and it will exist in the world and react to others. Never drop a wild idea — pass it to IMPROVISE.
- If the player is JAILED (cells under the keep): the kernel reads escape/wait/talk/bribe itself; return WAIT{reason:"in the cells"} for any non-escape action.
- SHARE_RUMOR/LIE only when the player deliberately spreads a rumour or a lie.
Return ONLY JSON: {"intents":[{"tool":"...","args":{...}}]}`;

const normText = s => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Resolve ids and apply the few structural normalisations; keeps invalid calls so the validator can report them for repair.
function finalizeIntents(rawList, state, rawAction = '') {
  const list = Array.isArray(rawList) ? rawList : (rawList && typeof rawList === 'object' && rawList.tool ? [rawList] : []);
  const out = [];
  const rawNorm = normText(rawAction);
  for (const x of list) {
    if (!x || typeof x !== 'object') continue;
    let tool = String(x.tool || x.op || x.name || '').toUpperCase();
    const args = x.args && typeof x.args === 'object' && !Array.isArray(x.args) ? { ...x.args } : {};
    if (tool === 'EPIC_ACT' && !(state.epics && Array.isArray(state.epics.active) && state.epics.active.length)) {
      tool = 'IMPROVISE';
      args.intent = String(args.intent || rawAction || '').slice(0, 300);
      delete args.approach;
    }
    if (!PLAYER_TOOLS.includes(tool)) continue;
    if (args.target !== undefined && args.target !== null && args.target !== '') {
      const id = resolveCharArg(args.target, state);
      if (id) args.target = id; // unresolved targets stay as-is and fail validation -> repair
    }
    if (args.to !== undefined && args.to !== null && args.to !== '') {
      if (tool === 'REPORT' || tool === 'GIVE_CLUE') { const id = resolveCharArg(args.to, state); if (id) args.to = id; }
      else { const loc = normalizeLocation(args.to); if (loc) args.to = loc; }
    }
    if (args.with !== undefined) { const id = resolveCharArg(args.with, state); if (id) args.with = id; else delete args.with; }
    if (tool === 'SAY') {
      args.text = String(args.text == null ? '' : args.text).slice(0, 420);
      // the spoken line must come from the player's own words: the classifier may trim them, never invent them
      if (rawNorm && args.text.trim() && !rawNorm.includes(normText(args.text))) args.text = String(rawAction).slice(0, 420);
      if (!['whisper', 'public', 'shout'].includes(args.volume)) args.volume = 'public';
      if (args.target === 'player') delete args.target;
    }
    if (tool === 'GIVE_CLUE') {
      if (!args.to && args.target) args.to = args.target;
      delete args.target;
      if (args.to) { const who = resolveCharArg(args.to, state); if (who) args.to = who; }
    }
    if (tool === 'IMPROVISE') {
      args.intent = String(args.intent || rawAction || '').slice(0, 300);
      if (args.target !== undefined && args.target !== null) { const id = resolveCharArg(args.target, state); if (id) args.target = id; else delete args.target; }
    }
    out.push({ tool, args });
    if (out.length >= 4) break;
  }
  return out;
}

function isWatchHunterId(state, id) { return !!((state.watch && state.watch.hunters) || []).some(h => h.id === id); }
function validateIntents(list, state) {
  const valid = [], errors = [];
  for (const it of list) {
    const v = validateToolCall({ tool: it.tool, args: it.args }, 'character');
    if (!v.ok) { errors.push(it.tool + ' (' + v.reason + ')'); continue; }
    const args = v.args || {};
    if (TARGETED.includes(it.tool)) {
      if (!args.target || (args.target !== 'player' && !state.characters[args.target] && !isWatchHunterId(state, args.target))) { errors.push(it.tool + ' (target "' + String(args.target || '') + '" is not a roster character id or watchman id)'); continue; }
    }
    if (it.tool === 'ATTACK' && args.target === 'player') { errors.push('ATTACK (target must be another character, not yourself)'); continue; }
    valid.push({ tool: it.tool, args });
  }
  return { valid, errors };
}

function normalizeIntents(rawList, state, rawAction = '') {
  return validateIntents(finalizeIntents(rawList, state, rawAction), state).valid.slice(0, 4);
}

function intentContext(state, raw) {
  const here = state.player.location;
  const atClosedGate = Gates.atClosedCastleGate(state);
  const jailed = !!(state.player && state.player.jailed);
  const present = (state.roster || []).filter(id => { const c = state.characters[id]; return c && c.status === 'alive' && c.location === here && !c.hidden && !Gates.hiddenInKeep(state, c) && !(Number(c.incapacitatedUntil) > ((state.meta && state.meta.turn) || 0)); }).map(id => { const c = state.characters[id]; return `${id} (${c.name}; ${c.archetype || c.role || ''})`; });
  const roster = (state.roster || []).map(id => { const c = state.characters[id]; return c ? `${c.name}=${id}` : id; });
  const carried = (state.player.inventory || []).map(id => { const d = C.getItemDef(id); return d ? `${d.id} (${d.name})` : id; }).join(', ') || 'none';
  const itemsHere = Object.values(state.items || {}).filter(it => it && it.location === here && !it.holder && !it.consumed).map(it => `${it.id} (${it.name})`).join(', ') || 'none';
  const last = (state.recent || []).slice(-1)[0];
  const recent = last ? `T${last.turn}: ${String(last.narration || '').slice(0, 240)}` : 'none';
  const gateNote = here === 'lord_castle' ? (Gates.playerInsideKeep(state) ? 'CLOSED BUT THE PLAYER IS INSIDE THE HALL (climbed in): villagers and the Harmons inside are present and reachable' : atClosedGate ? 'SHUT (castle_in is closed: the player is on the gate step; the villagers, Lord and Lady inside are NOT present/reachable; a guard holds the step; forcing the gate or climbing the wall is IMPROVISE with a breach effect, or USE_ITEM with a suitable item)' : 'OPEN (castle_in is open: you are admitted to the keep)') : 'n/a';
  const jailNote = jailed ? `JAILED in the cells under the keep; sentence: ${state.player.jailed.sentence === 'death' ? 'DEATH — execution on turn ' + state.player.jailed.untilTurn + ' unless you escape' : 'release on turn ' + state.player.jailed.untilTurn} (only escape/wait/talk/bribe matter)` : 'no';
  const improvised = (state.improvised || []).filter(o => !o.consumed && o.location === here).map(o => `${o.name} (${o.kind}${o.hidden ? ', hidden' : ''})`).join('; ') || 'none';
  const watchmenHere = ((state.watch && state.watch.hunters) || []).filter(h => h.status === 'alive' && h.location === here).map(h => `${h.id} (${h.name})`).join('; ') || 'none';
  const wardHere = ((state.wards || []).filter(w => w.status === 'active' && w.location === here && w.untilTurn > ((state.meta && state.meta.turn) || 0)).map(w => `${w.label} (owner ${w.ownerId})`).join('; ')) || 'none';
  return `Player action: "${String(raw || '').slice(0, 600)}"\nLocation: ${here}\nKeep gate: ${gateNote}\nJailed: ${jailNote}\nWard here: ${wardHere}\nWatchmen here: ${watchmenHere}\nPresent here: ${present.join('; ') || 'none'}\nRoster (all characters): ${roster.join('; ')}\nLocations: ${LOCATION_IDS.join(', ')}\nCarried: ${carried}\nHere items: ${itemsHere}\nImprovised here: ${improvised}\nFound clues: ${(state.clues || []).filter(c => c.found).map(c => c.id + ':' + c.category).join(', ') || 'none'}\nRecent narration: ${recent}`;
}

// LLM intent classification: up to 3 rounds (initial + repair rounds driven by concrete validation errors).
// Falls back to the raw words as a public SAY when no client is available or every round fails.
async function parseIntent(text, state, { client = null } = {}) {
  const raw = String(text || '').trim();
  if (!raw) return { intents: [], parser: 'empty' };
  const fallback = [{ tool: 'SAY', args: { text: raw.slice(0, 420), volume: 'public' } }];
  const envModel = process.env.EG_INTENT_MODEL;
  const off = envModel !== undefined && /^(off|none|rules)$/i.test(String(envModel).trim());
  if (!client || off) return { intents: fallback, parser: 'fallback' };
  const model = envModel && String(envModel).trim() ? String(envModel).trim() : undefined;
  const ctxText = intentContext(state, raw);
  let messages = [{ role: 'system', content: SYSTEM_INTENT }, { role: 'user', content: ctxText }];
  let lastEntry = null;
  for (let round = 0; round < 3; round++) {
    let res;
    try {
      res = await callWithRetry(client, { kind: 'intent', agent: 'intent', messages, maxTokens: 340, temperature: 0, sessionKey: state.meta.sessionId + ':intent', reasoningEffort: 'none', ...(model ? { model } : {}) }, { totalMs: Math.max(800, Number(process.env.EG_INTENT_TIMEOUT_MS) || 12000), attemptMs: Math.max(500, Number(process.env.EG_INTENT_ATTEMPT_MS) || 4000), attempts: Math.max(1, Math.min(5, Number(process.env.EG_INTENT_ATTEMPTS) || 3)) });
    } catch (e) { break; }
    lastEntry = (res && res.entry) || lastEntry;
    const body = res && res.json;
    const rawList = Array.isArray(body) ? body : (body && Array.isArray(body.intents) ? body.intents : (body && body.tool ? [body] : []));
    const fin = finalizeIntents(rawList, state, raw);
    const { valid, errors } = validateIntents(fin, state);
    if (valid.length && !errors.length) return { intents: valid.slice(0, 4), parser: round === 0 ? 'llm' : 'llm-repaired', entry: lastEntry, repairs: round };
    if (round >= 2) { if (valid.length) return { intents: valid.slice(0, 4), parser: 'llm-partial', entry: lastEntry, repairs: round }; break; }
    if (!errors.length && !valid.length) {
      // the model returned no usable tools at all: ask it once to encode the action with the allowed tools
      messages = [...messages, { role: 'assistant', content: JSON.stringify(body && typeof body === 'object' ? body : { intents: rawList }) }, { role: 'user', content: 'That returned no valid tool calls. Re-read the player action and encode what actually happens with 1-4 allowed tools and complete required args. If the player creates or performs something unusual, use IMPROVISE{intent}. Return ONLY JSON {"intents":[...]}.\nContext:\n' + ctxText }];
      continue;
    }
    messages = [...messages, { role: 'assistant', content: JSON.stringify(body && typeof body === 'object' ? body : { intents: rawList }) }, { role: 'user', content: `Your tool calls are invalid: ${errors.join('; ')}. Fix them. Every call needs ALL required args filled from the context: SEARCH needs target (the concrete thing/place searched); INTERACT needs target (the object acted on); MOVE needs a valid locationId; target fields need a character id from the Roster. Keep every action the player clearly described, do not invent new ones, and do not silently drop an action. Return ONLY corrected JSON {"intents":[...]}.\nContext:\n${ctxText}` }];
  }
  return { intents: fallback, parser: 'fallback', entry: lastEntry };
}

module.exports = { parseIntent, finalizeIntents, validateIntents, normalizeIntents, PLAYER_TOOLS, SYSTEM_INTENT, findCharacter, intentContext };
