// Deterministic rules helpers: checks, affect, beliefs, strikes, clues, progress, crimes, text.
'use strict';
const DATA = require('../../elderglen/lib/data.js');
const { clamp, resolveCheck, SKILLS, DIFFS, chanceFor } = require('./rng.js');
const { appendEvent, baseRelation, actorsAlive, presentAt, normalizeLocation, routes, MAX_STRIKES, ENRAGED_STRIKES } = require('./world.js');
const Gates = require('./gates.js');
const str = (v, n = 200) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const round2 = v => Math.round(v * 100) / 100;

function addAffect(state, actorId, deltas) {
  if (!deltas || typeof deltas !== 'object') return {};
  const actor = actorId === 'player' ? state.player : state.characters[actorId];
  if (!actor) return {};
  if (actorId === 'player') {
    if (deltas.suspicion !== undefined) actor.suspicion = round2(clamp(actor.suspicion + clamp(num(deltas.suspicion, 0), -0.2, 0.25), 0, 1));
    if (deltas.heat !== undefined) actor.heat = clamp(actor.heat + clamp(num(deltas.heat, 0), 0, 2), 0, 5);
    if (deltas.publicity !== undefined) actor.publicity = clamp(actor.publicity + clamp(num(deltas.publicity, 0), -1, 1), 0, 5);
    return {};
  }
  const a = actor.affect || (actor.affect = { trust: 0, suspicion: 0, anger: 0, fear: 0, desire: 0 });
  const out = {};
  const lim = { trust: [-1, 1], suspicion: [0, 1], anger: [0, 1], fear: [0, 1], desire: [0, 1] };
  for (const k of Object.keys(lim)) {
    if (deltas[k] === undefined) continue;
    const d = clamp(num(deltas[k], 0), k === 'trust' ? -0.3 : -0.2, k === 'trust' ? 0.3 : 0.35);
    a[k] = round2(clamp(a[k] + d, lim[k][0], lim[k][1]));
    out[k] = a[k];
  }
  return out;
}

function addStrike(state, targetId, severity = 1, reason = 'provocation') {
  const ch = state.characters[targetId];
  if (!ch || ch.status !== 'alive') return null;
  const sev = clamp(Math.round(num(severity, 1)), 1, 3);
  ch.strikes = clamp((ch.strikes || 0) + sev, 0, MAX_STRIKES);
  ch.affect.anger = round2(clamp((ch.affect.anger || 0) + sev * 0.12, 0, 1));
  if (ch.strikes >= ENRAGED_STRIKES || ch.affect.anger >= 0.8) ch.mode = 'enraged';
  else if (ch.strikes >= 1 || ch.affect.anger >= 0.5) ch.mode = 'provoked';
  const event = appendEvent(state, { type: 'STRIKE', actor: targetId, targets: ['player'], location: ch.location, payload: { strikes: ch.strikes, severity: sev, reason }, visualCue: { type: 'THREAT', actor: targetId, severity: sev } });
  if (ch.strikes >= MAX_STRIKES) {
    ch.mode = 'retaliator';
    state.pendingEnding = { reason: 'insta_kill', text: `${ch.name} kills you on the spot after ${MAX_STRIKES} strikes.`, npc: targetId };
    appendEvent(state, { type: 'INSTA_KILL', actor: targetId, targets: ['player'], location: ch.location, payload: { text: state.pendingEnding.text, strikes: ch.strikes }, visualCue: { type: 'SHAKE', intensity: 0.8 } });
  }
  return { target: targetId, strikes: ch.strikes, mode: ch.mode, eventId: event.id };
}

