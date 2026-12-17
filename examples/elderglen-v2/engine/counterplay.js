// Cat-and-mouse casework (10-point difficulty pass):
//  1 honest information channels (no omniscient clue counter; awareness comes from sight/domain/reports)
//  2 killer's hidden cover-up agenda (tamper/destroy raw clues, silence witnesses, plant leads, spin, power move, flee)
//  3 targeted searches (a lead makes a search focused; blind rummaging is noisy and finds at most one thing)
//  4 search risk/exposure (searches raise exposure; owners/domain and bystanders notice)
//  5 raw clue -> verified evidence (VERIFY_CLUE; verified clues are tamper-proof; false/planted leads exposed on verification)
//  6 living witnesses (fragile when they speak; SECURE_WITNESS makes testimony immune; the killer can silence unsecured ones)
//  7 watchable scenes (WATCH_SCENE guards a location for two turns; tampering there is foiled and revealed)
//  8 active framing (killer plants a lead at a decoy location; planted evidence is a trap until verified)
//  9 pressure meter + escalation (deny -> tamper/silence -> plant/power -> prepare flight -> flee)
// 10 trial as a clash (accusation needs a verified chain + witness; weak cases collapse with defense arguments)
//   + per-character leverage powers (Lord/Lady, Elyra, Igan, Bram, Mira) with their own domains and moves.
'use strict';
const RNG = require('./rng.js');

const DIFF = {
  forgiving: { verifyNeed: 2, defNeed: 1, chainNeed: 4, sabotageEvery: 4, plantMax: 1, powerAt: 60, flightAt: 90, witnessLock: 2, defenseBase: 1, label: 'Forgiving' },
  standard: { verifyNeed: 3, defNeed: 2, chainNeed: 7, sabotageEvery: 3, plantMax: 2, powerAt: 50, flightAt: 75, witnessLock: 2, defenseBase: 1, label: 'Standard' },
  hardboiled: { verifyNeed: 4, defNeed: 3, chainNeed: 10, sabotageEvery: 2, plantMax: 3, powerAt: 40, flightAt: 65, witnessLock: 3, defenseBase: 2, label: 'Hardboiled' }
};
function profile(state) { const d = (state.config && state.config.difficulty) || 'standard'; return DIFF[d] || DIFF.standard; }

const LOC_LABEL = { tavern: 'The Gilded Ram', village_square: 'the village square', stables: 'the stables', herbalist_shack: "the herbalist's shack", lord_castle: 'the Black Keep', forest: 'the forest' };
function locLabel(loc) { return LOC_LABEL[loc] || String(loc || 'the village').replace(/_/g, ' '); }
function titleName(state, id) { const c = state.characters && state.characters[id]; return c ? c.name : id; }

// Per-character leverage: domain = where they hear/see trouble, move = their cornered power.
const POWERS = {
  lord_harmon: {
    name: "The Lord's Writ", domain: ['lord_castle'],
    desc: 'guards, writs and a locked keep answer to you',
    tell: 'The keep gates grind shut and guards take the yard with writs in hand.',
    use(state, cw, ctx) {
      const evs = [];
      cw.killer = cw.killer || state.truth.killer_id;
      const st = ST(); const run = st.syncRunFromState(state);
      try { run.gatesOpen.castle_in = null; delete run.gatesOpen.castle_in; } catch { /* ignore */ }
      if (state.scene && state.scene.activeScene && state.scene.activeScene.location === 'lord_castle' && state.player.location === 'lord_castle') state.player.location = 'village_square';
      state.player.heat = Math.min(5, (state.player.heat || 0) + 1);
      evs.push(mkEvent('POWER_MOVE', 'system', ['player'], 'lord_castle', { power: "The Lord's Writ", text: "The Lord's Writ: the keep gates grind shut and guards clear the yard; the stranger is escorted down to the square while the village whispers." }));
      return evs;
    }
  },
  lady_harmon: {
    name: 'Foxglove and Ink', domain: ['lord_castle'],
    desc: 'a sweet cordial and a forger\'s pen are always within reach',
    tell: 'A cut-glass bottle is unstoppered in the solar; ink dries on a letter nobody admits to writing.',
    use(state, cw, ctx) {
      const evs = [];
      let text = 'Foxglove and Ink: a bitter cordial finds the stranger\'s cup; the room swims and suspicion turns.';
      if (state.player.location === 'lord_castle') { state.player.hp = Math.max(1, Number(state.player.hp || 100) - 12); }
      else {
        const w = unsecuredKnownWitness(state, cw);
        if (w) { silenceWitness(state, cw, w, evs, 'A cup of tea and a soft threat'); }
        else if (state.player.location === 'tavern' || state.player.location === 'herbalist_shack') state.player.hp = Math.max(1, Number(state.player.hp || 100) - 8);
      }
      state.player.suspicion = Math.min(1, (Number(state.player.suspicion) || 0) + 0.05);
      state.player.heat = Math.min(5, (state.player.heat || 0) + 1);
      evs.push(mkEvent('POWER_MOVE', 'system', ['player'], 'lord_castle', { power: 'Foxglove and Ink', text }));
      return evs;
    }
  },
  elyra: {
    name: 'The Old Ward', domain: ['herbalist_shack', 'forest'],
    desc: 'herbs, wards and the old paths of the forest bend to your hand',
    tell: 'Fog pours out of the forest and the ward-lines around the hut shimmer like heat over a kiln.',
    use(state, cw, ctx) {
      const evs = [];
      const st = ST(); const run = st.syncRunFromState(state);
      try { delete run.gatesOpen.forest; } catch { /* ignore */ }
      const raw = knownRawClues(state, cw).find(c => ['herbalist_shack', 'forest'].includes(c.location));
      if (raw) { if (!caveatWatch(state, cw, raw.location, evs, 'The Old Ward')) destroyRawClue(state, cw, raw, evs, 'lost in the ward-fog'); }
      else { state.player.heat = Math.min(5, (state.player.heat || 0) + 1); }
      const w = unsecuredKnownWitness(state, cw); if (w && !raw) silenceWitness(state, cw, w, evs, 'whispers and a charm of nightshade');
      evs.push(mkEvent('POWER_MOVE', 'system', ['player'], 'forest', { power: 'The Old Ward', text: 'The Old Ward: fog rolls over the forest road and the ward-lines close; the old paths answer their keeper, not the stranger.' }));
      return evs;
    }
  },
  igan: {
    name: "The Stablehands' Favour", domain: ['stables'],
    desc: 'stablehands, farriers and a ready length of rope do what the stablemaster asks',
    tell: 'Stablehands drift off the lanes and a lantern goes dark behind the yard.',
    use(state, cw, ctx) {
      const evs = [];
      const raw = knownRawClues(state, cw).find(c => c.location === 'stables');
      if (raw) { if (!caveatWatch(state, cw, raw.location, evs, "The Stablehands' Favour")) destroyRawClue(state, cw, raw, evs, 'carried off in the hay cart'); }
      if (state.player.location === 'stables' || state.visual.timeOfDay === 'night') { state.player.hp = Math.max(1, Number(state.player.hp || 100) - 12); }
      else if (!raw) { state.player.heat = Math.min(5, (state.player.heat || 0) + 1); }
      const w = unsecuredKnownWitness(state, cw); if (w && !raw) silenceWitness(state, cw, w, evs, 'a word from the stablehands');
      evs.push(mkEvent('POWER_MOVE', 'system', ['player'], 'stables', { power: "The Stablehands' Favour", text: "The Stablehands' Favour: men in muddy boots close the stable lane; booze and a promise buy muscle and silence." }));
      return evs;
    }
  },
  bram: {
    name: "The Ram's Hospitality", domain: ['tavern'],
    desc: 'your tavern, its cellar, its keys, its stove and its regulars are yours',
    tell: 'The taproom lamps burn late; a cup is poured that nobody ordered and the cellar bolt scrapes.',
    use(state, cw, ctx) {
      const evs = [];
      const raw = knownRawClues(state, cw).find(c => c.location === 'tavern');
      if (raw) { if (!caveatWatch(state, cw, raw.location, evs, "The Ram's Hospitality")) destroyRawClue(state, cw, raw, evs, 'fed to the taproom stove'); }
      if (state.player.location === 'tavern') { state.player.hp = Math.max(1, Number(state.player.hp || 100) - 10); state.player.suspicion = Math.min(1, (Number(state.player.suspicion) || 0) + 0.04); }
      if (!raw) { const w = unsecuredKnownWitness(state, cw); if (w) silenceWitness(state, cw, w, evs, 'a word from the landlord and a dropped cup'); }
      state.player.heat = Math.min(5, (state.player.heat || 0) + 1);
      evs.push(mkEvent('POWER_MOVE', 'system', ['player'], 'tavern', { power: "The Ram's Hospitality", text: "The Ram's Hospitality: the landlord's keys open every door and his regulars close ranks; a drink turns bitter and the hearth eats what it is fed." }));
      return evs;
    }
  },
  mira: {
    name: "A Barmaid's Touch", domain: ['tavern'],
    desc: 'nimble fingers, a trusting face and the cart-couriers who owe you favours',
    tell: 'A tray clatters and a key turns in a pocket; someone laughs to cover a courier\'s cough.',
    use(state, cw, ctx) {
      const evs = [];
      const raw = knownRawClues(state, cw)[0];
      let stole = false;
      if (raw) { if (!caveatWatch(state, cw, raw.location, evs, "A Barmaid's Touch")) stole = destroyRawClue(state, cw, raw, evs, 'lifted from your notes by nimble fingers'); }
      if (!stole) {
        const w = unsecuredKnownWitness(state, cw);
        if (w) silenceWitness(state, cw, w, evs, 'tears, a coin and a sympathetic ear');
        else state.player.heat = Math.min(5, (state.player.heat || 0) + 1);
      }
      state.player.suspicion = Math.min(1, (Number(state.player.suspicion) || 0) + 0.05);
      evs.push(mkEvent('POWER_MOVE', 'system', ['player'], 'tavern', { power: "A Barmaid's Touch", text: "A Barmaid's Touch: a bright smile and quick fingers; by the time the room looks back, the sleeve is empty and the story has changed." }));
      return evs;
    }
  }
};
function powerFor(id) { return POWERS[id] || { name: 'A Cornered Villager', domain: [], desc: 'you know the lanes and who owes you a favour', tell: 'Someone slips through the lanes; doors close quietly.' , use(state, cw) { state.player.heat = Math.min(5, (state.player.heat || 0) + 1); return [mkEvent('POWER_MOVE', 'system', ['player'], state.player.location, { power: 'A Cornered Villager', text: 'A Cornered Villager: friends in the lanes make the stranger\'s questions suddenly unwelcome.' })]; } }; }

