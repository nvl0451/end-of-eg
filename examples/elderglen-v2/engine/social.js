// Social casino: every conversation/action aimed at an NPC is a gamble with tailored odds.
// Generic "help/socialize/ask" is weak and gets on their nerves (patience); real initiative means naming what
// they actually want (freedom, the Ram, order, secrets, the stables, herbs), using verified leverage or cutting a deal.
// Outcomes: great / ok / snag / backfire — trust, leads/clues, testimony, rumours, suspicion, heat, bans.
'use strict';
const RNG = require('./rng.js');
const D = require('./deduction.js');
const Gates = require('./gates.js');

const WANTS = {
  lord_harmon: { re: /\b(law|order|charter|tax|taxes|writ|deed|respect|authority|keep|stability|rebel|rebels|rule|statute|duty)\b/i, flavor: 'order and the law' },
  lady_harmon: { re: /\b(secret|secrets|letter|letters|power|husband|lord|whisper|flatter|gossip|poison|foxglove|influence|court|solar)\b/i, flavor: 'secrets and leverage' },
  elyra: { re: /\b(herb|herbs|garden|forest|patient|patients|heal|healing|remedy|remedies|peace|nature|charm|moon|night-?bloom|ward|tincture|leaves)\b/i, flavor: 'her garden and the old forest' },
  igan: { re: /\b(horse|horses|stable|stables|mira|respect|debt|debts|keys|farrier|stall|stalls|oats|ride|rideable|hand)\b/i, flavor: 'his stables and Mira' },
  bram: { re: /\b(tavern|ram|debt|debts|ledger|custom|customers|regulars|cellar|business|mira|protect|deed|ale|trade|roof)\b/i, flavor: "the Gilded Ram and Mira's safety" },
  mira: { re: /\b(free|freedom|south|escape|cart|road|coin|coins|leave|leaving|start|own life|barmaid|travel|passage|ticket|away)\b/i, flavor: 'a way out of Elderglen' }
};
const RIVALS = { mira: ['bram'], bram: ['mira'], lord_harmon: ['lady_harmon'], lady_harmon: ['lord_harmon'], igan: ['bram'], elyra: [] };
const LOC_LABEL = { tavern: 'the Gilded Ram', village_square: 'the square', stables: 'the stables', herbalist_shack: "the herbalist's shack", lord_castle: 'the keep', forest: 'the forest' };
function wantsOf(id) { return WANTS[id] || { re: /\b(help|honest|truth|respect|promise)\b/i, flavor: 'a fair word' }; }
function ensure(state) {
  if (!state.social) state.social = { patience: {}, banUntil: {}, counters: 0, allies: {}, last: null };
  const s = state.social; if (!s.patience) s.patience = {}; if (!s.banUntil) s.banUntil = {}; if (!s.allies) s.allies = {};
  return s;
}
function nameOf(state, id) { const c = state.characters && state.characters[id]; return c ? c.name : id; }
function mk(type, actor, targets, location, payload) { return { type, actor: actor || 'system', targets: targets || [], location: location || 'tavern', payload: payload || {}, visualCue: null }; }
function addAff0(state, id, deltas) { try { require('./rules.js').addAffect(state, id, deltas); } catch { /* ignore */ } }
function rosterWitnessIds(state) { const cs = state.case || {}; return [cs.witness, cs.witness2].filter(w => w && w.who && state.characters && state.characters[w.who]).map(w => w.who); }
function witnessSaw(state, id) { const cs = state.case || {}; const w = [cs.witness, cs.witness2].find(x => x && x.who === id); return w ? String(w.saw || '') : ''; }
function isWitnessSpoken(state, id) { return !!(state.story && state.story.witnessBroken && state.story.witnessBroken[id]); }