function severityOfCrime(type, opts = {}) {
  if (opts && opts.severity) return opts.severity;
  if (opts && opts.againstLord) return 'capital';
  return ['assault', 'slander', 'jail_escape', 'treason', 'murder', 'sedition', 'arson'].includes(type) ? 'capital' : 'minor';
}
function addCrime(state, actorId, type, location, witnesses = [], opts = {}) {
  const crime = { id: 'crime_' + (state.legal.crimes.length + 1), actor: actorId, type, location, turn: state.meta.turn, witnesses: witnesses.filter(w => state.characters[w]), severity: severityOfCrime(type, opts) };
  if (opts && opts.againstLord) crime.againstLord = true;
  state.legal.crimes.push(crime);
  for (const w of crime.witnesses) {
    const ch = state.characters[w];
    if (!ch) continue;
    ch.beliefs.crimesWitnessed.push({ crime: type, actor: actorId, turn: state.meta.turn, location, confidence: 0.9 });
    if (ch.affect) ch.affect.suspicion = round2(clamp(ch.affect.suspicion + 0.1, 0, 1));
  }
  if (actorId === 'player') {
    state.player.suspicion = round2(clamp(state.player.suspicion + 0.1, 0, 1));
    state.player.heat = clamp(state.player.heat + 1, 0, 5);
    if (crime.witnesses.length || opts.warrant) {
      state.player.wantedLevel = clamp(state.player.wantedLevel + 1, 0, 5);
      // a witnessed crime by the player (or a slander against the Lord, witnessed by his house's word) opens a warrant
      if (!Array.isArray(state.legal.warrants)) state.legal.warrants = [];
      const warrant = { id: 'warrant_' + (state.legal.warrants.length + 1), crimeId: crime.id, type, turn: state.meta.turn, status: 'open', reason: opts.reason || (type + ' at ' + location), witnesses: crime.witnesses.slice(0, 6), severity: crime.severity };
      if (opts.againstLord) { warrant.againstLord = true; warrant.summoned = false; }
      state.legal.warrants.push(warrant);
      appendEvent(state, { type: 'WARRANT', actor: 'system', location: state.player.location, payload: { text: 'A warrant is sworn against you for ' + warrant.reason + '. The watch will arrest you on sight.', warrantId: warrant.id, reason: warrant.reason, againstLord: !!warrant.againstLord } });
      const whoTold = crime.witnesses.length ? ' before witnesses (' + crime.witnesses.map(w => (state.characters[w] && state.characters[w].name) || w).slice(0, 4).join(', ') + ')' : '';
      tellTheWatch(state, 'Watch report: the stranger committed ' + type + ' at ' + location + whoTold + '. A warrant is sworn for their arrest.', { source: 'watch', aboutPlayer: true, location });
      try { require('./watch.js').reportCrime(state, { location, reason: (opts.reason || (type + ' at ' + location)), severity: crime.severity, againstLord: !!opts.againstLord, turn: state.meta.turn }); } catch { /* ignore */ }
    }
    // guards who witness a crime get a search order with the player's current last-known location
    // (the Lord and Lady are NOT guards: they stay in the keep and rule through the watch; spies/others don't chase)
    for (const w of crime.witnesses) {
      const g = state.characters[w];
      if (g && isPatrolGuard(g)) {
        g.orders = { duty: 'search', assignedBy: 'law', target: 'player', reason: type + ' at ' + location, priority: 2 };
        g.beliefs.playerLastKnown = { location: state.player.location, turn: state.meta.turn, source: 'sighting', confidence: 0.9 };
        g.searchState.lastKnownPlayer = g.beliefs.playerLastKnown;
        g.searchState.next = null;
      }
    }
  } else {
    for (const w of crime.witnesses) {
      const g = state.characters[w];
      if (g && isPatrolGuard(g)) {
        g.orders = { duty: 'search', assignedBy: 'law', target: actorId, reason: type + ' at ' + location, priority: 2 };
        g.beliefs.playerLastKnown = { location: state.characters[actorId] ? state.characters[actorId].location : location, turn: state.meta.turn, source: 'sighting', confidence: 0.9 };
      }
    }
  }
  appendEvent(state, { type: 'CRIME', actor: actorId, location, payload: { crime: type, witnesses: crime.witnesses }, visibility: 'witnesses' });
  return crime;
}

function witnessedBy(state, location, actorId = null) {
  return actorsAlive(state).filter(c => c.location === location && c.id !== actorId && !c.hidden).map(c => c.id);
}

function discoverClueFor(state, actorId, clue, source = 'search') {
  if (!clue || clue.found) return false;
  const actor = actorId === 'player' ? state.player : state.characters[actorId];
  if (!actor) return false;
  if (actorId === 'player') {
    clue.found = true;
    state.journal.push('Clue — ' + clue.fragment);
    if (!clue.knownBy) clue.knownBy = [];
    if (!clue.knownBy.includes('player')) clue.knownBy.push('player');
    appendEvent(state, { type: 'CLUE_FOUND', actor: 'player', location: actor.location, payload: { clueId: clue.id, fragment: clue.fragment, source }, visualCue: { type: 'CLUE', clueId: clue.id } });
  } else {
    if (!Array.isArray(actor.beliefs.cluesKnown)) actor.beliefs.cluesKnown = [];
    if (!actor.beliefs.cluesKnown.includes(clue.id)) actor.beliefs.cluesKnown.push(clue.id);
    if (!clue.knownBy) clue.knownBy = [];
    if (!clue.knownBy.includes(actorId)) clue.knownBy.push(actorId);
    appendEvent(state, { type: 'CLUE_FOUND', actor: actorId, location: actor.location, payload: { clueId: clue.id, fragment: clue.fragment, source }, visibility: 'private:' + actorId + '|witnesses', visualCue: { type: 'CLUE', clueId: clue.id, actor: actorId } });
    if (actor.personalGoal && !actor.personalGoal.achieved) rewardGoal(state, actorId, 'clue');
  }
  updateProgress(state);
  return true;
}