function ST() { return require('./story.js'); }
function R() { return require('./rules.js'); }
function append(state, evt) { return require('./world.js').appendEvent(state, evt); }
function mkEvent(type, actor, targets, location, payload, visualCue) {
  return { type, actor: actor || 'system', targets: targets || [], location: location || 'tavern', payload: payload || {}, visualCue: visualCue === undefined ? null : visualCue };
}
function ensure(state) {
  if (!state) return null;
  if (!state.casework) {
    const cw = {
      version: 1, pressure: 0, stage: 'calm', exposure: 0, leads: {}, awareness: {}, witness: {},
      watch: null, plantedCount: 0, failedAccusations: 0, powerUsed: false, powerUsedAt: null,
      nextSabotageTurn: null, flightWarnTurn: null, fled: false, tells: [], history: [], initialized: false,
      killer: null
    };
    state.casework = cw;
  }
  const cw = state.casework;
  for (const k of ['leads', 'awareness', 'witness']) if (!cw[k] || typeof cw[k] !== 'object') cw[k] = {};
  if (!Array.isArray(cw.tells)) cw.tells = [];
  if (!Array.isArray(cw.history)) cw.history = [];
  if (!cw.initialized) {
    cw.initialized = true;
    cw.killer = state.truth && state.truth.killer_id || null;
    // starting leads: the murder site (public) and the named witness (public hint: "<name> saw something")
    const cs = state.case || {};
    const site = cs.murder && cs.murder.location;
    if (site) addLead(state, site, 'The body was found at ' + (cs.murder.placeLabel || locLabel(site)) + '.', 'case');
    const w = cs.witness && cs.witness.who ? cs.witness.who : null;
    if (w) { const wc = state.characters && state.characters[w]; const wloc = wc ? wc.location : null; if (wloc) addLead(state, wloc, (wc.name || w) + ' was said to have seen something, and is afraid to speak.', 'witness'); }
    if (state.meta && Number.isFinite(Number(state.meta.turn))) cw.nextSabotageTurn = Number(state.meta.turn) + 2;
  }
  if (state.truth && state.truth.killer_id) cw.killer = state.truth.killer_id;
  return cw;
}
function addLead(state, loc, reason, source) {
  if (!loc) return false;
  const cw = ensure(state); if (!cw.leads[loc]) cw.leads[loc] = [];
  const src = source || 'lead'; const txt = String(reason || 'Something points here.').slice(0, 180);
  if (cw.leads[loc].some(l => l.reason === txt)) return false;
  cw.leads[loc].push({ reason: txt, source: src, turn: (state.meta && state.meta.turn) || 0 });
  if (cw.leads[loc].length > 6) cw.leads[loc].shift();
  return true;
}
function hasLead(state, loc) { const cw = ensure(state); return !!(cw.leads[loc] && cw.leads[loc].length); }
function leadReason(state, loc) { const cw = ensure(state); const arr = cw.leads[loc] || []; return arr.length ? arr[arr.length - 1].reason : null; }

