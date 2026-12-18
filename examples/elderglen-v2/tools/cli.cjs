#!/usr/bin/env node
// Elderglen v2 — text command interface (the real playtest workbench).
// Reads the WHOLE game state as text after each turn and sends your message exactly like the input field
// (freeform action -> POST /api/turn), so a player/agent can play by reading the story instead of scanning pixels.
//
// Usage:
//   node tools/cli.cjs                          interactive REPL (type /help)
//   node tools/cli.cjs /new 55123 6 standard    new game (seed, maxChars, difficulty, optional persona...)
//   node tools/cli.cjs /state                   full text state of the current case
//   node tools/cli.cjs "I search the tavern"    send one action (same as typing in the game input)
//   node tools/cli.cjs /retry                   retry the pending turn
//   node tools/cli.cjs /clues | /people | /gates | /events | /scene | /ending | /brief
// Options: --base=http://127.0.0.1:8790  --state=<path to session memory file>  --seed=... (with /new)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const readline = require('node:readline');
const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
let BASE = process.env.EG_CLI_BASE || 'http://127.0.0.1:8790';
const opt = { statePath: process.env.EG_CLI_STATE || path.join(os.tmpdir(), 'opencode', 'eg-cli-state.json'), seed: null, maxChars: 6, difficulty: 'standard', persona: null, god: process.env.EG_GOD || 'Hermes' };
const words = [];
for (const a of args) {
  if (a.startsWith('--base=')) BASE = a.slice(7);
  else if (a.startsWith('--state=')) opt.statePath = a.slice(8);
  else if (a.startsWith('--seed=')) opt.seed = Number(a.slice(7));
  else if (a.startsWith('--chars=')) opt.maxChars = Number(a.slice(8));
  else if (a.startsWith('--diff=')) opt.difficulty = a.slice(7);
  else if (a.startsWith('--persona=')) opt.persona = a.slice(10);
  else if (a.startsWith('--god=')) opt.god = a.slice(6);
  else words.push(a);
}
const LOC_NAME = { tavern: 'The Gilded Ram (tavern)', village_square: 'The Village Square', stables: 'The Stables', forest: 'The Black Forest', herbalist_shack: "Elyra's Shack (herbalist)", lord_castle: 'The Black Keep (castle)' };
const GATE_NAME = { tavern_in: 'tavern', square: 'village square', stables_in: 'stables', hut_ext: 'hut garden/door', hut_in: "Elyra's ward (hut interior)", castle_ext: 'keep gate/yard', castle_in: 'keep great hall', forest: 'forest road' };
const LOC_CLUE = { tavern: 'The Gilded Ram', village_square: 'Village Square', stables: 'Stables', forest: 'Black Forest', herbalist_shack: "Elyra's Shack", lord_castle: 'Black Keep' };
function loadCliState() { try { return JSON.parse(fs.readFileSync(opt.statePath, 'utf8')); } catch { return null; } }
function saveCliState(s) { try { fs.mkdirSync(path.dirname(opt.statePath), { recursive: true }); fs.writeFileSync(opt.statePath, JSON.stringify(s, null, 2)); } catch { /* ignore */ } }
async function http(method, p, body, timeoutMs = 180000) {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + p, { method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal });
    const data = await res.json().catch(() => ({ error: 'bad JSON response' }));
    return { status: res.status, data };
  } catch (e) { return { status: 0, data: { error: 'network error: ' + String(e && e.message || e) } }; }
  finally { clearTimeout(timer); }
}
const safe = (v, n = 500) => String(v == null ? '' : v).replace(/[\u2014\u2013]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[^\x09\x0a\x0d\x20-\x7e]/g, '?').slice(0, n);

function needSession() {
  const st = loadCliState();
  if (!st || !st.sessionId) return { error: 'No active case. Start one with: /new [seed] [maxChars] [difficulty] [persona...]' };
  return st;
}
async function currentView() {
  const st = needSession(); if (st.error) return { error: st.error };
  const r = await http('POST', '/api/resume', { sessionId: st.sessionId });
  if (r.status !== 200 || !r.data || !r.data.ok) return { error: `Could not resume session ${st.sessionId}: ${r.status} ${safe(r.data && r.data.error, 120)} (server on ${BASE}? start with: node server.js)` };
  return { st, res: r.data, view: r.data.view };
}