function updateProgress(state) {
  const killer = state.characters[state.truth.killer_id];
  const cluesFound = state.clues.filter(c => c.found).length;
  const punished = killer && ['dead', 'arrested', 'exiled'].includes(killer.status);
  if (!state.progress.murderSolved && cluesFound >= 4 && punished) {
    state.progress.murderSolved = true;
    state.flags.murderSolved = true;
    state.journal.push(`Case closed — ${killer.name} has paid for the murder.`);
    appendEvent(state, { type: 'MURDER_SOLVED', actor: 'system', location: killer.location, payload: { killer: killer.id, status: killer.status, clues: cluesFound }, visualCue: { type: 'SOLVED' } });
  }
  if (state.flags.truthTold) state.progress.truthTold = true;
  if (state.progress.murderSolved && state.progress.tavernStep >= 2) {
    if (!state.progress.villageUnlocked) {
      state.progress.villageUnlocked = true; state.flags.villageUnlocked = true;
      appendEvent(state, { type: 'UNLOCK', actor: 'system', location: 'village_square', payload: { text: 'The village looks to the player: the political challenge opens.' } });
    }
  }
  // Player's three goals are driven exclusively by deterministic progress flags.
  if (Array.isArray(state.player.goals)) {
    for (const g of state.player.goals) {
      if (g.id === 'murder') g.done = !!state.progress.murderSolved;
      else if (g.id === 'tavern') g.done = state.progress.tavernStep >= 2;
      else if (g.id === 'village') g.done = state.progress.villageStep >= 2;
    }
  }
}

function updateBeliefsForTurn(state, turn) {
  const playerLoc = state.player.location;
  const cues = [];
  for (const c of actorsAlive(state)) {
    c.searchState = c.searchState || { lastKnownPlayer: null, searched: [], next: null };
    c.beliefs = c.beliefs || { rumorsHeard: [], cluesKnown: [], crimesWitnessed: [] };
    const insideKeepNow = Gates.insideKeep(state, c);
    // someone inside the shut keep cannot see or hear the player standing on the gate step
    const seesPlayer = c.location === playerLoc && !state.player.hidden && !(insideKeepNow && Gates.atClosedCastleGate(state));
    if (seesPlayer) {
      // Keep the previous stale belief + search history so the agent can react to an unexpected encounter
      // (e.g. "I searched the tavern for you and here you are in the square!").
      const prior = c.beliefs.playerLastKnown;
      if (prior && (prior.location !== playerLoc || prior.turn < turn)) c.searchState.previousBelief = prior;
      c.beliefs.playerLastKnown = { location: playerLoc, turn, source: 'sighting', confidence: 1 };
      c.searchState.next = null;
      c.searchState.lastKnownPlayer = c.beliefs.playerLastKnown;
      continue;
    }
    const lk = c.beliefs.playerLastKnown;
    const markSearched = () => {
      if (!lk) return;
      if (!c.searchState.searched.includes(c.location)) c.searchState.searched.push(c.location);
      lk.confidence = Math.max(0.2, Math.round(((lk.confidence || 0.8) - 0.1) * 100) / 100);
      c.searchState.previousBelief = { ...lk };
      const options = (routes[c.location] || DATA.LOCATION_IDS).filter(l => !c.searchState.searched.includes(l));
      c.searchState.next = options.length ? options[(turn + c.id.length) % options.length] : null;
    };
    if (lk && lk.location === c.location) markSearched();
    // Deterministic pursuit: guards/agents with search/arrest/follow/patrol/hunt orders move toward their next
    // search target or last known player location when they cannot see the player. Their arrival is visible in
    // the same turn's observation (where a stale belief + current player sighting lets them react in character).
    const duty = c.orders && c.orders.duty;
    // The shelter holds: nobody inside the shut keep, nobody who took cover in it (inKeep), and never the Lord
    // marches out on a pursuit order. The gate is barred and the watch (or real guards) does the hunting.
    if (!insideKeepNow && !c.inKeep && c.id !== 'lord_harmon' && ['search', 'arrest', 'follow', 'patrol', 'hunt'].includes(duty)) {
      const target = c.searchState.next || (lk && lk.location !== c.location && !c.searchState.searched.includes(lk.location) ? lk.location : null);
      if (target && target !== c.location) {
        const from = c.location; c.location = target; c.searchState.next = null;
        const e = appendEvent(state, { type: 'MOVE', actor: c.id, location: target, payload: { from, to: target, reason: 'pursuit' }, visualCue: { type: 'PURSUIT', actor: c.id, from, to: target, reason: duty } });
        if (e.visualCue) cues.push(e.visualCue);
        if (lk && lk.location === target) markSearched();
      }
    }
    c.searchState.lastKnownPlayer = c.beliefs.playerLastKnown || null;
  }
  return cues;
}

