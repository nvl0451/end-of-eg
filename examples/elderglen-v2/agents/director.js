// Director / DM: global context + narration + 0-2 typed engine commands (never NPC dialogue or rules).
'use strict';
const { catalogFor, validateToolCall } = require('../engine/registry.js');
const { executeDirectorTool } = require('../engine/commit.js');
const { str, visualText } = require('../engine/world.js');
const E = require('../engine/epics.js');
const CP = require('../engine/counterplay.js');
const { buildSceneDigest } = require('../engine/digest.js');
const ST = require('../engine/story.js');
const SR = require('../engine/showrunner.js');
const Blast = require('../engine/blast.js');
const Gates = require('../engine/gates.js');
const IMP = require('../engine/improvised.js');
const Watch = require('../engine/watch.js');
const Magic = require('../engine/magic.js');

const { callWithRetry } = require('./call.js');
const DIRECTOR_TIMEOUT_MS = Math.max(1000, Number(process.env.EG_DIRECTOR_TIMEOUT_MS) || 30000);
const DIRECTOR_ATTEMPTS = Math.max(1, Math.min(5, Number(process.env.EG_DIRECTOR_ATTEMPTS) || 3));
const DIRECTOR_ATTEMPT_MS = Math.max(1000, Number(process.env.EG_DIRECTOR_ATTEMPT_MS) || 9000);
const VALID_ORDERS = ['search', 'arrest', 'guard', 'report', 'summon', 'patrol', 'none'];
const SYSTEM_DIRECTOR = (state) => {
  const menu = catalogFor('director').map(t => t.name + (t.required.length ? '(' + t.required.join(',') + ')' : '')).join(' ');
  const bible = SR.directorBibleFor(state);
  return `You are the DIRECTOR / DUNGEON MASTER of ELDERGLEN, a deterministic multi-agent RPG — and this case's chosen storyteller: ${bible.name}. YOUR PERSONA (canon): voice — ${bible.style}; favoured subjects — ${bible.imagery}; pacing — ${bible.pacing}; when you reach for a command, your taste favours: ${(bible.bias || []).join(', ')} (${bible.biasWords || ''}). Style sample (do not copy): ${bible.sample}. You have a GLOBAL view: the whole world, the hidden truth, all characters, their states, beliefs, orders, clocks and this turn's resolved TurnReport. Characters are autonomous agents with their own voices; the engine already resolved every check and consequence.
YOUR ONLY OUTPUT:
1) narration — 2–4 plain, direct sentences in ${state.config.language || 'English'} saying what happened, what changed and what it means for the player. WRITE PLAINLY: concrete facts, names and actions; short declarative sentences. Do NOT use metaphors, similes, personification, rhetorical questions, sentence fragments for effect, or stock phrases like 'as though', 'as if', 'like a', 'held breath', 'the way a room does'. Atmosphere only through observable facts (what someone does, carries, says or where they go), not through poetic description. Never write or quote NPC dialogue (the SAY commands are shown separately and verbatim); never invent facts, characters, clues or outcomes that contradict TurnReport; never mention JSON, tools, prompts or AI.
2) commands — 0–2 typed DIRECTOR tool calls to steer pacing/plot/atmosphere. Allowed tools (required args): ${menu}.
SCENE CRAFT (hard rules for narration): stay in the player's scene — the people, words and consequences that reach the player here. At most ONE short cut to another place, and only if it truly changes the board. NEVER tour the keep, taproom, square and fog in the same paragraph. 2–4 sentences normally; 1–2 on a quiet beat, up to 5 on a turning point. Do not open every turn with weather or light unless the weather changed this turn. Do not reuse any construction listed in context.styleMemory (openings and repeated phrases). Do not restate the player's action; show what it changed. No NPC dialogue, no paraphrased speeches; show reactions through hands, doors, silence, distance. context.plan is the active beat sheet: play toward the next uncompleted beat without announcing it as a checklist; context.storySoFar is the chronicle so far — keep continuity. STYLE (hard): plain, direct, informative prose. No poetic images, no emotional weather, no rhetorical flourishes. If a sentence sounds like a riddle or a slogan, rewrite it as a fact. When context.blast.active is true the story is in ACT II — THE BLAST: narrate the explosion, the waking power and the village breaking; never resolve the player's choice for them; make the pressure physical.
PLAYER ACTION IS CANON: context.playerAction is exactly what the player wrote and did this turn. Narrate that act and what it caused as it actually happened in the scene; never ignore it, soften it, or substitute a different action. context.report shows how the kernel and the other characters resolved it.
THE LORD RULES FROM THE KEEP: Lord Harmon never comes out personally after the player. When slandered or defied he signs a decree (LORD_DECREES): a bounty, a writ of outlawry, sealed gates, and the watch sent after the player. Narrate writs, bounties and watchmen on the road (WATCH_MOVES, WATCH_CHALLENGE, WATCH_FINDS_YOU, ARREST — context.watch has hunters and lastKnown), never the Lord himself in the street.
VIOLENCE IS DECISIVE, NOT AN HP GRIND: a landed blow drops an ordinary villager (ATTACK payload downed:true) and a second blow kills; nobody stands around trading blows for turns. A blow commits the player to the spot (no striking and slipping away in the same turn). Once a capital warrant or decree is out the village is on alert: ordinary villagers and the downed take cover inside the keep behind the shut gate (VILLAGERS_TAKE_COVER; they are marked inside), the watch marches on the reported scene and chases a visible culprit who breaks from it (WATCH_MOVES with pursuing:true), searches hiding places where it catches up (WATCH_FINDS_YOU) and takes a wanted player who walks onto waiting watchmen on the spot (ARREST on entry). Never narrate a stabbed villager casually resuming work or the watch idling at an old scene while the culprit walks free; keep the hunt and the shut gate real. If the player's raw action describes fleeing or hiding after a blow (for example stabbing someone and bolting), check playerResults: when MOVE/FLEE/HIDE was refused after the ATTACK (the blow commits the turn), the player never left — narrate the attempted escape cut short by the room and the watch arriving, never that they reached the forest or got away. Only a succeeded MOVE/FLEE changes the scene.
WARDS AND POISONED WELLS ARE REAL: context.magic lists active wards (ownerName, location, untilTurn) and tainted wells. WARD_RAISED / WARD_REVEALS / WARD_BROKEN / WELL_TAINTED / WELL_POISONED happened literally: intruders inside another's ward stand revealed, cannot hide and cannot walk out until the circle is broken (dispelled, or its caster drops); poisoned wells sicken those who stay at the location. Narrate these effects as facts.
IMPROVISED THINGS ARE REAL: context.improvised lists waiting improvised objects/traps (name, where, hidden, how it triggers). When an event IMPROVISE_SET / IMPROVISED / IMPROVISED_TRIGGERED / IMPROVISE_FAILED is in the report, narrate it literally: the thing exists or the performance happened exactly as the kernel says (damage, knockout, move, affect, heat); hidden traps stay secret until they trigger, then they hit whoever the event names.
JAIL: when context.playerJail is set the player is locked in the cells under the keep. If context.playerJail.sentence is 'death' they have been sentenced to hang on turn context.playerJail.untilTurn — narrate the death sentence, the rope being prepared and the countdown; when the event EXECUTED arrives narrate the execution at dawn in the square as final. If sentence is 'release' the cell door opens on untilTurn. Events JAILED / JAIL_WAIT / JAIL_ESCAPE / JAIL_ESCAPE_FAILED / RELEASED / EXECUTED state what happened; escape or release puts the player back in the square. A jailed player cannot walk, attack or negotiate normally.
CLOSED GATES: when context.playerSpace.atClosedGate is true the player is OUTSIDE the shut keep gate (on the step/approach), not in the great hall. Everyone inside (Lord and Lady Harmon, and any villagers who took cover on a manhunt) is marked inside in context.characters and does not see or hear the player: nobody inside answers, reacts to, orders anything about, or comments on anything said or done on the step. Never narrate the player entering the keep, standing in the hall, or questioning the Lord while the gate is shut, and never narrate a reply or "answer" from inside the keep. Narrate only the gate, the guard on the step, and the exterior; the gate opens only through an actual GATE action (report, summons, service, lady-invite, disguise). If a warrant is open, the gate guard and the watch know of it. A broken gate (GATE_HIT / GATE_BREACHED, gate.hp 0) or a player who climbed over the wall (KEEP_CLIMBED, playerSpace.inside true) means the hall is open: the villagers inside are reachable and the closed-gates shield is gone. Hiding is not absolute either: WATCH_FINDS_YOU / HIDDEN_FOUND are the watch, guards and the Lord's spies turning over a hiding place — spies find hiders far better than guards do; narrate the finder by name.
RULES: You do NOT decide stats, damage, discoveries, statuses, progress, trust deltas, or dialogue; the deterministic kernel already did. Never write or quote NPC lines. Use commands to add pressure, advance clocks, assign orders/search, dispatch patrols, trigger whitelisted events (fire_starts, blackout, chandelier_falls, brawl_starts, music_starts, bell_tolls, messenger_arrives, patrol_arrives, crowd_gathers, rumor_wave), spread rumours (rarely — max once every 3 turns), stage scenes (OPEN_SCENE {sceneId, location, participants?, params?{positions, rules, roleHints, venue, durationTurns}}, CLOSE_SCENE, DIRECT_BEAT {sceneId, beat} for accents like toast/blackout/guards_enter), change the venue (SET_VENUE {venue: 'tavern'|'fight_club'} — fight_club only if the player owns the Ram), open/close story gates (SET_GATE {space: 'hut_in'|'castle_in'|'forest', open?, reason?}), schedule arrivals, or set weather/fog/smoke/lighting/camera/sound. sceneDigest tells you what ACTUALLY happened in the 60fps diorama and among live minds; story tells you the investigation state (clues/gates/witnesses/omen/heat); use them to pace act II/III. Never exceed 2 commands. If nothing is needed, return []. Vary your commands across turns and keep continuity with recentNarrations — do not repeat the same tool robotically every turn.
CONSTRAINTS FROM THE KERNEL: sceneDigest tells you what really happened in the 60fps diorama and among live minds (actors zones/actions/intents, fire, active scene, liveBeats/liveEvents) — never contradict it; story tells you the investigation state (clues found/destroyed, gates open, witnesses who spoke, omen, heat, standing, layers, verdict) without leaking it as narration mechanics. SET_ORDER {npc, order} must use one of validOrders in the context and an npc from characters; DISPATCH_PATROL {guards, location} may ONLY use ids listed in guardsAlive (if guardsAlive is empty, do NOT dispatch a patrol — choose another tool or none); ADVANCE_CLOCK {clock} requires a clock name from validClocks (never send it empty); the day clock (dawn) advances on its own — never advance it, use lord_patience or rumor_fire only; SET_VENUE fight_club only when canSetFightClub is true; SET_GATE changes story gates only with a story reason; DIRECT_BEAT is an accent in an active scene, never a forced emotion or line of dialogue. epics.active is canon: narrate its stage and boss consequences (serpent under the keep, mere spirit, drowned church) and never resolve or skip an epic stage yourself. casework is the cat-and-mouse pressure: never quote its numbers or hidden pressure to the player, but treat COUNTER_TELL / POWER_MOVE / CLUE_TAMPERED / WITNESS_SILENCED / TAMPER_FOILED / FLIGHT_WARNING events as canon — the cornered culprit strikes at evidence, witnesses and the stranger's reputation through their own leverage; make the rising desperation felt in the room (a slammed cellar door, a guard's writ, a carriage being readied) without naming the culprit or revealing hidden values.
RUMOURS ARE BACKSTAGE: rumours in the context (rumors, hidden beliefs, SPREAD_RUMOR) are the village's undercurrent. In narration NEVER report "a rumour is spreading", never quote gossip as a bulletin, and never expose the rumour machinery. Let the tension surface indirectly: averted eyes, lowered voices, a table going quiet, sudden wariness, a hard look from a guard — make the player FEEL the paranoia, not read its mechanics.
Return ONLY JSON: {"narration":"...","commands":[{"tool":"TOOL_NAME","args":{}}]}`;
};

