// PlayerIntent parser: deterministic rules first, tiny optional LLM classifier fallback for ambiguous freeform.
'use strict';
const { LOCATION_IDS, normalizeLocation } = require('../engine/world.js');
const { catalogFor } = require('../engine/registry.js');
const C = require('../engine/item-catalog.js');

const PLAYER_TOOLS = catalogFor('character').filter(t => ['GATE', 'STORY_ERRAND', 'STORY_SOCIAL', 'READ_OMEN', 'MOVE', 'LOOK', 'SEARCH', 'SAY', 'INTERACT', 'USE_ITEM', 'TAKE_ITEM', 'GIVE_CLUE', 'SHARE_RUMOR', 'LIE', 'DROP_PROP', 'FOLLOW', 'HIDE', 'REPORT', 'DETAIN', 'ATTACK', 'DEFEND', 'CHALLENGE_DUEL', 'FLEE', 'STEAL', 'OFFER', 'SEDUCE', 'HELP', 'THREATEN', 'ACCUSE', 'CONFESS', 'WAIT'].includes(t.name)).map(t => t.name);

const NAME_TITLES = new Set(['lord', 'lady', 'red', 'old', 'young', 'the', 'sir', 'madam', 'miss', 'master', 'captain']);
function findCharacter(text, state, exclude = 'player') {
  const lower = String(text || '').toLowerCase();
  const mentions = [];
  for (const id of state.roster) {
    const ch = state.characters[id]; if (!ch || ch.id === exclude) continue;
    const full = String(ch.name || '').toLowerCase();
    const parts = full.split(/\s+/).filter(Boolean);
    const names = new Set([full, id.toLowerCase()]);
    for (const part of parts) if (part.length >= 4 && !NAME_TITLES.has(part)) names.add(part);
    for (const n of names) {
      if (n.length < 3) continue;
      let idx = lower.indexOf(n);
      while (idx >= 0) {
        const before = idx > 0 ? lower[idx - 1] : ' ';
        const after = idx + n.length < lower.length ? lower[idx + n.length] : ' ';
        if (!/[a-z]/.test(before) && !/[a-z]/.test(after)) {
          mentions.push({ id, len: n.length, index: idx, present: ch.status === 'alive' && ch.location === state.player.location && !ch.hidden });
          break;
        }
        idx = lower.indexOf(n, idx + 1);
      }
    }
  }
  if (!mentions.length) return null;
  // Prefer someone actually in the player's scene (so "help Bram keep the Ram out of the Lord's hands" targets Bram, not the absent Lord),
  // then the earliest boundary-respecting mention, then the longest name.
  mentions.sort((a, b) => (Number(b.present) - Number(a.present)) || (a.index - b.index) || (b.len - a.len));
  return mentions[0].id;
}
const LOC_ALIASES = { tavern: ['tavern', 'gilded ram', 'ram', 'inn', 'bar'], village_square: ['village square', 'village_square', 'square', 'market', 'plaza'], stables: ['stables', 'stable', 'barn'], herbalist_shack: ['herbalist shack', "herbalist's shack", 'herbalist', 'shack', 'hut'], lord_castle: ["lord's castle", 'lord_castle', 'castle', 'keep'], forest: ['forest', 'woods', 'trees'] };
function findLocations(text) {
  const lower = String(text || '').toLowerCase();
  const out = [];
  for (const loc of LOCATION_IDS) {
    let best = null;
    for (const a of LOC_ALIASES[loc]) {
      let from = 0, idx;
      while ((idx = lower.indexOf(a, from)) >= 0) {
        // avoid matching "bar" inside unrelated words
        const before = idx > 0 ? lower[idx - 1] : ' '; const after = idx + a.length < lower.length ? lower[idx + a.length] : ' ';
        const ok = /^[a-z]/ .test(a) ? (!/[a-z]/.test(before) && !/[a-z]/.test(after)) : true;
        if (ok && (!best || (idx < best.index))) { best = { loc, len: a.length, index: idx, text: a }; break; }
        from = idx + 1;
      }
    }
    if (best) out.push(best);
  }
  return out;
}
function findLocation(text) {
  const all = findLocations(text);
  if (!all.length) return null;
  return all.sort((a, b) => b.len - a.len)[0];
}
function findDestination(text) {
  const raw = String(text || '');
  const verbRe = /\b(go|walk|head|travel|move|run|leave|return|ride|come|flee|escape|slip|sneak)\b/gi;
  const verbs = []; let m;
  while ((m = verbRe.exec(raw))) verbs.push(m.index);
  if (!verbs.length) return null;
  const prepRe = /\b(?:to|into|toward|towards|for)\s+(?:the\s+)?/gi;
  while ((m = prepRe.exec(raw))) {
    const before = raw.slice(Math.max(0, m.index - 50), m.index);
    if (!/\b(go|walk|head|travel|move|run|leave|return|ride|come|flee|escape|slip|sneak)\b/i.test(before)) continue;
    const segStart = m.index + m[0].length;
    const seg = raw.slice(segStart, segStart + 80);
    const locs = findLocations(seg);
    if (locs.length) { const l = locs.sort((a, b) => a.index - b.index)[0]; return { ...l, index: segStart + l.index }; }
  }
  // no preposition: nearest location after the last movement verb
  const lastVerb = verbs[verbs.length - 1];
  const after = findLocations(raw).filter(l => l.index > lastVerb).sort((a, b) => a.index - b.index);
  return after[0] || null;
}
function extractQuoted(text) {
  const m = String(text).match(/["“”«]([^"“”»]+)["“”»]/);
  return m ? m[1].trim() : null;
}
function cleanRest(text, verbRegex) {
  return String(text).replace(verbRegex, '').replace(/^[\s,:;-]+/, '').trim();
}
function stripMoveClause(text, locMatch) {
  // remove a leading "go to <location> and" / "leave for <location>," clause
  return String(text).replace(new RegExp('^.*?\\b(?:go|walk|head|travel|move|run|leave|return|ride|come|take me|bring me)\\b[^,.;]*?\\b' + (locMatch.loc.includes('_') ? locMatch.loc.replace(/_/g, '[ _]') : locMatch.loc.replace(/_/g, '[ _]')) + '[^,.;]*?(?:\\band\\b|\\bthen\\b|[,.;])?', 'i'), '').trim();
}

function parseRules(text, state) {
  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();
  const intents = [];
  if (!raw) return intents;
  let rest = raw;
  const dest = findDestination(raw);
  // movement clause first (so "go to the square and search" yields MOVE + SEARCH)
  if (dest) {
    intents.push({ tool: 'MOVE', args: { to: dest.loc } });
    rest = raw.slice(dest.index + dest.len).replace(/^[\s,.;:]+/, '').replace(/^(and|then|where)\b\s*/i, '').trim();
  }
  const lowerRest = rest.toLowerCase();
  if (!rest && intents.length) return intents;
  const target = findCharacter(rest, state);
  const quoted = extractQuoted(rest);
  const push = (tool, args) => { if (intents.length < 4) intents.push({ tool, args }); };

  // ----- inventory: use a carried item / take an item lying here -----
  const carried = Array.isArray(state.player.inventory) ? state.player.inventory : [];
  const carriedItem = C.findItemId(rest, { only: carried });
  const hereIds = Object.values(state.items || {}).filter(it => it && it.location === state.player.location && !it.holder && !it.consumed).map(it => it.id);
  const groundItem = C.findItemId(rest, { only: hereIds });
  const useVerb = /\b(use|drink|eat|throw|light|ignite|read|show|offer|play|break|wear|open|apply|pour|burn|wave|plant|ring|flash|strike|give|share|toss|hide|leave|set|study|inspect|examine|sniff|sip|swing|unlock|lock|save|keep)\b/i;
  const takeVerb = /\b(take|pick up|grab|collect|lift)\b/i;
  if (carriedItem && useVerb.test(lowerRest) && !/^take\b/i.test(lowerRest)) {
    const def = C.getItemDef(carriedItem);
    const explicitUse = /\bu(\d{1,2})\b/i.exec(lowerRest);
    const targetArg = target && target !== 'player' ? target : null;
    const use = C.matchItemUse(def, explicitUse ? explicitUse[0] : null, { text: rest, hasTarget: !!targetArg });
    if (def && use) {
      let chosen = use;
      if (chosen.target === 'other' && !targetArg) chosen = def.uses.find(u => u.target !== 'other') || chosen;
      const args = { itemId: carriedItem, use: chosen.id };
      if (chosen.target === 'other' && targetArg) args.target = targetArg;
      push('USE_ITEM', args);
    }
    return intents;
  }
  if (groundItem && takeVerb.test(lowerRest)) {
    push('TAKE_ITEM', { itemId: groundItem });
    return intents;
  }

  // ----- story investigation actions: gates, omens, errands, social pressures -----
  const destLoc = dest ? dest.loc : state.player.location;
  const gateVerb = /\b(get in|get into|enter|break into|slip into|sneak into|go inside|pass the gate|get past|open the (?:ward|hut door|keep gate|gate)|try the (?:ward|door|gate))\b/i;
  const gateHut = gateVerb.test(lowerRest) && /\b(hut|ward|threshold|crooked door|witch'?s? (?:door|hut)|herbalist'?s? (?:door|hut))\b/i.test(lowerRest) && destLoc === 'herbalist_shack';
  const gateKeep = gateVerb.test(lowerRest) && /\b(keep|castle|hall|great hall|guards?|pass)\b/i.test(lowerRest) && destLoc === 'lord_castle';
  const gateForest = (gateVerb.test(lowerRest) || /\b(walk|pass|take)\b.{0,20}\b(forest|woods|road|path)\b/i.test(lowerRest)) && /\b(forest|woods|trees|road|path)\b/i.test(lowerRest) && destLoc === 'forest';
  const enterKnown = /\b(enter|go into|go inside|step inside|walk into|get into)\b.{0,24}\b(hut|herbalist|shack|keep|castle|hall)\b/i.test(lowerRest);
  const isOmen = /\b(read|consult|study|sense)\b.{0,24}\b(omen|signs?|portent)\b|\bomen\b/i.test(lowerRest) && !target;
  const isHerb = /\b(gather|pick|collect|forage|find)\b.{0,30}\b(herbs?|night-?bloom\w*|tansy|yarrow)\b|\bherbs? at the forest|\bnight-?bloom\w*/i.test(lowerRest) && !target;
  const isRowan = /\browan\b/i.test(lowerRest) && !target;
  const isCloak = /\b(spy'?s? cloak|disguise cloak|steal a cloak|buy a cloak|find a cloak)\b/i.test(lowerRest) && !target;
  const isWork = /\b(work|take|pick up|do)\b.{0,20}\b(a )?(shift|job|work)\b|\bearn (some )?(coin|money|wages)\b|\bwork for coin\b/i.test(lowerRest) && !target;
  const isWait = /\b(wait|stay)\b.{0,24}\b(dawn|daylight|morning|dusk|night|till|until)\b/i.test(lowerRest) && !target;
  let storyAny = false;
  if (isOmen) { push('READ_OMEN', {}); storyAny = true; }
  else {
    if (isCloak) { push('STORY_ERRAND', { kind: 'spy_cloak' }); storyAny = true; }
    else if (isRowan) { push('STORY_ERRAND', { kind: 'rowan_twig' }); storyAny = true; }
    else if (isHerb) { push('STORY_ERRAND', { kind: 'forest_herb' }); storyAny = true; }
    else if (isWork) { push('STORY_ERRAND', { kind: 'coin' }); storyAny = true; }
    else if (isWait) { push('STORY_ERRAND', { kind: 'wait' }); storyAny = true; }
    if (gateHut) { push('GATE', { space: 'hut_in' }); storyAny = true; }
    else if (gateKeep) { push('GATE', { space: 'castle_in' }); storyAny = true; }
    else if (gateForest) { push('GATE', { space: 'forest' }); storyAny = true; }
    else if (enterKnown && !isHerb && !isCloak && !isRowan && !isWork) {
      if (destLoc === 'herbalist_shack' || /\b(hut|herbalist|shack)\b/i.test(lowerRest)) push('GATE', { space: 'hut_in' });
      else if (destLoc === 'lord_castle' || /\b(keep|castle|hall)\b/i.test(lowerRest)) push('GATE', { space: 'castle_in' });
      else push('GATE', {});
      storyAny = true;
    }
    if (!storyAny) {
      if (/\b(earn|gain|build|win)\b.{0,20}\b(trust|confidence|favour|favor|friendship)\b/i.test(lowerRest) && target) { push('STORY_SOCIAL', { target, act: 'socialize' }); storyAny = true; }
      else if (/\b(do|run|perform|swear)\b.{0,20}\b(a )?(favour|favor|errand|service)\b/i.test(lowerRest) && target) { push('STORY_SOCIAL', { target, act: 'favor' }); storyAny = true; }
      else if (/\b(pay|bribe|tip|hand (over )?(some )?coins?)\b/i.test(lowerRest) && target) { const cm = /(\d+)\s*coins?/i.exec(lowerRest); push('STORY_SOCIAL', { target, act: 'pay', coins: cm ? Number(cm[1]) : 4 }); storyAny = true; }
    }
  }
  if (storyAny) return intents;
  if (/^(wait|pass|rest|sleep|stand|sit|do nothing|stay|watch)\b/i.test(lowerRest)) push('WAIT', { reason: rest.slice(0, 80) });
  else if (/\b(challenge|duel|deathmatch)\b/i.test(lowerRest) && target) push('CHALLENGE_DUEL', { target, stakes: /death|to the death|kill/i.test(lowerRest) ? 'to the death' : 'honour' });
  else if (/\b(attack|kill|stab|hit|strike|swing|chop|slash|cut|shoot|murder|execute)\b/i.test(lowerRest) && !/\b(accuse|charge|denounce)\b/i.test(lowerRest) && target) push('ATTACK', { target, ...(extractQuoted(rest) ? { style: 'strike' } : {}) });
  else if (/\b(accuse|charge|denounce)\b/i.test(lowerRest) && target) { const ev = (state.clues || []).filter(c => c.found).map(c => c.id); push('ACCUSE', { target, evidence: ev, reason: rest.slice(0, 140) }); }
  else if (/\b(confess|admit)\b/i.test(lowerRest)) push('CONFESS', { crime: quoted || rest.slice(0, 200), public: true });
  else if (/\b(detain|arrest|seize|capture)\b/i.test(lowerRest) && target) push('DETAIN', { target, reason: rest.slice(0, 100) });
  else if (/\b(steal|pickpocket|pocket|lift|snatch)\b/i.test(lowerRest) && target) push('STEAL', { target, itemId: /\b(knife|key|lamp|ledger|letter|coin|purse|clue|deed|ledger)\b/i.exec(lowerRest)?.[1] || 'ledger' });
  else if (/\b(seduce|flirt|kiss|tempt|bed|marry|woo|court)\b/i.test(lowerRest) && target) push('SEDUCE', { target, approach: rest.slice(0, 120) });
  else if (/\b(offer|deal|propose|bargain|negotiate|pitch|promise)\b/i.test(lowerRest) && target) push('OFFER', { target, terms: rest.slice(0, 300) });
  else if (/\b(threaten|scare|intimidate|warn)\b/i.test(lowerRest) && target) push('THREATEN', { target, demand: rest.slice(0, 140), severity: 1 });
  else if (/\b(help|assist|aid|support|protect)\b/i.test(lowerRest) && target) push('HELP', { target, action: rest.slice(0, 80) });
  else if (/\b(rumor|rumour|slander|gossip|spread|tell everyone|announce)\b/i.test(lowerRest)) {
    let rumorText = quoted;
    if (!rumorText) {
      const colon = rest.indexOf(':');
      rumorText = colon >= 0 ? rest.slice(colon + 1).trim() : rest.replace(/^(spread|tell|announce|start)\s+(a\s+)?(rumou?r|slander|gossip)?\s*(about\s+)?/i, '').trim();
    }
    push(/^(lie|slander|false)\b|\b(?:lie|false|slander)\b/i.test(lowerRest) ? 'LIE' : 'SHARE_RUMOR', { text: (rumorText || rest).slice(0, 220), location: state.player.location });
  }
  else if (/\b(give|share|hand|show|tell)\b.*\b(clue|evidence|knife|letter|note|key)\b/i.test(lowerRest) && target) { const found = (state.clues || []).find(c => c.found && new RegExp(c.id + '|' + c.category, 'i').test(lowerRest)); push('GIVE_CLUE', { to: target, clueId: found ? found.id : ((state.clues || []).find(c => c.found) || { id: 'c1' }).id }); }
  else if (/\b(search|examine|inspect|check|look for|investigate|rummage)\b/i.test(lowerRest)) push('SEARCH', { target: cleanRest(rest, /.*?\b(?:search|examine|inspect|check|look for|investigate|rummage)\b/i) || rest.slice(0, 80), detail: rest.slice(0, 120) });
  else if (/\b(hide|sneak|duck|conceal)\b/i.test(lowerRest)) push('HIDE', { spot: rest.slice(0, 80), stealthCheck: true });
  else if (/\b(flee|escape|run away|run for|bolt|slip away)\b/i.test(lowerRest)) { const lm = findLocation(rest); push('FLEE', lm ? { to: lm.loc } : {}); }
  else if (/\b(look|observe|watch|stare)\b/i.test(lowerRest)) push('LOOK', { target: cleanRest(rest, /.*?\b(?:look|observe|watch|stare)\b/i) || rest.slice(0, 80) });
  else if (/\b(report|tell the guard|tell the lord|inform)\b/i.test(lowerRest) && target) { const lm = findLocation(rest); push('REPORT', { to: target, subject: rest.slice(0, 120), info: rest.slice(0, 240), targetLocation: lm ? lm.loc : state.player.location }); }
  else if (/\b(say|speak|tell|ask|shout|whisper|call out|reply|answer)\b/i.test(lowerRest)) {
    const sayText = quoted || cleanRest(rest, /.*?\b(?:say|speak|tell|ask|shout|whisper|call out|reply|answer)\b/i) || rest;
    push('SAY', { text: sayText.slice(0, 400), target, volume: /\b(shout|yell|scream|call out)\b/i.test(lowerRest) ? 'shout' : /\bwhisper\b/i.test(lowerRest) ? 'whisper' : 'public' });
  } else if (/\b(light|ignite|douse|extinguish|open|close|lock|unlock|pick up|push|pull|turn)\b/i.test(lowerRest)) {
    const verb = /\b(light|ignite|douse|extinguish|open|close|lock|unlock|push|pull|turn|pick up)\b/i.exec(lowerRest)?.[1] || 'interact';
    push('INTERACT', { target: (/\b(lamp|hearth|candle|torch|door|gate|chest|box|well|latch|ledger|book)\b/i.exec(lowerRest)?.[1]) || rest.slice(0, 60), verb });
  } else if (/\b(charm|persuade|convince|talk to|plead|beg)\b/i.test(lowerRest) && target) {
    push('SAY', { text: quoted || rest.slice(0, 400), target, volume: 'public' });
  } else if (target) {
    // freeform addressed at someone: treat as speech to them
    push('SAY', { text: quoted || rest.slice(0, 400), target, volume: 'public' });
  } else {
    // unrecognized freeform: fall back to looking/observing the described thing
    push('LOOK', { target: rest.slice(0, 120) });
  }
  return intents;
}

const SYSTEM_INTENT = `You are an intent classifier for Elderglen, a deterministic RPG engine. Convert the player's freeform action into 1-3 typed tool calls. Allowed tools with required args:
MOVE{to:locationId}; LOOK{target}; SEARCH{target,detail?}; SAY{text,target?,volume?}; INTERACT{target,verb}; USE_ITEM{itemId,use?,target?}; TAKE_ITEM{itemId}; GIVE_CLUE{to,clueId}; SHARE_RUMOR{text}; LIE{text}; DROP_PROP{prop,mode?}; FOLLOW{target}; HIDE{spot}; REPORT{to,subject,info?}; DETAIN{target}; ATTACK{target}; DEFEND{stance}; CHALLENGE_DUEL{target,stakes?}; FLEE{to?}; STEAL{target,itemId}; OFFER{target,terms}; SEDUCE{target}; HELP{target}; THREATEN{target,demand?}; ACCUSE{target,evidence[]}; CONFESS{crime?}; WAIT{reason?}.
Location ids: tavern, stables, herbalist_shack, lord_castle, village_square, forest. Character ids are given in context.
USE_ITEM: itemId must be one of the player's carried item ids; use is an optional use id u1..u10 (choose the one matching the action); target is required only if the use says (target). TAKE_ITEM: itemId must be one of the items at the player's location.
Use SHARE_RUMOR or LIE ONLY when the player explicitly spreads a rumour or tells a lie. Wondering, thinking, guessing, musing or speculating is NEVER a rumour: use WAIT{reason} or LOOK{target}. Use MOVE only when the player changes location. Do not invent targets that are not in the list.
Return ONLY JSON: {"intents":[{"tool":"...","args":{...}}]}. Never invent ids.`;

async function parseIntent(text, state, { client = null } = {}) {
  const rules = parseRules(text, state);
  // Rules handle the common verbs; only use the tiny classifier for clearly ambiguous freeform that has no recognized verb.
  if (rules.length && !(rules.length === 1 && rules[0].tool === 'LOOK' && !/\b(look|observe|watch|stare|examine|inspect)\b/i.test(text))) return { intents: rules, parser: 'rules' };
  if (!client) return { intents: rules.length ? rules : [{ tool: 'LOOK', args: { target: String(text || '').slice(0, 120) } }], parser: 'rules' };
  try {
    const carried = (state.player.inventory || []).map(id => { const d = C.getItemDef(id); return d ? `${d.id} (${d.name})` : id; }).join(', ') || 'none';
    const here = Object.values(state.items || {}).filter(it => it && it.location === state.player.location && !it.holder && !it.consumed).map(it => `${it.id} (${it.name})`).join(', ') || 'none';
    const user = `Player action: "${text}"\nPlayer location: ${state.player.location}\nPresent characters: ${state.roster.map(id => id + ' (' + state.characters[id].name + ')').join(', ') || 'none'}\nCarried items: ${carried}\nItems here: ${here}\nKnown found clues: ${state.clues.filter(c => c.found).map(c => c.id + ':' + c.category).join(', ') || 'none'}`;
    const envModel = process.env.EG_INTENT_MODEL === undefined || process.env.EG_INTENT_MODEL === '' ? 'qwen3.8-flash' : process.env.EG_INTENT_MODEL;
    const intentModel = /^(off|none|rules)$/i.test(String(envModel || '').trim()) ? undefined : envModel;
    const res = await client.call({ kind: 'intent', agent: 'intent', system: SYSTEM_INTENT, user, maxTokens: 180, temperature: 0.1, timeoutMs: 5000, sessionKey: state.meta.sessionId + ':intent', reasoningEffort: 'none', model: intentModel });
    const list = Array.isArray(res.json && res.json.intents) ? res.json.intents : [];
    const valid = list.map(x => ({ tool: String(x.tool || '').toUpperCase(), args: x.args && typeof x.args === 'object' ? x.args : {} })).filter(x => PLAYER_TOOLS.includes(x.tool)).slice(0, 4);
    if (valid.length) return { intents: valid, parser: 'tiny-llm' };
  } catch (e) { /* fall through */ }
  return { intents: rules.length ? rules : [{ tool: 'LOOK', args: { target: String(text || '').slice(0, 120) } }], parser: 'fallback' };
}
module.exports = { parseRules, parseIntent, PLAYER_TOOLS, SYSTEM_INTENT, findCharacter, findLocation };