function relationFor(state, from, to) { return baseRelation(state, from, to); }

function rumorTargets(state, text, actorId, targets) {
  if (Array.isArray(targets) && targets.length) return targets.filter(id => state.characters[id]);
  return actorsAlive(state).filter(c => c.location === (state.characters[actorId] ? state.characters[actorId].location : state.player.location)).map(c => c.id);
}
// Personal goals: every character starts with a goal; progress is deterministic (no LLM decides achievement).
function advanceGoal(state, charId, reason, amount = 10) {
  const ch = state.characters[charId]; const g = ch && ch.personalGoal;
  if (!g || g.achieved) return g || null;
  g.progress = Math.min(100, g.progress + Math.max(0, amount));
  g.lastReason = str(reason, 80);
  if (g.progress >= 100) {
    g.achieved = true; g.achievedTurn = state.meta.turn; ch.proud = true;
    ch.affect.anger = Math.round(Math.max(0, ch.affect.anger - 0.1) * 100) / 100;
    state.journal.push(`${ch.name} achieves a personal goal: ${g.text}`);
    appendEvent(state, { type: 'GOAL_ACHIEVED', actor: charId, location: ch.location, payload: { npc: charId, goal: g.text, profile: g.profile }, visualCue: { type: 'GOAL', actor: charId, goal: g.text } });
  }
  return g;
}

// How much a given kind of action advances a specific personal-goal profile.
// Goals are achieved by the deterministic kernel only; the LLM proposes the in-character action, never the reward.
const GOAL_REWARDS = {
  help: { protect_tavern: 18, favor: 6, standing: 8, wealth: 4, woo: 8, investigate: 4, vengeance: 2 },
  negotiate: { wealth: 16, favor: 10, standing: 10, protect_tavern: 8, woo: 8, investigate: 4, vengeance: 2 },
  seduce: { woo: 30, standing: 6, wealth: 4, favor: 4, protect_tavern: 4, investigate: 2, vengeance: 2 },
  threat: { vengeance: 20, standing: 10, favor: 8, wealth: 6, protect_tavern: 4, woo: 2, investigate: 4 },
  attack: { vengeance: 28, favor: 8, standing: 6, protect_tavern: 6, wealth: 4, woo: 2, investigate: 4 },
  steal: { wealth: 28, vengeance: 8, standing: 2, favor: 2, protect_tavern: 0, woo: 2, investigate: 2 },
  order: { favor: 18, standing: 8, protect_tavern: 6, investigate: 6, vengeance: 4, wealth: 4, woo: 4 },
  patrol: { favor: 14, standing: 8, protect_tavern: 6, investigate: 6, vengeance: 4, wealth: 4, woo: 4 },
  clue: { investigate: 35, favor: 8, standing: 4, protect_tavern: 4, vengeance: 4, wealth: 4, woo: 4 },
  arrest: { favor: 22, investigate: 18, standing: 10, protect_tavern: 8, vengeance: 8, wealth: 4, woo: 2 },
  report: { favor: 16, investigate: 12, standing: 8, protect_tavern: 4, vengeance: 4, wealth: 4, woo: 4 },
  work: { protect_tavern: 7, favor: 5, standing: 5, wealth: 6, woo: 6, investigate: 5, vengeance: 3 }
};
function rewardGoal(state, charId, action, opts = {}) {
  const ch = state.characters[charId]; const g = ch && ch.personalGoal;
  if (!g || g.achieved) return g || null;
  // Routine work alone can only get a character halfway to a goal; finishing it requires deeds that fit the goal.
  if (action === 'work' && g.progress >= 50) return g;
  const table = GOAL_REWARDS[action] || {};
  let amount = table[g.profile && g.profile.type] != null ? table[g.profile && g.profile.type] : 4;
  if (!amount) return g;
  if (opts.target && g.profile && g.profile.target && opts.target !== g.profile.target) amount = Math.max(1, Math.round(amount * 0.25));
  if (opts.mult && opts.mult !== 1) amount = Math.max(1, Math.round(amount * opts.mult));
  if (action === 'work') amount = Math.min(amount, 50 - g.progress);
  return advanceGoal(state, charId, opts.reason || action, amount);
}