function notify(state, chId, kind, detail, extra) {
  if (!chId || !state.characters || !state.characters[chId]) return;
  const cw = ensure(state); if (!cw.awareness[chId]) cw.awareness[chId] = [];
  const entry = Object.assign({ turn: (state.meta && state.meta.turn) || 0, kind, detail: String(detail || '').slice(0, 160) }, extra || {});
  const last = cw.awareness[chId][cw.awareness[chId].length - 1];
  if (last && last.kind === entry.kind && last.detail === entry.detail) return;
  cw.awareness[chId].push(entry);
  if (cw.awareness[chId].length > 16) cw.awareness[chId].shift();
}
function notifyKiller(state, kind, detail, extra) {
  const cw = ensure(state); const kid = cw.killer || (state.truth && state.truth.killer_id); const k = state.characters && state.characters[kid];
  if (!k || k.status !== 'alive') return;
  notify(state, kid, kind, detail, extra);
}
function isKiller(state, id) { const cw = ensure(state); return id && id === (cw.killer || (state.truth && state.truth.killer_id)); }
function domainOwners(state, loc) {
  return Object.keys(POWERS).filter(id => state.characters && state.characters[id] && state.characters[id].status === 'alive' && (POWERS[id].domain || []).includes(loc));
}
function npcKnowledge(state, chId) {
  const cw = ensure(state); const ch = state.characters && state.characters[chId]; const out = [];
  for (const a of (cw.awareness[chId] || []).slice(-6)) {
    let txt = a.detail;
    if (!txt) txt = 'Something happened nearby.';
    out.push(txt);
  }
  if (ch && isKiller(state, chId)) {
    // a killer also knows what the engine has let them get away with
    const p = powerFor(chId);
    if (!cw.powerUsed && cw.pressure >= 35) out.push('You are cornered enough to use your leverage (' + p.name + ') - but only if you know what to strike.');
    const known = Object.values(cw.witness).filter(w => w.spoken && w.known && w.id).map(w => w.id);
    if (known.length) out.push('You know ' + known.map(id => titleName(state, id)).join(', ') + ' spoke to the stranger.');
  }
  return out;
}

// ---------------------------------------------------------------- leads from clues / speech / witnesses
function baseCaseClues(state) { const cs = state.case || {}; return Array.isArray(cs.clues) ? cs.clues : []; }
function clueLocOf(state, id) { const c = (state.clues || []).find(x => x.id === id); if (c && c.location) return c.location; const sc = baseCaseClues(state).find(x => x.id === id); return sc ? sc.location : null; }
function grantLeadsFromClue(state, clue, opts = {}) {
  if (!clue) return [];
  const cw = ensure(state); const out = [];
  if (clue.planted) {
    // a planted lead points at the decoy location on purpose
    if (clue.decoyLocation) { if (addLead(state, clue.decoyLocation, 'A lead points toward ' + locLabel(clue.decoyLocation) + '.', 'planted')) out.push(clue.decoyLocation); }
    return out;
  }
  const cs = baseCaseClues(state);
  const unfound = cs.filter(c => !(state.clues || []).some(s => s.id === c.id && s.found));
  const defs = unfound.filter(c => c.definitive && c.id !== clue.id);
  const pick = [];
  const sameImplic = unfound.filter(c => c.id !== clue.id && Array.isArray(c.implicates) && Array.isArray(clue.implicates) && c.implicates.some(x => clue.implicates.includes(x)));
  for (const c of sameImplic.concat(defs, unfound)) {
    if (pick.length >= 2) break;
    if (!c.location || c.location === clue.location) continue;
    if (pick.some(p => p.location === c.location)) continue;
    pick.push(c);
  }
  if (!pick.length) {
    const alt = unfound.find(c => c.location && c.id !== clue.id);
    if (alt) pick.push(alt);
  }
  for (const c of pick) {
    const reason = clue.category === 'location' ? 'The ' + (clue.fragment || 'trail').replace(/^A |^An /, '').toLowerCase() + ' points on toward ' + locLabel(c.location) + '.' : 'What you found fits something at ' + locLabel(c.location) + '.';
    if (addLead(state, c.location, reason, clue.id)) out.push(c.location);
  }
  return out;
}
function grantLeadsFromWitness(state, id) {
  const cw = ensure(state); const cs = state.case || {}; const out = [];
  const w = [cs.witness, cs.witness2].find(x => x && x.who === id); const c = state.characters && state.characters[id];
  const saw = w ? String(w.saw || '') : '';
  // locations mentioned in the statement
  const hay = (saw + ' ' + (cs.murder && cs.murder.placeLabel || '')).toLowerCase();
  for (const loc of Object.keys(LOC_LABEL)) {
    const words = [loc.replace(/_/g, ' ')].concat(loc === 'tavern' ? ['tavern', 'ram'] : loc === 'village_square' ? ['square', 'market stalls', 'village well'] : loc === 'lord_castle' ? ['keep', 'castle', 'hall'] : loc === 'herbalist_shack' ? ['shack', 'hut', 'herbalist'] : loc === 'stables' ? ['stable'] : ['forest', 'woods', 'clearing', 'mere']);
    if (words.some(wd => hay.includes(wd))) { if (addLead(state, loc, (c ? c.name : id) + ' spoke of ' + locLabel(loc) + '.', 'witness')) out.push(loc); }
  }
  const site = cs.murder && cs.murder.location; if (site && addLead(state, site, (c ? c.name : id) + ' can place someone near ' + locLabel(site) + '.', 'witness')) out.push(site);
  const def = baseCaseClues(state).find(sc => sc.definitive && !(state.clues || []).some(s => s.id === sc.id && s.found));
  if (def && def.location && addLead(state, def.location, 'The witness\'s story points toward ' + locLabel(def.location) + '.', 'witness')) out.push(def.location);
  return out;
}

// ---------------------------------------------------------------- player speech / presenting
function onPlayerSpeech(state, targetId, text) {
  const cw = ensure(state); const loc = state.player.location;
  if (targetId && state.characters && state.characters[targetId]) {
    // talking to someone opens a line of inquiry connected to them
    const cs = baseCaseClues(state);
    const linked = cs.find(c => c.holder === targetId && c.location) || cs.find(c => Array.isArray(c.implicates) && c.implicates.includes(targetId) && c.location);
    const here = cs.find(c => c.location === (state.characters[targetId].location || loc));
    const tgt = [linked, here].find(Boolean);
    if (tgt && addLead(state, tgt.location, titleName(state, targetId) + ' knows more about ' + locLabel(tgt.location) + '.', 'talk:' + targetId)) { /* lead added */ }
    if (isKiller(state, targetId) || state.characters[targetId].location === loc) {
      const kid = cw.killer || (state.truth && state.truth.killer_id);
      if (state.characters[kid] && state.characters[kid].status === 'alive' && (state.characters[kid].location === loc || targetId === kid)) {
        notify(state, kid, 'questioned', 'The stranger questioned ' + titleName(state, targetId) + ' about: "' + String(text || '').slice(0, 70) + '".');
      }
    }
  }
  return null;
}
function onGiveClue(state, targetId, clue) {
  if (!clue) return;
  const loc = state.player.location; const cw = ensure(state); const kid = cw.killer || (state.truth && state.truth.killer_id);
  const k = state.characters && state.characters[kid];
  if (k && k.status === 'alive' && (k.location === loc || targetId === kid || (state.relations && state.relations[kid + '|' + targetId] && false))) {
    notify(state, kid, 'saw_evidence', 'The stranger showed ' + titleName(state, targetId) + ' evidence: "' + String(clue.fragment || clue.id).slice(0, 70) + '".', { clueId: clue.id });
  }
  // showing raw evidence to a present non-killer expert lets them corroborate quietly: handled in verify; here it just spreads awareness
}

