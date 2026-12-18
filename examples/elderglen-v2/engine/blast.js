// Blast v4 (Act II — The Blast): solving the murder is the fuse, not the end of the story.
// The powder keg the village already sat on (debts, factions, old powers) detonates; a boss / old power wakes,
// the village splits, and the player must survive the explosion or ride out on its back.
'use strict';
const RNG = require('./rng.js');
const SR = require('./showrunner.js');
const str = (v, n = 240) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const EV = (type, actor, targets, location, payload) => ({ type, actor: actor || 'system', targets: targets || [], location: location || 'village_square', payload: payload || {} });

const BOSSES = [
  { id: 'serpent', name: 'The Wyrm Beneath the Keep', location: 'lord_castle', resolve: 100, text: 'The old stair under the keep splits open, and something long and scaled unfolds into the great hall. The stones sweat. The Lord\'s guard run.' },
  { id: 'mere', name: 'The Spirit of the Black Mere', location: 'herbalist_shack', resolve: 100, text: 'The mere rises over its bank in a slow black sheet. It carries faces. It carries the smell of drowned herbs, and it comes looking for the ones who broke the old pact.' },
  { id: 'drowned', name: 'The Drowned Church', location: 'forest', resolve: 100, text: 'The bell that no hand rings begins to toll under the forest path. A drowned steeple breaks the roots, and the dead of the old village climb out shaking off the mud.' }
];
const THEMES = {
  lord_harmon: {
    ignite: 'The Lord is dragged from the hall in his own chains — and the whole keep hears him shout that he knows who really did it. The guard splits at the gate: half for the Lord\'s law, half for the Lady\'s purse. The village empties into the square.',
    stage1: 'The keep gates stand open and no one is left to close them. Two patrols meet in the square and go at each other with the same writs in their pockets. The Lord\'s cell door is open; the Lord\'s escape is already half-planned.',
    stage2: 'With the Lord fallen, every debt he held is called in at once. The Ram\'s deed, the stables\' notes, the Lady\'s letters — they all catch fire at the same hour. And under the keep, the old stone answers the noise.'
  },
  lady_harmon: {
    ignite: 'The Lady is taken from the solar with her hands still smelling of roses — and the Lord calls it a family matter until the whole square hears otherwise. The keep\'s household splits like a dropped mirror.',
    stage1: 'The Lord swears to judge his own wife and no one else\'s witness is allowed in the hall. The Lady\'s people are already carrying sealed letters to the doors that matter. The village chooses sides before its supper.',
    stage2: 'The keep\'s foundations have always been paid for in secrets. Now the bill comes due in one night: the guard is divided, the writs are meaningless, and the old power under the keep wakes to the smell of blood on the throne.'
  },
  mira: {
    ignite: 'Mira is taken from the Gilded Ram with flour still on her sleeves, and Bram\'s cry carries further than any verdict. The Ram\'s deed is called in before the ink is dry; Igan\'s stables are already full of men asking who profited.',
    stage1: 'The village divides along the bar: regulars who owed the girl a kindness and guards who owe the Lord a quota. Bram bars the hatch, then unbarred it, then bars it again. The square does not know whether to drink or run.',
    stage2: 'With the Ram\'s hold broken, the debts hidden under its floor spill up the stairs. Someone has been keeping a ledger of every secret in Elderglen, and the ledger has just caught fire in the wrong place.'
  },
  bram: {
    ignite: 'Bram is hauled from his own taproom and the Ram stands for a heartbeat without a keeper. The deed he\'s held onto for years is forfeit at dawn, and half the village realizes a door has just been kept open for it.',
    stage1: 'The regulars swear the Ram stays open, the Lord\'s men swear it stays shut, and both sides send for the same people. Above it all the keep\'s window lights up red, then goes dark as if watching.',
    stage2: 'The Ram\'s cellar is older than the Ram. With its keeper gone, the hatch is opened from under the floor, and what the tavern was built to cover begins to climb the stairs.'
  },
  igan: {
    ignite: 'Igan is taken out of the stables with straw on his boots and a verse in his mouth, and the yard falls silent. The stablehands look at each other, then at the keys in his belt — and at the Lord\'s writs on the square.',
    stage1: 'The stables split: half the hands still count Igan their master, half like the Lord\'s coin. Horses are loosed into the lanes to keep the guards busy. Mira is on the square asking questions Igan would have feared to hear.',
    stage2: 'The old road the stables have always kept open leads further than the forest edge. Something has been walking it since before the keep was built, and the noise of the falling yard has drawn it home.'
  },
  elyra: {
    ignite: 'They take Elyra from her garden and the ward-lines fall like cut threads before she has left the fence. The herb rows are trampled by men who are afraid of them — and the forest edge does not forgive that.',
    stage1: 'The country people come into the square with sickles and no answers. The keep\'s men come to keep order. Half the village runs to the herb garden to look for the old protections and finds the door open, the shelves bare, the hearth cold.',
    stage2: 'The old pact was the only thing holding back what slept beneath the ward-lines. Now the thread is cut, the black mere climbs its bank, and the forest road fills with lights that are not lanterns.'
  }
};

