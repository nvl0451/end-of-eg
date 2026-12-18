// PlayerIntent parser: deterministic rules first, tiny optional LLM classifier fallback for ambiguous freeform.
'use strict';
const { LOCATION_IDS, normalizeLocation } = require('../engine/world.js');
const { catalogFor } = require('../engine/registry.js');
const C = require('../engine/item-catalog.js');
const E = require('../engine/epics.js');

const PLAYER_TOOLS = catalogFor('character').filter(t => ['GATE', 'STORY_ERRAND', 'STORY_SOCIAL', 'READ_OMEN', 'MOVE', 'LOOK', 'SEARCH', 'SAY', 'INTERACT', 'USE_ITEM', 'TAKE_ITEM', 'GIVE_CLUE', 'SHARE_RUMOR', 'LIE', 'DROP_PROP', 'FOLLOW', 'HIDE', 'REPORT', 'DETAIN', 'ATTACK', 'DEFEND', 'CHALLENGE_DUEL', 'FLEE', 'STEAL', 'OFFER', 'SEDUCE', 'HELP', 'THREATEN', 'ACCUSE', 'CONFESS', 'WAIT', 'EPIC_ACT', 'VERIFY_CLUE', 'SECURE_WITNESS', 'WATCH_SCENE', 'DEDUCE', 'BLAST_ACT'].includes(t.name)).map(t => t.name);

const NAME_TITLES = new Set(['lord', 'lady', 'red', 'old', 'young', 'the', 'sir', 'madam', 'miss', 'master', 'captain']);
const MOVE_VERB_SRC = 'go|walk|head|travel|move|run|leave|return|ride|come|flee|escape|slip|sneak|cross|approach|stride|stroll|wander|hurry|rush|proceed|set off|make (?:my|our|your|his|her|their) way|make for|march|climb|descend';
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
  // A character right after an action verb wins: "When Bram turns to the till, I tip Mira" -> Mira, not Bram.
  const verbRe = /\b(?:ask(?:ing|ed)?|tell(?:ing)?|tip(?:ping)?|pay(?:ing)?|bribe|hand(?:ing)?|show(?:ing)?|giv(?:e|ing)|help(?:ing)?|offer(?:ing)?|threaten(?:ing)?|seduce|accus(?:e|ing)|charg(?:e|ing)|attack(?:ing)?|strik(?:e|ing)|detain|arrest(?:ing)?|follow(?:ing)?|steal(?:ing)?|present(?:ing)?|talk(?:ing)? to|speak(?:ing)? to|say(?:ing)? to|whisper(?:ing)? to|question(?:ing)?|confront(?:ing)?)\b/gi;
  let bestVerb = null, m;
  while ((m = verbRe.exec(lower))) {
    const vEnd = m.index + m[0].length;
    for (const x of mentions) {
      const gap = x.index - vEnd;
      if (gap >= 0 && gap <= 30 && (!bestVerb || gap < bestVerb.gap || (gap === bestVerb.gap && x.len > bestVerb.len))) bestVerb = Object.assign({}, x, { gap });
    }
    if (bestVerb) break;
  }
  if (bestVerb) {
    const chosen = mentions.find(x => x.id === bestVerb.id && x.index === bestVerb.index) || bestVerb;
    return chosen.id;
  }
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
  const verbRe = new RegExp('\\b(?:' + MOVE_VERB_SRC + ')\\b', 'gi');
  const verbs = []; let m;
  while ((m = verbRe.exec(raw))) verbs.push(m.index);
  if (!verbs.length) return null;
  const prepRe = /\b(?:to|into|toward|towards|for)\s+(?:the\s+)?/gi;
  let chosen = null;
  while ((m = prepRe.exec(raw))) {
    const before = raw.slice(Math.max(0, m.index - 70), m.index);
    if (!(new RegExp('\\b(?:' + MOVE_VERB_SRC + ')\\b', 'i')).test(before)) continue;
    const segStart = m.index + m[0].length;
    const seg = raw.slice(segStart, segStart + 80);
    // "to enter / to search / to ask ..." is a purpose clause, not a destination
    if (/^(?:enter|get|go|try|search|look|ask|find|see|take|open|pass|speak|talk|check|verify|protect|watch|meet|question|confront)\b/i.test(seg.trim())) continue;
    const locs = findLocations(seg);
    // later destination clauses win: "walk out into the square and make my way to the herbalist's shack"
    if (locs.length) chosen = { ...locs.sort((a, b) => a.index - b.index)[0], index: segStart + locs[0].index };
  }
  if (chosen) return chosen;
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
  return String(text).replace(new RegExp('^.*?\\b(?:' + MOVE_VERB_SRC + '|take me|bring me)\\b[^,.;]*?\\b' + (locMatch.loc.includes('_') ? locMatch.loc.replace(/_/g, '[ _]') : locMatch.loc.replace(/_/g, '[ _]')) + '[^,.;]*?(?:\\band\\b|\\bthen\\b|[,.;])?', 'i'), '').trim();
}