// ---------------------------------------------------------------- search hooks
function searchPlan(state, loc, args) {
  const cw = ensure(state);
  const lead = hasLead(state, loc);
  const reason = leadReason(state, loc);
  return { lead, blind: !lead, reason, maxFind: lead ? 2 : 1, difficulty: lead ? (args && args.difficulty) || 'standard' : 'hard' };
}
function afterPlayerSearch(state, { loc, target, success, found, plan }) {
  const cw = ensure(state); const events = [];
  const lead = !!(plan && plan.lead);
  cw.exposure = Math.min(20, (cw.exposure || 0) + (lead ? 1 : 2) + (success && found.length ? 1 : 0));
  if (!lead) {
    state.player.heat = Math.min(5, (state.player.heat || 0) + 1);
    events.push(mkEvent('SEARCH_RISK', 'player', [], loc, { text: 'You turn ' + locLabel(loc) + ' over without a sure lead — noisy work that the wrong ears will remember.' }));
  }
  const foundClues = (state.clues || []).filter(c => (found || []).includes(c.id));
  for (const c of foundClues) {
    if (!c.found) c.found = true;
    if (c.state === 'intact' || !c.state) c.state = 'found';
    if (!c.verified) { c.raw = true; c.verified = false; }
    if (c.planted && !c.plantedExposed) { /* killer-placed trap, found by player */ }
    // owner/talk leads (planted lead points at its decoy; genuine clue leads to next places)
    if (!c.planted) grantLeadsFromClue(state, c);
    else if (c.decoyLocation) grantLeadsFromClue(state, c);
    // who notices this search?
    for (const owner of domainOwners(state, loc)) {
      const present = state.characters[owner] && state.characters[owner].location === loc;
      notify(state, owner, 'search', (present ? 'You watched the stranger search ' : 'Word reaches you that a stranger searched ') + locLabel(loc) + ((found || []).length ? ' — and found something.' : '.'));
    }
    const kid = cw.killer || (state.truth && state.truth.killer_id); const k = state.characters && state.characters[kid];
    if (k && k.status === 'alive' && foundClues.length) {
      if (k.location === loc) notify(state, kid, 'saw_search', 'You saw the stranger search ' + locLabel(loc) + ' and take: ' + (c.fragment || c.id) + '.', { clueId: c.id, location: loc });
      else if (domainOwners(state, loc).includes(kid)) notify(state, kid, 'search_found', 'Word reaches you: the stranger searched ' + locLabel(loc) + ' and found something of yours.', { location: loc });
    }
  }
  return events;
}

// ---------------------------------------------------------------- verification
function verifyExpertBonus(state, withId) {
  if (!withId) return { bonus: 0, helpful: false, isKiller: false, label: null };
  const c = state.characters && state.characters[withId]; if (!c || c.status !== 'alive') return { bonus: 0, helpful: false, isKiller: false, label: null };
  const present = c.location === state.player.location;
  const kid = ensure(state).killer || (state.truth && state.truth.killer_id);
  const isKill = withId === kid;
  const rel = (() => { try { return R().relationFor(state, withId, 'player'); } catch { return null; } })();
  const trust = (state.story && state.story.trust && Number(state.story.trust[withId])) || (c.affect && Number(c.affect.trust)) || 0;
  const helpful = present && !isKill && (trust >= 0.12 || (rel && Number(rel.trust) >= 0.12) || c.faction === 'harmon' || /guard|smith|farrier/i.test(withId + ' ' + (c.archetype || '')));
  return { bonus: helpful ? 0.18 : 0, helpful, isKiller: isKill, present, label: c.name };
}
function verifyClue(state, { clueId, withId, rollPacket, turn }) {
  const cw = ensure(state); const clue = (state.clues || []).find(c => c.id === clueId);
  if (!clue) return { ok: false, why: 'unknown clue' };
  if (!clue.found) return { ok: false, why: 'you have not found that clue yet' };
  if (clue.state === 'destroyed' || clue.lost) return { ok: false, why: 'that evidence is lost — destroyed before it could be secured' };
  if (clue.verified && !clue.falseLead && !clue.plantedExposed) return { ok: false, why: 'already verified and secured' };
  const exp = verifyExpertBonus(state, withId || null);
  if (withId && (!exp.present)) return { ok: false, why: titleName(state, withId) + ' is not here to corroborate anything' };
  const diff = clue.definitive ? 'standard' : 'easy';
  const check = RNG.resolveCheck(state, rollPacket, 'player', 'observation', diff, exp.bonus);
  if (!check) return { ok: false, why: 'no roll packet for this turn' };
  const events = [];
  cw.exposure = Math.min(20, (cw.exposure || 0) + (exp.helpful ? 0 : 1));
  // the killer learns when evidence is brought to them or authenticated in their sight
  const kid = cw.killer || (state.truth && state.truth.killer_id); const k = state.characters && state.characters[kid];
  if (k && k.status === 'alive' && (exp.isKiller || k.location === state.player.location)) notify(state, kid, 'saw_verify', 'The stranger examined evidence with ' + (exp.isKiller ? 'you' : (titleName(state, withId || 'player') || 'their own eyes')) + ': ' + (clue.fragment || clue.id) + '.', { clueId: clue.id });
  if (!check.success) {
    events.push(mkEvent('CLUE_VERIFY_FAILED', 'player', [], state.player.location, { clueId: clue.id, text: 'You cannot pin down the provenance of "' + (clue.fragment || clue.id) + '" yet — it stays raw.' }));
    return { ok: true, success: false, check, events, result: { clueId: clue.id, verified: false, check } };
  }
  if (clue.planted && !clue.plantedExposed) {
    clue.plantedExposed = true; clue.raw = false; clue.verified = false; clue.state = 'found';
    events.push(mkEvent('PLANTED_EXPOSED', 'player', [], state.player.location, { clueId: clue.id, text: 'The "evidence" is a plant: "' + (clue.fragment || clue.id) + '" is freshly salted and fits no true trace — someone wanted you chasing a decoy.' }));
    // exposure of a frame-up raises the real case pressure a little and angers the killer
    const p = powerFor(kid); if (k && k.status === 'alive') notify(state, kid, 'exposed_plant', 'Your planted lead was exposed: "' + (clue.fragment || clue.id) + '".');
    recomputePressure(state);
    return { ok: true, success: true, exposed: true, check, events, result: { clueId: clue.id, verified: false, exposed: 'planted', check } };
  }
  if (clue.category === 'false' && !clue.planted) {
    clue.verified = true; clue.falseLead = true; clue.raw = false; clue.state = 'found';
    events.push(mkEvent('CLUE_VERIFIED', 'player', [], state.player.location, { clueId: clue.id, falseLead: true, text: '"' + (clue.fragment || clue.id) + '" is a false lead — it was placed to point you away from the true trail.' }));
    recomputePressure(state);
    return { ok: true, success: true, falseLead: true, check, events, result: { clueId: clue.id, verified: true, falseLead: true, check } };
  }
  clue.verified = true; clue.raw = false; if (clue.state === 'intact' || !clue.state) clue.state = 'found';
  if (Array.isArray(state.journal)) state.journal.push('Verified - ' + String(clue.fragment || clue.id).slice(0, 120));
  events.push(mkEvent('CLUE_VERIFIED', 'player', [], state.player.location, { clueId: clue.id, text: 'Verified and secured: "' + (clue.fragment || clue.id) + '"' + (exp.helpful ? ' (' + exp.label + ' corroborates it).' : '.') }));
  recomputePressure(state);
  return { ok: true, success: true, check, events, result: { clueId: clue.id, verified: true, corroboratedBy: exp.helpful ? withId : null, check } };
}