// Non-player characters only look for evidence when it fits their role/orders/goal, with cooldowns and harder checks.
function canNpcFindClue(state, actor) {
  if (!actor) return false;
  if ((actor.searchCooldownUntil || 0) > state.meta.turn) return false;
  if (state.meta.lastNpcClueTurn && state.meta.turn - state.meta.lastNpcClueTurn < 4) return false;
  const duty = actor.orders && actor.orders.duty;
  if (['search', 'arrest', 'investigate'].includes(duty)) return true;
  if (actor.personalGoal && actor.personalGoal.profile && actor.personalGoal.profile.type === 'investigate') return true;
  const goalText = `${(actor.identityDoc && actor.identityDoc.goal) || ''} ${(actor.identityDoc && actor.identityDoc.agenda) || ''} ${(actor.personalGoal && actor.personalGoal.text) || ''}`;
  if (/investigat|murder|killer|clue|evidence|truth|crime|justice|enforce|constable|detective|\blaw\b/i.test(goalText)) return true;
  return /guard/i.test(actor.archetype || '');
}

// Direct word to a character's beliefs (watch report, gate note, rumour that crosses the village).
function tellCharacter(state, id, text, meta = {}) {
  const ch = state.characters && state.characters[id];
  if (!ch || ch.status !== 'alive') return false;
  if (!ch.beliefs) ch.beliefs = { rumorsHeard: [], crimesWitnessed: [], cluesKnown: [], playerLastKnown: null };
  if (!Array.isArray(ch.beliefs.rumorsHeard)) ch.beliefs.rumorsHeard = [];
  const turn = (state.meta && state.meta.turn) || 0;
  const line = str(text, 220);
  ch.beliefs.rumorsHeard.push({ id: 'note_' + turn + '_' + (ch.beliefs.rumorsHeard.length + 1), text: line, source: meta.source || 'report', location: meta.location || (state.player && state.player.location) || 'tavern', turn, confidence: meta.confidence === undefined ? 0.8 : meta.confidence });
  if (ch.beliefs.rumorsHeard.length > 12) ch.beliefs.rumorsHeard.shift();
  if (meta.aboutPlayer) {
    const loc = meta.location || (state.player && state.player.location) || 'tavern';
    ch.beliefs.playerLastKnown = { location: loc, turn, source: meta.source || 'report', confidence: 0.8 };
    if (ch.searchState) ch.searchState.lastKnownPlayer = ch.beliefs.playerLastKnown;
  }
  return true;
}
// Trained fighters vs ordinary villagers. A landed blow drops a villager at once (no HP-grind);
// guards/watchmen/spies have to be beaten down and can be knocked out.
const FIGHTER_TAG = /guard|watch|captain|sergeant|soldier|knight|mercenary|sellsword|duelist|enforcer|\bspy\b|assassin|brigand|bandit|rebel|thug|fighter/i;
function isFighterChar(ch) {
  if (!ch) return false;
  const tag = [ch.id, ch.archetype, ch.station].filter(Boolean).join(' ');
  return FIGHTER_TAG.test(tag);
}
// Armed men who actually chase suspects: guards/watchmen/captains. The Lord and Lady rule from the keep and never
// take search orders; spies and ordinary villagers are not beat constables.
function isPatrolGuard(ch) {
  if (!ch || ch.id === 'lord_harmon' || ch.id === 'lady_harmon') return false;
  const tag = [ch.id, ch.archetype, ch.station].filter(Boolean).join(' ');
  if (/\bspy\b/i.test(tag)) return false;
  return /guard|watch(?:man)?|captain|sergeant|soldier/i.test(tag);
}
function isWatchAuthority(state, ch) {
  if (!ch || ch.status !== 'alive') return false;
  if (ch.id === 'lord_harmon') return true;
  const tag = String(ch.id || '') + ' ' + String(ch.archetype || '');
  return /guard|captain|watch(?:man)?|sergeant/i.test(tag) && !/spy/i.test(String(ch.archetype || ''));
}
// Word reaches the Lord and his watch (no extra RUMOR event; just their beliefs).
function tellTheWatch(state, text, meta = {}) {
  const out = [];
  for (const id of (state.roster || [])) {
    const ch = state.characters[id];
    if (!isWatchAuthority(state, ch)) continue;
    if (tellCharacter(state, id, text, meta)) out.push(id);
  }
  return out;
}