function ensure(state) {
  if (!state.blast) state.blast = { active: false, cause: null, startTurn: 0, step: 0, outcome: null, outcomeText: '', request: null, boss: null, flags: {}, scores: { fight: 0, rally: 0, bargain: 0, ride: 0, hide: 0, help: 0 }, actions: [], stages: [], log: [] };
  const b = state.blast;
  if (!b.scores) b.scores = { fight: 0, rally: 0, bargain: 0, ride: 0, hide: 0, help: 0 };
  if (!Array.isArray(b.actions)) b.actions = [];
  if (!Array.isArray(b.stages)) b.stages = [];
  if (!Array.isArray(b.log)) b.log = [];
  if (!b.flags) b.flags = {};
  return b;
}

function themeFor(state) {
  const kid = (state.truth && state.truth.killer_id) || 'bram';
  return THEMES[kid] || THEMES.bram;
}
function pickBoss(state) {
  const kid = (state.truth && state.truth.killer_id) || '';
  const seeded = RNG.rngFor((state.meta && state.meta.seed) || 1, 'blast', 'boss');
  let boss;
  if (kid === 'elyra') boss = BOSSES.find(x => x.id === 'mere');
  else if (kid === 'lord_harmon' || kid === 'lady_harmon') boss = BOSSES.find(x => x.id === 'serpent');
  else boss = BOSSES[Math.floor(seeded() * BOSSES.length)];
  return Object.assign({}, boss);
}
function ignoreEndingCheck(state) {
  // Act I solved must NOT open the ending; the powder keg comes first.
  const p = state.pendingEnding;
  if (p && p.reason === 'solved') state.pendingEnding = null;
}
function ignite(state, cause = 'solved') {
  const b = ensure(state);
  if (b.active || b.outcome) return { active: false, events: [] };
  ignoreEndingCheck(state);
  b.active = true; b.cause = cause; b.startTurn = (state.meta && state.meta.turn) || 0; b.step = 0; b.outcome = null; b.request = null;
  const sr = SR.ensure(state); try { SR.ensurePlan(state); } catch { /* ignore */ }
  // story takes precedence over the engine's 'solved -> ending' mechanic
  const events = [];
  const a1 = SR.arbitrate(state, 'story', 'the verdict detonates the powder keg instead of ending the story', 'solving the murder ignites Act II — The Blast: the old powers and power struggle wake before any epilogue');
  if (a1) events.push(a1);
  const theme = themeFor(state);
  const killer = state.characters && state.truth && state.characters[state.truth.killer_id];
  const kn = killer ? killer.name : 'the culprit';
  const victim = (state.truth && state.truth.mask && state.truth.mask.alias) || 'the dead';
  const text = theme.ignite.replace(/\{killer\}/g, kn).replace(/\{victim\}/g, victim);
  events.push(EV('BLAST_IGNITES', 'system', [], state.player ? state.player.location : 'village_square', { kind: 'blast', stage: 0, title: 'ACT II — THE BLAST', text }));
  b.log.push({ turn: b.startTurn, text: 'Act II ignited: ' + text });
  const boss = pickBoss(state);
  b.boss = boss;
  state.flags.blastActive = true;
  state.threads = state.threads || [];
  state.threads.push({ id: 'blast', text: 'The powder keg has caught: the village is splitting and something old is waking.', pressure: 3 });
  // the plan becomes an Act II beat sheet
  SR.setPlan(state, [
    { id: 'blast_survive', title: 'The powder catches', goal: 'Survive the first convulsion; choose a side or a door.', done: false },
    { id: 'blast_boss', title: 'What wakes under the ash', goal: 'Face the old power the verdict has woken.', done: false },
    { id: 'blast_ride', title: 'Ride the blast or be buried', goal: 'Decide what the stranger leaves with: the village, the road, or nothing.', done: false }
  ], { act: 'blast', chapter: (sr.plan && sr.plan.chapter) || 1, note: 'Act II — The Blast: the village\'s powder keg detonates.' });
  b.log.push({ turn: b.startTurn, text: 'A boss wakes: ' + boss.name + ' at ' + boss.location + '.' });
  return { active: true, events, boss };
}