const INSULT_RE = /\b(?:fuck\w*|shit(?:\w*)?|bitch\w*|whore\w*|bastard\w*|idiot\w*|moron\w*|arse\w*|ass(?:hole)?s?|prick\w*|cunt\w*|faggot\w*|pussy|suck(?:s|ed|ing)?|scum|filth|stupid|dumb|useless|shut up|coward\w*|liar\w*|thief|thieves|pig\w*|slut\w*|wench|crone|inbred|peasant scum)\b/i;
const HOSTILE_RE = /\b(?:insult\w*|curse\w*|swear\w*|threaten\w*|kill you|i'?ll kill|shut up|get out|hate you|you'?re (?:a |all )?(?:idiots?|fools?|dead|done|finished)|i don'?t give a (?:shit|fuck)|who gives a (?:shit|fuck))\b/i;
function isHostileText(text, volume) {
  const t = String(text || '');
  return INSULT_RE.test(t) || HOSTILE_RE.test(t) || volume === 'shout';
}

function approachOf(tool, text, act) {
  const t = (String(tool || '') + ' ' + String(act || '') + ' ' + String(text || '')).toLowerCase();
  if (INSULT_RE.test(t) || HOSTILE_RE.test(t)) return 'insult';
  if (/\b(threaten|blackmail|or else|i'?ll ruin|i will ruin|expose you|warn you|scare)\b/i.test(t)) return 'threat';
  if (/\b(offer|deal|bargain|pay|coin|coins|buy|bribe|guarantee|propose|swear|promise|stake|deed)\b/i.test(t)) return 'deal';
  if (/\b(flirt|seduce|kiss|charm|bed)\b/i.test(t)) return 'flirt';
  if (/\b(help|assist|carry|fetch|fix|mend|protect|defend|take care|nurse|tend)\b/i.test(t)) return 'help';
  return 'ask';
}

function resolve(state, { targetId, tool = 'SAY', text = '', act = '', turn = null }) {
  const target = state.characters && state.characters[targetId];
  if (!target || target.status !== 'alive') return { outcome: 'none', success: false, events: [], result: null };
  // Lord/Lady inside the keep behind a shut gate are out of reach from the approach
  if (Gates.insideKeep(state, target)) return { outcome: 'none', success: false, events: [], result: null };
  const s = ensure(state); const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  const nm = nameOf(state, targetId); const location = target.location || state.player.location;
  const rawText = String(text || '').trim();
  const ban = s.banUntil[targetId] || 0;
  if (t < ban) {
    if (isHostileText(rawText, '')) {
      state.player.heat = Math.min(5, (state.player.heat || 0) + 1);
      addAff0(state, targetId, { suspicion: 0.05, anger: 0.08 });
      s.outbursts = Array.isArray(s.outbursts) ? s.outbursts : [];
      s.outbursts.push({ turn: t, location: state.player.location, hostile: true, target: targetId, text: rawText.slice(0, 80) });
    }
    return { outcome: 'banned', success: false, events: [mk('SOCIAL_REFUSED', targetId, ['player'], state.player.location, { target: targetId, text: nm + ' turns their shoulder: "I have nothing more for you. Not today."' })], result: { outcome: 'banned', target: targetId } };
  }
  const want = wantsOf(targetId); const tailored = want.re.test(rawText);
  const approach = approachOf(tool, rawText, act);
  const verifiedKeywords = (state.clues || []).filter(c => c.found && c.verified && !c.lost && c.state !== 'destroyed').flatMap(c => D.significant(c.fragment + ' ' + (c.detail || '')));
  const words = D.significant(rawText); const leverage = words.some(w => verifiedKeywords.includes(w));
  const warmGeneric = (approach === 'ask' || approach === 'help') && !tailored && !leverage;
  if (warmGeneric) s.patience[targetId] = (s.patience[targetId] || 0) + 1;
  else s.patience[targetId] = Math.max(0, (s.patience[targetId] || 0) - 1);
  const patience = s.patience[targetId] || 0;
  const trust = Number(target.affect && target.affect.trust) || 0;
  const susp = Number(target.affect && target.affect.suspicion) || 0;
  let chance = 0.48 + (tailored ? 0.26 : 0) + (leverage ? 0.1 : 0) + trust * 0.22 - susp * 0.22 - patience * 0.14 + (approach === 'deal' ? 0.05 : 0) + (act === 'favor' ? 0.04 : 0);
  // the living world can put people in a better or worse mood
  if (state.lifeworld && state.lifeworld.diversionTurn && state.lifeworld.diversionTurn === t) chance += 0.08;
  if (state.lifeworld && state.lifeworld.targetMood && state.lifeworld.targetMood[targetId] === 'tense') chance -= 0.08;
  if (state.lifeworld && state.lifeworld.targetMood && state.lifeworld.targetMood[targetId] === 'open') chance += 0.08;
  chance = Math.max(0.08, Math.min(0.94, chance));
  s.counters = (s.counters || 0) + 1;
  const roll = Math.round(RNG.rngFor((state.meta && state.meta.seed) || 1, 'social', t, targetId, s.counters)() * 100);
  let outcome;
  if (roll <= Math.round(chance * 100) - 19) outcome = 'great';
  else if (roll <= Math.round(chance * 100)) outcome = 'ok';
  else if (roll <= Math.round(chance * 100) + 14) outcome = 'snag';
  else outcome = 'backfire';
  if (warmGeneric && patience >= 2) outcome = ({ great: 'ok', ok: 'snag', snag: 'backfire', backfire: 'backfire' })[outcome];
  // Insulting someone to their face is never a successful social roll: it always lands as a backfire.
  if (approach === 'insult') outcome = 'backfire';
  const events = [];
  const result = { target: targetId, outcome, roll, chance: Math.round(chance * 100), tailored, approach, leverage, patience };
  const addAff = (deltas) => { try { require('./rules.js').addAffect(state, targetId, deltas); } catch { /* ignore */ } };
  let witnessSpoke = false, clueId = null;

  if (outcome === 'great' || outcome === 'ok') {
    const trustGain = outcome === 'great' ? 0.16 : 0.06;
    addAff(outcome === 'great' ? { trust: trustGain, suspicion: -0.05 } : { trust: trustGain });
    result.trustDelta = trustGain;
    const witness = rosterWitnessIds(state).includes(targetId) && !isWitnessSpoken(state, targetId);
    if (witness && tailored && (outcome === 'great' || (trust + trustGain) >= 0.28)) {
      // the witness decides to talk — earned by initiative (or a great opening)
      state.story = state.story || {}; state.story.witnessBroken = state.story.witnessBroken || {};
      state.story.witnessBroken[targetId] = true; witnessSpoke = true;
      const saw = witnessSaw(state, targetId);
      D.addNote(state, nm + ' told you: "I saw ' + saw + '."', { source: 'testimony', keywords: ['saw', 'witness', ...D.significant(saw).slice(0, 8)] });
      events.push(mk('TESTIMONY', targetId, ['player'], state.player.location, { target: targetId, witnessId: targetId, text: nm + ' lowers their voice: "I saw ' + saw + '. I will not say it twice."', saw }));
      result.witnessSpoke = true; result.statement = saw;
    } else if (outcome === 'great' || (tailored && outcome === 'ok')) {
      // organic lead or clue from the conversation
      const clue = pickTalkClue(state, targetId);
      if (clue) {
        clue.found = true; clue.raw = true; clue.verified = false; if (!clue.state || clue.state === 'intact') clue.state = 'found';
        D.addNote(state, nm + ' pointed you to something: "' + String(clue.fragment || '').slice(0, 120) + '".', { source: 'talk', keywords: D.significant(clue.fragment + ' ' + (clue.placeLabel || '')) });
        events.push(mk('CLUE_FOUND', 'player', [], state.player.location, { clueId: clue.id, fragment: clue.fragment, source: 'talk:' + targetId, text: nm + ' lets you see something worth keeping: "' + String(clue.fragment || '').slice(0, 120) + '."' }));
        clueId = clue.id; result.clueId = clueId;
      } else {
        const note = organicHint(state, targetId, nm);
        if (note) result.note = note.text;
      }
    } else {
      // ok without tailoring: just a scrap of atmosphere/general information, no concrete gain
      D.addNote(state, nm + ' was guarded but let one thing slip: "' + (outcome === 'ok' ? 'people in this village watch who asks questions.' : '') + '"', { source: 'talk' });
      result.note = 'a guarded answer';
    }
    if (outcome === 'great') {
      for (const rId of (RIVALS[targetId] || [])) { const r = state.characters[rId]; if (r && r.status === 'alive') { try { require('./rules.js').addAffect(state, rId, { suspicion: 0.05, anger: 0.03 }); } catch { /* ignore */ } } }
      result.rivalNotice = (RIVALS[targetId] || []).filter(id => state.characters[id]);
    }
  } else if (outcome === 'snag') {
    addAff({ suspicion: 0.1, anger: 0.05 });
    if (s.patience[targetId] >= 3) s.banUntil[targetId] = t + 2;
    events.push(mk('SOCIAL_SNAG', targetId, ['player'], state.player.location, { target: targetId, text: nm + ' stiffens: "You are pushing your luck, stranger. Say what you actually want or leave me be."' }));
    result.suspicionDelta = 0.1;
  } else {
    addAff({ suspicion: 0.2, anger: 0.12, fear: 0.05 });
    state.player.heat = Math.min(5, (state.player.heat || 0) + 1);
    s.banUntil[targetId] = t + 2;
    if (approach === 'threat') addAff({ fear: 0.2, anger: 0.1 });
    result.suspicionDelta = 0.2; result.heatDelta = 1; result.bannedUntil = s.banUntil[targetId];
    const offence = approach === 'insult'
      ? nm + ' goes cold: "Watch your mouth. Say that to me again and you will regret it."'
      : nm + ' takes offence: "Enough! You come into this village and pry like a bailiff — folk will hear of this."';
    events.push(mk('SOCIAL_BACKFIRE', targetId, ['player'], state.player.location, { target: targetId, text: offence }));
    try {
      require('./rules.js').addRumor(state, targetId, nm + ' warns the village: the stranger is trouble and asks too many questions.', { truthValue: 0.3, location: target.location, targets: (state.roster || []).filter(id => id !== targetId && state.characters[id] && state.characters[id].location === target.location && state.characters[id].status === 'alive') });
      require('./rules.js').tellTheWatch(state, 'Word reaches the keep: the stranger insulted ' + nm + ' at ' + (LOC_LABEL[state.player.location] || state.player.location) + ' before witnesses.', { source: 'rumour', aboutPlayer: true, location: state.player.location });
    } catch { /* ignore */ }
    // the culprit hears that the stranger is making enemies
    const kid = state.truth && state.truth.killer_id; const k = state.characters && state.characters[kid];
    if (k && k.status === 'alive') { try { require('./counterplay.js').notify(state, kid, 'stranger_meddling', 'Word reaches you: the stranger angered ' + nm + ' today.'); } catch { /* ignore */ } }
  }
  s.last = { target: targetId, outcome, turn: t };
  s.allies[targetId] = (Number(target.affect && target.affect.trust) || 0) >= 0.5;
  return { outcome, success: outcome === 'great' || outcome === 'ok', events, result, witnessSpoke, clueId };
}

function pickTalkClue(state, targetId) {
  const target = state.characters[targetId]; if (!target) return null;
  const clues = (state.clues || []).filter(c => !c.found && !c.planted && !c.epic && c.location === target.location && !/^c[456]$/.test(c.id));
  // prefer world-knowledge clues tied to the speaker: suspect/weapon first
  clues.sort((a, b) => (Number(!!b.definitive) - Number(!!a.definitive)) || String(a.id).localeCompare(String(b.id)));
  return clues[0] || null;
}
function organicHint(state, targetId, nm) {
  const hidden = (state.clues || []).filter(c => !c.found && !c.planted && !c.epic && c.location !== state.player.location);
  if (!hidden.length) return null;
  const c = hidden[Math.abs((state.meta && state.meta.turn) || 1) % hidden.length];
  const place = c.placeLabel || LOC_LABEL[c.location] || 'somewhere in the village';
  const txt = nm + ': "If I were you, I would take a hard look at ' + place + '."';
  return D.addNote(state, txt, { source: 'hint', keywords: D.significant(place + ' ' + (LOC_LABEL[c.location] || '')) });
}

function publicView(state) {
  const s = ensure(state);
  return { allies: Object.keys(s.allies).filter(id => s.allies[id]), patience: { ...s.patience }, refusedUntil: { ...s.banUntil }, last: s.last ? { target: s.last.target, outcome: s.last.outcome, turn: s.last.turn } : null };
}
// The room hears what the player says to nobody in particular: everyone present reacts, hostile words raise heat.
function resolveRoom(state, { text = '', volume = 'public', turn = null } = {}) {
  const loc = state.player.location;
  const s = ensure(state); const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  // characters inside a shut keep do not hear what is said on the gate step
  const listeners = (state.roster || []).map(id => state.characters[id]).filter(c => c && c.status === 'alive' && c.location === loc && !c.hidden && !Gates.insideKeep(state, c));
  const hostile = isHostileText(text, volume);
  const events = [];
  s.outbursts = Array.isArray(s.outbursts) ? s.outbursts : [];
  s.outbursts.push({ turn: t, location: loc, hostile, text: String(text || '').slice(0, 80) });
  if (s.outbursts.length > 40) s.outbursts.shift();
  const result = { outcome: hostile ? 'outburst' : 'overheard', listeners: listeners.length, heatDelta: 0, outburst: hostile };
  // The keep gate: a guard holds the step; the shut gate answers instead of the Lord/Lady inside.
  if (Gates.atClosedCastleGate(state)) {
    const gateState = state.consequences && state.consequences.gate;
    const guard = gateState && gateState.guardId ? state.characters[gateState.guardId] : null;
    const guardId = guard && guard.status === 'alive' ? guard.id : 'gate_guard';
    const gname = guard && guard.status === 'alive' ? guard.name : 'The keep gate guard';
    const line = hostile
      ? gname + ' steps in front of the gate: "That is enough. State your business plainly or step back down into the square."'
      : gname + ' keeps the step: "The keep is closed to strangers. Say your business from there."';
    events.push(mk('SAY', guardId, ['player'], loc, { text: line, name: gname, target: null, volume: 'public' }));
    if (hostile) {
      for (const c of listeners) addAff0(state, c.id, { suspicion: 0.05, anger: 0.05 });
      state.player.heat = Math.min(5, (state.player.heat || 0) + 1);
      result.heatDelta = 1;
      try { require('./rules.js').tellTheWatch(state, 'Word reaches the keep gate: the stranger is shouting insults on the step of the Black Keep.', { source: 'rumour', aboutPlayer: true, location: 'lord_castle' }); } catch { /* ignore */ }
    }
    if (guard && guard.status === 'alive') addAff0(state, guard.id, { suspicion: 0.05, anger: hostile ? 0.08 : 0.02 });
    s.last = { target: guardId, outcome: hostile ? 'outburst' : 'overheard', turn: t };
    return { outcome: result.outcome, success: !hostile, events, result };
  }
  if (!listeners.length) { result.outcome = 'empty'; return { outcome: 'empty', success: false, events, result }; }
  if (!hostile) {
    events.push(mk('ROOM_REACTS', null, [], loc, { text: 'A few heads turn at the words; nobody answers directly.', hostile: false }));
    return { outcome: 'overheard', success: true, events, result };
  }
  const recentHostile = s.outbursts.filter(o => o.hostile && o.location === loc && o.turn >= t - 3).length;
  result.hostileCount = recentHostile;
  for (const c of listeners) addAff0(state, c.id, { suspicion: 0.06, anger: 0.06 + (isHostileText(text, '') ? 0.05 : 0) });
  state.player.heat = Math.min(5, (state.player.heat || 0) + 1);
  result.heatDelta = 1;
  // the voice of the room: the highest authority present, otherwise the first listener
  const prio = (c) => c.id === 'lord_harmon' ? 0 : /guard|captain/i.test(String(c.id) + ' ' + String(c.archetype || '')) ? 1 : c.id === 'bram' ? 2 : 3;
  const speaker = listeners.slice().sort((a, b) => prio(a) - prio(b))[0];
  const nm = speaker.name || speaker.id;
  const line = isHostileText(text, '')
    ? nm + ' turns on you: "Watch your mouth in this room." The room goes quiet and watches what happens next.'
    : nm + ' and the room stop and stare at the noise.';
  events.push(mk('ROOM_REACTS', speaker.id, ['player'], loc, { target: speaker.id, text: line, hostile: true, insult: isHostileText(text, '') }));
  s.last = { target: speaker.id, outcome: 'outburst', turn: t };
  // word of a public outburst reaches the keep and the watch even when they were not in the room
  try { require('./rules.js').tellTheWatch(state, 'Word reaches the keep: the stranger is shouting ' + (isHostileText(text, '') ? 'insults and filth' : 'at the top of their voice') + ' at ' + (LOC_LABEL[loc] || loc) + '.', { source: 'rumour', aboutPlayer: true, location: loc }); } catch { /* ignore */ }
  return { outcome: 'outburst', success: false, events, result };
}
module.exports = { ensure, resolve, resolveRoom, approachOf, wantsOf, isHostileText, publicView, WANTS, RIVALS, organicHint, pickTalkClue, INSULT_RE, HOSTILE_RE };
