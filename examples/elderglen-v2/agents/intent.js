// Player intent parsing is done by the LLM only. There is NO keyword/regex action parser.
// The player's raw words are the action; one quick LLM call turns them into typed tool hints (1-4 tools)
// which the kernel executes. The raw action is also passed to the character and Director agents, so
// everything the player writes is what happens in the scene.
'use strict';
const { LOCATION_IDS, normalizeLocation } = require('../engine/world.js');
const { catalogFor } = require('../engine/registry.js');
const C = require('../engine/item-catalog.js');
const Gates = require('../engine/gates.js');
const { callWithRetry } = require('./call.js');

const PLAYER_TOOLS = catalogFor('character').filter(t => ['GATE', 'STORY_ERRAND', 'STORY_SOCIAL', 'READ_OMEN', 'MOVE', 'LOOK', 'SEARCH', 'SAY', 'INTERACT', 'USE_ITEM', 'TAKE_ITEM', 'GIVE_CLUE', 'SHARE_RUMOR', 'LIE', 'DROP_PROP', 'FOLLOW', 'HIDE', 'REPORT', 'DETAIN', 'ATTACK', 'DEFEND', 'CHALLENGE_DUEL', 'FLEE', 'STEAL', 'OFFER', 'SEDUCE', 'HELP', 'THREATEN', 'ACCUSE', 'CONFESS', 'WAIT', 'EPIC_ACT', 'VERIFY_CLUE', 'SECURE_WITNESS', 'WATCH_SCENE', 'DEDUCE', 'BLAST_ACT'].includes(t.name)).map(t => t.name);

const NAME_TITLES = new Set(['lord', 'lady', 'red', 'old', 'young', 'the', 'sir', 'madam', 'miss', 'master', 'captain']);

// One-edit typo match ("Kobra" vs "Cobra", "Cobro" vs "Cobra") used only to resolve names in LLM hints.
function typoMatch(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    let d = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++d > 1) return false;
    return d === 1;
  }
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  let i = 0, j = 0, d = 0;
  while (i < s.length && j < l.length) {
    if (s[i] === l[j]) { i++; j++; } else { d++; j++; if (d > 1) return false; }
  }
  return true;
}

const ROLE_ALIASES = [
  [/\b(?:the\s+)?lord(?:\s+harmon)?\b/i, ch => ch.id === 'lord_harmon'],
  [/\b(?:the\s+)?lady(?:\s+harmon)?\b/i, ch => ch.id === 'lady_harmon'],
  [/\b(?:the\s+)?(?:guards?|guard\s*captain|captain|watchman|the\s+watch|officer|sergeant)\b/i, ch => /guard|captain/i.test(String(ch.id || '') + ' ' + String(ch.archetype || ''))],
  [/\b(?:the\s+)?(?:barmaid|barkeeper|bartender)\b/i, ch => ch.id === 'mira'],
  [/\b(?:the\s+)?(?:innkeeper|tavern\s+owner|tavern\s+keeper|barkeep)\b/i, ch => ch.id === 'bram'],
  [/\b(?:the\s+)?(?:herbalist|the\s+witch|healer)\b/i, ch => ch.id === 'elyra'],
  [/\b(?:the\s+)?(?:stablemaster|stable\s?hand|stable\s?boy|groom)\b/i, ch => ch.id === 'igan'],
  [/\b(?:redback|the\s+spy)\b/i, ch => ch.id === 'spy_red']
];