function snapStory(view) {
  const s = (view && view.story) || {};
  const bl = (view && view.blast) || {}; const sr = (view && view.showrunner) || {}; const arb = (sr.arbitration && sr.arbitration.counts) || {};
  return { act: sr.act || 'fuse', blast: bl.outcome ? 'outcome:' + bl.outcome : (bl.active ? 'active:' + (bl.step || 0) : ''), arb: { story: arb.story || 0, mechanics: arb.mechanics || 0, compromise: arb.compromise || 0 }, clues: (view && view.cluesFound || []).map(c => c.id).sort(), gates: Object.fromEntries(Object.entries(s.gates || {}).map(([k, g]) => [k, !!(g && g.open)])), witnesses: (s.witnessesBroken || []).slice().sort(), cleared: (s.cleared || []).slice().sort(), omen: !!(s.omen && s.omen.found), heat: s.heat || 0, coins: s.coins == null ? 0 : s.coins, standing: s.standing == null ? 0 : s.standing, truthTold: !!s.truthTold, confession: !!s.confession, verdict: s.verdict || null, reason: s.reason || null, time: s.time || '', turn: view && view.turn || 0, loc: view && view.player && view.player.location || '', phase: view && view.phase || '', chars: Object.fromEntries(((view && view.characters) || []).map(c => [c.id, c.status + '@' + c.location + (c.hidden ? '(hidden)' : '')])) };
}
function diffStory(prev, next) {
  const out = [];
  if (!prev) return out;
  const add = (arr, before, label) => { for (const x of arr) if (!before.includes(x)) out.push('+' + label + ' ' + x); for (const x of before) if (!arr.includes(x)) out.push('-' + label + ' ' + x); };
  add(next.clues, prev.clues, 'clue');
  add(next.witnesses, prev.witnesses, 'witness spoke');
  add(next.cleared, prev.cleared, 'cleared');
  for (const g of Object.keys({ ...prev.gates, ...next.gates })) if (!!prev.gates[g] !== !!next.gates[g]) out.push((next.gates[g] ? 'OPENED gate ' : 'CLOSED gate ') + g);
  if (prev.omen !== next.omen) out.push(next.omen ? 'OMEN READ' : 'omen unread');
  if (prev.confession !== next.confession) out.push(next.confession ? 'CONFESSION' : 'confession changed');
  if (prev.truthTold !== next.truthTold) out.push('truthTold=' + next.truthTold);
  if (prev.heat !== next.heat) out.push(`heat ${prev.heat} -> ${next.heat}`);
  if (prev.coins !== next.coins) out.push(`coins ${prev.coins} -> ${next.coins}`);
  if (prev.standing !== next.standing) out.push(`standing ${prev.standing} -> ${next.standing}`);
  if (prev.turn !== next.turn) out.push(`turn ${prev.turn} -> ${next.turn}`);
  if (prev.time !== next.time) out.push(`time ${prev.time || '?'} -> ${next.time}`);
  if (prev.loc !== next.loc) out.push(`moved ${prev.loc} -> ${next.loc}`);
  if (prev.phase !== next.phase) out.push(`phase ${prev.phase} -> ${next.phase}`);
  for (const id of Object.keys(next.chars)) if (prev.chars[id] !== next.chars[id]) out.push(`${id}: ${prev.chars[id] || '?'} -> ${next.chars[id]}`);
  if (prev.verdict !== next.verdict) out.push(`VERDICT ${next.verdict} (${next.reason || ''})`);
  if (prev.act !== next.act) out.push(`ACT ${prev.act} -> ${next.act}`);
  if (prev.blast !== next.blast) out.push(`BLAST ${next.blast || 'off'}`);
  if (prev.arb && next.arb) { for (const k of ['story', 'mechanics', 'compromise']) { const d = (next.arb[k] || 0) - (prev.arb[k] || 0); if (d) out.push(`+${k.toUpperCase()} ${d}`); } }
  return out;
}