function speechText(rest, quoted, target, state, lowerRest) {
  if (quoted) return quoted.slice(0, 400);
  let r = String(rest || '').trim().replace(/^(?:and\s+then|and|then|to)\s+/i, '').trim();
  const verb = /\b(say(?:s|ing)?|speak(?:s|ing)?|tell(?:s|ing)?|ask(?:s|ing|ed)?|shout(?:s|ing)?|whisper(?:s|ing)?|call(?:s|ing)? out|reply(?:ing|s)?|answer(?:s|ing|ed)?)\b/i.exec(r);
  if (verb && target) {
    // drop "ask <name>" / "tell <name> to" so the spoken line reads as a sentence, not "Elyra what ..."
    const afterVerb = r.slice(verb.index + verb[0].length).replace(/^\s*(?:to\s+)?/i, '');
    const ch = state.characters && state.characters[target];
    const names = [ch && ch.name, target].filter(Boolean).map(x => String(x).toLowerCase());
    const low = afterVerb.toLowerCase();
    let cut = -1, cutLen = 0;
    for (const n of names) { const i = low.indexOf(n); if (i >= 0 && (cut < 0 || i < cut)) { cut = i; cutLen = n.length; } }
    {
      // cut off any clause before the speech verb: "I unfold the writ for Elyra, asking whether ..." -> "whether ..."
      const beforeVerb = r.slice(0, verb.index).replace(/[\s,;]+(?:and|then)\s*$/i, '').trim();
      let tail = cut >= 0 ? afterVerb.slice(cut + cutLen) : afterVerb;
      tail = tail.replace(/^[\s,:;-]+/, '').replace(/^(?:to|that)\s+/i, '').trim();
      if (tail && (/^(?:ask|tell)/i.test(verb[0]) || /[\s,;](?:and|then)\b|,$/i.test(beforeVerb))) r = tail;
    }
  }
  if (!r) return String(rest || '').slice(0, 400);
  r = r.charAt(0).toUpperCase() + r.slice(1);
  if (/^(what|why|how|when|where|who|which|do|did|does|is|are|was|were|can|could|would|will|have|has|had)\b/i.test(r) && !/[?.!]$/.test(r)) r += '?';
  return r.slice(0, 400);
}
function parseRules(text, state) {
  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();
  const intents = [];
  if (!raw) return intents;
  // thinking actions are recognised on the whole utterance before movement parsing (descriptive words like 'stride' or 'stables' inside evidence text must not turn them into MOVE)
  const lowerAll = raw.toLowerCase();
  // Act II — The Blast: freeform action maps to a blast beat while the powder keg is going off
  if (state.blast && state.blast.active && !state.blast.outcome && /\b(fight|stand (?:and )?fight|attack|strike|slay|hold (?:the|my) ground|draw (?:my )?(?:sword|blade|knife)|rally|gather|raise the village|claim|take (?:the )?(?:ram|tavern|keep|village|throne)|seize|barricade|bargain|parley|negotiate|treat|pact|bind|placate|ride out|ride away|ride south|flee|escape|run (?:for|to)|leave (?:the|this) village|mount|take (?:a|the) horse|hide|shelter|take cover|duck|stay low|lie low|help|save|rescue|shield|evacuate|pull .* out|protect)\b/i.test(lowerAll)) {
    try { const Blast = require('../engine/blast.js'); intents.push({ tool: 'BLAST_ACT', args: { action: Blast.classifyAction(raw) } }); return intents; } catch { /* fall through */ }
  }
  if (/\b(verify|authenticate|confirm|certify|corroborate|validate)\b|\b(double[- ]?check|prove)\b.{0,20}\b(evidence|clue|letter|strap|prints|token)\b/i.test(lowerAll)) {
    const cm = /\b(?:clue\s*(?:id\s*)?)?([cemfp]\d{1,2})\b/i.exec(lowerAll);
    const t0 = findCharacter(raw, state);
    intents.push({ tool: 'VERIFY_CLUE', args: { ...(cm ? { clueId: cm[1].toLowerCase() } : {}), ...(t0 ? { with: t0 } : {}) } });
    return intents;
  }
  if (/\b(deduce|deduction|piece (?:it|them|things) together|put (?:it|them|things) together|connect\b|infer|conclude|theorize|theory|show (?:how|why|that)|that'?s how)\b/i.test(lowerAll) && !/\b(accuse|accusing|charged?|denounce|arrest)\b/i.test(lowerAll)) {
    const slots = [];
    if (/\b(how|method|means|weapon|killed|struck)\b/i.test(lowerAll)) slots.push('method');
    if (/\b(why|motive|reason|wanted|needed|cover|silence|lied|lie|planted|frame)\b/i.test(lowerAll)) slots.push('motive');
    if (/\b(where|there|present|opportunity|saw|seen|access|keys?)\b/i.test(lowerAll)) slots.push('presence');
    const ids = []; const reId = /\b([cemfp]\d{1,2})\b/gi; let mm; while ((mm = reId.exec(lowerAll))) ids.push(mm[1].toLowerCase());
    const t0 = findCharacter(raw, state);
    const pri = /\b(why|motive|reason)\b/i.test(lowerAll) ? 'motive' : /\b(how|method|means|weapon)\b/i.test(lowerAll) ? 'method' : /\b(where|there|present)\b/i.test(lowerAll) ? 'presence' : null;
    const slotPick = slots.length === 1 ? slots[0] : pri;
    intents.push({ tool: 'DEDUCE', args: { ...(t0 ? { suspect: t0 } : {}), ...(slotPick ? { slot: slotPick } : {}), claim: raw.slice(0, 400), ...(ids.length ? { evidenceIds: Array.from(new Set(ids)) } : {}) } });
    return intents;
  }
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

  // ----- deduction: the player interprets evidence into a theory -----
  if (/\b(deduce|deduction|piece (?:it|them|things) together|put (?:it|them|things) together|connect\b|infer|conclude|theorize|theory|show (?:how|why|that)|that'?s how)\b/i.test(lowerRest) && !/\b(accuse|accusing|charged?|denounce|arrest)\b/i.test(lowerRest)) {
    const slots = [];
    if (/\b(how|method|means|weapon|killed|struck)\b/i.test(lowerRest)) slots.push('method');
    if (/\b(why|motive|reason|wanted|needed|cover|silence|lied|lie|planted|frame)\b/i.test(lowerRest)) slots.push('motive');
    if (/\b(where|there|present|opportunity|saw|seen|access|keys?)\b/i.test(lowerRest)) slots.push('presence');
    const ids = []; const reId = /\b([cemfp]\d{1,2})\b/gi; let mm; while ((mm = reId.exec(lowerRest))) ids.push(mm[1].toLowerCase());
    const pri = /\b(why|motive|reason)\b/i.test(lowerRest) ? 'motive' : /\b(how|method|means|weapon)\b/i.test(lowerRest) ? 'method' : /\b(where|there|present)\b/i.test(lowerRest) ? 'presence' : null;
    const slotPick = slots.length === 1 ? slots[0] : pri;
    push('DEDUCE', { ...(target ? { suspect: target } : {}), ...(slotPick ? { slot: slotPick } : {}), claim: rest.slice(0, 400), ...(ids.length ? { evidenceIds: Array.from(new Set(ids)) } : {}) });
    return intents;
  }

  // ----- cat-and-mouse casework actions (verify evidence, secure a witness, watch a scene) -----
  if (/\b(verify|authenticate|confirm|certify|corroborate|validate)\b|\b(double[- ]?check|prove)\b.{0,20}\b(evidence|clue|letter|strap|prints|token)\b/i.test(lowerRest)) {
    const cm = /\b(?:clue\s*(?:id\s*)?)?([cemfp]\d{1,2})\b/i.exec(lowerRest);
    const clueId = cm ? cm[1].toLowerCase() : null;
    const withM = /\bwith\s+([^,.;]+)$/i.exec(rest) || /\b(?:ask|get|have)\s+([^,.;]+?)\s+to\s+(?:verify|confirm|authenticate|corroborate)/i.exec(rest);
    push('VERIFY_CLUE', { ...(clueId ? { clueId } : {}), ...(target ? { with: target } : {}) });
    return intents;
  }
  const rosterWitnesses = [state.case && state.case.witness && state.case.witness.who, state.case && state.case.witness2 && state.case.witness2.who].filter(x => x && state.characters && state.characters[x]);
  if (target && rosterWitnesses.includes(target) && !/\b(accuse|accusing|charged?|denounce|arrest(?:ing)?)\b/i.test(lowerRest) && (
    (/\b(protect|secure|shelter|escort|safehouse|safe[- ]house|guard|hide|swear|sworn|deposition)\b/i.test(lowerRest) && /\b(witness|testimony|statement|deposition|protect|protection|secure|shelter|escort|safehouse|swear|sworn)\b/i.test(lowerRest)) ||
    /\b(take|bring|escort|get)\b.{0,30}\b(sworn|official|formal)?\s*(statement|testimony|deposition)\b/i.test(lowerRest) ||
    (/\b(hide|shelter|protect|secure|escort)\b/i.test(lowerRest) && /\b(mira|elyra|igan|bram|lady|spy|stablehand|witness|her|him|them)\b/i.test(lowerRest))
  ) && !/\bverify|authenticate|corroborate\b/i.test(lowerRest)) {
    push('SECURE_WITNESS', { target });
    return intents;
  }
  if (/\b(stake\s?out|stakeout|set (?:a |up a )?watch|keep watch|keep an eye|watch over|stand watch|lie in wait|ambush|guard the|watch the (?:place|room|area|scene|door|hall|bar|shack|stables|keep|square))\b/i.test(lowerRest)) {
    const watchText = rest.replace(/\bkeep (?:a |an )?(?:watch|eye)\b/gi, ' ').replace(/\bwatch over\b/gi, ' ');
    const lm = findLocation(watchText) || dest;
    push('WATCH_SCENE', lm ? { location: lm.loc } : {});
    return intents;
  }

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
  const gateVerb = /\b(get(?:ting)? in(?:to)?|enter(?:ing)?|break(?:ing)? into|slip(?:ping)? into|sneak(?:ing)? into|go(?:ing)? inside|pass(?:ing)? the gate|get(?:ting)? past|open(?:ing)? the (?:ward|hut door|keep gate|gate)|try(?:ing)? the (?:ward|door|gate))\b/i;
  const gateHut = gateVerb.test(lowerRest) && /\b(hut|ward|threshold|crooked door|witch'?s? (?:door|hut)|herbalist'?s? (?:door|hut))\b/i.test(lowerRest) && destLoc === 'herbalist_shack';
  const gateKeep = gateVerb.test(lowerRest) && /\b(keep|castle|hall|great hall|guards?|pass)\b/i.test(lowerRest) && destLoc === 'lord_castle';
  const gateForest = (gateVerb.test(lowerRest) || /\b(walk|pass|take)\b.{0,20}\b(forest|woods|road|path)\b/i.test(lowerRest)) && /\b(forest|woods|trees|road|path)\b/i.test(lowerRest) && destLoc === 'forest';
  const enterKnown = /\b(enter|go into|go inside|step inside|walk into|get into)\b.{0,24}\b(hut|herbalist|shack|keep|castle|hall)\b/i.test(lowerRest);
  const isOmen = /\b(read(?:ing)?|consult(?:ing)?|study(?:ing)?|sens(?:e|ing))\b.{0,24}\b(omen|signs?|portent)\b|\bomen\b/i.test(lowerRest) && !target;
  const isHerb = /\b(gather(?:ing)?|pick(?:ing)?|collect(?:ing)?|forag(?:e|ing)|find(?:ing)?)\b.{0,30}\b(herbs?|night-?bloom\w*|tansy|yarrow)\b|\bherbs? at the forest|\bnight-?bloom\w*/i.test(lowerRest) && !target;
  const isRowan = /\browan\b/i.test(lowerRest) && !target;
  const isCloak = /\b(spy'?s? cloak|disguise cloak|steal a cloak|buy a cloak|find a cloak)\b/i.test(lowerRest) && !target;
  const isWork = /\b(work|take|pick up|do)\b.{0,20}\b(a )?(shift|job|work)\b|\bearn (some )?(coin|money|wages)\b|\bwork for coin\b/i.test(lowerRest) && !target;
  const isWait = /\b(wait|stay)\b.{0,24}\b(dawn|daylight|morning|dusk|night|till|until)\b/i.test(lowerRest);
  let storyAny = false;
  if (isOmen) { push('READ_OMEN', {}); storyAny = true; }
  else {
    if (isCloak) { push('STORY_ERRAND', { kind: 'spy_cloak' }); storyAny = true; }
    else if (isRowan) { push('STORY_ERRAND', { kind: 'rowan_twig' }); storyAny = true; }
    else if (isHerb) { push('STORY_ERRAND', { kind: 'forest_herb' }); storyAny = true; }
    else if (isWork) { push('STORY_ERRAND', { kind: 'coin' }); storyAny = true; }
    else if (isWait) {
      const wantDay = /\b(dawn|daylight|morning|sunrise|first light|day)\b/i.test(lowerRest);
      const wantNight = /\b(dusk|night|evening|moon|dark|darkness)\b/i.test(lowerRest);
      const until = wantDay && !wantNight ? 'day' : (wantNight && !wantDay ? 'night' : null);
      push('STORY_ERRAND', until ? { kind: 'wait', until } : { kind: 'wait' }); storyAny = true;
    }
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
      if (/\b(earn|gain|build|win)\b.{0,20}\b(trust|confidence|favour|favor|friendship)\b/i.test(lowerRest) && target) { push('STORY_SOCIAL', { target, act: 'socialize', text: rest.slice(0, 220) }); storyAny = true; }
      else if (/\b(do|run|perform|swear)\b.{0,20}\b(a )?(favour|favor|errand|service)\b/i.test(lowerRest) && target) { push('STORY_SOCIAL', { target, act: 'favor', text: rest.slice(0, 220) }); storyAny = true; }
      else if (/\b(pay|bribe|tip|hand (over )?(some )?coins?)\b/i.test(lowerRest) && target && !/\bpay(?:ing|s|ed)?\s+for\b/i.test(lowerRest)) { const cm = /(\d+)\s*coins?/i.exec(lowerRest); const wm = /\b(one|two|three|four|five|six|seven|eight|nine|ten)\s+coins?\b/i.exec(lowerRest); const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }; push('STORY_SOCIAL', { target, act: 'pay', coins: cm ? Number(cm[1]) : wm ? words[wm[1].toLowerCase()] : 4 }); storyAny = true; }
    }
  }
  if (storyAny) return intents;
  // epic boss confrontation: natural language like "strike the wyrm" / "ring the bell for the dead" / "bind it with the old pact"
  if (typeof E.activeBossEntry === 'function') {
    const be = E.activeBossEntry(state);
    if (be) {
      const info = E.bossInfo(state);
      const apKeys = info ? Object.keys(info.approaches || {}) : [];
      const bossish = /\b(wyrm|serpent|spirit|mere|lake|water|bell|church|priest|altar|it|them|dark)\b/i.test(lowerRest);
      if (!target || bossish) {
        const rules = [
          ['ring', /\b(ring(?:ing|s|ed)?|toll(?:ing|s|ed)?|chime(?:s|ing)?|bell)\b/i],
          ['plunder', /\b(plunder(?:ing)?|steal(?:ing)?|take the ledger|grab the ledger|loot(?:ing)?|rob(?:bing)?)\b/i],
          ['bind', /\b(bind(?:ing|s)?|seal(?:ing|ed|s)?|banish(?:ing|ed)?|lull(?:ing)?|lay(?:ing)? .{0,20}rest|put(?:ting)? .{0,20}rest|ward(?:ing)?|pact|prayer|ritual)\b/i],
          ['parley', /\b(bargain(?:ing)?|offer(?:ing|s)?|parley(?:ing)?|trade|deal(?:ing)?|speak(?:ing)?|talk(?:ing)?|feed(?:ing)?|sacrifice|name)\b/i],
          ['fight', /\b(fight(?:ing)?|strik(?:e|ing|es)|attack(?:ing|s)?|slay(?:ing)?|kill(?:ing)?|smash(?:ing)?|stab(?:bing)?|cut(?:ting)?|shoot(?:ing)?|burn(?:ing)?|destroy(?:ing)?|break(?:ing)?|driv(?:e|ing))\b/i],
          ['flee', /\b(flee(?:ing)?|run(?:ning)?|escap(?:e|ing)|retreat(?:ing)?|withdraw(?:ing)?)\b/i]
        ];
        for (const [key, re] of rules) {
          if ((key === 'flee' || apKeys.includes(key)) && re.test(lowerRest)) { push('EPIC_ACT', { epicId: be.id, approach: key }); return intents; }
        }
      }
    }
  }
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
  else if (/\b(search(?:es|ed|ing)?|examin(?:e|es|ed|ing)|inspect(?:s|ed|ing)?|check(?:s|ed|ing)?|look(?:s|ed|ing)? for|investigat(?:e|es|ed|ing)|rummag(?:e|es|ed|ing))\b/i.test(lowerRest)) push('SEARCH', { target: cleanRest(rest, /.*?\b(?:search(?:es|ed|ing)?|examin(?:e|es|ed|ing)|inspect(?:s|ed|ing)?|check(?:s|ed|ing)?|look(?:s|ed|ing)? for|investigat(?:e|es|ed|ing)|rummag(?:e|es|ed|ing))\b/i) || rest.slice(0, 80), detail: rest.slice(0, 120) });
  else if (/\b(hide|sneak|duck|conceal)\b/i.test(lowerRest)) push('HIDE', { spot: rest.slice(0, 80), stealthCheck: true });
  else if (/\b(flee|escape|run away|run for|bolt|slip away)\b/i.test(lowerRest)) { const lm = findLocation(rest); push('FLEE', lm ? { to: lm.loc } : {}); }
  else if (/\b(look(?:s|ed|ing)?|observ(?:e|es|ed|ing)|watch(?:es|ed|ing)?|star(?:e|es|ed|ing))\b/i.test(lowerRest)) push('LOOK', { target: cleanRest(rest, /.*?\b(?:look(?:s|ed|ing)?|observ(?:e|es|ed|ing)|watch(?:es|ed|ing)?|star(?:e|es|ed|ing))\b/i) || rest.slice(0, 80) });
  else if (/\b(report|tell the guard|tell the lord|inform)\b/i.test(lowerRest) && target) { const lm = findLocation(rest); push('REPORT', { to: target, subject: rest.slice(0, 120), info: rest.slice(0, 240), targetLocation: lm ? lm.loc : state.player.location }); }
  else if (/\b(say(?:s|ing)?|speak(?:s|ing)?|tell(?:s|ing)?|ask(?:s|ing|ed)?|shout(?:s|ing)?|whisper(?:s|ing)?|call(?:s|ing)? out|reply(?:ing|s)?|answer(?:s|ing|ed)?)\b/i.test(lowerRest)) {
    push('SAY', { text: speechText(rest, quoted, target, state, lowerRest), target, volume: /\b(shout|yell|scream|call out)\b/i.test(lowerRest) ? 'shout' : /\bwhisper\b/i.test(lowerRest) ? 'whisper' : 'public' });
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
MOVE{to:locationId}; LOOK{target}; SEARCH{target,detail?}; SAY{text,target?,volume?}; INTERACT{target,verb}; USE_ITEM{itemId,use?,target?}; TAKE_ITEM{itemId}; GIVE_CLUE{to,clueId}; SHARE_RUMOR{text}; LIE{text}; DROP_PROP{prop,mode?}; FOLLOW{target}; HIDE{spot}; REPORT{to,subject,info?}; DETAIN{target}; ATTACK{target}; DEFEND{stance}; CHALLENGE_DUEL{target,stakes?}; FLEE{to?}; STEAL{target,itemId}; OFFER{target,terms}; SEDUCE{target}; HELP{target}; THREATEN{target,demand?}; ACCUSE{target,evidence[]}; CONFESS{crime?}; WAIT{reason?}; EPIC_ACT{approach,epicId?} only during an active epic boss confrontation (approach: fight|bind|parley|ring|plunder|flee). VERIFY_CLUE{clueId?,with?} authenticates a raw clue; SECURE_WITNESS{target} protects a spoken witness; WATCH_SCENE{location?} guards a place from tampering. DEDUCE{suspect, slot?: presence|method|motive, claim, evidenceIds?} turns evidence and testimony into a theory insight (all three slots needed to convict).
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