// Resolve a name / role / typo in a piece of text to a roster character id. Present characters win.
function findCharacter(text, state) {
  const lower = String(text || '').toLowerCase();
  if (!state || !state.characters) return null;
  const roster = Array.isArray(state.roster) ? state.roster : Object.keys(state.characters);
  const chars = roster.map(id => state.characters[id]).filter(Boolean);
  const playerLoc = state.player && state.player.location;
  const present = ch => !!(ch.status === 'alive' && playerLoc && ch.location === playerLoc && !ch.hidden);
  const mentions = [];
  const add = (ch, index, len) => { if (!mentions.some(x => x.id === ch.id)) mentions.push({ id: ch.id, index, len, present: present(ch) }); };
  for (const ch of chars) {
    const full = String(ch.name || '').toLowerCase();
    const names = new Set([String(ch.id || '').toLowerCase(), full]);
    for (const part of full.split(/\s+/)) if (part.length >= 4 && !NAME_TITLES.has(part)) names.add(part);
    for (const n of names) {
      if (!n || n.length < 3) continue;
      let idx = lower.indexOf(n);
      while (idx >= 0) {
        const before = idx > 0 ? lower[idx - 1] : ' ';
        const after = idx + n.length < lower.length ? lower[idx + n.length] : ' ';
        if (!/[a-z0-9_]/.test(before) && !/[a-z0-9_]/.test(after)) { add(ch, idx, n.length); break; }
        idx = lower.indexOf(n, idx + 1);
      }
    }
  }
  if (!mentions.length) {
    const tokens = lower.split(/[^a-z]+/).filter(t => t.length >= 4);
    for (const tok of tokens) {
      for (const ch of chars) {
        const parts = [String(ch.name || '').toLowerCase(), String(ch.id || '').toLowerCase()].join(' ').split(/[^a-z]+/).filter(p => p.length >= 4 && !NAME_TITLES.has(p));
        if (parts.some(p => typoMatch(p, tok))) { add(ch, lower.indexOf(tok), tok.length); break; }
      }
    }
  }
  for (const [re, pred] of ROLE_ALIASES) {
    const m = re.exec(lower); if (!m) continue;
    const hit = chars.filter(pred).sort((a, b) => Number(present(b)) - Number(present(a)))[0];
    if (hit) add(hit, m.index, m[0].length);
  }
  if (!mentions.length) return null;
  // A character right after an action verb wins ("I tell Bram ... Mira" -> Bram).
  const verbRe = /\b(?:ask(?:ing|ed)?|tell(?:ing)?|tip(?:ping)?|pay(?:ing)?|bribe|hand(?:ing)?|show(?:ing)?|giv(?:e|ing)|help(?:ing)?|offer(?:ing)?|threaten(?:ing)?|seduce|accus(?:e|ing)|charg(?:e|ing)|attack(?:ing)?|punch(?:ing)?|hit(?:ting)?|strik(?:e|ing)|knock(?:ing)? out|detain|arrest(?:ing)?|follow(?:ing)?|steal(?:ing)?|present(?:ing)?|talk(?:ing)? to|speak(?:ing)? to|say(?:ing)? to|whisper(?:ing)? to|question(?:ing)?|confront(?:ing)?|scream(?:ing)? at|shout(?:ing)? at|yell(?:ing)? at|insult(?:ing)?)\b/gi;
  let bestVerb = null, m;
  while ((m = verbRe.exec(lower))) {
    const vEnd = m.index + m[0].length;
    for (const x of mentions) { const gap = x.index - vEnd; if (gap >= 0 && gap <= 30 && (!bestVerb || gap < bestVerb.gap)) bestVerb = { ...x, gap }; }
    if (bestVerb) break;
  }
  if (bestVerb) return bestVerb.id;
  mentions.sort((a, b) => (Number(b.present) - Number(a.present)) || (a.index - b.index) || (b.len - a.len));
  return mentions[0].id;
}