const ACT_RE = {
  fight: /\b(fight|stand (?:and )?fight|attack|strike|cut down|slay|kill|face (?:it|them|the)|hold (?:the|my) ground|draw (?:my )?(?:sword|blade|knife)|charge|defend|protect|guard)\b/i,
  rally: /\b(rally|gather|raise the village|call (?:the|them) (?:to|together)|summon|organize|organise|lead (?:the|them)|claim|take (?:the )?(?:ram|tavern|keep|village|throne)|seize|barricade|hold the (?:square|ram|keep))\b/i,
  bargain: /\b(bargain|parley|negotiate|treat|pact|deal with|bind|placate|appease|offer|promise|plead)\b/i,
  ride: /\b(ride out|ride away|ride south|flee|run|escape|get out|leave (?:the|this) village|bolt|mount|take (?:a|the) horse|carter|make for the road)\b/i,
  hide: /\b(hide|shelter|take cover|barricade myself|duck|stay low|lie low|lock myself|cellar|bolt the door)\b/i,
  help: /\b(help|save|rescue|shield|shelter (?:the|them)|evacuate|get (?:the )?(?:people|villagers|children) out|tend|bandage|pull .* out)\b/i
};
function classifyAction(text) {
  const t = String(text || '').toLowerCase();
  for (const k of ['ride', 'rally', 'bargain', 'fight', 'hide', 'help']) if (ACT_RE[k].test(t)) return k;
  return 'fight';
}