function addRumor(state, actorId, text, opts = {}) {
  const id = 'r_' + (Object.keys(state.rumors).length + 1);
  const location = opts.location || (actorId === 'player' ? state.player.location : (state.characters[actorId] ? state.characters[actorId].location : 'tavern'));
  const rumor = { id, text: str(text, 240), source: actorId, location, turn: state.meta.turn, truthValue: opts.truthValue === undefined ? 0.5 : opts.truthValue, targets: [] };
  const targets = rumorTargets(state, rumor.text, actorId, opts.targets);
  // word about the stranger / the Harmons / a crime reaches the keep and the watch even when they were not in the room
  const extra = [];
  if (/\b(lord|harmon|lady|keep|castle|guard|captain|watch|warrant|arrest)\b/i.test(rumor.text)) extra.push('lord_harmon');
  if (/\b(stranger|outsider|the man|player)\b/i.test(rumor.text) || /\b(insult|threat|attack|struck|strike|assault|crime|warrant|arrest|thrown out|ejected|shout|curse|whore|faggot)\b/i.test(rumor.text)) {
    for (const rid of (state.roster || [])) { const c = state.characters[rid]; if (isWatchAuthority(state, c)) extra.push(rid); }
  }
  for (const tid of extra) if (tid !== actorId && state.characters[tid] && state.characters[tid].status === 'alive' && !targets.includes(tid)) targets.push(tid);
  for (const tid of targets) {
    const ch = state.characters[tid]; if (!ch) continue;
    ch.beliefs.rumorsHeard = ch.beliefs.rumorsHeard || [];
    ch.beliefs.rumorsHeard.push({ id, text: rumor.text, source: actorId, location, turn: state.meta.turn, confidence: 0.5 });
    if (ch.beliefs.rumorsHeard.length > 12) ch.beliefs.rumorsHeard.shift();
    rumor.targets.push(tid);
  }
  state.rumors[id] = rumor;
  if (state.clocks.rumor_fire) state.clocks.rumor_fire.value = clamp(state.clocks.rumor_fire.value + 1, 0, 5);
  appendEvent(state, { type: 'RUMOR', actor: actorId, location, payload: { rumorId: id, text: rumor.text, targets: rumor.targets }, visualCue: { type: 'RUMOR', text: shadowText(rumor.text), targets: rumor.targets } });
  return rumor;
}
// Short "dirty words" flavor for visual ripple, deterministic and safe.
function shadowText(text) { return str(text, 60); }

function describeScene(state, loc) {
  // characters inside a shut keep are not visible from the gate
  const ch = actorsAlive(state).filter(c => c.location === loc && !c.hidden && !Gates.insideKeep(state, c)).map(c => c.name);
  const exits = (state.locations[loc] && state.locations[loc].exits) || routes[loc] || [];
  const out = { location: loc, exits, present: ch, timeOfDay: state.visual.timeOfDay, weather: state.visual.weather.type, lighting: state.visual.lighting.ambient, smoke: state.visual.atmosphere.smoke, fog: state.visual.atmosphere.fog };
  if (loc === 'lord_castle') out.gate = { space: 'castle_in', open: Gates.castleGateOpen(state) };
  return out;
}

module.exports = { addAffect, addStrike, addCrime, severityOfCrime, witnessedBy, discoverClueFor, updateProgress, updateBeliefsForTurn, relationFor, addRumor, tellCharacter, tellTheWatch, isWatchAuthority, isPatrolGuard, isFighterChar, describeScene, str, num, round2, advanceGoal, rewardGoal, canNpcFindClue, GOAL_REWARDS };