const SYSTEM_INTENT = `You classify the player's action in Elderglen (deterministic RPG kernel + LLM agents). Return typed tool hints; the raw action is also sent to the agents. Be literal: what the player says is what they do.
Tools (required args): MOVE{to:locationId}; LOOK{target}; SEARCH{target,detail?}; SAY{text,target?,volume?}; INTERACT{target,verb}; USE_ITEM{itemId,use?,target?}; TAKE_ITEM{itemId}; GIVE_CLUE{to,clueId}; SHARE_RUMOR{text}; LIE{text}; DROP_PROP{prop,mode?}; FOLLOW{target}; HIDE{spot}; REPORT{to,subject,info?}; DETAIN{target}; ATTACK{target}; DEFEND{stance}; CHALLENGE_DUEL{target,stakes?}; FLEE{to?}; STEAL{target,itemId}; OFFER{target,terms}; SEDUCE{target}; HELP{target}; THREATEN{target,demand?}; ACCUSE{target,evidence[]}; CONFESS{crime?}; WAIT{reason?}; GATE{space?,method?}; STORY_ERRAND{kind}; STORY_SOCIAL{target,act}; READ_OMEN{}; EPIC_ACT{approach}; BLAST_ACT{action}; VERIFY_CLUE{clueId?,with?}; SECURE_WITNESS{target}; WATCH_SCENE{location?}; DEDUCE{suspect,slot?,claim,evidenceIds?}.
Rules:
- Up to 4 intents, in the order the player does them. Omit anything with no mechanical weight (laughter, smiles, stage directions).
- Speech/questions/insults/shouts/rants are SAY. SAY.text must be the player's own words (trim "I say"/"I ask X", never invent a line the player did not write). Target = the person addressed (only if that character is present at the location); no listener named -> SAY without target (to the room). A question is SAY, never LOOK.
- Violence (punch, hit, kick, shove, knock out, stab, shoot, kill, attack...) is ATTACK{target}. If the player also speaks/insults, return SAY first, then ATTACK.
- Resolve names, roles, nicknames and typos to roster ids ("the lord"->lord_harmon, "the guard/captain/King Cobra"->guard_cobra, "the barmaid"->mira, "the innkeeper"->bram, "the herbalist"->elyra, "the stablemaster"->igan, "Redback"->spy_red). Never invent ids.
- Continuous actions ("keep insulting", "continue to solve the crime") -> the concrete tool for that action (SAY / SEARCH / DEDUCE / ...).
- MOVE only for changing location to a listed id. LOOK only for pure looking/observing. SEARCH for searching/examining a place or thing. INTERACT for opening/lighting/manipulating objects. USE_ITEM/TAKE_ITEM only with item ids from the context.
- GATES: walking to the keep is only MOVE{to:"lord_castle"} and stops at the gate step while the keep gate is shut. Trying to get in / show a pass or report / demand a summons / offer service / use an invitation or disguise / sneak past the ward is GATE{space:"castle_in", method?} with method one of report|service|summons|lady_invite|disguise; hut entry is GATE{space:"hut_in"} (offering|invite|night|token|stealth); the night forest road is GATE{space:"forest"} (daylight|elyra_token).
- STORY_ERRAND when the player gathers herbs or rowan, gets a spy cloak, works a shift for coin, files a report lead, or waits for day/night (kind: forest_herb|rowan_twig|spy_cloak|coin|report|wait). STORY_SOCIAL for a deliberate social approach with a target (act: socialize|favor|pay|threaten|present|ask). READ_OMEN when the player reads an omen.
- If the context says the keep gate is SHUT, Lord and Lady Harmon are inside and NOT present: speaking to them from the gate is SAY without target (the gate guard hears it), and not MOVE/ATTACK/OFFER against the Lord. When the gate is open they are present normally.
- SHARE_RUMOR/LIE only when the player deliberately spreads a rumour or a lie.
Return ONLY JSON: {"intents":[{"tool":"...","args":{...}}]}`;

function resolveCharArg(value, state) {
  const s = String(value == null ? '' : value).trim();
  if (!s) return null;
  if (s === 'player') return 'player';
  if (state.characters && state.characters[s] && !(Array.isArray(state.roster) && state.roster.length && !state.roster.includes(s))) return s;
  return findCharacter(s, state);
}

const normText = s => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function normalizeIntents(rawList, state, rawAction = '') {
  const list = Array.isArray(rawList) ? rawList : (rawList && typeof rawList === 'object' && rawList.tool ? [rawList] : []);
  const out = [];
  const rawNorm = normText(rawAction);
  for (const x of list) {
    if (!x || typeof x !== 'object') continue;
    const tool = String(x.tool || x.op || x.name || '').toUpperCase();
    if (!PLAYER_TOOLS.includes(tool)) continue;
    const args = x.args && typeof x.args === 'object' && !Array.isArray(x.args) ? { ...x.args } : {};
    if (args.target !== undefined && args.target !== null && args.target !== '') {
      const id = resolveCharArg(args.target, state);
      if (id) args.target = id; else delete args.target;
    } else delete args.target;
    if (args.to !== undefined) { const loc = normalizeLocation(args.to); if (loc) args.to = loc; }
    if (args.with !== undefined) { const id = resolveCharArg(args.with, state); if (id) args.with = id; else delete args.with; }
    if (tool === 'SAY') {
      args.text = String(args.text == null ? '' : args.text).slice(0, 420);
      // the spoken line must come from the player's own words: the classifier may trim them, never invent them
      if (rawNorm && args.text.trim() && !rawNorm.includes(normText(args.text))) args.text = String(rawAction).slice(0, 420);
      if (!args.text.trim()) continue;
      if (!['whisper', 'public', 'shout'].includes(args.volume)) args.volume = 'public';
      if (args.target === 'player') delete args.target;
    }
    if (tool === 'REPORT' && args.to) { const who = resolveCharArg(args.to, state); if (who) args.to = who; }
    if (tool === 'GIVE_CLUE') {
      if (!args.to && args.target) args.to = args.target;
      delete args.target;
      const who = resolveCharArg(args.to, state);
      if (!who || !args.clueId) continue;
      args.to = who;
    }
    if (tool === 'ATTACK' && !args.target) continue;
    if (['ACCUSE', 'OFFER', 'SEDUCE', 'HELP', 'THREATEN', 'DETAIN', 'STEAL', 'CHALLENGE_DUEL', 'FOLLOW', 'SECURE_WITNESS'].includes(tool) && !args.target) continue;
    if (tool === 'EPIC_ACT' && !args.approach) { const a = ['fight', 'bind', 'parley', 'ring', 'plunder', 'flee'].find(k => new RegExp(k, 'i').test(JSON.stringify(args))); if (a) args.approach = a; else continue; }
    if (tool === 'BLAST_ACT' && !args.action) continue;
    out.push({ tool, args });
    if (out.length >= 4) break;
  }
  return out;
}