function act(state, { action, actorId = 'player', turn = null } = {}) {
  const b = ensure(state);
  if (!b.active || b.outcome) return { ok: false, why: 'no_blast', events: [] };
  const kind = String(action || '').toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(b.scores, kind)) return { ok: false, why: 'unknown_action', events: [] };
  const t = turn == null ? ((state.meta && state.meta.turn) || 0) : turn;
  b.scores[kind] = (b.scores[kind] || 0) + 1;
  b.actions.push({ turn: t, kind });
  const player = state.player; const loc = player.location;
  const boss = b.boss || pickBoss(state);
  const events = [];
  let text = ''; let effect = {};
  const add = (d) => { for (const [k, v] of Object.entries(d)) { if (k === 'heat') player.heat = clamp((player.heat || 0) + v, 0, 5); else if (k === 'suspicion') player.suspicion = clamp((player.suspicion || 0) + v, 0, 1); } };
  if (kind === 'fight') {
    const bonus = (player.skills && (player.skills.combat || 0)) + (player.skills && (player.skills.observation || 0) ? 0.5 : 0);
    const dmg = 22 + Math.round(bonus * 6);
    boss.resolve = Math.max(0, (boss.resolve || 100) - dmg);
    effect = { bossResolve: boss.resolve, dmg };
    text = boss.resolve <= 0 ? 'You meet the thing that crawled out of the village\'s foundations and drive it back — the blast has found a wall in you.' : 'You plant your feet against the blast and strike at ' + boss.name + '; it recoils, wounded but not done.';
    add({ heat: 0 });
    if (boss.resolve <= 0) b.flags.bossBeaten = true;
  } else if (kind === 'rally') {
    const bonus = (state.player && (state.player.skills && state.player.skills.charm || 0)) + Math.round((state.player && state.player.publicity ? 1 : 0));
    effect = { order: b.scores.rally };
    text = b.scores.rally >= 3 ? 'Your voice carries over the square, and the village turns to you as one body — some take up arms, some carry the old and the young indoors. The blast is no longer only theirs.' : 'You put your back into the village: doors are barred, lanterns lit, names called. A few people listen; more are still running.';
    if (b.scores.rally >= 3) b.flags.rallied = true;
  } else if (kind === 'bargain') {
    b.flags.pact = (b.flags.pact || 0) + 1;
    effect = { pact: b.flags.pact };
    text = b.flags.pact >= 2 ? 'You speak plainly to what is waking, and it listens. A bargain is struck in the oldest coin the village has: memory. It takes your name instead of your life.' : 'You offer words to the dark and to the men in the square both. Some of the roar goes out of the night.';
    if (b.flags.pact >= 2) b.flags.bossBound = true;
  } else if (kind === 'ride') {
    b.request = 'rode_out';
    effect = { leaving: true };
    text = 'You take a horse — or a cart, or the first road out — and leave the village to its thunder. Behind you the sky goes the colour of a struck bell.';
  } else if (kind === 'hide') {
    effect = { sheltered: true };
    add({ heat: -0 });
    text = 'You get your back to stone, your hands over your head, and let the blast spend itself on the walls. The village will remember who hid, if it remembers anyone.';
  } else if (kind === 'help') {
    const bonus = state.player && state.player.skills && state.player.skills.charm ? 1 : 0;
    effect = { good: b.scores.help + bonus };
    text = b.scores.help >= 2 ? 'You drag a child out from under a fallen beam, steady a man with his arm in a sling, and send three families to the cellar stairs. The square starts moving because you moved first.' : 'You put a hand out to the nearest shaken soul and pull them clear of the smoke.';
    if (b.scores.help >= 2) b.flags.savedVillagers = true;
  }
  events.push(EV('BLAST_ACTION', 'player', [], loc, { action: kind, text, effect }));
  b.log.push({ turn: t, text: 'Player ' + kind + ': ' + text });
  return { ok: true, result: { action: kind, effect, bossResolve: boss.resolve, scores: Object.assign({}, b.scores) }, events };
}