// ---------------------------------------------------------------- witnesses
function witnessIds(state) { const cs = state.case || {}; return [cs.witness, cs.witness2].filter(x => x && x.who).map(x => x.who); }
function rosterWitnessIds(state) { return witnessIds(state).filter(id => state.characters && state.characters[id]); }
function witnessEntry(state, id) { const cw = ensure(state); if (!cw.witness[id]) cw.witness[id] = { id, spoken: false, secured: false, retracted: false, lockUntil: 0, known: false, firstTurn: null }; return cw.witness[id]; }
function spokenWitnesses(state) {
  const cw = ensure(state); const run = state.story || {};
  return rosterWitnessIds(state).filter(id => run.witnessBroken && run.witnessBroken[id] && state.characters[id] && state.characters[id].status === 'alive');
}
function syncWitnesses(state, turn, eventsOut) {
  const cw = ensure(state); const run = state.story || {};
  for (const id of rosterWitnessIds(state)) {
    const spokenNow = !!(run.witnessBroken && run.witnessBroken[id]);
    const w = witnessEntry(state, id);
    if (spokenNow && !w.spoken) {
      w.spoken = true; w.firstTurn = turn; w.secured = false; w.retracted = false; w.lockUntil = 0;
      grantLeadsFromWitness(state, id);
      const wc = state.characters[id]; const wloc = wc ? wc.location : null;
      // who witnessed the witness speaking?
      const kid = cw.killer || (state.truth && state.truth.killer_id); const k = state.characters && state.characters[kid];
      if (k && k.status === 'alive') {
        const domain = (powerFor(kid).domain || []).includes(wloc);
        if (k.location === wloc || domain) { w.known = true; notify(state, kid, 'witness_spoke', 'You know ' + titleName(state, id) + ' talked to the stranger' + (wloc ? ' at ' + locLabel(wloc) : '') + '.', { witnessId: id }); }
        else if ((state.config && state.config.difficulty === 'hardboiled')) { w.known = true; notify(state, kid, 'heard_witness', 'A bird tells you ' + titleName(state, id) + ' has been talking to the stranger.', { witnessId: id }); }
      }
      for (const owner of domainOwners(state, wloc || '')) if (owner !== id && state.characters[owner].location === wloc) notify(state, owner, 'witness_spoke', titleName(state, id) + ' told the stranger what they saw.');
    } else if (!spokenNow && w.spoken && !w.retracted) {
      // a witness who was secured does not lose their story; otherwise they may simply have been quiet (RT keeps it until changed)
      if (!w.secured) { /* leave record for re-break; not marked retracted unless the killer acted */ }
    }
    if (w.retracted && turn < (w.lockUntil || 0) && spokenNow) {
      // retracted witness cannot be re-broken during the fright window
      try { run.witnessBroken[id] = false; } catch { /* ignore */ }
    }
  }
}
function unsecuredKnownWitness(state, cw) {
  for (const id of rosterWitnessIds(state)) {
    const w = cw.witness[id]; const run = state.story || {};
    if (w && w.spoken && w.known && !w.secured && run.witnessBroken && run.witnessBroken[id]) return id;
  }
  return null;
}
function silenceWitness(state, cw, id, events, how) {
  const run = state.story || {}; const w = witnessEntry(state, id); const prof = profile(state);
  if (!run.witnessBroken || !run.witnessBroken[id]) return false;
  try { run.witnessBroken[id] = false; } catch { /* ignore */ }
  w.retracted = true; w.secured = false; w.spoken = true; w.lockUntil = ((state.meta && state.meta.turn) || 0) + prof.witnessLock;
  if (Array.isArray(state.journal)) state.journal.push(titleName(state, id) + ' has gone quiet, frightened off.');
  events.push(mkEvent('WITNESS_SILENCED', 'system', [id], state.player.location, { witnessId: id, text: 'The witness ' + titleName(state, id) + ' has gone quiet — ' + (how || 'someone got to them') + '. Their story will not hold unless you protect them.' }));
  return true;
}
function secureWitness(state, { targetId, rollPacket, turn }) {
  const cw = ensure(state); const cs = state.case || {};
  const wids = rosterWitnessIds(state);
  if (!targetId || !state.characters[targetId]) return { ok: false, why: 'unknown witness' };
  if (!wids.includes(targetId)) return { ok: false, why: titleName(state, targetId) + ' is not a witness in this case' };
  const target = state.characters[targetId]; if (target.status !== 'alive') return { ok: false, why: titleName(state, targetId) + ' cannot be protected now' };
  if (target.location !== state.player.location) return { ok: false, why: titleName(state, targetId) + ' is not here' };
  const run = state.story || {}; const w = witnessEntry(state, targetId);
  const spokenNow = !!(run.witnessBroken && run.witnessBroken[targetId]);
  if (!spokenNow && !w.retracted && !w.spoken) return { ok: false, why: titleName(state, targetId) + ' has not spoken yet — there is no testimony to secure' };
  if (w.secured && spokenNow) return { ok: false, why: titleName(state, targetId) + ' is already under your protection' };
  const atCastle = state.player.location === 'lord_castle';
  const trust = (state.story && state.story.trust && Number(state.story.trust[targetId])) || (target.affect && Number(target.affect.trust)) || 0;
  const extra = (atCastle ? 0.2 : 0) + (trust >= 0.2 ? 0.1 : 0);
  const check = RNG.resolveCheck(state, rollPacket, 'player', 'charm', atCastle ? 'easy' : 'standard', extra);
  if (!check) return { ok: false, why: 'no roll packet for this turn' };
  const events = [];
  cw.exposure = Math.min(20, (cw.exposure || 0) + 1);
  const kid = cw.killer || (state.truth && state.truth.killer_id); const k = state.characters && state.characters[kid];
  if (k && k.status === 'alive' && k.location === state.player.location) notify(state, kid, 'saw_secure', 'The stranger is trying to put ' + titleName(state, targetId) + ' under protection.');
  if (!check.success) {
    events.push(mkEvent('WITNESS_SECURE_FAILED', 'player', [targetId], state.player.location, { witnessId: targetId, text: 'You cannot get ' + titleName(state, targetId) + ' to accept your protection yet.' }));
    return { ok: true, success: false, check, events, result: { witnessId: targetId, secured: false, check } };
  }
  w.secured = true; w.retracted = false; w.lockUntil = 0; w.known = w.known || false;
  try { run.witnessBroken[targetId] = true; } catch { /* ignore */ }
  if (Array.isArray(state.journal)) state.journal.push(titleName(state, targetId) + '\'s testimony is secured.');
  events.push(mkEvent('WITNESS_SECURED', 'player', [targetId], state.player.location, { witnessId: targetId, text: 'You take ' + titleName(state, targetId) + '\'s sworn statement' + (atCastle ? ' before the keep guard' : ' and put them somewhere safe') + '. The killer can no longer frighten this testimony away.' }));
  recomputePressure(state);
  return { ok: true, success: true, check, events, result: { witnessId: targetId, secured: true, check } };
}