function intentContext(state, raw) {
  const here = state.player.location;
  const atClosedGate = Gates.atClosedCastleGate(state);
  const present = (state.roster || []).filter(id => { const c = state.characters[id]; return c && c.status === 'alive' && c.location === here && !c.hidden && !Gates.insideKeep(state, c); }).map(id => { const c = state.characters[id]; return `${id} (${c.name}; ${c.archetype || c.role || ''})`; });
  const roster = (state.roster || []).map(id => { const c = state.characters[id]; return c ? `${c.name}=${id}` : id; });
  const carried = (state.player.inventory || []).map(id => { const d = C.getItemDef(id); return d ? `${d.id} (${d.name})` : id; }).join(', ') || 'none';
  const itemsHere = Object.values(state.items || {}).filter(it => it && it.location === here && !it.holder && !it.consumed).map(it => `${it.id} (${it.name})`).join(', ') || 'none';
  const last = (state.recent || []).slice(-1)[0];
  const recent = last ? `T${last.turn}: ${String(last.narration || '').slice(0, 240)}` : 'none';
  const gateNote = here === 'lord_castle' ? (atClosedGate ? 'SHUT (castle_in is closed: the player is on the gate step; Lord and Lady Harmon are inside and NOT present/reachable; a guard holds the step)' : 'OPEN (castle_in is open: you are admitted to the keep)') : 'n/a';
  return `Player action: "${String(raw || '').slice(0, 600)}"\nLocation: ${here}\nKeep gate: ${gateNote}\nPresent here: ${present.join('; ') || 'none'}\nRoster (all characters): ${roster.join('; ')}\nLocations: ${LOCATION_IDS.join(', ')}\nCarried: ${carried}\nHere items: ${itemsHere}\nFound clues: ${(state.clues || []).filter(c => c.found).map(c => c.id + ':' + c.category).join(', ') || 'none'}\nRecent narration: ${recent}`;
}

// LLM intent classification: one quick call, <= 4 typed hints. Falls back to "what the player said" (public SAY)
// when no client is available or the classifier fails; the raw action always reaches the agents regardless.
async function parseIntent(text, state, { client = null } = {}) {
  const raw = String(text || '').trim();
  if (!raw) return { intents: [], parser: 'empty' };
  const fallback = [{ tool: 'SAY', args: { text: raw.slice(0, 420), volume: 'public' } }];
  const envModel = process.env.EG_INTENT_MODEL;
  const off = envModel !== undefined && /^(off|none|rules)$/i.test(String(envModel).trim());
  if (!client || off) return { intents: fallback, parser: 'fallback' };
  try {
    const model = envModel && String(envModel).trim() ? String(envModel).trim() : undefined;
    const user = intentContext(state, raw);
    const res = await callWithRetry(client, { kind: 'intent', agent: 'intent', system: SYSTEM_INTENT, user, maxTokens: 300, temperature: 0, sessionKey: state.meta.sessionId + ':intent', reasoningEffort: 'none', ...(model ? { model } : {}) }, { totalMs: Math.max(800, Number(process.env.EG_INTENT_TIMEOUT_MS) || 12000), attemptMs: Math.max(500, Number(process.env.EG_INTENT_ATTEMPT_MS) || 4000), attempts: Math.max(1, Math.min(5, Number(process.env.EG_INTENT_ATTEMPTS) || 3)) });
    const body = res && res.json;
    const rawList = Array.isArray(body) ? body : (body && Array.isArray(body.intents) ? body.intents : (body && body.tool ? [body] : []));
    const valid = normalizeIntents(rawList, state, raw);
    if (valid.length) return { intents: valid, parser: 'llm', entry: res && res.entry || null };
  } catch (e) { /* fall through */ }
  return { intents: fallback, parser: 'fallback' };
}

module.exports = { parseIntent, normalizeIntents, PLAYER_TOOLS, SYSTEM_INTENT, findCharacter };