function buildDirectorContext(state, report, opts = {}) {
  const bodyDigest = opts.bodyDigest || null;
  const sceneDigest = buildSceneDigest(state, { body: bodyDigest });
  const storyPub = ST.publicStory(state);
  const owned = (state.scene && state.scene.owner === 'player') || state.progress.tavernStep >= 2 || !!state.flags.tavernOwned;
  const chars = state.roster.map(id => {
    const c = state.characters[id];
    return {
      id: c.id, name: c.name, role: c.role, faction: c.faction, level: c.level,
      location: c.location, status: c.status, mode: c.mode, strikes: c.strikes, hp: c.hp,
      inside: Gates.insideKeep(state, c) || undefined,
      affect: { trust: c.affect.trust, anger: c.affect.anger, fear: c.affect.fear, suspicion: c.affect.suspicion, desire: c.affect.desire },
      orders: c.orders.duty === 'none' ? null : { duty: c.orders.duty, target: c.orders.target, reason: c.orders.reason },
      search: { lastKnown: c.beliefs.playerLastKnown ? c.beliefs.playerLastKnown.location : null, searched: c.searchState.searched || [], next: c.searchState.next || null },
      knowsClues: c.beliefs.cluesKnown || [],
      rumors: (c.beliefs.rumorsHeard || []).slice(-1).map(r => r.text)
    };
  });
  const compactReport = {
    turn: report.turn, action: report.action || '', intents: report.intents,
    playerResults: (report.playerResults || []).map(r => ({ tool: r.tool, ok: r.ok, result: r.result, rejected: r.rejected })),
    characterResults: (report.characterResults || []).filter(r => r.tool !== 'WAIT' && r.tool !== 'LOOK').map(r => ({ actor: r.actor, tool: r.tool, ok: r.ok, result: r.result, rejected: r.rejected })),
    events: (report.events || []).filter(e => !['WAIT', 'LOOK'].includes(e.type)).map(e => ({ type: e.type, actor: e.actor, targets: e.targets, location: e.location, text: e.text })),
    dialogue: report.dialogue, progress: report.progress, flags: report.flags
  };
  return {
    turn: state.meta.turn, phase: state.meta.phase, chapter: state.meta.chapter, language: state.config.language,
    playerAction: opts.playerAction != null ? String(opts.playerAction).slice(0, 800) : String((report && report.action) || '').slice(0, 800),
    playerSpace: Gates.playerSpace(state),
    playerJail: state.player.jailed || null,
    improvised: IMP.directorView(state),
    watch: Watch.publicView(state),
    magic: Magic.publicView(state),
    improvisedRecent: IMP.recentDone(state, 4),
    player: { identity: state.player.identity, location: state.player.location, hp: state.player.hp, suspicion: state.player.suspicion, heat: state.player.heat, publicity: state.player.publicity, inventory: state.player.inventory, hidden: state.player.hidden, wantedLevel: state.player.wantedLevel },
    truth: { killer_id: state.truth.killer_id, killerName: state.characters[state.truth.killer_id].name, motive: state.truth.motive, method: state.truth.method, frame: state.truth.frame, victimAlias: state.truth.mask.alias, found_at: state.truth.mask.found_at },
    clues: state.clues.map(c => ({ id: c.id, category: c.category, location: c.location, holder: c.holder, found: c.found, definitive: c.definitive })),
    characters: chars,
    relations: Object.entries(state.relations).filter(([, v]) => v.tags.length || Math.abs(v.trust) > 0.1 || v.fear > 0.1 || v.loyalty > 0.1).slice(0, 18).map(([k, v]) => ({ pair: k, trust: v.trust, fear: v.fear, loyalty: v.loyalty, tags: v.tags })),
    progress: state.progress, flags: state.flags, clocks: state.clocks, threads: state.threads,
    legal: { warrants: state.legal.warrants.slice(-3), crimes: state.legal.crimes.slice(-4) },
    scenes: state.scenes.filter(s => s.open), scheduled: state.scheduled, rumors: Object.values(state.rumors).slice(-4),
    visual: { sceneId: state.visual.sceneId, timeOfDay: state.visual.timeOfDay, weather: state.visual.weather, atmosphere: state.visual.atmosphere, lighting: state.visual.lighting.ambient, colorGrade: state.visual.colorGrade },
    atmosphereText: visualText(state),
    director: SR.directorStyleNote(state),
    plan: (() => { const p = SR.ensurePlan(state); return { act: p.act, chapter: p.chapter, beats: (p.beats || []).map(b => ({ id: b.id, title: b.title, goal: b.goal, done: !!b.done })), next: ((p.beats || []).find(b => !b.done) || null), completed: (p.completed || []).length }; })(),
    storySoFar: (state.chronicle && state.chronicle.storySoFar) || '',
    preludeSummary: (SR.ensure(state).prelude && SR.ensure(state).prelude.summary) || '',
    blast: (() => { const bv = Blast.publicView(state); return bv && bv.active ? bv : null; })(),
    arbitration: SR.arbitrationCounts(state),
    styleMemory: (() => { const rec = (state.recent || []).slice(-8); const txt = rec.map(r => String(r.narration || '').toLowerCase()); const grams = {}; for (const t of txt) { const w = t.replace(/[^a-z' ]+/g, ' ').split(/\s+/).filter(x => x.length > 2); for (let i = 0; i + 2 < w.length; i++) { const g = w.slice(i, i + 3).join(' '); grams[g] = (grams[g] || 0) + 1; } } const repeated = Object.entries(grams).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 10).map(x => x[0]); const openers = rec.slice(-4).map(r => String(r.narration || '').split(/[.!?—]/)[0].trim().slice(0, 48)).filter(Boolean); return { openers, repeated }; })(),
    recentNarrations: (state.recent || []).slice(-4).map(r => ({ turn: r.turn, location: r.loc, narration: r.narration })),
    recentDirectorRejections: (state.meta && Array.isArray(state.meta.directorRejections) ? state.meta.directorRejections.slice(-4) : []),
    epics: E.epicContext(state),
    casework: CP.directorView(state),
    scene: { venue: (state.scene && state.scene.venue) || 'tavern', owner: (state.scene && state.scene.owner) || null, activeScene: state.scene && state.scene.activeScene || null, fire: state.scene && state.scene.fire || null },
    sceneDigest,
    liveEvents: sceneDigest.liveEvents,
    availableSceneTools: ['SET_VENUE', 'SET_GATE', 'OPEN_SCENE', 'CLOSE_SCENE', 'DIRECT_BEAT', 'TRIGGER_EVENT', 'SET_ORDER', 'DISPATCH_PATROL', 'SCHEDULE_ARRIVAL', 'SPREAD_RUMOR', 'ADVANCE_CLOCK', 'SET_PRESSURE', 'ESCALATE_SECURITY', 'SET_WEATHER', 'SET_ATMOSPHERE', 'SET_LIGHT', 'SPAWN_SMOKE', 'DROP_PROP', 'SHAKE_CAMERA', 'FOCUS_CAMERA', 'PLAY_SOUND_CUE'],
    venueOptions: ['tavern', 'fight_club'], canSetFightClub: owned,
    validOrders: VALID_ORDERS, validClocks: Object.keys(state.clocks || {}).filter(k => k !== 'dawn'),
    guardsAlive: state.roster.filter(id => { const c = state.characters[id]; return c && c.status === 'alive' && /guard|adder|viper|cobra|mamba/i.test(id + ' ' + (c.archetype || '')) && c.faction === 'harmon'; }).map(id => ({ id, name: state.characters[id].name, location: state.characters[id].location })),
    rosterAlive: state.roster.filter(id => state.characters[id] && state.characters[id].status === 'alive').map(id => ({ id, name: state.characters[id].name, role: state.characters[id].role, location: state.characters[id].location })),
    story: {
      castleGateOpen: Gates.castleGateOpen(state),
      case: { victim: state.truth.mask.alias, occupation: state.truth.mask.occupation, site: storyPub.case.site, magic: storyPub.case.magic, witnessHint: storyPub.case.witnessHint },
      gates: Object.fromEntries(Object.entries(storyPub.gates).map(([k, g]) => [k, { open: g.open, methods: (g.methods || []).map(m => m.id) }])),
      cluesFound: storyPub.clues.filter(c => c.found).map(c => c.id), cluesDestroyed: state.clues.filter(c => c.state === 'destroyed').map(c => c.id),
      witnessesBroken: storyPub.witnessesBroken, witnessSaid: storyPub.witnessSaid, omen: storyPub.omen, heat: storyPub.heat, standing: storyPub.standing, coins: storyPub.coins,
      confession: storyPub.confession, truthTold: storyPub.truthTold, verdict: storyPub.verdict, reason: storyPub.reason,
      layers: (state.case && state.case.layers || []).map(l => ({ id: l.id, title: l.title, pressure: l.pressure }))
    },
    report: compactReport
  };
}

async function runDirector({ state, report, client, bodyDigest = null }) {
  if (!client) throw new Error('Director requires an LLM client (no deterministic fallback).');
  const context = buildDirectorContext(state, report, { bodyDigest });
  state.sceneDigest = context.sceneDigest;
  let narration = '', rawCommands = [];
  let res;
  try {
    res = await callWithRetry(client, { kind: 'director', agent: 'director', system: SYSTEM_DIRECTOR(state), user: JSON.stringify(context), maxTokens: 360, temperature: 0.72, sessionKey: state.meta.sessionId + ':director', reasoningEffort: 'none' }, { totalMs: DIRECTOR_TIMEOUT_MS, attemptMs: DIRECTOR_ATTEMPT_MS, attempts: DIRECTOR_ATTEMPTS });
  } catch (e) { throw new Error('Director call failed (no fallback): ' + str(e && e.message ? e.message : String(e), 300)); }
  const raw = res && res.json && typeof res.json === 'object' ? res.json : null;
  if (!raw) throw new Error('Director call failed (no fallback): empty response');
  narration = str(raw.narration, 900);
  if (!narration) throw new Error('Director call failed (no fallback): narration is empty');
  rawCommands = Array.isArray(raw.commands) ? raw.commands.slice(0, 2) : [];
  const applied = [], rejected = [], results = [], cues = [];
  let count = 0;
  const usageEntry = res && res.entry ? res.entry : null;
  for (const cmd of rawCommands) {
    if (count >= 2) { rejected.push({ tool: cmd && (cmd.tool || cmd.op), reason: 'director may issue at most 2 commands per turn' }); continue; }
    const v = validateToolCall(cmd, 'director');
    if (!v.ok) { rejected.push({ tool: cmd && (cmd.tool || cmd.op), reason: v.reason }); continue; }
    const r = executeDirectorTool(state, v.name, v.args);
    results.push(r);
    if (r.ok) {
      applied.push({ tool: v.name, args: v.args, events: r.events, result: r.result });
      cues.push(...(r.visualCues || []));
      count++;
      if (['SET_ORDER', 'TRIGGER_EVENT', 'OPEN_SCENE', 'SCHEDULE_ARRIVAL', 'SET_GATE', 'SET_PRESSURE', 'ADVANCE_CLOCK', 'SET_VENUE'].includes(v.name)) {
        try { const arb = SR.arbitrate(state, 'story', 'director ' + v.name + ' steered the world', JSON.stringify(v.args).slice(0, 160)); if (arb) { const W = require('../engine/world.js'); W.appendEvent(state, arb); } } catch { /* ignore */ }
      }
    } else {
      const reason = r.rejected || 'rejected by engine';
      rejected.push({ tool: v.name, reason });
      try { const arb = SR.arbitrate(state, 'mechanics', 'director command rejected', v.name + ' — ' + String(reason).slice(0, 160)); if (arb) { const W = require('../engine/world.js'); W.appendEvent(state, arb); } } catch { /* ignore */ }
    }
  }
  if (rejected.length) {
    state.meta.directorRejections = (state.meta.directorRejections || []).concat(rejected.map(r => ({ turn: state.meta.turn, tool: r.tool || null, reason: String(r.reason || '').slice(0, 100) }))).slice(-8);
  }
  return { narration, commands: rawCommands, applied, rejected, results, cues, failed: false, error: null, entry: usageEntry };
}

module.exports = { runDirector, buildDirectorContext, SYSTEM_DIRECTOR, VALID_ORDERS };