function formatStory(view) {
  const st = view.story || {}; const found = view.cluesFound || [];
  const L = [];
  const sr = view.showrunner || {}; const bl = view.blast || {};
  if (sr.act || bl.active || bl.outcome) L.push(`Act: ${sr.act === 'blast' ? 'II — THE BLAST' : 'I — THE FUSE'}${bl.active ? ' | blast step ' + bl.step + ' — ' + (bl.title || '') + (bl.boss ? ' | boss: ' + bl.boss.name + ' @ ' + bl.boss.location + ' (resolve ' + bl.boss.resolve + ')' : '') : ''}${bl.outcome ? ' | blast outcome: ' + bl.outcome : ''}`);
  if (sr.director) L.push(`Director persona: ${safe(sr.director.name, 40)} — ${safe(sr.director.style, 160)}`);
  L.push('--- THE INVESTIGATION ---');
  if (st.case) L.push(`Victim: ${safe(st.case.victim)} (${safe(st.case.occupation)}) found at ${safe(st.case.site)} | Magic: ${st.case.magic ? 'yes' : 'no'} | ${safe(st.case.witnessHint)}`);
  L.push(`Time: ${st.time || '?'} | Coins: ${st.coins == null ? 0 : st.coins} | Standing: ${st.standing == null ? 0 : st.standing} | Heat: ${st.heat == null ? 0 : st.heat} | Difficulty: ${st.difficulty || 'standard'} | Confession: ${st.confession ? 'yes' : 'no'}`);
  const cw = view.casework || {};
  const rawN = (cw.raw || []).length, verN = (cw.verified || []).length, lostN = (cw.lost || []).length;
  L.push(`Evidence in hand: ${found.length}${verN ? ' | verified ' + verN : ''}${rawN ? ' | raw ' + rawN : ''}${lostN ? ' | lost ' + lostN : ''}`);
  for (const c of found) {
    const tags = [c.raw && !c.verified ? 'RAW' : null, c.verified ? (c.falseLead ? 'FALSE LEAD' : 'VERIFIED') : null, c.lost ? 'LOST' : null, c.plantedExposed ? 'PLANTED-EXPOSED' : null].filter(Boolean).join(',');
    L.push(`  [${c.id}]${tags ? ' [' + tags + ']' : ''} - "${safe(c.fragment, 150)}"`);
    if (c.detail) L.push(`       ${safe(c.detail, 200)}`);
  }
  if (!found.length) L.push('  (nothing recorded yet — talk to people and act; evidence comes from what they let slip)');
  const gates = Object.entries(st.gates || {}).map(([id, g]) => `${GATE_NAME[id] || id}: ${g.open ? 'OPEN' : 'SEALED'}`).join(' | ');
  if (gates) L.push('Gates: ' + gates);
  if (st.omen && st.omen.active) L.push('Omen: ' + (st.omen.found ? 'read.' : 'something old lingers, unread.'));
  L.push('Witnesses who spoke: ' + ((st.witnessSaid || []).length ? st.witnessSaid.map(w => `${safe(w.name || w.id)}: "${safe(w.text, 130)}"`).join(' || ') : 'none yet'));
  if (cw.witnesses && cw.witnesses.length) L.push('Witness protection: ' + cw.witnesses.map(w => `${safe(w.name)} [${w.retracted ? 'FRIGHTENED OFF' : w.secured ? 'SECURED' : 'unprotected'}]`).join(' | '));
  if (cw.notebook && cw.notebook.length) {
    L.push('--- NOTEBOOK (what you have heard and seen) ---');
    for (const n of cw.notebook.slice(-8)) L.push('  - ' + safe(n.text, 200));
  }
  if (cw.insights && cw.insights.length) {
    L.push('--- THEORY (your deductions) ---');
    for (const i of cw.insights) L.push(`  [${safe(i.label)} -> ${safe(i.suspectName)}] ${safe(i.text, 260)}`);
    if (cw.completeFor && cw.completeFor.length) L.push('  Theory complete for: ' + cw.completeFor.map(id => (view.characters || []).find(c => c.id === id)?.name || id).join(', '));
  }
  if (cw.credibility != null && cw.wrong) L.push(`Credibility: ${cw.credibility} (wrong leaps: ${cw.wrong})`);
  const wl = cw.world || {};
  if (wl.news && wl.news.length) { L.push('--- THE VILLAGE (it moves without you) ---'); for (const n of wl.news.slice(-3)) L.push('  * ' + safe(n.text, 200)); }
  if (cw.watch) L.push(`Watch: ${LOC_NAME[cw.watch.location] || cw.watch.label || cw.watch.location} (until turn ${cw.watch.untilTurn})`);
  if (cw.exposure) L.push(`Exposure: ${cw.exposure}`);
  if (cw.powerUsed && cw.powerTell) L.push('Village tell: ' + safe(cw.powerTell, 170));
  if (cw.flightWarned) L.push('WARNING: ' + (cw.fled ? 'the culprit has fled the village.' : 'someone is preparing to bolt — close the case now!'));
  return L;
}
function formatPeople(view, presentOnly = false) {
  const st = view.story || {}; const playerLoc = view.player && view.player.location;
  const L = ['--- PEOPLE ---'];
  for (const c of (view.characters || [])) {
    const present = c.status === 'alive' && c.location === playerLoc && !c.hidden;
    if (presentOnly && !present) continue;
    const a = c.affect || {};
    const goal = c.personalGoal ? `${c.personalGoal.text} (${c.personalGoal.progress || 0}%${c.personalGoal.achieved ? ', ACHIEVED' : ''})` : '';
    const plan = c.plan && (c.plan.title || c.plan.current || c.plan.active) ? safe(typeof c.plan === 'string' ? c.plan : JSON.stringify(c.plan), 140) : '';
    L.push(`${present ? '*' : ' '} ${safe(c.name)} [${c.id}] ${c.role || ''} ${safe(c.station || c.archetype || '')} - ${present ? 'HERE' : (c.status === 'alive' ? 'at ' + (LOC_NAME[c.location] || c.location) : c.status.toUpperCase() + ' @ ' + (LOC_NAME[c.location] || c.location))}${c.hidden ? ' (hidden)' : ''} | status ${c.status} mode ${c.mode} strikes ${c.strikes || 0}`);
    L.push(`    affect: trust ${(+a.trust || 0).toFixed(2)} fear ${(+a.fear || 0).toFixed(2)} anger ${(+a.anger || 0).toFixed(2)} suspicion ${(+a.suspicion || 0).toFixed(2)}` + (c.orders ? ` | orders: ${c.orders.duty}${c.orders.target ? ' -> ' + c.orders.target : ''}` : '') + (c.currentActivity ? ` | doing: ${safe(c.currentActivity, 90)}` : ''));
    if (goal) L.push(`    goal: ${safe(goal, 160)}`);
    if (c.beliefs && c.beliefs.rumorsHeardCount) L.push(`    rumours heard: ${c.beliefs.rumorsHeardCount}`);
    if (c.inventory && c.inventory.length) L.push(`    carries: ${c.inventory.join(', ')}`);
  }
  return L;
}
function formatView(view, opts = {}) {
  const p = view.player || {}; const st = view.story || {}; const v = view.visual || {};
  const L = [];
  L.push(`=== ELDERGLEN - CASE ${safe(view.sessionId || '?')} | seed ${view.config && view.config.seed} | turn ${view.turn}/${view.maxTurns} | phase ${view.phase}${view.pending ? ' | PENDING: ' + view.pending.stage : ''} ===`);
  L.push(`Location: ${LOC_NAME[p.location] || p.location}${view.scene && view.scene.activeScene ? ' | ACTIVE SCENE: ' + view.scene.activeScene.sceneId + ' (' + (view.scene.activeScene.participants || []).join(',') + ')' : ''} | venue: ${(view.scene && view.scene.venue) || 'tavern'}${view.scene && view.scene.fire && view.scene.fire.active ? ' | FIRE in ' + view.scene.fire.location : ''}`);
  L.push(`Time: ${v.timeOfDay || '?'} | weather: ${(v.weather && v.weather.type) || 'clear'} ${Math.round(((v.weather && v.weather.intensity) || 0) * 100)}% | light: ${v.lighting ? v.lighting.ambient : '?'} | smoke: ${v.atmosphere ? v.atmosphere.smoke : 0} | fog: ${v.atmosphere ? v.atmosphere.fog : 0}`);
  L.push(`--- PLAYER ---`);
  L.push(`${safe(p.identity || 'A stranger')} | HP ${p.hp}/${p.maxHp} | suspicion ${(+p.suspicion || 0).toFixed(2)} | heat ${p.heat || 0} | renown ${p.publicity || 0} | wanted ${p.wantedLevel || 0}${p.hidden ? ' | HIDDEN' : ''}`);
  L.push('Skills: ' + Object.entries(p.skills || {}).map(([k, x]) => `${k} ${x}`).join(', '));
  L.push('Inventory: ' + ((view.items || []).map(i => `${i.name} [${i.id}]`).join(', ') || (p.inventory || []).join(', ') || 'empty'));
  if (view.playerGoals && view.playerGoals.length) L.push('Goals: ' + view.playerGoals.map(g => `[${g.done ? 'X' : ' '}] ${safe(g.text)}`).join(' | '));
  if (view.atmosphereText) L.push('Atmosphere: ' + safe(view.atmosphereText));
  for (const line of formatStory(view)) L.push(line);
  const ep = view.epics || {};
  if ((ep.active && ep.active.length) || (ep.completed && ep.completed.length)) {
    L.push('--- EPICS ---');
    for (const a of (ep.active || [])) L.push(`ACTIVE [${a.id}] ${safe(a.title)} - stage ${Number(a.stage) + 1}: ${safe(a.stageTitle || '')}${a.stageText ? ' :: ' + safe(a.stageText, 220) : ''}${a.boss ? ` | BOSS ${safe(a.boss.name)} resolve ${a.boss.resolve}/${a.boss.maxResolve}` : ''}`);
    for (const c of (ep.completed || [])) L.push(`DONE [${c.id}] ${safe(c.title)} (turn ${c.completedTurn})${c.outcome ? ' via ' + safe(c.outcome) : ''}${c.outcomeText ? ' :: ' + safe(c.outcomeText, 200) : ''}`);
  }
  for (const line of formatPeople(view, !!opts.presentOnly)) L.push(line);
  if (view.opening) { L.push('--- OPENING ---'); L.push(safe(view.opening, 700)); }
  if (view.ending) {
    L.push('--- ENDING ---');
    L.push(`${safe(view.ending.title, 100)} [${view.ending.verdict}]`);
    L.push(safe(view.ending.epilogue, 1500));
    for (const f of (view.ending.fates || [])) L.push(`  ${f.id}: ${safe(f.fate, 140)}`);
  }
  if (view.warnings && view.warnings.length) L.push('Engine notes: ' + view.warnings.map(w => safe(w, 100)).join(' | '));
  return L.join('\n');
}
function formatBrief(view) {
  const st = view.story || {}; const p = view.player || {}; const cw = view.casework || {};
  const ev = (view.cluesFound || []).map(c => c.id + (c.lost ? '(lost)' : c.verified ? '(ver)' : c.raw ? '(raw)' : '')).join(',') || 'none';
  const theory = (cw.insights || []).map(i => i.slot + ':' + i.suspectName).join(',') || 'none';
  const bl = view.blast || {}; const sr = view.showrunner || {};
  return `[turn ${view.turn}/${view.maxTurns} | ${view.phase}${view.pending ? ' PENDING:' + view.pending.stage : ''} | ${sr.act === 'blast' || bl.active || bl.outcome ? 'ACT II' + (bl.outcome ? ' ' + bl.outcome : ' step ' + (bl.step || 0)) : 'ACT I'}${sr.director ? ' via ' + sr.director.name : ''} | ${LOC_NAME[p.location] || p.location} | ${st.time || '?'} | HP ${p.hp}/${p.maxHp} | coins ${st.coins == null ? 0 : st.coins} | heat ${st.heat == null ? 0 : st.heat} | standing ${st.standing == null ? 0 : st.standing}] evidence: ${ev} | theory: ${theory} | witnesses: ${(st.witnessesBroken || []).join(',') || 'none'}${cw.witnesses && cw.witnesses.some(w => w.retracted) ? ' | WITNESS SILENCED' : ''}${cw.flightWarned ? ' | FLIGHT WARNING' : ''}${cw.credibility != null ? ' | credibility ' + cw.credibility : ''}`;
}
function formatTurn(res, prevView, nextView) {
  const L = [];
  const prev = prevView ? snapStory(prevView) : null; const next = nextView ? snapStory(nextView) : null;
  L.push('');
  L.push(`--- TURN ${res.turn != null ? res.turn : (nextView && nextView.turn)} ---`);
  const intent = res.intent && res.intent.intents ? res.intent.intents.map(i => i.tool + (i.args && Object.keys(i.args).length ? '(' + Object.keys(i.args).map(k => safe(i.args[k], 40)).join(',') + ')' : '')).join(' + ') : '';
  if (res.playerResults && res.playerResults.length) L.push('Player actions: ' + res.playerResults.map(r => `${r.tool}${r.ok ? '' : ' REJECTED'}${r.rejected ? ' (' + safe(r.rejected, 120) + ')' : ''}${r.result && r.result.found && r.result.found.length ? ' found=' + r.result.found.join(',') : ''}${r.result && r.result.success === false ? ' (check failed)' : ''}${r.result && r.result.roll ? ' roll=' + r.result.roll : ''}`).join(' ; '));
  else if (intent) L.push('Intents: ' + intent);
  if (res.narration) { L.push('Narration: ' + safe(res.narration, 900)); }
  const dlg = res.dialogue || [];
  if (dlg.length) { L.push('Dialogue:'); for (const d of dlg) L.push(`  ${safe(d.name || d.id)}${d.target ? ' -> ' + d.target : ''}: "${safe(d.text, 260)}"`); }
  const evs = (res.events || []).filter(e => e && e.type !== 'SAY' && e.type !== 'WAIT');
  if (evs.length) { L.push('Events:'); for (const e of evs.slice(0, 24)) L.push(`  [${e.type}]${e.actor ? ' ' + e.actor : ''}${e.targets && e.targets.length ? ' -> ' + e.targets.join(',') : ''}: ${safe(e.text || '', 200)}`); }
  if (res.director && (res.director.applied || res.director.rejected)) {
    if (res.director.applied && res.director.applied.length) L.push('Director: ' + res.director.applied.map(a => a.tool + (a.result && a.result.eventId ? '(' + a.result.eventId + ')' : '')).join(', '));
    if (res.director.rejected && res.director.rejected.length) L.push('Director rejected: ' + res.director.rejected.map(r => r.tool + ': ' + safe(r.reason, 80)).join('; '));
  }
  if (next && prev) { const d = diffStory(prev, next); if (d.length) L.push('Changes: ' + d.join(' ; ')); }
  if (res.timing) { const t = res.timing; const u = res.usage; L.push(`Timing: total ${(t.totalMs || res.durationMs || 0)} ms (characters ${t.charsMs || 0}, director ${t.directorMs || 0}, chapter ${t.chapterMs || 0}, ending ${t.endingMs || 0})${u ? ` | tokens: ${u.promptTokens} prompt + ${u.completionTokens} completion, calls ${u.calls}, est $${u.estimateUSD}, cached ${u.cachedTokens || 0}` : ''}`); }
  if (res.partial) L.push(`!! PARTIAL turn: stage=${res.stage} failed=${(res.failedCharacters || []).join(',') || '?'} error=${safe(res.error, 200)} -> type /retry to finish missing agents (nothing is lost)`);
  if (res.ending) { L.push(''); L.push('=== ENDING ==='); L.push(`${safe(res.ending.title, 100)} [${res.ending.verdict}]`); L.push(safe(res.ending.epilogue, 1400)); for (const f of (res.ending.fates || [])) L.push(`  ${f.id}: ${safe(f.fate, 140)}`); }
  if (nextView) { L.push(''); L.push(formatBrief(nextView)); }
  return L.join('\n');
}

