// Elderglen v2 — story mode gameplay controller (pure, deterministic, no DOM).
// Turns EGStoryCore.generateCase() + EGStoryRuntime into a playable investigation: travel between the six locations
// (and step inside the hut / keep once their gates open), search each space, read omens, talk to the villagers,
// present evidence, build trust / do favours / pay / threaten, break witnesses, and finally accuse.
// Runs in the browser (window.EGStoryPlay) and in Node (require), so tools/test-play.cjs can play a case headlessly
// through the exact same action functions the UI calls.
(function (root) {
  'use strict';
  const SC = (typeof module !== 'undefined' && module.exports) ? require('./story-core.js') : root.EGStoryCore;
  const RT = (typeof module !== 'undefined' && module.exports) ? require('./story-runtime.js') : root.EGStoryRuntime;

  const LOCS = [
    { id: 'tavern', name: 'The Gilded Ram', space: 'tavern_in', desc: 'Ale, woodsmoke and watchful eyes.' },
    { id: 'village_square', name: 'The Village Square', space: 'square', desc: 'Cobbles, the well and the watch.' },
    { id: 'stables', name: 'The Stables', space: 'stables_in', desc: 'Straw, lantern light and restless horses.' },
    { id: 'forest', name: 'The Black Forest', space: 'forest', desc: 'Pines, the black mere and old whispers.' },
    { id: 'herbalist_shack', name: "Elyra's Shack", space: 'hut_ext', inner: 'hut_in', innerName: "The Herbalist's Hut", desc: 'A mossy house on the black mere.' },
    { id: 'lord_castle', name: 'The Black Keep', space: 'castle_ext', inner: 'castle_in', innerName: 'The Keep — Great Hall', desc: 'A serpent-carved keep under a yellow moon.' }
  ];
  const LOC_BY_ID = {}; for (const l of LOCS) LOC_BY_ID[l.id] = l;
  const LOC_ORDER = LOCS.map(l => l.id);
  // ids that the stage can actually sculpt (STAGE_LOCS cast lists in tavern-stage.js)
  const STAGE_CAST = ['mira', 'bram', 'igan', 'elyra', 'lord_harmon', 'lady_harmon', 'guard_adder', 'guard_cobra', 'guard_viper', 'guard_mamba', 'spy_red', 'hand_haystack'];
  // favours the villagers care about (breaksBy.value for witness roles, or gate requirements)
  const FAVORS = {
    elyra: { what: 'return_charm', label: 'Run her errand and return the rowan charm she lost' },
    lord_harmon: { what: 'service', label: 'Swear the Lord a favour' },
    guard_viper: { what: 'report', label: 'Carry a report to the gate guard' },
    rebel_rogue: { what: 'pledge', label: 'Pledge support to the rebels' }
  };
  const ITEMS = {
    forest_herb: { label: 'Night-blooming herb', hint: 'Gathered at the forest edge' },
    rowan_twig: { label: 'Rowan twig', hint: 'Cut at the forest edge' },
    spy_cloak: { label: "Spy's cloak", hint: 'Buys silence — or lifts it off a careless back' }
  };
  const TOPIC_LABELS = { night: 'The night of the murder', victim: 'The dead', village: 'Village gossip', means: 'The means', witness: 'What they saw', self: 'Themselves' };
  const TOPIC_ORDER = ['night', 'victim', 'village', 'means', 'witness', 'self'];
  const SAVE_KEY = 'eg2_story_save_v1';
  const ERRAND_LIST = [
    { id: 'forest_herb', label: 'Gather night-blooming herbs', turn: '1 turn · passes to day if needed' },
    { id: 'rowan_twig', label: 'Cut a rowan twig at the forest edge', turn: '1 turn · passes to day if needed' },
    { id: 'spy_cloak', label: 'Get a spy\'s cloak', turn: '1 turn · 6 coins, or steal it (50/50, heat on failure)' },
    { id: 'coin', label: 'Work a shift for coin', turn: '2 turns · +4 coins' },
    { id: 'report', label: 'Report evidence to the captain', turn: '1 turn · needs 1 clue in hand · standing +2' },
    { id: 'wait', label: 'Wait for dawn / dusk', turn: '1 turn · toggles day and night' }
  ];
  // where each villager can be found (their home, but the keep has an outer gate yard and an inner hall)
  function placeOf(cs, id) {
    const home = cs.cast[id] ? cs.cast[id].home : (cs.extras[id] && cs.extras[id].home);
    if (home === 'lord_castle') {
      if (['lady_harmon', 'guard_mamba'].includes(id)) return { loc: 'lord_castle', space: 'castle_in' };
      return { loc: 'lord_castle', space: 'castle_ext' };
    }
    if (!home) return null;
    const def = LOC_BY_ID[home]; if (!def) return null;
    return { loc: home, space: def.space };
  }

  function nameOf(cs, id) {
    if (cs.cast[id] && cs.cast[id].name) return cs.cast[id].name;
    if (cs.extras[id] && cs.extras[id].name) return cs.extras[id].name;
    return id;
  }
  function stationOf(cs, id) {
    if (cs.cast[id]) return cs.cast[id].station;
    if (cs.extras[id]) return cs.extras[id].archetype;
    return '';
  }
  function portraitOf(id) {
    const L = root.EGLore && root.EGLore[id];
    return (L && L.portrait) || '';
  }
  function clueById(cs, id) { return cs.clues.find(c => c.id === id) || null; }
  function clueTitle(c, cs) {
    if (!c) return '';
    if (c.omen) return 'The omen';
    if (c.id === 'c4') return 'Planted lead';
    if (c.category === 'suspect') return 'Suspect trace';
    if (c.category === 'weapon') return 'Weapon trace';
    if (c.category === 'location') return 'Place trace';
    if (c.category === 'false') return 'False lead';
    return 'Side thread';
  }

  // ------------------------------------------------------------------ game state
  function createGame(seed, opts) {
    opts = opts || {};
    const run = RT.createRun(seed, { maxTurns: opts.maxTurns, coins: opts.coins, difficulty: opts.difficulty });
    const G = {
      v: 1, run, loc: 'tavern', space: 'tavern_in',
      feed: [], talks: {}, lastLine: {}, known: {},
      searches: {},           // 'loc|space' -> count
      stageDirty: true, endingSeen: false, steps: 0
    };
    const cs = run.case, victim = cs.truth.victim;
    push(G, 'brief', `Before dawn the village wakes to blood: ${victim.alias}, ${victim.occupation}, found at ${cs.murder.placeLabel}. ${victim.visible_cause}.`);
    push(G, 'brief', `Six figures rule Elderglen and every one of them is hiding something. Find the killer before the village closes ranks — you have ${run.maxTurns} turns.`);
    push(G, 'sys', 'Search each place you can reach, talk to everyone, and mind what does not fit. When the evidence is enough, accuse.');
    push(G, 'sys', `Difficulty: ${RT.diffOf(run).label} · ${run.maxTurns} turns · ${run.coins} coins.`);
    G.known.opening = true;
    return G;
  }
  function push(G, type, text, extra) {
    G.feedSeq = (G.feedSeq || 0) + 1;
    const e = Object.assign({ seq: G.feedSeq, turn: G.run.turn, type, text }, extra || {});
    G.feed.push(e);
    if (G.feed.length > 300) G.feed.splice(0, G.feed.length - 300);
    return e;
  }
  function say(G, who, text, extra) {
    const npcName = nameOf(G.run.case, who);
    const t = G.talks[who] = G.talks[who] || [];
    t.push({ who, name: npcName, text, turn: G.run.turn, ...(extra && extra.topic ? { topic: extra.topic } : {}) });
    if (t.length > 40) t.splice(0, t.length - 40);
    return push(G, 'npc', text, Object.assign({ who, name: npcName }, extra || {}));
  }
  function snap(run) {
    return { witness: Object.keys(run.witnessBroken), broken: Object.keys(run.broken), cleared: Object.keys(run.cleared), confession: run.confession, omen: run.omenFound, time: run.time, verdict: run.verdict, turn: run.turn, heat: run.heat, trust: Object.assign({}, run.trust), favor: Object.assign({}, run.favor), paid: Object.assign({}, run.paid), threat: Object.assign({}, run.threat), clues: run.cluesFound.slice() };
  }
  const newly = (arr, before, pred) => arr.filter(x => !before.includes(x) && (!pred || pred(x)));

  function endingLine(run, cs) {
    const killer = nameOf(cs, cs.truth.killer);
    if (run.verdict === 'solved') return run.reason === 'confession_and_evidence'
      ? `${killer} confessed before the whole village — and the evidence sealed it.`
      : `${killer} is taken for the murder of ${cs.truth.victim.alias}.`;
    if (run.reason === 'time') return 'Dawn breaks and the trail goes cold. The killer walks free.';
    if (run.reason === 'exposed') return 'You pushed too hard and too loud. The village closes ranks and drives you out.';
    if (run.reason === 'false_accusations') return 'You accused the wrong people once too often. Nobody believes you now.';
    return run.verdict === 'unsolved' ? 'The case goes cold.' : 'The story ends.';
  }

  // Emit feed entries for anything that broke / cleared / confessed / ended between `before` and now.
  function aftermath(G, before) {
    const run = G.run, cs = run.case, changed = [];
    if (run.time !== before.time) { push(G, 'time', `Time passes — it is now ${run.time}.`); changed.push('time'); }
    for (const id of newly(Object.keys(run.cleared).filter(id => run.cleared[id]), before.cleared)) {
      push(G, 'sys', `${nameOf(cs, id)} is cleared: the lead that pointed at them was planted.`, { tone: 'good', who: id });
      G.lastLine[id] = RT.ask(run, id).text; changed.push('cleared:' + id);
    }
    for (const id of newly(Object.keys(run.broken).filter(id => run.broken[id] === 'source'), before.broken)) {
      const a = RT.ask(run, id);
      say(G, id, a.text, { tone: 'good' }); G.lastLine[id] = a.text; changed.push('source:' + id);
    }
    for (const id of newly(Object.keys(run.witnessBroken).filter(id => run.witnessBroken[id]), before.witness)) {
      const a = RT.ask(run, id);
      say(G, id, a.text, { tone: 'good', witness: true }); G.lastLine[id] = a.text; changed.push('witness:' + id);
    }
    if (run.confession && !before.confession) {
      const k = cs.truth.killer, a = RT.ask(run, k);
      say(G, k, a.text, { tone: 'climax', confession: true }); G.lastLine[k] = a.text; changed.push('confession:' + k);
    }
    if (run.omenFound && !before.omen) {
      const oc = cs.omenClue;
      push(G, 'omen', `You read the omen at ${oc.placeLabel}: “${oc.text.fragment}”`, { detail: oc.text.detail, tone: 'omen' });
      changed.push('omen');
    }
    if (run.verdict && !before.verdict) {
      push(G, 'ending', endingLine(run, cs), { tone: run.verdict === 'solved' ? 'good' : 'bad' });
      G.endingSeen = false; changed.push('ending');
    }
    // Director-lite pressure beats: clock milestones and heat warnings (flavour only, never changes rules)
    if (!run.verdict) {
      const marks = [10, 20, 30, 40], mark = marks.filter(m => run.turn >= m).pop() || 0;
      if (mark && G.turnBeat !== mark) {
        G.turnBeat = mark;
        const text = mark >= 40 ? 'The first grey light touches the square. There is very little time left.'
          : mark >= 30 ? 'Dawn is close. Doors that were open are quietly closing.'
          : mark >= 20 ? `Whispers about ${nameOf(cs, cs.truth.frame)} are taking root — the killer\'s rumour is doing its work.`
          : 'The village is beginning to talk. The Lord\'s patience wears thin.';
        push(G, 'sys', text, { tone: 'warn' });
      }
      if (run.heat >= 4 && !G.heatBeat) { G.heatBeat = true; push(G, 'sys', 'Guards watch your every step now. One more misstep and the village will run you out.', { tone: 'warn' }); }
    }
    return changed;
  }

  // ------------------------------------------------------------------ presence
  function npcsAt(G) {
    const cs = G.run.case, out = [];
    // Elyra leads invited visitors inside. Stealth keeps her at the threshold.
    if (G.space === 'hut_in' && ['invite','offering'].includes(G.run.gatesOpen.hut_in) && cs.cast.elyra) out.push('elyra');
    for (const id of Object.keys(cs.cast)) { const p = placeOf(cs, id); if (p && p.loc === G.loc && p.space === G.space) out.push(id); }
    for (const id of Object.keys(cs.extras)) { const p = placeOf(cs, id); if (p && p.loc === G.loc && p.space === G.space) out.push(id); }
    return out;
  }
  function npcsHere(G) { return npcsAt(G); }
  function requireAlive(G) { return !G.run.verdict; }

  // ------------------------------------------------------------------ travel & spaces
  function travel(G, loc) {
    if (!requireAlive(G)) return { ok: false, why: 'ended', text: 'The case is over.' };
    const def = LOC_BY_ID[loc]; if (!def) return { ok: false, why: 'unknown_loc' };
    if (G.loc === loc) return { ok: true, same: true };
    if (loc === 'forest' && !RT.isAccessible(G.run, 'forest', G.run.time)) {
      const text = 'Night seals the forest road — the old power does not let strangers through. Wait for daylight, earn Elyra\'s trust, or carry the forest\'s bond.';
      return { ok: false, why: 'locked', text };
    }
    G.loc = loc; G.space = def.space; G.stageDirty = true; G.steps++;
    push(G, 'travel', `You make your way to ${def.name}. ${def.desc}`);
    return { ok: true, loc, space: G.space };
  }
  function enterInterior(G) {
    if (!requireAlive(G)) return { ok: false, why: 'ended' };
    const def = LOC_BY_ID[G.loc];
    if (!def || !def.inner) return { ok: false, why: 'no_inner' };
    if (G.space === def.inner) return { ok: true, same: true };
    if (!G.run.gatesOpen[def.inner]) {
      const g = G.run.case.gates[def.inner];
      return { ok: false, why: 'locked', text: (g && g.refuse) || 'The way in is barred.' };
    }
    G.space = def.inner; G.stageDirty = true; G.steps++;
    push(G, 'travel', `You step inside — ${def.innerName}.`);
    return { ok: true, space: G.space };
  }
  function leaveInterior(G) {
    const def = LOC_BY_ID[G.loc]; if (!def || !def.inner || G.space !== def.inner) return { ok: true, same: true };
    G.space = def.space; G.stageDirty = true; G.steps++;
    push(G, 'travel', 'You step back outside.');
    return { ok: true, space: G.space };
  }
  function gateHint(G, spaceId, m) {
    const r = m.requires || {}, run = G.run, cs = run.case;
    const av = RT.gateMethodAvailable(run, spaceId, m);
    if (av.ok) return { ok: true, text: '' };
    let text = '';
    if (av.why === 'trust') text = `Needs ${nameOf(cs, r.npc)}'s trust ≥ ${r.trust} (now ${(run.trust[r.npc] || 0).toFixed(2)}). Share time with them to earn it.`;
    else if (av.why === 'standing') text = `Needs village standing ≥ ${r.standing} (now ${(0.2 + 0.1 * (run.trust.__standing__ || 0)).toFixed(2)}). Report evidence to the captain.`;
    else if (av.why === 'favor') text = `Needs a favour from ${nameOf(cs, r.npc)} (${r.favor}).`;
    else if (av.why === 'item') text = `Needs ${(ITEMS[r.item] && ITEMS[r.item].label) || r.item}.`;
    else if (av.why === 'layer') text = `Needs a hidden thread no one has spoken of yet.`;
    else if (av.why === 'time') text = `Needs ${r.timeOfDay === 'day' ? 'daylight' : 'night'}.`;
    else if (av.why === 'no_gate') text = 'There is no gate here.';
    return { ok: false, why: av.why, text };
  }
  function tryGate(G, spaceId, methodId) {
    if (!requireAlive(G)) return { ok: false, why: 'ended', text: 'The case is over.' };
    const run = G.run, cs = run.case, g = cs.gates[spaceId];
    if (!g) return { ok: false, why: 'no_gate' };
    if (g.location !== G.loc) return { ok: false, why: 'wrong_place', text: 'You are not there.' };
    const m = g.methods.find(x => x.id === methodId);
    if (!m) return { ok: false, why: 'no_method' };
    const h = gateHint(G, spaceId, m);
    if (!h.ok) return { ok: false, why: h.why, text: h.text };
    if (run.gatesOpen[spaceId]) return { ok: true, already: true };
    const before = snap(run);
    const res = RT.tryGate(run, spaceId, methodId);
    if (res.ok) {
      push(G, 'gate', `The way is open — ${m.label}.`, { tone: 'good', gate: spaceId, method: methodId });
      aftermath(G, before);
      G.steps++;
      return { ok: true, method: methodId, gate: spaceId };
    }
    if (res.why === 'check_failed') {
      push(G, 'gate_fail', `The attempt fails (d100 ${res.roll}). Someone saw you — heat rises.`, { tone: 'bad', roll: res.roll });
      aftermath(G, before); G.steps++;
      return { ok: false, why: res.why, roll: res.roll, text: `Failed (d100 ${res.roll}). Heat rises.` };
    }
    return { ok: false, why: res.why, text: 'It does not work.' };
  }

  // ------------------------------------------------------------------ place actions
  // Story state owns every permanent change. Each object has a single intervention
  // and a one-time follow-up. Neither is required to obtain any base clue.
  const SITES = {
    hut_in: ['elyra','Break the rowan lattice','Unweave it with Elyra','Rebind the ward',
      'The twigs crack. Condensation outlines old finger marks on the glass.',
      'Elyra ties the knots backwards. The glass clears from the inside.'],
    castle_in: ['lady_harmon','Pry off the seal','Ask Lady Harmon to unseal it','Replace the seal',
      'Under the enamel you find a second impression. Someone used the royal signet twice.',
      'Lady Harmon holds the wax to a brazier. Two different hands pressed it.'],
    stables_in: ['igan','Break the yard brace','Have Igan lift the brace','Rig a new latch',
      'Cold air crosses the stalls. Now you can read the muddy tracks against the light.',
      'Igan steadies the mare and lifts the bar. She turns towards a second trail.'],
    forest: ['spirit_influence','Haul the bell rope','Follow the whisper','Read the submerged register',
      'A second bell answers below. Black water slides from the roof of a church.',
      'A voice in the fog sings a low note. Stone rises through the reeds, dripping lakeweed.']
  };
  function siteOptions(G) {
    const run=G.run, space=G.space, site=SITES[space];
    if(!site || !requireAlive(G) || !RT.isAccessible(run,space,run.time)) return [];
    const phase=run.sites?.[space]||0;
    if(phase===2)return [];
    if(phase===1)return [{id:'restore',label:site[3],cost:'1 turn · −1 heat'}];
    if(space==='forest' && (!run.case.magic.active || !run.items.rowan_twig))return [];
    const list=[{id:'force',label:site[1],cost:'1 turn · +1 heat · better search'}];
    if(npcsAt(G).includes(site[0]))list.unshift({id:'help',label:site[2],cost:'1 turn · trust · better search'});
    return list;
  }
  function intervene(G,id) {
    if(!siteOptions(G).some(o=>o.id===id))return {ok:false,why:'unavailable',text:'That opportunity has passed.'};
    const run=G.run,space=G.space,site=SITES[space],before=snap(run);
    RT.changeSite(run,space,id,site[0]);
    G.steps++;
    const text=id==='restore'?(space==='forest'?
      'Every name in the register belongs to a tree on the bank. The last line is still wet.':
      'You leave a small green cross where the fastening used to be. The commotion dies away.'):
      site[id==='help'?5:4]+' Searches here gain 20 percentage points.';
    push(G,'prepare',text);
    aftermath(G,before);
    return {ok:true,phase:run.sites[space],turn:run.turn};
  }

  // Free observations for scene inspection. No clue IDs or hidden case truth.
  const DETAILS={
    hut_in:[['ward','Rowan window','The knots can be undone from this side.'],['hearth','Green still','The vapour falls towards the coals.'],['shelves','Drying press','Each poison has its antidote on the shelf below.'],['table','Herbarium','A pressed leaf has left the outline of a tiny hand.'],['pilings','Under the floor','The fingers under the boards are spread just like the leaf in the book.']],
    stables_in:[['middle_stall','Yard door','Raking light would pick out a trail through the straw.'],['horse','Black mare','A coin is stitched inside her bridle. The date is tomorrow.'],['coach','Black coach','The seal of the keep. Fresh straw is caught in the spokes.'],['ledger','Stable ledger','Two buyers. Two sums paid in full. The same mare, down to the white blaze.'],['trough','Trough','The water trembles before the mare moves.']],
    castle_in:[['throne','Royal seal','A fine seam circles the clasp.'],['banner_w','Standard','The serpent points towards the stairs.'],['solar','Solar','The steps are worn along one edge only.'],['table','Treaty table','One place has been set for someone left-handed.']],
    forest:[['reflection','Under the mere','A rose window glimmers beneath the ripples. Count the lights, then look up.'],['procession','Funeral road','The path forks at every grave. Only one branch has wax on the roots.'],['witness','Votive hollow','A name has been cut into the wood. The bark has closed over every letter.'],['vane','Weathercock','Barnacles cover the brass. It is still warm.'],['bell','Bell','An old parish rhyme says to carry rowan when the old magic stirs.'],['rune_stone','Parish stone','Rain has worn the stone smooth. In its longest crack, a strand of wet bell rope.'],['mere','Boat','The boatman holds the rope as though listening to a pulse.']]
  };


  function search(G) {
    if (!requireAlive(G)) return { ok: false, why: 'ended' };
    const run = G.run, cs = run.case, def = LOC_BY_ID[G.loc];
    if (!def) return { ok: false, why: 'unknown_loc' };
    const before = snap(run);
    const key = G.loc + '|' + G.space;
    G.searches[key] = (G.searches[key] || 0) + 1;
    const res = RT.searchLocation(run, G.loc, { space: G.space });
    G.steps++;
    const where = G.space === (def.inner || '') ? def.innerName : def.name;
    push(G, 'search', `You search ${where}.`);
    if (res.empty) {
      push(G, 'sys', 'There is nothing more to find here.');
      aftermath(G, before);
      return { ok: true, found: [], empty: true, roll: res.roll, turn: run.turn };
    }
    if (!res.success) {
      push(G, 'sys', `You turn over every corner and come up empty. (d100 ${res.roll})`);
      aftermath(G, before);
      return { ok: true, found: [], success: false, roll: res.roll, turn: run.turn };
    }
    for (const id of res.found) {
      const c = clueById(cs, id); if (!c) continue;
      G.known[id] = true;
      push(G, 'clue', `Clue found — “${c.text.fragment}”`, { clueId: id, detail: c.text.detail, tone: 'clue' });
    }
    aftermath(G, before);
    return { ok: true, found: res.found, success: true, roll: res.roll, turn: run.turn };
  }
  function omenHere(G) {
    const cs = G.run.case, oc = cs.omenClue;
    return !!(oc && cs.magic.active && oc.location === G.loc && oc.space === G.space);
  }
  function readOmen(G) {
    if (!requireAlive(G)) return { ok: false, why: 'ended' };
    const run = G.run;
    const before = snap(run);
    const res = RT.readOmen(run, { loc: G.loc, space: G.space });
    if (res.ok && !res.already) {
      G.steps++; G.seenOmen = true;
      aftermath(G, before);
      return { ok: true, turn: run.turn };
    }
    if (res.ok && res.already) return { ok: true, already: true, text: 'You have already read the omen.' };
    let text = '';
    if (res.why === 'no_omen') text = 'No omen lingers in this case.';
    else if (res.why === 'other_place') text = 'The signs are not here.';
    else if (res.why === 'blocked') text = 'The place where the omen lingers is barred to you for now.';
    else if (res.why === 'no_lore') text = 'You do not know how to read it. Earn Elyra\'s trust (or carry the forest\'s bond) first.';
    return { ok: false, why: res.why, text };
  }

  // ------------------------------------------------------------------ people
  function evidenceOptions(G, npc) {
    const run = G.run, cs = run.case, opts = [];
    for (const id of run.cluesFound) { const c = clueById(cs, id); if (c) opts.push({ id, label: `“${c.text.fragment}”`, title: clueTitle(c, cs) }); }
    if (run.omenFound && cs.omenClue) opts.push({ id: 'omen', label: `The omen — “${cs.omenClue.text.fragment}”`, title: 'Omen' });
    if (Object.keys(run.witnessBroken).length) opts.push({ id: 'testimony', label: 'What the witness told you', title: 'Testimony' });
    return opts;
  }
  function npcView(G, id) {
    const run = G.run, cs = run.case, sh = cs.cast[id], ex = cs.extras[id];
    const talked = !!(G.talks[id] && G.talks[id].length);
    const a = talked ? RT.ask(run, id) : null;
    const fav = (run.presented[id] || []).length;
    return {
      id, name: nameOf(cs, id), station: stationOf(cs, id), role: sh ? 'core' : 'extra', portrait: portraitOf(id),
      trust: run.trust[id] || 0, paid: run.paid[id] || 0, threat: run.threat[id] || 0,
      presented: fav, talked, statement: a ? a.text : null, knows: a ? a.knows : [],
      cleared: !!run.cleared[id], witnessBroken: !!run.witnessBroken[id], brokenSource: run.broken[id] === 'source',
      confessed: !!(run.confession && id === cs.truth.killer),
      favor: FAVORS[id] || null, favorDone: !!(FAVORS[id] && run.favor[id + ':' + FAVORS[id].what]),
      canAccuse: !run.verdict
    };
  }
  function findNpcHere(G, npc) {
    if (!npcsAt(G).includes(npc)) return false;
    return true;
  }
  function talk(G, npc, topic) {
    if (!requireAlive(G)) return { ok: false, why: 'ended' };
    if (!findNpcHere(G, npc)) return { ok: false, why: 'not_here', text: 'They are not here.' };
    const run = G.run, tp = topic && TOPIC_LABELS[topic] ? topic : 'night';
    const a = RT.ask(run, npc, tp);
    if (a.text) say(G, npc, a.text, tp === 'night' ? null : { topic: tp });
    G.lastLine[npc] = a.text; G.steps++;
    if (tp === 'night') G.nightAsked = Object.assign({}, G.nightAsked, { [npc]: true });
    return { ok: true, text: a.text, knows: a.knows, topic: tp };
  }
  function present(G, npc, evidence) {
    if (!requireAlive(G)) return { ok: false, why: 'ended' };
    if (!findNpcHere(G, npc)) return { ok: false, why: 'not_here', text: 'They are not here.' };
    const run = G.run, cs = run.case, c = clueById(cs, evidence);
    const label = evidence === 'omen' ? 'the omen' : evidence === 'testimony' ? 'what the witness said' : (c ? `“${c.text.fragment}”` : evidence);
    const before = snap(run);
    const res = RT.present(run, npc, [evidence]);
    if (!res.ok) {
      const text = res.why === 'no_evidence' ? 'You do not have that to show.' : 'That proves nothing to them.';
      return { ok: false, why: res.why, text };
    }
    G.steps++;
    push(G, 'sys', `You lay ${label} before ${nameOf(cs, npc)}.`, { who: npc, evidence });
    const changed = aftermath(G, before);
    const mine = changed.some(k => k.endsWith(':' + npc));
    if (!mine) {
      const a = RT.ask(run, npc);
      if (G.lastLine[npc] && a.text !== G.lastLine[npc]) { say(G, npc, a.text); G.lastLine[npc] = a.text; }
      else say(G, npc, 'They look at what you have shown them, and say nothing.', { calm: true });
    }
    return { ok: true, presented: res.presented };
  }
  function socialize(G, npc) {
    if (!requireAlive(G)) return { ok: false, why: 'ended' };
    if (!findNpcHere(G, npc)) return { ok: false, why: 'not_here', text: 'They are not here.' };
    const run = G.run, before = snap(run);
    RT.socialize(run, npc, 1); G.steps++;
    push(G, 'sys', `You spend the hour with ${nameOf(run.case, npc)} — listening, sharing a cup, saying little.`);
    aftermath(G, before);
    return { ok: true, trust: run.trust[npc] || 0, turn: run.turn };
  }
  function doFavor(G, npc) {
    if (!requireAlive(G)) return { ok: false, why: 'ended' };
    if (!findNpcHere(G, npc)) return { ok: false, why: 'not_here', text: 'They are not here.' };
    const run = G.run, cs = run.case, f = FAVORS[npc] || { what: 'help', label: 'Lend a hand with a chore' };
    const before = snap(run);
    RT.doFavor(run, npc, f.what); G.steps++;
    push(G, 'sys', `${f.label}${f.label.endsWith('.') ? '' : '.'} (${nameOf(cs, npc)} will remember it.)`);
    aftermath(G, before);
    return { ok: true, turn: run.turn };
  }
  function pay(G, npc, coins) {
    if (!requireAlive(G)) return { ok: false, why: 'ended' };
    if (!findNpcHere(G, npc)) return { ok: false, why: 'not_here', text: 'They are not here.' };
    const run = G.run, n = coins || 4;
    if (run.coins < n) return { ok: false, why: 'no_coins', text: `You need ${n} coins (you have ${run.coins}).` };
    const before = snap(run);
    const ok = RT.pay(run, npc, n);
    if (!ok) return { ok: false, why: 'no_coins' };
    G.steps++;
    push(G, 'sys', `You press ${n} coins into ${nameOf(run.case, npc)}'s hand.`);
    aftermath(G, before);
    return { ok: true, coins: run.coins, turn: run.turn };
  }
  function threaten(G, npc) {
    if (!requireAlive(G)) return { ok: false, why: 'ended' };
    if (!findNpcHere(G, npc)) return { ok: false, why: 'not_here', text: 'They are not here.' };
    const run = G.run, before = snap(run);
    RT.threaten(run, npc); G.steps++;
    push(G, 'sys', `You lean close to ${nameOf(run.case, npc)} and let the threat hang in the air. Heat rises.`, { tone: 'warn' });
    aftermath(G, before);
    return { ok: true, threat: run.threat[npc] || 0, heat: run.heat, turn: run.turn };
  }
  function needForAccuse(run) { return run.truthTold ? run.rules.confessionThreshold : run.rules.accuseThreshold; }
  function accuse(G, npc) {
    if (!requireAlive(G)) return { ok: false, why: 'ended' };
    if (!npcsAt(G).includes(npc)) return { ok: false, why: 'not_here', text: 'They are not here.' };
    const run = G.run, cs = run.case, need = needForAccuse(run), have = RT.baseFound(run);
    if (have < need) {
      return { ok: false, why: 'not_enough_evidence', need, clues: have, text: `Not enough evidence yet: you need ${need} solid clues in hand and have ${have}.` };
    }
    const before = snap(run);
    const res = RT.accuse(run, npc); G.steps++;
    if (res.ok && res.arrested) {
      push(G, 'sys', `You name ${nameOf(cs, npc)} before the whole village — and the mask slips.`, { tone: 'good' });
    } else if (res.ok) {
      push(G, 'sys', `You accuse ${nameOf(cs, npc)}. It rings hollow — they are innocent, and the village remembers the slight. Heat rises.`, { tone: 'bad' });
    }
    aftermath(G, before);
    return Object.assign({ turn: run.turn, verdict: run.verdict }, res);
  }

  // ------------------------------------------------------------------ errands / prep
  function errand(G, kind) {
    if (!requireAlive(G)) return { ok: false, why: 'ended' };
    const run = G.run, cs = run.case;
    if (kind === 'wait') {
      const before = snap(run);
      RT.setTime(run, run.time === 'night' ? 'day' : 'night'); G.steps++;
      aftermath(G, before);
      return { ok: true, time: run.time, turn: run.turn };
    }
    if (kind === 'report') {
      const before = snap(run);
      const res = RT.reportToCaptain(run);
      if (!res.ok) return { ok: false, why: res.why, text: res.why === 'no_evidence' ? 'The captain wants a real lead first — find at least one solid clue.' : undefined };
      G.steps++;
      push(G, 'sys', 'You lay your findings before the captain. He listens — and your standing rises.', { tone: 'good' });
      aftermath(G, before);
      return { ok: true, standing: 0.2 + 0.1 * (run.trust.__standing__ || 0), turn: run.turn };
    }
    if (kind === 'forest_herb' || kind === 'rowan_twig') {
      if (run.items[kind]) return { ok: true, already: true, text: `You already carry the ${ITEMS[kind].label.toLowerCase()}.` };
      const before = snap(run);
      const res = RT.acquire(run, kind); if (!res.ok) return res;
      G.steps++;
      push(G, 'prepare', kind === 'forest_herb' ? 'You gather night-blooming herbs at the forest\'s edge.' : 'You cut a rowan twig at the forest\'s edge.', { tone: 'good' });
      aftermath(G, before);
      return { ok: true, turn: run.turn };
    }
    if (kind === 'spy_cloak') {
      if (run.items.spy_cloak) return { ok: true, already: true, text: 'You already have a spy\'s cloak.' };
      const before = snap(run);
      const res = RT.acquire(run, 'spy_cloak');
      G.steps++;
      if (res.ok) {
        push(G, 'prepare', res.via === 'paid' ? 'A spy\'s cloak changes hands — six coins lighter.' : 'Your fingers find a spy\'s cloak in the dark.', { tone: 'good' });
        aftermath(G, before);
        return { ok: true, via: res.via, turn: run.turn };
      }
      push(G, 'prepare', 'The theft goes wrong — someone saw you. Heat rises.', { tone: 'bad' });
      aftermath(G, before);
      return { ok: false, why: 'steal_failed', text: 'The theft failed. Heat rises.', turn: run.turn };
    }
    if (kind === 'coin') {
      const before = snap(run);
      RT.acquire(run, 'coin'); G.steps++;
      push(G, 'prepare', 'You take a shift for coin. (+4 coins, two turns gone)', { tone: 'good' });
      aftermath(G, before);
      return { ok: true, coins: run.coins, turn: run.turn };
    }
    return { ok: false, why: 'unknown_errand' };
  }

  // ------------------------------------------------------------------ ending
  function buildEnding(G) {
    const run = G.run, cs = run.case, t = cs.truth;
    if (!run.verdict) return null;
    let title, subtitle, tone = run.verdict === 'solved' ? 'victory' : 'defeat';
    if (run.verdict === 'solved' && run.reason === 'confession_and_evidence') { title = 'The Serpent Uncoils'; subtitle = 'Solved — by confession and evidence'; }
    else if (run.verdict === 'solved') { title = 'Justice in Elderglen'; subtitle = 'Solved — by the weight of evidence'; }
    else if (run.reason === 'exposed') { title = 'The Ward Closes'; subtitle = 'Driven out — heat on your name'; }
    else if (run.reason === 'false_accusations') { title = 'The Square Turns on You'; subtitle = 'Two innocents accused — nobody believes the third'; }
    else if (run.reason === 'time') { title = 'Dawn Breaks Unanswered'; subtitle = 'Out of time — the killer walks free'; }
    else { title = 'The Case Goes Cold'; subtitle = 'Unsolved'; }
    return {
      verdict: run.verdict, reason: run.reason, tone, title, subtitle,
      killerId: t.killer, killerName: nameOf(cs, t.killer), killerStation: stationOf(cs, t.killer),
      frameId: t.frame, frameName: t.frame ? nameOf(cs, t.frame) : null,
      victim: t.victim.alias, victimOccupation: t.victim.occupation,
      motive: t.motive, method: t.method.label, methodKind: t.method.kind,
      site: cs.murder.placeLabel, siteSpace: cs.murder.space,
      source: cs.source.label, sourceWhat: cs.source.what,
      layers: cs.layers.map(l => ({ title: l.title, summary: l.summary, owners: l.owners.map(id => nameOf(cs, id)), magic: !!l.magic })),
      witness: { name: cs.witness.name, saw: cs.witness.saw, broke: !!run.witnessBroken[cs.witness.who], kind: cs.witness.breaksBy && cs.witness.breaksBy.kind },
      witness2: cs.witness2 ? { name: cs.witness2.name, saw: cs.witness2.saw, broke: !!run.witnessBroken[cs.witness2.who] } : null,
      omen: cs.omenClue ? { place: cs.omenClue.placeLabel, fragment: cs.omenClue.text.fragment, found: run.omenFound } : null,
      stats: {
        turn: run.turn, maxTurns: run.maxTurns, clues: run.cluesFound.length, cluesBase: RT.baseFound(run), omen: run.omenFound,
        gates: Object.keys(run.gatesOpen), heat: run.heat, falseAccusations: run.falseAccusations, confession: run.confession,
        accused: run.accusations.slice()
      },
      text: endingLine(run, cs)
    };
  }

  // ------------------------------------------------------------------ snapshot for the UI
  function snapshot(G) {
    const run = G.run, cs = run.case, def = LOC_BY_ID[G.loc];
    const inside = !!(def && def.inner && G.space === def.inner);
    const here = npcsAt(G);
    const omenClue = cs.omenClue;
    const gate = def && def.inner && !inside ? (() => {
      const gid = def.inner, g = cs.gates[gid];
      return {
        id: gid, name: def.innerName, open: !!run.gatesOpen[gid], methodUsed: run.gatesOpen[gid] || null,
        refuse: g && g.refuse || '',
        methods: (g ? g.methods : []).map(m => {
          const h = gateHint(G, gid, m);
          return { id: m.id, kind: m.kind, label: m.label, available: h.ok, why: h.why || null, hint: h.text };
        })
      };
    })() : null;
    const loreOk = (run.trust.elyra || 0) >= 0.25 || run.gatesOpen.forest === 'forest_bond' || !!run.omenReader;
    const forestOpen = RT.isAccessible(run, 'forest', run.time);
    const clues = cs.clues.map(c => {
      const found = run.cluesFound.includes(c.id);
      return {
        id: c.id, category: c.category, title: clueTitle(c, cs), definitive: !!c.definitive, found,
        location: c.location, space: c.space, placeLabel: c.placeLabel,
        fragment: found ? c.text.fragment : null, detail: found ? c.text.detail : null,
        implicates: found ? c.implicates.slice() : [], frameLead: !!c.frameLead, layerHook: c.layerHook || null
      };
    });
    const witnesses = [];
    for (const w of [cs.witness, cs.witness2]) if (w && run.witnessBroken[w.who]) witnesses.push({ id: w.who, name: w.name, text: `“I saw ${w.saw}.”` });
    const items = Object.keys(run.items).filter(k => run.items[k]).map(k => ({ id: k, label: (ITEMS[k] && ITEMS[k].label) || k, hint: (ITEMS[k] && ITEMS[k].hint) || '' }));
    return {
      seed: run.seed, turn: run.turn, maxTurns: run.maxTurns, time: run.time, difficulty: run.difficulty || 'standard', difficultyLabel: RT.diffOf(run).label,
      loc: G.loc, space: G.space, locName: def ? def.name : G.loc, spaceName: inside ? def.innerName : (def ? def.name : ''),
      inside, stageDirty: G.stageDirty, interiorName: def && def.innerName || null,
      coins: run.coins, heat: run.heat, standing: 0.2 + 0.1 * (run.trust.__standing__ || 0),
      case: {
        victim: cs.truth.victim.alias, victimOccupation: cs.truth.victim.occupation, visibleCause: cs.truth.victim.visible_cause,
        site: cs.murder.placeLabel, magic: cs.magic.active,
        witnessHint: `${cs.witness.name} saw something — and is afraid to speak.`,
        omenHint: omenClue ? { place: omenClue.placeLabel, loc: omenClue.location, space: omenClue.space, loreOk, found: run.omenFound } : null
      },
      stats: { cluesFound: run.cluesFound.length, baseFound: RT.baseFound(run), needAccuse: needForAccuse(run), confession: run.confession, truthTold: run.truthTold, gates: Object.assign({}, run.gatesOpen), heat: run.heat },
      travel: LOCS.map(l => {
        let locked = false, why = '';
        if (l.id === 'forest' && !forestOpen) { locked = true; why = 'Night seals the road — wait for day, or earn Elyra\'s trust / the forest\'s bond.'; }
        return { id: l.id, name: l.name, current: l.id === G.loc, locked, why, hasInner: !!l.inner, innerOpen: !!(l.inner && run.gatesOpen[l.inner]) };
      }),
      here: here.map(id => npcView(G, id)),
      gate,
      isInside: inside,
      canLeave: inside,
      omen: { active: !!cs.magic.active && !!omenClue, here: omenHere(G), found: run.omenFound, loreOk, placeLabel: omenClue ? omenClue.placeLabel : null },
      wardBroken: G.space==='hut_in' && run.sites?.hut_in===1 &&
        run.log.some(e=>e.type==='site' && e.space==='hut_in' && e.id==='force'),
      details: G.space==='forest' && run.sites?.forest===2
        ? DETAILS.forest.map(d=>d[0]==='witness'?[d[0],d[1],'The name beneath the bark matches the last wet line in the register.']:d)
        : DETAILS[G.space] || [], siteActions: siteOptions(G), sitePhase: run.sites?.[G.space] || 0,
      canSearch: !run.verdict && !noCluesLeftHere(G),
      searchHint: noCluesLeftHere(G) ? 'Nothing more to find here.' : '',
      searched: G.searches[G.loc + '|' + G.space] || 0,
      feed: G.feed.slice(-60),
      clues, witnesses, items,
      errands: ERRAND_LIST.map(e => ({ id: e.id, label: e.label, turn: e.turn })),
      ending: buildEnding(G),
      verdict: run.verdict, reason: run.reason
    };
  }
  function noCluesLeftHere(G) {
    const run = G.run, cs = run.case;
    return !cs.clues.some(c => c.location === G.loc && c.space === G.space && !run.cluesFound.includes(c.id) && RT.isAccessible(run, c.space, run.time));
  }

  // ------------------------------------------------------------------ bound session API (for UI + tests)
  const ACTIONS = ['intervene', 'travel', 'enterInterior', 'leaveInterior', 'tryGate', 'search', 'readOmen', 'talk', 'present', 'socialize', 'doFavor', 'pay', 'threaten', 'accuse', 'errand'];
  function bind(G) {
    const S = { G };
    for (const a of ACTIONS) S[a] = (...args) => API[a](G, ...args);
    S.snapshot = () => snapshot(G);
    S.case = G.run.case;
    S.takeStageDirty = () => { const d = G.stageDirty; G.stageDirty = false; return d; };
    return S;
  }
  function start(seed, opts) { return bind(createGame(seed, opts)); }
  function serialize(G) { return JSON.stringify(G); }
  function restore(json) {
    const G = typeof json === 'string' ? JSON.parse(json) : json;
    if (!G || G.v !== 1 || !G.run || !G.run.case || !G.run.case.truth || !LOC_BY_ID[G.loc] || !G.space) throw new Error('bad story save');
    G.feed = G.feed || []; G.talks = G.talks || {}; G.lastLine = G.lastLine || {}; G.searches = G.searches || {};
    if (!G.feedSeq) G.feedSeq = G.feed.reduce((m, f) => Math.max(m, f.seq || 0), 0);
    G.stageDirty = true; G.endingSeen = false; G.steps = G.steps || 0;
    return bind(G);
  }
  function clone(G) { return JSON.parse(JSON.stringify(G)); }

  const API = {
    LOCS, LOC_BY_ID, LOC_ORDER, STAGE_CAST, FAVORS, ITEMS, ERRAND_LIST,
    createGame, start, restore, serialize, bind, SAVE_KEY, TOPIC_LABELS, TOPIC_ORDER, snapshot, intervene, travel, enterInterior, leaveInterior, tryGate, gateHint, search, readOmen, omenHere,
    talk, present, socialize, doFavor, pay, threaten, accuse, errand, npcsAt, npcsHere, buildEnding, evidenceOptions,
    npcView, placeOf, nameOf, stationOf, portraitOf, clone, needForAccuse, noCluesLeftHere, evidence: evidenceOptions
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.EGStoryPlay = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