// ---------------------------------------------------------------- watch scene
function watchScene(state, { location, turn }) {
  const cw = ensure(state); const loc = location || state.player.location;
  if (!LOC_LABEL[loc] && !state.locations[loc]) return { ok: false, why: 'unknown location' };
  cw.watch = { location: loc, untilTurn: turn + 2, sinceTurn: turn };
  const events = [mkEvent('SCENE_WATCHED', 'player', [], loc, { location: loc, text: 'You set a quiet watch over ' + locLabel(loc) + ' for the next two turns.' })];
  return { ok: true, success: true, events, result: { location: loc, untilTurn: cw.watch.untilTurn } };
}

// ---------------------------------------------------------------- awareness-driven sabotage
function knownRawClues(state, cw) {
  const a = (cw.awareness && cw.awareness[cw.killer || (state.truth && state.truth.killer_id)] || []);
  const ids = new Set();
  for (const e of a) if (e && e.clueId) ids.add(e.clueId);
  // also clues found in the killer's own domain while present are known through notify
  return (state.clues || []).filter(c => c.found && !c.verified && !c.plantedExposed && c.state !== 'destroyed' && !c.lost && ids.has(c.id));
}
function caveatWatch(state, cw, loc, events, powerName) {
  if (!cw.watch) return false;
  const turn = (state.meta && state.meta.turn) || 0;
  if (cw.watch.location === loc && turn <= cw.watch.untilTurn) {
    events.push(mkEvent('TAMPER_FOILED', 'system', ['player'], loc, { location: loc, power: powerName || null, text: 'Someone came for the evidence at ' + locLabel(loc) + ' — and walked straight into your watch. The attempt is foiled and a watcher gets a good look at them.' }));
    cw.pressure = Math.min(100, (cw.pressure || 0) + 8);
    cw.exposure = Math.max(0, (cw.exposure || 0) - 1);
    return true;
  }
  return false;
}
function destroyRawClue(state, cw, clue, events, how) {
  if (!clue || clue.verified || clue.plantedExposed) return false;
  if (clue.state === 'destroyed' || clue.lost) return false;
  clue.state = 'destroyed'; clue.lost = true; clue.verified = false; clue.raw = false;
  if (Array.isArray(state.journal)) state.journal.push('Evidence lost - ' + String(clue.fragment || clue.id).slice(0, 110));
  events.push(mkEvent('CLUE_TAMPERED', 'system', [], clue.location || state.player.location, { clueId: clue.id, how: how || 'tampered with', text: 'The raw evidence "' + String(clue.fragment || clue.id).slice(0, 90) + '" is gone — ' + (how || 'someone got to it before it was verified') + '.' }));
  return true;
}

function recomputePressure(state) {
  const cw = ensure(state); const run = state.story || {};
  let p = 0;
  for (const c of (state.clues || [])) {
    if (!c.found) continue;
    if (c.planted) { if (c.plantedExposed) p += 8; continue; }
    if (c.state === 'destroyed' || c.lost) continue;
    if (c.falseLead) { p += 2; continue; }
    if (c.verified) { if (c.epic) p += 4; else if (c.definitive) p += 16; else p += 7; }
    else if (c.raw) { if (c.epic) p += 1; else if (c.definitive) p += 4; else p += 2; }
  }
  for (const id of rosterWitnessIds(state)) {
    const w = cw.witness[id]; const spoken = !!(run.witnessBroken && run.witnessBroken[id]);
    if (spoken) p += 18 + (w && w.secured ? 6 : 0);
    else if (w && w.retracted) p += 0;
  }
  if (cw.flightWarnTurn) p += 5;
  p = Math.max(0, Math.min(100, Math.round(p)));
  cw.pressure = p;
  cw.stage = p >= 75 ? 'desperate' : p >= 50 ? 'cornered' : p >= 25 ? 'spooked' : 'calm';
  return p;
}

function pickPlantLocation(state, kid) {
  const cs = state.case || {}; const decoy = (cs.truth && cs.truth.frame && cs.truth.frame !== kid ? cs.truth.frame : null) || (cs.cast ? Object.keys(cs.cast).find(id => id !== kid && id !== 'lord_harmon') : null);
  const dc = decoy && state.characters ? state.characters[decoy] : null;
  let loc = null;
  const lc = baseCaseClues(state).find(c => Array.isArray(c.implicates) && c.implicates.includes(decoy) && c.location && c.location !== state.player.location);
  if (lc) loc = lc.location; else if (dc && dc.location && dc.location !== state.player.location) loc = dc.location;
  if (!loc) { const alt = Object.keys(LOC_LABEL).find(l => l !== state.player.location && l !== 'lord_castle'); loc = alt || 'village_square'; }
  return { loc, decoy };
}
function plantClue(state, cw, events) {
  const prof = profile(state); if ((cw.plantedCount || 0) >= prof.plantMax) return false;
  const kid = cw.killer || (state.truth && state.truth.killer_id);
  const { loc, decoy } = pickPlantLocation(state, kid);
  const n = (state.clues || []).filter(c => c.planted).length + 1; const id = 'p' + n;
  const decoyName = decoy ? titleName(state, decoy) : 'a rival';
  const clue = {
    id, category: 'false', definitive: false, found: false, raw: false, verified: false, planted: true, plantedBy: kid, decoy: decoy || null,
    location: loc, space: null, placeLabel: locLabel(loc), decoyLocation: loc,
    fragment: 'A ' + (loc === 'tavern' ? 'tavern token' : loc === 'lord_castle' ? 'keep seal' : loc === 'stables' ? 'farrier\'s tally' : loc === 'herbalist_shack' ? 'herb-stained ribbon' : 'muddy rag') + ' marked with ' + decoyName + '\'s sign, placed too neatly.',
    detail: 'It smells of fresh resin and doesn\'t match the true traces — someone salted it to point at ' + decoyName + '.',
    state: 'intact', discovery: ['search'], text: { fragment: '', detail: '' }, epic: false
  };
  state.clues.push(clue); cw.plantedCount = (cw.plantedCount || 0) + 1;
  events.push(mkEvent('COUNTER_TELL', 'system', [], loc, { kind: 'plant', location: loc, text: 'A figure is glimpsed slipping away from ' + locLabel(loc) + ' at an odd hour, brushing dust from their sleeves.' }));
  return true;
}