async function cmdNew(argv, st0) {
  const seed = opt.seed != null ? opt.seed : (Number(argv[0]) || Math.floor(Math.random() * 2147483000));
  const maxChars = Number(argv[1]) || opt.maxChars || 6;
  const difficulty = ['forgiving', 'standard', 'hardboiled'].includes(argv[2]) ? argv[2] : (opt.difficulty || 'standard');
  const persona = argv.slice(3).join(' ') || opt.persona || 'a disgraced city detective with a sharp eye and a soft spot for lost causes';
  console.log(`Starting a new case: seed ${seed}, cast ${maxChars}, difficulty ${difficulty} ... (real Start Agent may take ~10s)`);
  const r = await http('POST', '/api/start', { config: { seed, maxChars, difficulty, godEntity: opt.god || 'Hermes', persona, language: 'English' } });
  if (r.status !== 200 || !r.data.ok) { console.log('START FAILED:', r.status, safe(r.data && r.data.error, 300)); return null; }
  const st = { sessionId: r.data.sessionId, base: BASE, lastSnapshot: null };
  saveCliState(st);
  const view = r.data.view;
  console.log(`Session ${st.sessionId} created in ${r.data.bootMs} ms. Start Agent applied: ${(r.data.start && r.data.start.applied || []).join(', ')}${r.data.start && r.data.start.rejected && r.data.start.rejected.length ? ' | rejected: ' + r.data.start.rejected.map(x => x.tool + ':' + safe(x.reason, 60)).join('; ') : ''}`);
  console.log(formatView(view));
  st.lastSnapshot = snapStory(view); saveCliState(st);
  return view;
}
async function cmdAction(action) {
  const cur = await currentView(); if (cur.error) { console.log(cur.error); return; }
  const st = cur.st; const prevView = cur.view;
  if (prevView.pending) { console.log(`A pending turn (stage ${prevView.pending.stage}) awaits retry. Run: /retry`); return; }
  if (prevView.phase !== 'playing') { console.log('The story is over. Run /ending or /new [seed].'); return; }
  console.log(`> ${safe(action, 400)}`);
  let r = await http('POST', '/api/turn', { sessionId: st.sessionId, action, turnId: 'cli-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) });
  if (r.status === 409 && r.data && r.data.pending) { console.log('Server reports a pending turn. Run: /retry'); return; }
  let data = r.data || {};
  if (r.status !== 200) { console.log('TURN FAILED:', r.status, safe(data.error, 400)); if (data.view) console.log(formatBrief(data.view)); return; }
  // refresh full view for deltas / brief
  const cur2 = await currentView(); const nextView = cur2.view || data.view || prevView;
  console.log(formatTurn(data, prevView, nextView));
  st.lastSnapshot = snapStory(nextView); saveCliState(st);
}
async function cmdRetry() {
  const cur = await currentView(); if (cur.error) { console.log(cur.error); return; }
  const st = cur.st; const prevView = cur.view;
  if (!prevView.pending) { console.log('No pending turn to retry.'); return; }
  const r = await http('POST', '/api/turn/retry', { sessionId: st.sessionId });
  if (r.status !== 200) { console.log('RETRY FAILED:', r.status, safe(r.data && r.data.error, 400)); return; }
  const cur2 = await currentView(); const nextView = cur2.view || r.data.view || prevView;
  console.log(formatTurn(r.data, prevView, nextView));
  st.lastSnapshot = snapStory(nextView); saveCliState(st);
}
async function repl() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  const st = loadCliState();
  console.log(`Elderglen text CLI | server ${BASE} | ${st && st.sessionId ? 'case ' + st.sessionId + ' (resume with /state)' : 'no active case - /new [seed] [maxChars]'}`);
  console.log('Type /help for commands. Plain text is sent as your action, exactly like the game input field.');
  const ask = () => new Promise(res => rl.question('\n> ', line => res(line)));
  while (true) {
    const line = (await ask()); if (line == null) break;
    const text = String(line).trim(); if (!text) continue;
    if (!text.startsWith('/')) { await cmdAction(text); continue; }
    const [cmd, ...rest] = text.split(/\s+/); const argv = rest;
    if (cmd === '/quit' || cmd === '/exit') break;
    if (cmd === '/help') { console.log(HELP); continue; }
    if (cmd === '/new') { await cmdNew(argv, st); continue; }
    if (cmd === '/retry') { await cmdRetry(); continue; }
    if (cmd === '/state' || cmd === '/status') { const cur = await currentView(); console.log(cur.error || formatView(cur.view)); continue; }
    if (cmd === '/brief') { const cur = await currentView(); console.log(cur.error || formatBrief(cur.view)); continue; }
    if (cmd === '/clues' || cmd === '/gates' || cmd === '/people' || cmd === '/scene' || cmd === '/ending' || cmd === '/events' || cmd === '/story' || cmd === '/arb' || cmd === '/plan') { const cur = await currentView(); if (cur.error) { console.log(cur.error); continue; } console.log(formatSection(cur.view, cmd, argv)); continue; }
    console.log('Unknown command ' + cmd + '. Try /help.');
  }
  rl.close();
}
function formatSection(view, cmd, argv) {
  if (cmd === '/clues') return formatStory(view).filter(l => /Clues in hand|^\s+\[|^\s+detail:|^\s+found at:|Still out there|Destroyed|Omen|Witnesses|Cleared/.test(l)).join('\n');
  if (cmd === '/gates') return formatStory(view).filter(l => /^Gates:|^\s+(The |Elyra|keep|forest|village|stables|hut|tavern)/i.test(l)).join('\n');
  if (cmd === '/people') return formatPeople(view, argv[0] === 'present').join('\n');
  if (cmd === '/scene') return `Location: ${LOC_NAME[(view.player || {}).location] || '?'} | venue: ${(view.scene && view.scene.venue) || '?'} | activeScene: ${JSON.stringify(view.scene && view.scene.activeScene)} | fire: ${JSON.stringify(view.scene && view.scene.fire)} | clocks: ${JSON.stringify(view.clocks)} | threads: ${(view.threads || []).map(t => t.text || t).join(' / ')} | live: ${JSON.stringify(view.live)}`;
  if (cmd === '/events') { const n = Number(argv[0]) || 12; return 'Recent journal:\n' + (view.journal || []).slice(-n).map(j => '  - ' + safe(j, 200)).join('\n') + '\nLast narrations:\n' + (view.log || []).slice(-Math.min(4, n)).map(r => `  [turn ${r.turn} @ ${r.loc}] ${safe(r.narration, 300)}`).join('\n'); }
  if (cmd === '/story' || cmd === '/arb' || cmd === '/plan') {
    const sr = view.showrunner || {}; const bl = view.blast || {}; const plan = sr.planBeats || []; const L = [];
    L.push(`=== STORY LEDGER — act ${sr.act || 'fuse'} | chapter ${sr.chapter || 1} | prelude ${sr.preludeDays || 0} days${bl.active ? ' | BLAST step ' + (bl.step || 0) : ''}${bl.outcome ? ' | blast outcome: ' + bl.outcome : ''} ===`);
    if (sr.director) L.push(`Director persona: ${sr.director.name} — ${sr.director.style}`);
    if (plan.length) L.push('Beat sheet: ' + plan.map(b => `${b.done ? '[x]' : '[ ]'} ${b.title}`).join(' | '));
    const arb = sr.arbitration || { counts: {}, recent: [] };
    L.push(`Arbitrations: story ${arb.counts.story || 0} | mechanics ${arb.counts.mechanics || 0} | compromise ${arb.counts.compromise || 0}`);
    for (const a of (arb.recent || [])) L.push(`  [turn ${a.turn}] ${String(a.winner).toUpperCase()} — ${safe(a.topic, 90)}: ${safe(a.detail, 150)}`);
    return L.join('\n');
  }
  if (cmd === '/ending') { if (!view.ending) return 'The case is not over yet (phase ' + view.phase + ').'; return `ENDING: ${safe(view.ending.title)} [${view.ending.verdict}]\n${safe(view.ending.epilogue, 2000)}\nTruth: killer=${view.ending.truth && view.ending.truth.killerName} frame=${view.ending.truth && view.ending.truth.frame} motive=${view.ending.truth && view.ending.truth.motive}\nFates:\n` + (view.ending.fates || []).map(f => '  ' + f.id + ': ' + safe(f.fate, 140)).join('\n'); }
  return '';
}
const HELP = `Commands:
  /new [seed] [maxChars=6] [forgiving|standard|hardboiled] [persona text...]   start a new case (director via --god="Hideo Kojima")
  /state | /status        full text state (player, investigation, clues, gates, omen, witnesses, people, ending)
  /brief                  one-line status
  /clues                  clue passports + leads + omen + witnesses
  /gates                  gates and their methods / hints
  /people [present]       full character sheets (or only those present)
  /scene                  venue, active scene, fire, clocks, threads, live summary
  /events [n]             recent journal entries and narrations
  /story | /arb | /plan   story ledger: act, plan beats, Director persona, arbitration log (who won: story or mechanics)
  /ending                 ending summary when the case is over
  /retry                  retry a pending (partial) turn
  /help /quit
Anything not starting with "/" is sent verbatim as the game action (same as the in-game input field).`;
async function main() {
  if (!words.length && process.stdin.isTTY) { await repl(); return; }
  if (!words.length) { await repl(); return; }
  const first = words[0];
  if (!first.startsWith('/')) { await cmdAction(words.join(' ')); return; }
  const cmd = first; const argv = words.slice(1);
  if (cmd === '/help' || cmd === '--help' || cmd === '-h') { console.log(HELP); return; }
  if (cmd === '/new') { await cmdNew(argv); return; }
  if (cmd === '/retry') { await cmdRetry(); return; }
  const cur = await currentView(); if (cur.error) { console.log(cur.error); return; }
  if (cmd === '/state' || cmd === '/status') { console.log(formatView(cur.view)); return; }
  if (cmd === '/brief') { console.log(formatBrief(cur.view)); return; }
  if (['/clues', '/gates', '/people', '/scene', '/ending', '/events', '/story', '/arb', '/plan'].includes(cmd)) { console.log(formatSection(cur.view, cmd, argv)); return; }
  console.log('Unknown command ' + cmd + '. Try /help.');
}
if (require.main === module) main().catch(e => { console.error('CLI ERROR:', e && e.message || e); process.exit(1); });
module.exports = { formatView, formatBrief, formatTurn, snapStory, diffStory, formatStory, formatPeople };
