// M1/Mock Mind fixtures (V2 §18.2): deterministic scenario brains that consume a LiveObservationPacket and return a
// LiveTurn-shaped object { thought, speech, program } — same contract as the LLM minds, no utility decisions in the body.
// Browser: window.EGMockMind; Node: module.exports. Used by tests/tools/fixtures/mind/*.json and the Lab mock mode.
(function (root) {
  'use strict';
  function pickLine(lines, n) { return lines[Math.abs(n | 0) % lines.length]; }
  const SCENARIOS = {
    greeting_bram: {
      title: 'Bram greets a newcomer and returns to the bar',
      when: { actor: 'bram' },
      respond(obs) {
        const vis = (obs.scene && obs.scene.visible) || [];
        const player = vis.find(v => v.id === 'player');
        const free = (obs.scene && obs.scene.anchors) || [];
        const anchor = free.includes('bar_front_2') ? 'bar_front_2' : (free[0] || null);
        const steps = [];
        if (anchor) steps.push({ op: 'go_to', anchor });
        const n = (obs.lastSeq || 0);
        const line = pickLine(['Evening. Ale is a copper, trouble is free.', 'Mind the threshold — the Ram has seen enough strangers tonight.', 'Welcome to the Gilded Ram. Keep your blade sheathed.'], n);
        steps.push({ op: 'say', text: line, target: player ? 'player' : undefined, volume: 'public' });
        if ((obs.availableActions || []).includes('work')) steps.push({ op: 'act', action: 'work', dur: 1.6 });
        steps.push({ op: 'wait', dur: 2.4 });
        return { thought: 'A stranger at the door. Greet them, then back to the bar.', speech: line, program: { intent: 'greet newcomer and tend the bar', priority: 3, ttl: 10, steps } };
      }
    },
    order_mira: {
      title: 'Mira takes an order, carries a tray and returns to the bar',
      when: { actor: 'mira' },
      respond(obs) {
        const free = (obs.scene && obs.scene.anchors) || [];
        const table = free.includes('tableA_side') ? 'tableA_side' : (free[0] || null);
        const bar = free.includes('bar_front_1') ? 'bar_front_1' : null;
        const avail = obs.availableActions || [];
        const steps = [];
        if (table) steps.push({ op: 'go_to', anchor: table });
        const line = pickLine(['Comin\' right up — mind the ale.', 'One stew, one cup, and no questions.', 'Order\'s up!'], obs.lastSeq || 0);
        steps.push({ op: 'say', text: line, volume: 'public' });
        if (avail.includes('serve')) steps.push({ op: 'act', action: 'serve', dur: 1.4 });
        else if (avail.includes('talk')) steps.push({ op: 'act', action: 'talk', dur: 1.4 });
        if (bar) steps.push({ op: 'go_to', anchor: bar });
        steps.push({ op: 'wait', dur: 2.0 });
        return { thought: 'Tables need serving. Take the order out and come back to the bar.', speech: line, program: { intent: 'serve table and return to the bar', priority: 3, ttl: 12, steps } };
      }
    },
    fire_escape: {
      title: 'Fire! Run for the door',
      when: { fire: true },
      respond(obs) {
        const steps = [{ op: 'say', text: 'Fire! Get out — the rafters are catching!', volume: 'shout' }, { op: 'flee' }];
        return { thought: 'Fire! Forget the tray, get out before the smoke closes the door.', speech: 'Fire! The rafters are catching!', program: { intent: 'escape the fire', priority: 12, ttl: 8, steps } };
      }
    },
    question_igan: {
      title: 'Igan answers a question about the stables, then takes a drink',
      when: { actor: 'igan' },
      respond(obs) {
        const vis = (obs.scene && obs.scene.visible) || [];
        const player = vis.find(v => v.id === 'player');
        const avail = obs.availableActions || [];
        const steps = [];
        if (player) steps.push({ op: 'face', actor: 'player' });
        const line = pickLine(['The stables? Quiet as a tomb until somebody screams.', 'I was counting keys and drinking alone. That is all I know.', 'Ask me again after another cup.'], obs.lastSeq || 0);
        steps.push({ op: 'say', text: line, target: player ? 'player' : undefined, volume: 'public' });
        if (avail.includes('sit_drink')) steps.push({ op: 'act', action: 'sit_drink', dur: 2.0 });
        else if (avail.includes('talk')) steps.push({ op: 'act', action: 'talk', dur: 1.6 });
        steps.push({ op: 'wait', dur: 2.2 });
        return { thought: 'The stranger is asking about the night. Answer carefully, show nothing, drink.', speech: line, program: { intent: 'answer the stranger and drink', priority: 3, ttl: 10, steps } };
      }
    },
    default: {
      title: 'Default fixture: steady work loop',
      when: {},
      respond(obs) {
        const free = (obs.scene && obs.scene.anchors) || [];
        const anchor = free[0] || null;
        const avail = obs.availableActions || [];
        const steps = [];
        if (anchor) steps.push({ op: 'go_to', anchor });
        const act = ['work', 'talk', 'serve', 'sit_talk', 'idle'].find(a => avail.includes(a)) || null;
        if (act) steps.push({ op: 'act', action: act, dur: 1.8 });
        steps.push({ op: 'wait', dur: 2.4 });
        return { thought: 'Nothing new. Go about the evening\'s business.', speech: null, program: { intent: 'go about the evening', priority: 3, ttl: 10, steps } };
      }
    }
  };
  function selectScenario(name, obs) {
    const s = SCENARIOS[name];
    if (s) return { name, def: s };
    const fire = obs && obs.scene && obs.scene.fire && obs.scene.fire.active;
    if (fire) return { name: 'fire_escape', def: SCENARIOS.fire_escape };
    const id = obs && obs.self && obs.self.id;
    if (id === 'mira') return { name: 'order_mira', def: SCENARIOS.order_mira };
    if (id === 'bram') return { name: 'greeting_bram', def: SCENARIOS.greeting_bram };
    if (id === 'igan') return { name: 'question_igan', def: SCENARIOS.question_igan };
    return { name: 'default', def: SCENARIOS.default };
  }
  function createMockMind({ scenario = null, fixtures = null } = {}) {
    const table = Object.assign({}, SCENARIOS, fixtures || {});
    const fn = async (observation) => {
      let name = scenario;
      if (!name) {
        const fire = observation && observation.scene && observation.scene.fire && observation.scene.fire.active;
        const id = observation && observation.self && observation.self.id;
        name = fire ? 'fire_escape' : id === 'mira' ? 'order_mira' : id === 'bram' ? 'greeting_bram' : id === 'igan' ? 'question_igan' : 'default';
      }
      const def = table[name] || SCENARIOS.default;
      const out = def.respond(observation, { scenario: name });
      // deterministic deep copy (fresh objects each call; deep-equal for same observation)
      return JSON.parse(JSON.stringify(out));
    };
    fn.scenario = scenario || 'auto'; fn.scenarios = Object.keys(table);
    return fn;
  }
  const api = { createMockMind, SCENARIOS, selectScenario };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EGMockMind = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