function tickKiller(state, turn, events) {
  const cw = ensure(state); const prof = profile(state); const kid = cw.killer || (state.truth && state.truth.killer_id);
  const k = state.characters && state.characters[kid];
  if (!k || k.status !== 'alive' || cw.fled) return null;
  if (cw.nextSabotageTurn == null) cw.nextSabotageTurn = turn + 2;
  if (turn < cw.nextSabotageTurn) return null;
  const pressure = cw.pressure;
  const stage = cw.stage;
  let acted = false;
  // 1) if cornered and ready to bolt: warn once, then flee on the next tick unless the player closes the case
  if (pressure >= prof.flightAt) {
    if (!cw.flightWarnTurn) {
      cw.flightWarnTurn = turn;
      events.push(mkEvent('FLIGHT_WARNING', 'system', [], k.location, { text: 'Word reaches you: someone is packing a bag and has been seen speaking to a carter / saddling a horse — the culprit means to bolt before dawn. Accuse them before they slip away.' }));
      acted = true;
    } else {
      // flee
      k.status = 'fled'; k.location = 'forest'; k.hidden = true; cw.fled = true;
      if (state.flags) state.flags.killerFled = true;
      events.push(mkEvent('KILLER_FLED', 'system', ['player'], 'forest', { text: 'The culprit has fled Elderglen under cover of dark; the case goes cold.' }));
      const ending = { reason: 'killer_fled', text: 'The culprit slipped away before the case could be closed.' };
      return { ending };
    }
  }
  // pick an action
  if (!acted && (stage === 'spooked' || stage === 'cornered' || stage === 'desperate')) {
    const power = powerFor(kid);
    // use signature leverage once when cornered enough
    if (!cw.powerUsed && pressure >= prof.powerAt) {
      cw.powerUsed = true; cw.powerUsedAt = turn;
      events.push(mkEvent('POWER_TELL', 'system', [], power.domain && power.domain[0] || k.location, { text: 'A certain resolve settles in the village — ' + power.desc + '.' }));
      const pe = power.use(state, cw, { turn });
      for (const e of pe || []) events.push(e);
      // power use moves the killer into their domain or leaves them where they are
      if (power.domain && power.domain.includes(state.player.location) && k.location !== state.player.location) k.location = state.player.location;
      acted = true;
    }
    // tamper/destroy known raw clue
    if (!acted) {
      const known = knownRawClues(state, cw).filter(c => !c.rawLocked && c.state !== 'destroyed' && !c.lost);
      known.sort((a, b) => (Number(!!b.definitive) - Number(!!a.definitive)) || String(a.id).localeCompare(String(b.id)));
      if (known.length) {
        const c = known[0];
        if (c.location) {
          if (caveatWatch(state, cw, c.location, events, null)) { acted = true; }
          else { if (k.location !== c.location) k.location = c.location; if (destroyRawClue(state, cw, c, events, stage === 'desperate' ? 'burned to ash' : 'cleaned away by someone who knew where it lay')) { acted = true; } }
        }
      }
    }
    // silence a witness the killer knows about
    if (!acted) {
      const wid = unsecuredKnownWitness(state, cw);
      if (wid) {
        const why = ({ lord_harmon: 'a writ and a guard', lady_harmon: 'a cordial and a soft threat', elyra: 'a charm and a warning', igan: 'a word from the stablehands', bram: 'a landlord\'s warning and a spilled drink', mira: 'tears and a coin' })[kid] || 'a quiet threat';
        if (k.location !== (state.characters[wid] && state.characters[wid].location)) k.location = state.characters[wid] && state.characters[wid].location || k.location;
        if (silenceWitness(state, cw, wid, events, why)) acted = true;
      }
    }
    // plant a false lead while the player is looking elsewhere
    if (!acted && (cw.plantedCount || 0) < prof.plantMax && (stage === 'cornered' || stage === 'desperate' || (stage === 'spooked' && pressure >= 35))) {
      if (plantClue(state, cw, events)) acted = true;
    }
    // otherwise spin a denial / alibi rumour to lower pressure a little
    if (!acted) {
      const text = ({ bram: 'I was wiping my own bar all night — the stranger is twisting honest folk\'s words.', mira: 'I only carry cups, I don\'t carry tales for strangers.', igan: 'I was counting keys and feeding horses; ask anyone at the yard.', elyra: 'I sell herbs, not secrets; the stranger is the one asking after the dead.', lady_harmon: 'A stranger walks our keep asking after poison — perhaps ask who profits from fear.', lord_harmon: 'The law in Elderglen is mine; the stranger\'s questions are noise.' })[kid] || 'The stranger is twisting honest folk\'s words.';
      try {
        R().addRumor(state, kid, text, { truthValue: 0.2, location: k.location, targets: (state.roster || []).filter(id => id !== kid && state.characters[id] && state.characters[id].location === k.location && state.characters[id].status === 'alive') });
        cw.pressure = Math.max(0, cw.pressure - 2);
        events.push(mkEvent('COUNTER_TELL', 'system', [], k.location, { kind: 'rumor', text: 'Someone spends the hour quietly bending ears against the stranger.' }));
        acted = true;
      } catch { /* ignore */ }
    }
  }
  // schedule next tick: pressure speeds up the killer
  const every = Math.max(1, prof.sabotageEvery - (stage === 'desperate' ? 1 : 0));
  cw.nextSabotageTurn = turn + (acted ? every : Math.max(1, every - 1));
  if (acted) {
    cw.tells.push({ turn, kind: stage, text: '' });
    if (cw.tells.length > 12) cw.tells.shift();
  }
  return null;
}

// Called from finalizeTurnWithDirector after ST.afterTurn and before Director/report.
function afterTurn(state, turn) {
  const cw = ensure(state); const events = [];
  if (!state.story || !state.case) return { events, ending: null, pressure: cw.pressure };
  syncWitnesses(state, turn, events);
  recomputePressure(state);
  if (cw.watch && turn > (cw.watch.untilTurn || 0)) cw.watch = null;
  const out = tickKiller(state, turn, events) || null;
  recomputePressure(state);
  cw.history.push({ turn, pressure: cw.pressure, stage: cw.stage, exposure: cw.exposure, events: events.map(e => e.type) });
  if (cw.history.length > 40) cw.history.shift();
  // keeper rank note for debugging/tests (not public pressure)
  return { events, ending: out && out.ending || null, pressure: cw.pressure, stage: cw.stage };
}

// ---------------------------------------------------------------- accusation / trial clash
function assessAccusation(state, targetId, evidenceIds) {
  const cw = ensure(state); const prof = profile(state); const cs = state.case || {}; const run = state.story || {};
  const found = (state.clues || []).filter(c => c.found);
  const verifiedBase = found.filter(c => c.verified && !c.planted && !c.falseLead && !c.plantedExposed && !c.lost && c.state !== 'destroyed' && /^c\d$/.test(c.id) && !c.epic);
  const verifiedDef = verifiedBase.filter(c => c.definitive);
  const verifiedOther = verifiedBase.filter(c => !c.definitive);
  const verifiedEpic = found.filter(c => c.verified && c.epic && !c.plantedExposed && !c.lost && c.state !== 'destroyed');
  const exposedPlanted = found.filter(c => c.planted && c.plantedExposed).length;
  const falseLeads = found.filter(c => c.falseLead).length;
  const availableWitnesses = rosterWitnessIds(state);
  const spoken = spokenWitnesses(state);
  const securedSpoken = spoken.filter(id => { const w = cw.witness[id]; return w && w.secured; });
  const rawCount = found.filter(c => c.raw && !c.verified && !c.plantedExposed && !c.falseLead && c.state !== 'destroyed' && !c.lost).length;
  const lostCount = found.filter(c => c.state === 'destroyed' || c.lost).length;
  const needWitness = availableWitnesses.length > 0;
  const chain = verifiedDef.length * 2 + verifiedOther.length * 1 + (spoken.length ? 1 : 0) + (securedSpoken.length ? 2 : 0) + (falseLeads ? 1 : 0) + (exposedPlanted ? 1 : 0) + Math.min(1, verifiedEpic.length * 0.25);
  const chainPoints = Math.round(chain * 10) / 10;
  const reasons = [];
  if (verifiedDef.length < prof.defNeed) reasons.push('needs ' + prof.defNeed + ' verified definitive clue(s) (have ' + verifiedDef.length + ')');
  if (verifiedBase.length < prof.verifyNeed) reasons.push('needs ' + prof.verifyNeed + ' verified case clue(s) (have ' + verifiedBase.length + '; ' + rawCount + ' still raw, ' + lostCount + ' lost)');
  if (needWitness && !spoken.length) reasons.push('no witness currently stands by their statement (secure or re-question the witness)');
  if (chainPoints < prof.chainNeed) {
    const parts = [];
    if (!securedSpoken.length) parts.push('secure the witness or corroborate more');
    reasons.push('case chain too thin (' + chainPoints + '/' + prof.chainNeed + '): ' + parts.join('; '));
  }
  const deficits = { def: Math.max(0, prof.defNeed - verifiedDef.length), base: Math.max(0, prof.verifyNeed - verifiedBase.length), witness: needWitness && !spoken.length ? 1 : 0, secured: needWitness && !securedSpoken.length ? 1 : 0, chain: Math.max(0, Math.round((prof.chainNeed - chainPoints) * 10) / 10) };
  else_ok: {
    // allow explicit label (kept for clarity)
  }
  const ok = reasons.length === 0;
  return { ok, reasons, chainPoints, chainNeed: prof.chainNeed, verifiedBase: verifiedBase.length, verifiedDef: verifiedDef.length, rawCount, lostCount, exposedPlanted, falseLeads, spoken: spoken.slice(), secured: securedSpoken.slice(), deficits, profile: prof };
}