function computeOutcome(state) {
  const b = ensure(state); const p = state.player || {}; const scores = b.scores || {};
  if (b.request) return b.request;
  if ((p.hp || 0) <= 0) return 'died';
  if (b.flags.bossBeaten && (scores.rally >= 1 || scores.help >= 1)) return 'ruled';
  if (b.flags.rallied && (p.hp || 0) > 0) return 'ruled';
  if (b.flags.bossBound && scores.bargain >= 2) return 'pact';
  if (b.flags.bossBeaten) return 'survived';
  if ((p.heat || 0) >= 5 && (p.suspicion || 0) > 0.6) return 'exiled';
  if (scores.help >= 2 || b.flags.savedVillagers) return 'survived';
  if ((p.hp || 0) <= 25) return 'died';
  return 'survived';
}
const OUTCOME_TEXT = {
  died: 'The blast takes you. Elderglen will tell it for years — the stranger who named the killer and was buried by the truth.',
  rode_out: 'You ride out while the village breaks behind you — alive, with the truth in your saddlebag and no home to return to.',
  ruled: 'You stood in the open when the village broke, and when the smoke cleared the village stood with you. Whatever Elderglen becomes next, it begins in your shadow.',
  pact: 'You spoke to the old power and it answered. The blast does not end so much as settle into a new and dangerous quiet, with your name whispering at the bottom of it.',
  survived: 'You live through the blast with your skin and your wits. The village is changed; so are you.',
  exiled: 'The blast passes, and when the village counts its dead it decides you are one of them in spirit. You leave Elderglen with the truth and nothing else.'
};
function finish(state, outcome, turn) {
  const b = ensure(state); if (b.outcome) return null;
  b.active = false; b.active = false; b.outcome = outcome; b.outcomeText = OUTCOME_TEXT[outcome] || OUTCOME_TEXT.survived;
  const reason = 'blast_' + outcome;
  const pending = { reason, text: b.outcomeText, npc: null, blast: outcome };
  state.pendingEnding = state.pendingEnding || pending;
  state.endingReason = state.endingReason || pending;
  state.flags.blastResolved = outcome;
  b.log.push({ turn: turn || ((state.meta && state.meta.turn) || 0), text: 'Blast resolved: ' + outcome + ' — ' + b.outcomeText });
  return EV('BLAST_OUTCOME', 'system', ['player'], (state.player && state.player.location) || 'village_square', { outcome, text: 'The blast settles: ' + b.outcomeText });
}
// tick is called once per turn after ignition (not on the turn the fuse lit)
function tick(state, turn) {
  const b = ensure(state); const events = [];
  if (!b.active) return { events, pendingEnding: null };
  if (b.outcome || state.pendingEnding && String(state.pendingEnding.reason || '').startsWith('blast_')) return { events, pendingEnding: state.pendingEnding };
  if ((turn || 0) <= (b.startTurn || 0)) return { events, pendingEnding: null }; // the ignition turn itself is pure detonation
  b.step = (b.step || 0) + 1;
  const theme = themeFor(state); const boss = b.boss || (b.boss = pickBoss(state)); const player = state.player; const loc = player.location;
  const sr = SR.ensure(state);
  if (b.step === 1) {
    const text = theme.stage1;
    events.push(EV('BLAST_STAGE', 'system', [], loc, { step: 1, title: 'The powder catches', text }));
    b.log.push({ turn, text });
    // pressure damage if the player is in an exposed place (not hiding)
    const exposed = ['village_square', 'lord_castle', 'tavern'].includes(loc);
    const sheltered = b.scores && b.scores.hide > 0;
    if (exposed && !sheltered) { player.hp = Math.max(0, (player.hp == null ? 100 : player.hp) - 8); events.push(EV('BLAST_DAMAGE', 'system', ['player'], loc, { amount: 8, text: 'Debris and a panicked crowd catch you in the open. (-8 HP)' })); }
    else events.push(EV('BLAST_DAMAGE', 'system', ['player'], loc, { amount: 0, text: sheltered ? 'You keep your head down; the first convulsion passes over you.' : 'You are clear of the worst of it for now.' }));
    try { const beat = SR.completeBeat(state, 'blast_survive', 'survived the first convulsion'); if (beat) b.log.push({ turn, text: 'Beat reached: ' + beat.title }); } catch { /* ignore */ }
    return { events, pendingEnding: state.pendingEnding || null };
  } else if (b.step === 2) {
    const text = theme.stage2 + ' ' + boss.text;
    events.push(EV('BLAST_STAGE', 'system', [], boss.location, { step: 2, title: 'What wakes under the ash', text }));
    events.push(EV('BLAST_BOSS', 'system', [], boss.location, { boss: boss.id, name: boss.name, location: boss.location, resolve: boss.resolve, text: boss.text }));
    b.log.push({ turn, text });
    if (loc === boss.location && !(b.scores && b.scores.hide > 0)) { const dmg = b.flags.pact ? 4 : 14; player.hp = Math.max(0, (player.hp == null ? 100 : player.hp) - dmg); events.push(EV('BLAST_DAMAGE', 'system', ['player'], loc, { amount: dmg, text: boss.name + ' turns its attention on you where you stand. (-' + dmg + ' HP)' })); }
    try { const beat = SR.completeBeat(state, 'blast_boss', 'the old power showed itself'); if (beat) b.log.push({ turn, text: 'Beat reached: ' + beat.title }); } catch { /* ignore */ }
    if ((player.hp || 0) <= 0) { const ev = finish(state, 'died', turn); if (ev) events.push(ev); }
    return { events, pendingEnding: state.pendingEnding || null };
  } else if (b.step === 3) {
    // The blast itself
    const sheltered = b.scores && b.scores.hide > 0; const pact = b.flags.bossBound; const beaten = b.flags.bossBeaten; const rallied = b.flags.rallied;
    let dmg = 16;
    if (sheltered) dmg -= 10; if (pact) dmg -= 6; if (beaten) dmg -= 8; if (rallied) dmg -= 6; dmg = Math.max(0, dmg);
    player.hp = Math.max(0, (player.hp == null ? 100 : player.hp) - dmg);
    const text = fadedText(state, beaten, rallied, pact, sheltered);
    events.push(EV('BLAST_PEAK', 'system', [], loc, { step: 3, title: 'The blast', dmg, text }));
    if (dmg > 0) events.push(EV('BLAST_DAMAGE', 'system', ['player'], loc, { amount: dmg, text: 'The full weight of the night breaks over the square. (-' + dmg + ' HP)' }));
    b.log.push({ turn, text });
    const outcome = computeOutcome(state);
    const ev = finish(state, outcome, turn);
    if (ev) events.push(ev);
    try { const beat = SR.completeBeat(state, 'blast_ride', 'the blast resolved: ' + outcome); if (beat) b.log.push({ turn, text: 'Beat reached: ' + beat.title }); } catch { /* ignore */ }
    return { events, pendingEnding: state.pendingEnding || null };
  } else {
    // safety: resolve if still open
    const ev = finish(state, computeOutcome(state), turn);
    if (ev) events.push(ev);
    return { events, pendingEnding: state.pendingEnding || null };
  }
}
function fadedText(state, beaten, rallied, pact, sheltered) {
  const kid = state.truth && state.truth.killer_id; const killer = state.characters && state.characters[kid];
  if (beaten) return 'The old thing bursts into mud and sparks against your guard, and the square goes quiet enough to hear the roof-beams settling.';
  if (rallied) return 'The village moves as one for the first time since the murder — buckets, blades, barricades, names called in the dark. The blast breaks against it and spends itself.';
  if (pact) return 'The old power takes what it was promised and folds back under the root and the stair. The night closes like a ledger.';
  if (sheltered) return 'You hear the roofs go, the bells fall, the world outside your stone corner turn over. Then dust. Then voices counting the living.';
  return 'The night rears up and comes down all at once: shingles, smoke, a light like the keep itself cracking open.';
}

