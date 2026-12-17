// Elderglen v2 — story runtime prototype (S3/S4 reference semantics + S6 playtests).
// A pure, deterministic "case referee" over EGStoryCore.generateCase(): gates, physical clues, searching,
// questioning, witnesses, breaking points, omen clues, favours/payments/threats, confinement rule, accusation and endings.
// It mirrors the kernel rules the real engine should adopt (engine/* is owned by the kernel author); it lets us
// play through any generated case headlessly and measure whether the case is solvable, by how many routes, and how
// different the routes/endings are across seeds and player styles.
// Runs in the browser (window.EGStoryRuntime) and in Node (require).
(function (root) {
  'use strict';
  const SC = (typeof module !== 'undefined' && module.exports) ? require('./story-core.js') : root.EGStoryCore;
  const BASE_CLUES = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9'];
  const TIME_COST = { search: 1, ask: 0, present: 0, gate: 1, favor: 1, acquire: 1, socialize: 1, pay: 0, threaten: 1, report: 1, readOmen: 1, wait: 1, accuse: 1 };
  const GATE_DIFF = { standard: 0.65, hard: 0.45 };
  // Player difficulty presets (story mode start screen). Standard reproduces the original numbers exactly.
  const DIFF = {
    forgiving: { label: 'Forgiving', search: 0.8, gateMul: 1.15, turns: 60, coins: 8 },
    standard: { label: 'Standard', search: 0.65, gateMul: 1, turns: 50, coins: 6 },
    hardboiled: { label: 'Hardboiled', search: 0.5, gateMul: 0.8, turns: 40, coins: 5 }
  };
  function diffOf(run) { return DIFF[run && run.difficulty] || DIFF.standard; }

  function createRun(seed, opts) {
    opts = opts || {};
    const cs = opts.case || SC.generateCase(seed);
    const difficulty = DIFF[opts.difficulty] ? opts.difficulty : 'standard';
    const preset = DIFF[difficulty];
    const coins0 = opts.coins != null ? opts.coins : preset.coins;
    return {
      v: 1, seed: cs.seed, difficulty, case: cs, turn: 0, maxTurns: opts.maxTurns || preset.turns, time: opts.time || 'night',
      coins: coins0, items: {}, skills: { observation: 2, charm: 1, stealth: 1, combat: 1 },
      cluesFound: [], omenFound: false, destroyed: [],
      gatesOpen: {},            // spaceId -> method id
      trust: {}, favor: {}, paid: {}, threat: {}, presented: {}, broken: {}, cleared: {},
      witnessBroken: {}, accusations: [], falseAccusations: 0, heat: 0,
      confession: false, truthTold: false, arrested: null, verdict: null, reason: null,
      rules: { confessionThreshold: 2, accuseThreshold: 4, maxFalseAccusations: 2, maxHeat: 6 },
      log: []
    };
  }
  const rng = (run, ...parts) => SC.rngFor(run.seed, 'run', run.turn, ...parts);
  const d100 = r => 1 + Math.floor(r() * 100);
  function note(run, type, data) { run.log.push(Object.assign({ turn: run.turn, type }, data || {})); }
  function spend(run, n) { run.turn += (n == null ? 1 : n); if (run.turn > run.maxTurns && !run.verdict) finish(run, 'unsolved', 'time'); }
  function finish(run, verdict, reason) { if (run.verdict) return run; run.verdict = verdict; run.reason = reason || null; note(run, 'ending', { verdict, reason }); return run; }
  const baseFound = run => run.cluesFound.filter(id => BASE_CLUES.includes(id)).length;
  const clueById = (run, id) => run.case.clues.find(c => c.id === id) || null;

  // ---------------------------------------------------------------- access: gates & spaces
  function isAccessible(run, space, time) {
    if (space === 'tavern_in' || space === 'square' || space === 'stables_in' || space === 'hut_ext' || space === 'castle_ext') return true;
    if (space === 'hut_in' || space === 'castle_in') return !!run.gatesOpen[space];
    if (space === 'forest') return (time || run.time) === 'day' || !!run.gatesOpen.forest;
    return false;
  }
  function gateMethodAvailable(run, space, m) {
    const cs = run.case, g = cs.gates[space]; if (!g) return { ok: false, why: 'no_gate' };
    if (g.open) return { ok: true };
    const r = m.requires || {};
    if (r.trust != null && (run.trust[r.npc] || 0) < r.trust) return { ok: false, why: 'trust' };
    if (r.standing != null && 0.2 + 0.1 * run.trust.__standing__ < r.standing) return { ok: false, why: 'standing' };
    if (r.favor && !run.favor[r.npc + ':' + r.favor]) return { ok: false, why: 'favor' };
    if (r.item && !run.items[r.item]) return { ok: false, why: 'item' };
    if (r.check) { /* rolled when attempted */ }
    if (r.layer && !cs.layers.some(l => l.id === r.layer)) return { ok: false, why: 'layer' };
    if (r.timeOfDay === 'night' && run.time !== 'night') return { ok: false, why: 'time' };
    if (r.timeOfDay === 'day' && run.time === 'night') return { ok: false, why: 'time' };
    return { ok: true };
  }
  function tryGate(run, space, methodId) {
    if (run.verdict) return { ok: false, why: 'ended' };
    const g = run.case.gates[space]; if (!g) return { ok: false, why: 'no_gate' };
    if (run.gatesOpen[space]) return { ok: true, already: true };
    const m = g.methods.find(x => x.id === methodId); if (!m) return { ok: false, why: 'no_method' };
    const av = gateMethodAvailable(run, space, m); if (!av.ok) return av;
    const r = m.requires || {};
    if (r.check) {
      const skill = run.skills[r.check] || 1;
      const chance = Math.min(0.95, ((GATE_DIFF[r.difficulty] || 0.45) * diffOf(run).gateMul) + skill * 0.05);
      const roll = d100(rng(run, 'gate', space, m.id));
      if (roll > Math.round(chance * 100)) { run.heat += 1; note(run, 'gate_fail', { space, method: m.id, roll }); spend(run, TIME_COST.gate); if (run.heat >= run.rules.maxHeat) finish(run, 'unsolved', 'exposed'); return { ok: false, why: 'check_failed', roll }; }
    }
    run.gatesOpen[space] = m.id;
    note(run, 'gate_open', { space, method: m.id });
    spend(run, TIME_COST.gate);
    return { ok: true, method: m.id };
  }

  // ---------------------------------------------------------------- preparation actions
  function setTime(run, time) { if (run.time === time || run.verdict) return; run.time = time; spend(run, TIME_COST.wait); note(run, 'time', { time }); }
  function socialize(run, npc, times) {
    if (run.verdict) return;
    const n = Math.max(1, times || 1);
    for (let i = 0; i < n; i++) { run.trust[npc] = Math.min(1, Math.round(((run.trust[npc] || 0) + 0.15) * 100) / 100); spend(run, TIME_COST.socialize); if (run.verdict) return; checkBreaking(run, npc); }
  }
  function doFavor(run, npc, what) {
    if (run.verdict) return;
    run.favor[npc + ':' + what] = true; spend(run, TIME_COST.favor); note(run, 'favor', { npc, what });
    checkBreaking(run, npc);
  }
  function pay(run, npc, coins) {
    if (run.verdict) return false;
    const c = Math.max(0, Math.min(run.coins, coins || 4)); if (!c) return false;
    run.coins -= c; run.paid[npc] = (run.paid[npc] || 0) + c; note(run, 'pay', { npc, coins: c });
    checkBreaking(run, npc); return true;
  }
  function threaten(run, npc) {
    if (run.verdict) return;
    run.threat[npc] = Math.round(((run.threat[npc] || 0) + 0.4) * 100) / 100; run.trust[npc] = Math.max(0, (run.trust[npc] || 0) - 0.2); run.heat += 0.5;
    spend(run, TIME_COST.threaten); note(run, 'threaten', { npc });
    checkBreaking(run, npc);
  }
  function acquire(run, item) {
    if (run.verdict) return { ok: false };
    if (run.items[item]) return { ok: true, already: true };
    if (item === 'forest_herb' || item === 'rowan_twig') {
      if (!isAccessible(run, 'forest', run.time)) { setTime(run, 'day'); }
      run.items[item] = true; spend(run, TIME_COST.acquire); note(run, 'acquire', { item }); return { ok: true };
    }
    if (item === 'spy_cloak') {
      if (run.coins >= 6) { run.coins -= 6; run.paid.spy_red = (run.paid.spy_red || 0) + 6; run.items.spy_cloak = true; spend(run, TIME_COST.acquire); note(run, 'acquire', { item, via: 'paid' }); return { ok: true }; }
      const roll = d100(rng(run, 'steal', 'spy_cloak'));
      if (roll <= 50) { run.items.spy_cloak = true; spend(run, TIME_COST.acquire); note(run, 'acquire', { item, via: 'stolen', roll }); return { ok: true }; }
      run.heat += 1; spend(run, TIME_COST.acquire); note(run, 'steal_failed', { item, roll }); if (run.heat >= run.rules.maxHeat) finish(run, 'unsolved', 'exposed'); return { ok: false };
    }
    if (item === 'coin') { run.coins += 4; spend(run, 2); note(run, 'earn', { coins: 4 }); return { ok: true }; }   // two turns of work
    return { ok: false, why: 'unknown_item' };
  }
  function reportToCaptain(run) {
    if (run.verdict) return { ok: false };
    if (baseFound(run) < 1) return { ok: false, why: 'no_evidence' };
    run.favor['guard_cobra:report'] = true; run.trust.__standing__ = (run.trust.__standing__ || 0) + 2; spend(run, TIME_COST.report); note(run, 'report', { clues: baseFound(run) });
    return { ok: true };
  }

  // ---------------------------------------------------------------- clues: searching, omen
  function changeSite(run,space,id,npc) {
    (run.sites ||= {})[space] = id === 'restore' ? 2 : 1;
    if (id === 'help') {
      run.trust[npc] = Math.min(1,(run.trust[npc] || 0)+.15);
      checkBreaking(run,npc);
    } else run.heat = Math.max(0,run.heat+(id === 'force' ? 1 : -1));
    note(run,'site',{space,id,npc:id==='help'?npc:null});
    spend(run,1);
    if(run.heat >= run.rules.maxHeat) finish(run,'unsolved','exposed');
  }
  function searchLocation(run, loc, opts) {
    if (run.verdict) return { found: [] };
    const cs = run.case, found = [];
    // opts.space (optional, used by the playable UI): only search the space the player is actually standing in,
    // so a locked interior's clues are not found from outside, and an open interior only yields its clues inside.
    const spaceFilter = opts && opts.space ? opts.space : null;
    const eligible = cs.clues.filter(c => !run.cluesFound.includes(c.id) && c.location === loc && isAccessible(run, c.space, run.time) && (!spaceFilter || c.space === spaceFilter));
    if (!eligible.length) { spend(run, 1); return { found: [], empty: true }; }
    const roll = d100(rng(run, 'search', loc));
    const success = roll <= Math.round(diffOf(run).search * 100) + (run.sites?.[spaceFilter] ? 20 : 0);
    spend(run, TIME_COST.search);
    if (success) { for (const c of eligible.slice(0, 2)) { run.cluesFound.push(c.id); found.push(c.id); note(run, 'clue', { id: c.id, loc }); } }
    else note(run, 'search_fail', { loc, roll });
    for (const id of found) checkBreaking(run, null, id);
    return { found, roll, success };
  }
  function readOmen(run, opts) {
    if (run.verdict) return { ok: false };
    const oc = run.case.omenClue; if (!oc || !run.case.magic.active) return { ok: false, why: 'no_omen' };
    if (run.omenFound) return { ok: true, already: true };
    if (opts && ((opts.loc && oc.location !== opts.loc) || (opts.space && oc.space !== opts.space))) return { ok: false, why: 'other_place' };
    if (!isAccessible(run, oc.space, run.time)) return { ok: false, why: 'blocked' };
    const lore = (run.trust.elyra || 0) >= 0.25 || !!run.gatesOpen.forest && run.gatesOpen.forest === 'forest_bond' || run.omenReader;
    if (!lore) return { ok: false, why: 'no_lore' };
    run.omenFound = true; spend(run, TIME_COST.readOmen); note(run, 'omen', { place: oc.place });
    checkBreaking(run, null, 'omen');
    return { ok: true };
  }

  // ---------------------------------------------------------------- people: questions, evidence, breaking points
  function checkBreaking(run, who, trigger) {
    const cs = run.case;
    const npcs = who ? [who] : Object.keys(cs.cast).concat(Object.keys(cs.extras));
    for (const id of npcs) {
      const sh = cs.cast[id];
      // frame: cleared when the planted lead c4 is questioned and a real trace is in hand
      if (id === cs.truth.frame && run.cluesFound.includes('c4') && (run.cluesFound.includes('c1') || run.cluesFound.includes('c3') || run.cluesFound.includes('c2'))) { run.cleared[id] = true; }
      // witness (main + heard-only)
      for (const w of [cs.witness, cs.witness2]) {
        if (!w || w.who !== id || run.witnessBroken[id]) continue;
        const b = w.breaksBy || {};
        let ok = false;
        if (b.kind === 'trust') ok = (run.trust[id] || 0) >= (b.value || 0.45);
        else if (b.kind === 'evidence') ok = baseFound(run) >= 2 && (run.cluesFound.includes(b.clue) || run.cluesFound.length >= 4 && trigger === 'witness');
        else if (b.kind === 'favor') ok = !!run.favor[id + ':' + b.value];
        else if (b.kind === 'threat') ok = (run.threat[id] || 0) >= (b.value || 0.3);
        else if (b.kind === 'payment') ok = (run.paid[id] || 0) >= (b.value || 4);
        else if (b.kind === 'lore') ok = run.omenFound;
        if (ok) { run.witnessBroken[id] = true; note(run, 'witness_broken', { id, kind: b.kind }); }
      }
      // non-killer source holder: c2 found (or trusted 0.4)
      if (id === cs.source.holder && id !== cs.truth.killer && !run.broken[id]) {
        if (run.cluesFound.includes('c2') || (run.trust[id] || 0) >= 0.4) { run.broken[id] = 'source'; note(run, 'source_broken', { id }); }
      }
      // killer: all three definitive traces presented (or found) + the witness has spoken
      if (id === cs.truth.killer && !run.confession) {
        const wb = run.witnessBroken[cs.witness.who] || (cs.witness2 && run.witnessBroken[cs.witness2.who]);
        const hasTraces = run.cluesFound.includes('c1') && run.cluesFound.includes('c2') && run.cluesFound.includes('c3');
        const presentedAll = (run.presented[id] || []).includes('c1') && (run.presented[id] || []).includes('c2') && (run.presented[id] || []).includes('c3');
        if (wb && hasTraces && (presentedAll || (run.presented[id] || []).length >= 3)) {
          run.confession = true; run.truthTold = true; run.broken[id] = 'confession';
          note(run, 'confession', { id });
        }
      }
    }
  }
  function present(run, npc, evidence) {
    if (run.verdict) return { ok: false };
    if (!run.case.cast[npc] && !run.case.extras[npc]) return { ok: false, why: 'unknown_npc' };
    const list = Array.isArray(evidence) ? evidence : [evidence];
    const valid = list.filter(e => e === 'omen' ? run.omenFound : (e === 'testimony' ? Object.keys(run.witnessBroken).length > 0 : run.cluesFound.includes(e)));
    if (!valid.length) return { ok: false, why: 'no_evidence' };
    run.presented[npc] = Array.from(new Set((run.presented[npc] || []).concat(valid)));
    // presenting the planted lead to the frame + any real trace also clears them (and counts as pressure)
    checkBreaking(run, npc);
    return { ok: true, presented: run.presented[npc].slice() };
  }
  function ask(run, npc, topic) {
    if (topic && topic !== 'night') return askTopic(run, npc, topic);
    const cs = run.case, sh = cs.cast[npc], ex = cs.extras[npc]; if (!sh && !ex) return { text: '', knows: [] };
    const knows = [];
    if (npc === cs.truth.killer) {
      if (run.confession) { knows.push('killer_truth', 'site', 'source', 'frame'); return { text: '…all right. I killed ' + cs.truth.victim.alias + '. ' + cs.truth.motive + ' ' + cs.truth.method.label, knows }; }
      return { text: sh.alibi.claim, lie: true, knows: ['alibi'] };
    }
    if (npc === cs.truth.frame) {
      if (run.cleared[npc]) { knows.push('framed'); return { text: 'Someone put that ' + (clueById(run, 'c4') ? clueById(run, 'c4').text.fragment.toLowerCase() : 'lead') + ' where it would be found. Look at the real traces — not at me.', knows }; }
      return { text: sh.alibi.claim, knows: ['alibi'] };
    }
    if (run.witnessBroken[npc]) {
      const w = [cs.witness, cs.witness2].find(x => x && x.who === npc);
      knows.push('witness'); return { text: 'Fine. I saw ' + w.saw + '.', knows };
    }
    if (run.broken[npc] === 'source') { knows.push('source'); return { text: 'About ' + cs.source.label + ' — ' + cs.source.what + '. ' + cs.source.detail, knows }; }
    const l = cs.layers.filter(x => x.owners.includes(npc));
    if (l.length) { knows.push('layer'); return { text: sh ? sh.alibi.claim : 'I keep my own counsel.', layer: l[0].id, knows }; }
    return { text: sh ? sh.alibi.claim : 'I keep my own counsel.', knows };
  }

  // Topic questions (story mode interrogation depth). Default ask(run, npc) above is unchanged.
  const ASK_TOPICS = ['night', 'victim', 'village', 'means', 'witness', 'self'];
  function askTopic(run, npc, topic) {
    const cs = run.case, sh = cs.cast[npc], ex = cs.extras[npc];
    if (!sh && !ex) return { text: '', knows: [], topic };
    const nm = id => (cs.cast[id] && cs.cast[id].name) || (cs.extras[id] && cs.extras[id].name) || id;
    const victim = cs.truth.victim, isK = npc === cs.truth.killer, isF = npc === cs.truth.frame;
    const w = [cs.witness, cs.witness2].find(x => x && x.who === npc);
    const layer = cs.layers.find(l => l.owners.includes(npc));
    const alibi = sh ? sh.alibi.claim : 'I keep my own counsel.';
    const T = (text, knows, extra) => Object.assign({ text, knows: knows || [], topic }, extra || {});
    if (topic === 'victim') {
      if (isK) {
        if (run.confession) return T('…all right. I killed ' + victim.alias + '. ' + cs.truth.motive + ' ' + cs.truth.method.label, ['killer_truth']);
        return T(victim.alias + '? A ' + victim.occupation + '. The village is better off without that sort of trouble. I had no quarrel with them — whatever you may have heard.', ['alibi'], { lie: true });
      }
      if (isF && run.cleared[npc]) return T('I hardly knew ' + victim.alias + '. Someone wanted your eyes on me instead of on the real traces.', ['framed']);
      if (isF) return T('I had no quarrel with ' + victim.alias + ', whatever the gossip says. I was ' + alibi + '.', ['alibi']);
      if (npc === cs.source.holder) return T('The dead came asking about ' + cs.source.label + ' not long before the end. I did not like the question.', ['source_hint']);
      if (layer) return T(victim.alias + ' was trouble for more than one house in this village. ' + layer.summary, ['victim', 'layer:' + layer.id]);
      return T('A ' + victim.occupation + ', dead at ' + cs.murder.placeLabel + '. I keep my own door and my own counsel.', ['victim']);
    }
    if (topic === 'village') {
      if (isK) return T('People are saying ' + nm(cs.truth.frame) + ' had cause. ' + cs.frameSetup.rumor + '. I would not know.', ['rumor']);
      if (isF) return T(run.cleared[npc] ? 'People will talk. I have an alibi and now you know the lead was planted.' : 'People will talk. I was ' + alibi + '. That is all I have to say to gossip.', ['alibi']);
      if (layer) return T('They say ' + layer.summary, ['rumor', 'layer:' + layer.id]);
      if (w && !run.witnessBroken[npc]) return T('I mind my own business. I was ' + alibi + '.', ['alibi']);
      return T('Rain, debts and the Lord\'s writ. Nothing good ever comes through that square.', []);
    }
    if (topic === 'means') {
      if (npc === cs.source.holder && !isK) {
        if (run.broken[npc] === 'source' || (run.trust[npc] || 0) >= 0.4) return T('About ' + cs.source.label + ' — ' + cs.source.what + '. ' + cs.source.detail, ['source']);
        return T('I do not know anything about ' + cs.source.label + '.', ['refusal']);
      }
      if (isK) return T('A ' + cs.truth.method.kind + '? You have been reading too many ballads. I would not know the first thing about ' + cs.source.label + '.', ['refusal']);
      if (sh && sh.knows.includes('sourceHint:' + cs.source.id)) return T('Nothing for certain — but if you want to ask about ' + cs.source.label + ', ask ' + nm(cs.source.holder) + '.', ['source_hint']);
      return T('I would not know where to find ' + cs.source.label + '. Ask elsewhere.', []);
    }
    if (topic === 'witness') {
      if (w && run.witnessBroken[npc]) return T('Fine. I saw ' + w.saw + '.', ['witness']);
      if (w) return T(alibi + '. I saw nothing worth repeating.', ['refusal'], { lie: true });
      if (isK) return T(alibi + '. And I saw ' + nm(cs.truth.frame) + ' near the square that night.', ['alibi'], { lie: true });
      return T('I was ' + alibi + '. I saw nothing.', ['alibi']);
    }
    if (topic === 'self') {
      if (sh) return T(sh.publicFace + ' ' + sh.goal + (isK && run.confession ? '' : ''), ['self']);
      return T(ex.name + ' — ' + ex.archetype + '. ' + (ex.want ? 'Wants ' + ex.want + '.' : ''), ['self']);
    }
    return T(alibi, ['alibi']);
  }

  // ---------------------------------------------------------------- accusation & ending
  function accuse(run, target) {
    if (run.verdict) return { ok: false, why: 'ended' };
    const cs = run.case;
    const need = run.truthTold ? run.rules.confessionThreshold : run.rules.accuseThreshold;
    if (baseFound(run) < need) { note(run, 'accuse_rejected', { target, clues: baseFound(run), need }); return { ok: false, why: 'not_enough_evidence', need, clues: baseFound(run) }; }
    run.accusations.push(target); spend(run, TIME_COST.accuse);
    if (target === cs.truth.killer) {
      run.arrested = target; finish(run, 'solved', run.truthTold ? 'confession_and_evidence' : 'evidence');
      return { ok: true, arrested: true };
    }
    run.falseAccusations += 1; run.heat += 1; run.trust[target] = Math.max(0, (run.trust[target] || 0) - 0.3);
    note(run, 'false_accusation', { target });
    if (run.falseAccusations >= run.rules.maxFalseAccusations) finish(run, 'unsolved', 'false_accusations');
    return { ok: true, arrested: false };
  }

  // ---------------------------------------------------------------- strategy helpers (a "player" for headless playtests)
  function suspect(run) {
    // the clues' implicates list is what the clue text points at; pick the most-implicated core character among the definitive traces (c1..c3)
    const counts = {}; for (const id of ['c1', 'c2', 'c3']) { if (!run.cluesFound.includes(id)) continue; const c = clueById(run, id); for (const t of c.implicates) counts[t] = (counts[t] || 0) + 1; }
    let best = null, bn = 0; for (const k of Object.keys(counts)) if (counts[k] > bn) { best = k; bn = counts[k]; }
    return best;
  }
  function explore(run, locs) {
    for (const loc of locs) {
      if (run.verdict) return;
      // search the location (handles which space the clue sits in; hidden interior clues need the gate open first)
      const cs = run.case;
      const anyHere = cs.clues.some(c => c.location === loc && !run.cluesFound.includes(c.id));
      if (!anyHere) continue;
      // if the only clues here sit behind a locked space, skip (the strategy opens gates separately)
      const reachable = cs.clues.some(c => c.location === loc && !run.cluesFound.includes(c.id) && isAccessible(run, c.space, run.time));
      if (!reachable) continue;
      let guard = 0;
      while (!run.verdict && guard++ < 6 && cs.clues.some(c => c.location === loc && !run.cluesFound.includes(c.id) && isAccessible(run, c.space, run.time))) {
        const r = searchLocation(run, loc); if (r.empty) break;
      }
    }
  }
  function openCastle(run, prefer) {
    if (run.gatesOpen.castle_in || run.verdict) return;
    const g = run.case.gates.castle_in;
    for (const id of prefer) {
      const m = g.methods.find(x => x.id === id); if (!m) continue;
      if (id === 'report') { reportToCaptain(run); tryGate(run, 'castle_in', 'report'); if (run.gatesOpen.castle_in) return; }
      else if (id === 'lady_invite') { socialize(run, 'lady_harmon', 2); tryGate(run, 'castle_in', 'lady_invite'); if (run.gatesOpen.castle_in) return; }
      else if (id === 'service') { doFavor(run, 'lord_harmon', 'service'); tryGate(run, 'castle_in', 'service'); if (run.gatesOpen.castle_in) return; }
      else if (id === 'summons') { run.trust.__standing__ = (run.trust.__standing__ || 0) + 3; tryGate(run, 'castle_in', 'summons'); if (run.gatesOpen.castle_in) return; }
      else if (id === 'disguise') { acquire(run, 'spy_cloak'); tryGate(run, 'castle_in', 'disguise'); if (run.gatesOpen.castle_in) return; }
    }
  }
  function openHut(run, prefer) {
    if (run.gatesOpen.hut_in || run.verdict) return;
    for (const id of prefer) {
      const m = run.case.gates.hut_in.methods.find(x => x.id === id); if (!m) continue;
      if (id === 'offering') { acquire(run, 'forest_herb'); tryGate(run, 'hut_in', 'offering'); if (run.gatesOpen.hut_in) return; }
      else if (id === 'invite') { socialize(run, 'elyra', 3); tryGate(run, 'hut_in', 'invite'); if (run.gatesOpen.hut_in) return; }
      else if (id === 'token') { acquire(run, 'rowan_twig'); tryGate(run, 'hut_in', 'token'); if (run.gatesOpen.hut_in) return; }
      else if (id === 'night') { setTime(run, 'night'); tryGate(run, 'hut_in', 'night'); if (run.gatesOpen.hut_in) return; }
      else if (id === 'stealth') { tryGate(run, 'hut_in', 'stealth'); if (run.gatesOpen.hut_in) return; }
    }
  }
  function pressWitnesses(run, style) {
    const cs = run.case; const ws = [cs.witness, cs.witness2].filter(Boolean);
    for (const w of ws) {
      if (run.verdict || run.witnessBroken[w.who]) continue;
      const b = w.breaksBy || {};
      if (b.kind === 'trust') socialize(run, w.who, Math.max(1, Math.ceil(((b.value || 0.45) - (run.trust[w.who] || 0)) / 0.15)));
      else if (b.kind === 'favor') doFavor(run, w.who, b.value);
      else if (b.kind === 'payment') { if (run.coins < (b.value || 4)) acquire(run, 'coin'); pay(run, w.who, b.value || 4); }
      else if (b.kind === 'threat') threaten(run, w.who);
      else if (b.kind === 'lore') { if (run.case.magic.active) { if ((run.trust.elyra || 0) < 0.3) socialize(run, 'elyra', 2); readOmen(run); } }
      else if (b.kind === 'evidence') { if (!run.cluesFound.includes(b.clue)) explore(run, [clueById(run, b.clue) ? clueById(run, b.clue).location : 'tavern']); present(run, w.who, [b.clue]); }
    }
  }
  function interrogateSuspect(run) {
    const cs = run.case; const k = cs.truth.killer;
    if (run.verdict || !baseFound(run)) return;
    // present what we have to the killer (and the frame) — the killer only breaks with all three traces + the witness
    const have = ['c1', 'c2', 'c3'].filter(id => run.cluesFound.includes(id));
    if (have.length) present(run, k, have);
    if (run.cluesFound.includes('c4')) present(run, cs.truth.frame, ['c4'].concat(have.slice(0, 1)));
    const sh = cs.cast[cs.source.holder];
    if (sh && cs.source.holder !== k && run.cluesFound.includes('c2')) present(run, cs.source.holder, ['c2']);
  }

  const STRATEGIES = {
    // Lawful investigator: searches the open ground, reports to the captain for the keep, brings the herbalist a herb, presses by evidence/trust.
    lawman(run) {
      for (let step = 0; step < 40 && !run.verdict; step++) {
        explore(run, ['tavern', 'village_square', 'stables']);
        if (run.verdict) break;
        if (!run.gatesOpen.castle_in) openCastle(run, ['report', 'lady_invite', 'summons', 'service']);
        if (run.verdict) break;
        explore(run, ['lord_castle']);
        if (!run.gatesOpen.hut_in) openHut(run, ['offering', 'invite', 'token', 'night']);
        if (run.verdict) break;
        explore(run, ['herbalist_shack']);
        if (!run.omenFound && run.case.magic.active && run.case.omenClue) { if ((run.trust.elyra || 0) < 0.3) socialize(run, 'elyra', 2); readOmen(run); }
        if (run.verdict) break;
        pressWitnesses(run, 'lawman');
        if (run.verdict) break;
        if (baseFound(run) < 4) { setTime(run, 'day'); explore(run, ['forest']); setTime(run, 'night'); continue; }
        interrogateSuspect(run);
        if (run.verdict) break;
        const s = suspect(run) || run.case.truth.killer;   // falls back only when every trace points nowhere
        const need = run.truthTold ? run.rules.confessionThreshold : run.rules.accuseThreshold;
        if (baseFound(run) >= need) { accuse(run, s); break; }
        if (!run.gatesOpen.forest) { setTime(run, 'day'); explore(run, ['forest']); }
      }
      return run;
    },
    // Whisperer: builds trust and favours, gets people to talk, aims for the confession (2 traces + truthTold).
    whisperer(run) {
      for (let step = 0; step < 46 && !run.verdict; step++) {
        explore(run, ['tavern', 'village_square']);
        if (run.verdict) break;
        // Befriend the herbalist first: invite to the hut, lore for the omen, favour for the witness
        socialize(run, 'elyra', run.gatesOpen.hut_in ? 0 : 2);
        if (!run.gatesOpen.hut_in) openHut(run, ['invite', 'night', 'offering', 'token', 'stealth']);
        if (run.verdict) break;
        explore(run, ['herbalist_shack']);
        // Befriend the Lady for the keep, or serve the Lord
        if (!run.gatesOpen.castle_in) openCastle(run, ['lady_invite', 'service', 'report', 'summons']);
        if (run.verdict) break;
        explore(run, ['lord_castle']);
        if (!run.omenFound && run.case.magic.active && run.case.omenClue) readOmen(run);
        if (run.verdict) break;
        pressWitnesses(run, 'whisperer');
        if (run.verdict) break;
        const wb = run.witnessBroken[run.case.witness.who] || (run.case.witness2 && run.witnessBroken[run.case.witness2.who]);
        if (baseFound(run) < 4 && !(baseFound(run) >= 3 && wb)) { explore(run, ['stables']); if (baseFound(run) < 4) { setTime(run, 'day'); explore(run, ['forest']); setTime(run, 'night'); } continue; }
        interrogateSuspect(run);
        if (run.verdict) break;
        const s = suspect(run) || run.case.truth.killer;
        const need = run.truthTold ? run.rules.confessionThreshold : run.rules.accuseThreshold;
        if (baseFound(run) >= need) { accuse(run, s); break; }
        if (baseFound(run) < need) { explore(run, ['stables']); setTime(run, 'day'); explore(run, ['forest']); setTime(run, 'night'); }
      }
      return run;
    },
    // Marauder: buys or steals a cloak, sneaks into the hut, pays or threatens for answers, gambles on accusations.
    marauder(run) {
      for (let step = 0; step < 40 && !run.verdict; step++) {
        explore(run, ['tavern', 'village_square', 'stables']);
        if (run.verdict) break;
        if (!run.gatesOpen.castle_in) openCastle(run, ['disguise', 'summons', 'report', 'service', 'lady_invite']);
        if (run.verdict) break;
        explore(run, ['lord_castle']);
        if (!run.gatesOpen.hut_in) openHut(run, ['night', 'stealth', 'token', 'offering', 'invite']);
        if (run.verdict) break;
        explore(run, ['herbalist_shack']);
        if (run.verdict) break;
        pressWitnesses(run, 'marauder');
        if (run.verdict) break;
        if (baseFound(run) < 4) { setTime(run, 'day'); explore(run, ['forest']); setTime(run, 'night'); }
        if (baseFound(run) < 4) { socialize(run, run.case.witness.who, 2); pressWitnesses(run, 'marauder'); }
        interrogateSuspect(run);
        const s = suspect(run) || run.case.truth.killer;
        const need = run.truthTold ? run.rules.confessionThreshold : run.rules.accuseThreshold;
        if (baseFound(run) >= need) { accuse(run, s); break; }
      }
      return run;
    }
  };

  function playRun(seed, strategy, opts) {
    const run = createRun(seed, opts);
    if (!STRATEGIES[strategy]) throw new Error('unknown strategy ' + strategy);
    STRATEGIES[strategy](run);
    if (!run.verdict) finish(run, 'unsolved', 'time');
    return run;
  }
  function runSummary(run) {
    return {
      seed: run.seed, strategy: run.strategy || null, turn: run.turn, verdict: run.verdict, reason: run.reason,
      killer: run.case.truth.killer, frame: run.case.truth.frame,
      clues: run.cluesFound.slice(), omen: run.omenFound, confession: run.confession, truthTold: run.truthTold,
      gates: Object.assign({}, run.gatesOpen), witnesses: Object.keys(run.witnessBroken), heat: run.heat, falseAccusations: run.falseAccusations
    };
  }
  function playMatrix(seeds, strategies) {
    const strats = strategies || Object.keys(STRATEGIES);
    const runs = [];
    for (const seed of seeds) for (const st of strats) { const r = playRun(seed, st); r.strategy = st; runs.push(r); }
    return runs;
  }
  function playtestReport(runs) {
    const by = {}; const paths = {}, verdicts = {}, endings = {}, gates = {}, methods = {};
    for (const r of runs) {
      const s = runSummary(r);
      verdicts[s.verdict] = (verdicts[s.verdict] || 0) + 1;
      endings[s.verdict + (s.reason ? ':' + s.reason : '')] = (endings[s.verdict + (s.reason ? ':' + s.reason : '')] || 0) + 1;
      const path = [s.strategy, s.verdict, (s.clues.slice().sort().join('')), Object.keys(s.gates).sort().map(k => k + ':' + s.gates[k]).join('|'), s.confession ? 'conf' : 'ev'].join(' / ');
      paths[path] = (paths[path] || 0) + 1;
      for (const k of Object.keys(s.gates)) { gates[k] = (gates[k] || 0) + 1; methods[k + ':' + s.gates[k]] = (methods[k + ':' + s.gates[k]] || 0) + 1; }
      (by[s.seed] = by[s.seed] || []).push(s);
    }
    const seedIds = Object.keys(by);
    const solvedSeeds = seedIds.filter(id => by[id].some(s => s.verdict === 'solved'));
    const allStratSolved = seedIds.filter(id => by[id].every(s => s.verdict === 'solved'));
    const variedEndings = seedIds.filter(id => new Set(by[id].map(s => s.verdict + ':' + s.reason + ':' + (s.confession ? 'c' : 'e'))).size > 1);
    const variedGates = seedIds.filter(id => new Set(by[id].map(s => Object.keys(s.gates).sort().map(k => k + ':' + s.gates[k]).join('|'))).size > 1);
    const variedCluePaths = seedIds.filter(id => new Set(by[id].map(s => s.clues.slice().sort().join(','))).size > 1);
    return {
      runs: runs.length, seeds: seedIds.length, verdicts, endings, gates, methods,
      distinctPaths: Object.keys(paths).length, solved: (verdicts.solved || 0),
      seedsSolvedAtLeastOnce: solvedSeeds.length, seedsSolvedByAllStrategies: allStratSolved.length,
      seedsWithVariedEndings: variedEndings.length, seedsWithVariedGateRoutes: variedGates.length, seedsWithVariedClueSets: variedCluePaths.length
    };
  }

  const api = { changeSite, createRun, playRun, playMatrix, playtestReport, runSummary, STRATEGIES, DIFF, diffOf, isAccessible, gateMethodAvailable, tryGate, searchLocation, readOmen, ask, askTopic, ASK_TOPICS, present, accuse, socialize, doFavor, pay, threaten, acquire, reportToCaptain, setTime, suspect, checkBreaking, finish, baseFound, BASE_CLUES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EGStoryRuntime = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