function defenseText(state, targetId, assessment, failed) {
  const cs = state.case || {}; const killer = targetId || (state.truth && state.truth.killer_id);
  const nm = titleName(state, killer) || 'The accused';
  const d = assessment.deficits;
  const lines = [];
  if (failed) {
    if (d.witness) lines.push(nm + '\'s counsel: "Where is the witness? Nobody will swear to this story in open court."');
    if (d.def || d.base) lines.push(nm + '\'s counsel: "A handful of loose scraps and hearsay — nothing proven, nothing sealed. My client is a respected ' + (state.characters[killer] && state.characters[killer].station || 'villager') + '."');
    if (!d.witness && d.chain) lines.push(nm + '\'s counsel: "The stranger\'s own witness is frightened and unsworn; the chain has holes a cart could roll through."');
    if (!lines.length) lines.push(nm + '\'s counsel: "This accusation is built on sand."');
    return lines.join(' ');
  }
  const defs = [];
  defs.push('Alibi: "I was nowhere near the scene." — broken by the verified trail and the witness\'s account.');
  if (assessment.secured.length) defs.push('Witness challenge: "' + titleName(state, assessment.secured[0]) + ' is mistaken or bought." — the testimony is sworn and secured; it holds.');
  else defs.push('Witness challenge: the witness\'s story holds for now, though it is not sworn.');
  if (assessment.verifiedDef.length) defs.push('Authenticity: "The evidence is forged." — ' + assessment.verifiedDef.length + ' definitive clue(s) were independently verified.');
  if (assessment.falseLeads || assessment.exposedPlanted) defs.push('Scapegoat: "Someone planted evidence against me." — you already exposed ' + (assessment.falseLeads + assessment.exposedPlanted) + ' false lead(s), which only turns the court further from the accused.');
  return defs.join(' ');
}

// ---------------------------------------------------------------- public views (no hidden pressure number)
function publicView(state) {
  const cw = ensure(state); const run = state.story || {};
  const leads = Object.entries(cw.leads).filter(([, arr]) => arr && arr.length).map(([loc, arr]) => ({ location: loc, label: locLabel(loc), reasons: arr.slice(-3).map(x => x.reason), fresh: arr[arr.length - 1].turn }));
  const ws = [];
  for (const id of rosterWitnessIds(state)) {
    const w = cw.witness[id] || {}; const spokenNow = !!(run.witnessBroken && run.witnessBroken[id]);
    if (spokenNow || w.retracted) ws.push({ id, name: titleName(state, id), spoken: spokenNow, secured: !!w.secured, retracted: !!w.retracted, lockUntil: w.lockUntil || 0 });
  }
  const raw = (state.clues || []).filter(c => c.found && c.raw && !c.verified && !c.plantedExposed && c.state !== 'destroyed' && !c.lost).map(c => c.id);
  const verified = (state.clues || []).filter(c => c.found && c.verified && !c.falseLead && !c.plantedExposed && c.state !== 'destroyed' && !c.lost).map(c => c.id);
  const lost = (state.clues || []).filter(c => c.found && (c.state === 'destroyed' || c.lost)).map(c => c.id);
  return {
    leads, witnesses: ws, watch: cw.watch ? { location: cw.watch.location, label: locLabel(cw.watch.location), untilTurn: cw.watch.untilTurn } : null,
    exposure: cw.exposure || 0, raw, verified, lost, rawCount: raw.length, verifiedCount: verified.length, lostCount: lost.length,
    plantedExposed: (state.clues || []).filter(c => c.found && c.plantedExposed).length,
    falseLeads: (state.clues || []).filter(c => c.found && c.falseLead).length,
    powerUsed: !!cw.powerUsed, powerTell: cw.powerUsed ? (powerFor(cw.killer || (state.truth && state.truth.killer_id)).tell) : null,
    flightWarned: !!cw.flightWarnTurn, fled: !!cw.fled, failedAccusations: cw.failedAccusations || 0,
    tells: cw.tells.slice(-3).map(t => ({ turn: t.turn, kind: t.kind, text: t.text || '' }))
  };
}

function directorView(state) {
  const cw = ensure(state);
  return {
    pressureHidden: cw.pressure, stageHidden: cw.stage, exposure: cw.exposure || 0,
    leads: Object.keys(cw.leads).filter(k => cw.leads[k] && cw.leads[k].length),
    rawCount: (state.clues || []).filter(c => c.found && c.raw && !c.verified && c.state !== 'destroyed').length,
    verifiedCount: (state.clues || []).filter(c => c.found && c.verified && !c.falseLead && !c.plantedExposed && c.state !== 'destroyed').length,
    witnesses: rosterWitnessIds(state).map(id => { const w = cw.witness[id] || {}; return { id, spoken: !!(state.story && state.story.witnessBroken && state.story.witnessBroken[id]), secured: !!w.secured, retracted: !!w.retracted }; }),
    watch: cw.watch ? cw.watch.location : null, powerUsed: !!cw.powerUsed, flightWarned: !!cw.flightWarnTurn, fled: !!cw.fled,
    recentTells: cw.tells.slice(-4).map(t => t.kind)
  };
}

module.exports = {
  DIFF, POWERS, profile, ensure, locLabel, addLead, hasLead, leadReason, notify, notifyKiller, npcKnowledge,
  grantLeadsFromClue, grantLeadsFromWitness, onPlayerSpeech, onGiveClue, searchPlan, afterPlayerSearch,
  verifyClue, verifyExpertBonus, witnessIds, rosterWitnessIds, witnessEntry, spokenWitnesses, syncWitnesses, secureWitness, silenceWitness,
  watchScene, knownRawClues, caveatWatch, destroyRawClue, recomputePressure, plantClue, tickKiller, afterTurn,
  assessAccusation, defenseText, publicView, directorView, powerFor
};