function endingFacts(state) {
  const b = ensure(state); const boss = b.boss || null;
  return { active: b.active || !!b.outcome, outcome: b.outcome, outcomeText: b.outcomeText, cause: b.cause, boss: boss ? { id: boss.id, name: boss.name, location: boss.location, resolve: boss.resolve } : null, flags: Object.assign({}, b.flags), scores: Object.assign({}, b.scores), actions: b.actions.slice(-8), stages: b.log.slice(-8).map(x => x.text) };
}
function publicView(state) {
  const b = ensure(state); if (!b.active && !b.outcome) return { active: false };
  const boss = b.boss;
  return { active: !!b.active, outcome: b.outcome || null, step: b.step || 0, title: b.active ? (b.step === 0 ? 'The powder catches' : b.step === 1 ? 'The powder catches' : b.step === 2 ? 'What wakes under the ash' : 'The blast') : 'Aftermath', boss: boss ? { name: boss.name, location: boss.location, resolve: boss.resolve } : null, outcomeText: b.outcomeText || '', actions: b.actions.slice(-4).map(a => a.kind), scores: Object.assign({}, b.scores) };
}
module.exports = { ensure, ignite, tick, act, classifyAction, computeOutcome, finish, endingFacts, publicView, themeFor, pickBoss, BOSSES, THEMES, OUTCOME_TEXT, ACT_RE };
