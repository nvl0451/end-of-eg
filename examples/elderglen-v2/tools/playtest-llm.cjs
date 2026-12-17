#!/usr/bin/env node
// Aggressive real-LLM playtest: plays generated cases through the public HTTP API with a scripted freeform player.
// Every turn = real Start Agent + real Character Agents (DeepSeek) + real Director + story-core referee (S3/S4/S5).
// Harness privilege: reads sessions/<id>.json ONLY to know the hidden culprit (so it can direct the final accusation
// like an oracle player and verify the win path); player actions are still plain freeform text parsed by the kernel.
// Usage: node tools/playtest-llm.cjs [--seeds=12345,41001] [--styles=lawman,whisperer] [--turns=12] [--maxChars=6] [--base=http://127.0.0.1:8790] [--sessions=./sessions] [--out=docs/playtest-llm-report.json]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const m = a.match(/^--([a-z]+)=(.*)$/i); return m ? [m[1], m[2]] : [a.replace(/^--/, ''), '1']; }));
const BASE = args.base || 'http://127.0.0.1:8790';
const SEEDS = String(args.seeds || '12345,41001').split(',').map(Number).filter(Number.isFinite);
const STYLES = String(args.styles || 'lawman,whisperer').split(',').filter(Boolean);
const MAX_TURNS = Math.max(2, Number(args.turns) || 12);
const MAX_CHARS = Math.max(6, Math.min(8, Number(args.maxChars) || 6));
const SESSIONS_DIR = path.resolve(ROOT, args.sessions || 'sessions');
const OUT = path.resolve(ROOT, args.out || 'docs/playtest-llm-report.json');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LOC_NAME = { tavern: 'the Gilded Tavern', village_square: 'the village square', stables: 'the stables', forest: 'the forest', herbalist_shack: "the herbalist's shack", lord_castle: 'the castle keep' };
const CLUE_LOC_TEXT = { tavern: 'the tavern', village_square: 'the village square', stables: 'the stables', forest: 'the forest', herbalist_shack: "the herbalist's shack", lord_castle: 'the castle keep' };
async function http(method, p, body, timeoutMs = 240000) {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    const res = await fetch(BASE + p, { method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal });
    const data = await res.json().catch(() => ({ error: 'bad json' }));
    return { status: res.status, data, ms: Date.now() - t0 };
  } catch (e) { return { status: 0, data: { error: String(e && e.message || e) }, ms: Date.now() - t0 }; }
  finally { clearTimeout(timer); }
}
function loadSession(sid) { try { return JSON.parse(fs.readFileSync(path.join(SESSIONS_DIR, sid + '.json'), 'utf8')); } catch { return null; } }
function nameOf(st, id) { const c = st && st.characters && st.characters[id]; return (c && c.name) || id; }
function locOf(st, id) { const c = st && st.characters && st.characters[id]; return (c && c.location) || 'tavern'; }

// ----- scripted player brain (returns one freeform sentence per turn) -----
function planAction(view, sess, mem, style) {
  const st = view.story || {}; const clues = st.clues || []; const found = clues.filter(c => c.found).map(c => c.id);
  const baseFound = found.filter(id => /^c[1-9]$/.test(id)).length;
  const truthTold = !!st.truthTold; const need = truthTold ? 2 : 4;
  const gates = st.gates || {};
  const caseInfo = (sess && sess.case && sess.case.truth) || {};
  const killerId = caseInfo.killer || (sess && sess.truth && sess.truth.killer_id);
  const killerName = nameOf(sess, killerId);
  const playerLoc = view.player && view.player.location;
  const openGround = new Set(['tavern_in', 'square', 'stables_in']);
  const isAccessible = c => {
    if (c.found) return false;
    if (c.location === 'forest') return !!gates.forest.open;
    if (c.space === 'hut_in') return !!gates.hut_in.open;
    if (c.space === 'castle_in') return !!gates.castle_in.open;
    return true;
  };
  const gateLocName = { hut_in: "the herbalist's shack", castle_in: 'the keep', forest: 'the forest' };
  // 1) WHISPERER: build the confession path (witness -> presentation -> confession)
  if (style === 'whisperer' && !mem.confessPlanDone) {
    const cs = sess && sess.case;
    if (cs && cs.witness) {
      const w = cs.witness; const wb = w.breaksBy || {};
      const wloc = locOf(sess, w.who); const wname = nameOf(sess, w.who);
      const broken = (st.witnessesBroken || []).includes(w.who) || (w.who && mem.witnessBroken && mem.witnessBroken[w.who]);
      if (!broken && !mem.witnessBroken) {
        // need lore for omen-based witnesses / omen reading: raise Elyra trust first
        const elyraTrust = (st.stand || 0) || 0; // not in public story; rely on actions
        if (wb.kind === 'favor') return { action: `I go to ${LOC_NAME[wloc] || wloc} and do a favour for ${wname}.`, why: 'witness favor', tag: 'witness' };
        if (wb.kind === 'trust') return { action: `I go to ${LOC_NAME[wloc] || wloc} and try to earn ${wname}'s trust.`, why: 'witness trust', tag: 'witness' };
        if (wb.kind === 'threat') return { action: `I go to ${LOC_NAME[wloc] || wloc} and threaten ${wname}.`, why: 'witness threat', tag: 'witness' };
        if (wb.kind === 'payment') {
          const coins = st.coins || 0; const val = wb.value || 4;
          if (coins < val) return { action: 'I take a shift for coin at the Gilded Ram.', why: 'earn coins for witness', tag: 'witness' };
          return { action: `I go to ${LOC_NAME[wloc] || wloc} and pay ${wname} ${val} coins.`, why: 'witness pay', tag: 'witness' };
        }
        if (wb.kind === 'evidence') {
          if (!found.includes(wb.clue)) return { action: nextSearchAction(view, sess, mem, style), why: 'find witness clue ' + wb.clue, tag: 'search' };
          return { action: `I go to ${LOC_NAME[wloc] || wloc} and show ${wname} the evidence ${wb.clue}.`, why: 'present witness clue', tag: 'witness' };
        }
        if (wb.kind === 'lore') {
          if (!st.omen || !st.omen.found) {
            const oc = cs.omenClue;
            if ((mem.elyraChats || 0) < 3) { mem.elyraChats = (mem.elyraChats || 0) + 1; return { action: "I go to the herbalist's shack and try to earn Elyra's trust.", why: 'lore trust', tag: 'omen' }; }
            if (oc) { if (oc.space === 'hut_in' && !gates.hut_in.open) return { action: "I go to the herbalist's shack, gather night-blooming herbs and try to get into the hut past the ward.", why: 'gate hut for omen', tag: 'gate' }; return { action: `I go to ${LOC_NAME[oc.location] || oc.location} and read the omen.`, why: 'read omen', tag: 'omen' }; }
          }
          return { action: `I go to ${LOC_NAME[wloc] || wloc} and try to earn ${wname}'s trust.`, why: 'post-lore witness', tag: 'witness' };
        }
      } else mem.witnessBroken = mem.witnessBroken || {};
    }
    // present c1,c2,c3 to the killer
    if (!truthTold) {
      const traces = ['c1', 'c2', 'c3'];
      const missingFind = traces.find(id => !found.includes(id));
      if (missingFind) {
        const mc = clues.find(c => c.id === missingFind);
        if (mc) {
          if (mc.space === 'hut_in' && !gates.hut_in.open) return { action: "I go to the herbalist's shack, gather night-blooming herbs and try to get into the hut past the ward.", why: 'gate hut for ' + missingFind, tag: 'gate' };
          if (mc.space === 'castle_in' && !gates.castle_in.open) return { action: 'I go to the keep and try to get into the keep great hall past the guards.', why: 'gate keep for ' + missingFind, tag: 'gate' };
          if (mc.location === 'forest' && !gates.forest.open) return { action: 'I go to the forest and try to take the night road past the gate into the woods.', why: 'gate forest for ' + missingFind, tag: 'gate' };
        }
        return { action: nextSearchAction(view, sess, mem, style), why: 'find trace ' + missingFind, tag: 'search' };
      }
      const kloc = locOf(sess, killerId);
      // present each trace once per session (presented tracking via memory)
      mem.presented = mem.presented || [];
      const nextT = traces.find(id => !mem.presented.includes(id));
      if (nextT) { mem.presented.push(nextT); return { action: `I go to ${LOC_NAME[kloc] || kloc} and show ${killerName} the evidence ${nextT}.`, why: 'present ' + nextT + ' to killer', tag: 'present' }; }
    }
    if (truthTold) mem.confessPlanDone = true;
  }
  // 2) ACCUSE when enough evidence
  if (baseFound >= need) {
    const kloc = locOf(sess, killerId);
    return { action: `I go to ${LOC_NAME[kloc] || kloc} and accuse ${killerName} of the murder.`, why: 'accuse killer', tag: 'accuse' };
  }
  // 3) GATES for available interior clues / omen
  const reachableUnfound = clues.filter(c => !c.found && isAccessible(c));
  if (reachableUnfound.length) return { action: nextSearchAction(view, sess, mem, style), why: 'search accessible clue', tag: 'search' };
  const blockedHut = clues.some(c => !c.found && c.space === 'hut_in') && !gates.hut_in.open;
  const blockedCastle = clues.some(c => !c.found && c.space === 'castle_in') && !gates.castle_in.open;
  const blockedForest = clues.some(c => !c.found && c.location === 'forest') && !gates.forest.open;
  if (blockedHut) return { action: "I go to the herbalist's shack, gather night-blooming herbs and try to get into the hut past the ward.", why: 'open hut gate', tag: 'gate' };
  if (blockedCastle) return { action: 'I go to the keep and try to get into the keep great hall past the guards.', why: 'open keep gate', tag: 'gate' };
  if (blockedForest) return { action: 'I go to the forest and try to take the night road past the gate into the woods.', why: 'open forest gate', tag: 'gate' };
  // 4) otherwise search anywhere / wait / socialise / omen
  if (st.omen && st.omen.active && !st.omen.found) {
    if ((mem.elyraChats || 0) < 3) { mem.elyraChats = (mem.elyraChats || 0) + 1; return { action: "I go to the herbalist's shack and try to earn Elyra's trust.", why: 'omen lore', tag: 'omen' }; }
    const oc = sess && sess.case && sess.case.omenClue;
    if (oc) { if (oc.space === 'hut_in' && !gates.hut_in.open) return { action: "I go to the herbalist's shack, gather night-blooming herbs and try to get into the hut past the ward.", why: 'gate for omen', tag: 'gate' }; return { action: `I go to ${LOC_NAME[oc.location] || oc.location} and read the omen.`, why: 'read omen', tag: 'omen' }; }
  }
  // fallback: search the last known place or idle
  return { action: 'I search the Gilded Tavern for clues and ask around about the murder.', why: 'fallback search', tag: 'search' };
}
function nextSearchAction(view, sess, mem, style) {
  const st = view.story || {}; const clues = st.clues || []; const gates = st.gates || {};
  const isAccessible = c => c.found ? false : c.space === 'hut_in' ? !!gates.hut_in.open : c.space === 'castle_in' ? !!gates.castle_in.open : c.location === 'forest' ? !!gates.forest.open : true;
  const pick = clues.find(c => !c.found && isAccessible(c));
  if (!pick) return 'I search the Gilded Tavern for clues and ask around about the murder.';
  mem.searchCount = mem.searchCount || {};
  mem.searchCount[pick.location] = (mem.searchCount[pick.location] || 0) + 1;
  const loc = CLUE_LOC_TEXT[pick.location] || pick.location;
  if (pick.space === 'hut_in') return `I go to ${loc} and search inside the hut for clues.`;
  if (pick.space === 'castle_in') return `I go to ${loc} and search inside the great hall for clues.`;
  return `I go to ${loc} and search the area for clues.`;
}

async function runCase(seed, style) {
  const run = { seed, style, startedAt: new Date().toISOString(), turns: [], errors: [], ok: false, verdict: null, reason: null, startMs: 0, totalMs: 0, solved: null, ending: null };
  const t0 = Date.now();
  const st = await http('POST', '/api/start', { config: { seed, maxChars: MAX_CHARS, godEntity: 'Hermes', persona: 'a disgraced city detective with a sharp eye and a soft spot for lost causes', difficulty: 'standard', language: 'English' } });
  run.startMs = st.ms; run.startStatus = st.status;
  if (st.status !== 200 || !st.data.ok) { run.errors.push('start failed: ' + JSON.stringify(st.data).slice(0, 200)); run.totalMs = Date.now() - t0; return run; }
  const sid = st.data.sessionId; run.sessionId = sid;
  let view = st.data.view; let sess = loadSession(sid);
  const mem = {};
  run.start = { killer: sess && sess.truth && sess.truth.killer_id, victim: view.story && view.story.case.victim, gates: [...Object.keys(view.story.gates)], roster: view.roster.length, opening: String(view.opening || '').slice(0, 140), bootMs: st.data.bootMs, startApplied: (st.data.start && st.data.start.applied || []).length, startRejected: (st.data.start && st.data.start.rejected || []).map(r => r.tool + ':' + String(r.reason || '').slice(0, 50)) };
  for (let t = 1; t <= MAX_TURNS; t++) {
    if (!view || view.phase !== 'playing' || view.pending) break;
    sess = loadSession(sid) || sess;
    const plan = planAction(view, sess, mem, style);
    let r = await http('POST', '/api/turn', { sessionId: sid, action: plan.action, turnId: `pt-${seed}-${style}-${t}` });
    let retries = 0;
    while (r.status === 409 && r.data && r.data.pending) { r = await http('POST', '/api/turn/retry', { sessionId: sid }); retries++; }
    while (r.status === 200 && r.data && r.data.partial && retries < 3) { r = await http('POST', '/api/turn/retry', { sessionId: sid }); retries++; }
    const d = r.data || {};
    const rec = { turn: t, action: plan.action, why: plan.why, tag: plan.tag, ms: r.ms, status: r.status, retries, partial: !!d.partial, usage: d.usage || null, error: d.error ? String(d.error).slice(0, 160) : null, narration: String(d.narration || '').slice(0, 180), dialogue: (d.dialogue || []).length, liveEvents: (d.liveEvents || []).length, intents: (d.intent && d.intent.intents || []).map(i => i.tool).join('+'), player: (d.playerResults || []).map(p => p.tool + (p.ok ? '' : '!') + (p.result && p.result.found ? ':found=' + p.result.found.join(',') : p.result && p.result.opened != null ? ':gate=' + p.result.opened : '')).join(' '), charsOk: (d.characterResults || []).filter(c => c.ok).length, charsBad: (d.characterResults || []).filter(c => !c.ok).length, directorApplied: d.director && Array.isArray(d.director.applied) ? d.director.applied.map(a => a.tool).join(',') : '', directorRejected: d.director && Array.isArray(d.director.rejected) ? d.director.rejected.map(x => x.tool + ':' + String(x.reason || '').slice(0, 40)) : [] };
    if (r.status !== 200) { run.errors.push(`turn ${t}: HTTP ${r.status} ${JSON.stringify(d).slice(0, 160)}`); run.turns.push(rec); break; }
    view = d.view || view;
    const s = view.story || {};
    rec.story = { clues: (view.cluesFound || []).map(c => c.id), gates: Object.fromEntries(Object.entries(s.gates || {}).map(([k, g]) => [k, !!(g && g.open)])), witnesses: (s.witnessesBroken || []).slice(), truthTold: !!s.truthTold, verdict: s.verdict || null, reason: s.reason || null, heat: s.heat || 0, coins: s.coins, scenes: view.scene && view.scene.activeScene ? view.scene.activeScene.sceneId : null, sceneDigest: !!(d.sceneDigest), ending: d.ending ? { verdict: d.ending.verdict, title: d.ending.title } : null };
    if (d.ending) { rec.endingTitle = d.ending.title; rec.endingVerdict = d.ending.verdict; }
    run.turns.push(rec);
    if (d.phase && d.phase !== 'playing') break;
    if (view.phase && view.phase !== 'playing') break;
  }
  run.totalMs = Date.now() - t0;
  sess = loadSession(sid) || sess;
  run.verdict = (view && view.phase) || null;
  run.story = view && view.story ? { verdict: view.story.verdict, reason: view.story.reason, clues: (view.cluesFound || []).map(c => c.id), gates: Object.fromEntries(Object.entries(view.story.gates || {}).map(([k, g]) => [k, !!(g && g.open)])), witnesses: view.story.witnessesBroken || [], truthTold: !!view.story.truthTold, heat: view.story.heat } : null;
  run.ending = view && view.ending ? { verdict: view.ending.verdict, title: view.ending.title, epilogue: String(view.ending.epilogue || '').slice(0, 220), fates: (view.ending.fates || []).length } : null;
  run.solved = !!(run.ending && run.ending.verdict === 'solved') || (run.story && run.story.verdict === 'solved' && view && view.phase === 'over');
  run.ok = run.errors.length === 0 && run.turns.every(t => t.status === 200 && t.narration && t.partial === false);
  return run;
}

(async () => {
  const health = await http('GET', '/api/health');
  const report = { startedAt: new Date().toISOString(), base: BASE, model: health.data && health.data.model, hasLLM: !!(health.data && health.data.hasLLM), config: { seeds: SEEDS, styles: STYLES, maxTurns: MAX_TURNS, maxChars: MAX_CHARS }, runs: [] };
  console.log('LLM playtest:', JSON.stringify(report.config), 'health:', JSON.stringify(health.data));
  for (const seed of SEEDS) {
    for (const style of STYLES) {
      console.log(`\n== seed ${seed} · style ${style}`);
      const r = await runCase(seed, style);
      report.runs.push(r);
      console.log(`   -> ${r.solved ? 'SOLVED' : (r.story && r.story.verdict) || r.verdict || 'unfinished'} in ${r.turns.length} turns · ${r.totalMs} ms · start ${r.startMs} ms` + (r.ending ? ` · ending "${r.ending.title}" (${r.ending.verdict})` : '') + (r.errors.length ? ' · ERRORS ' + r.errors.join(' | ').slice(0, 160) : ''));
      for (const t of r.turns) console.log(`      T${t.turn} ${String(t.ms).padStart(5)}ms ${t.partial ? 'PARTIAL' : ''} ${t.retries ? 'retry=' + t.retries : ''} [${t.intents}] ${t.tag} -> clues=${(t.story && t.story.clues || []).join(',')} gates=${Object.entries(t.story && t.story.gates || {}).filter(([k, v]) => v).map(([k]) => k).join(',')} wt=${(t.story && t.story.witnesses || []).join(',')} ${t.endingVerdict ? 'ENDING=' + t.endingVerdict : ''} :: ${t.action.slice(0, 86)}`);
    }
  }
  const runs = report.runs; const turns = runs.flatMap(r => r.turns);
  const sorted = turns.map(t => t.ms).sort((a, b) => a - b);
  const pct = p => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0;
  report.summary = {
    runs: runs.length, solved: runs.filter(r => r.solved).length, finished: runs.filter(r => r.ending).length,
    verdicts: runs.reduce((m, r) => { const k = (r.ending && r.ending.verdict) || (r.story && r.story.verdict) || 'unfinished'; m[k] = (m[k] || 0) + 1; return m; }, {}),
    endings: runs.filter(r => r.ending).map(r => ({ seed: r.seed, style: r.style, verdict: r.ending.verdict, title: r.ending.title })),
    turns: turns.length, turnMs: { avg: Math.round(turns.reduce((a, t) => a + t.ms, 0) / Math.max(1, turns.length)), p50: pct(0.5), p95: pct(0.95), max: sorted[sorted.length - 1] || 0 },
    startMs: { avg: Math.round(runs.reduce((a, r) => a + r.startMs, 0) / Math.max(1, runs.length)) },
    partialTurns: turns.filter(t => t.partial).length, retriedTurns: turns.filter(t => t.retries > 0).length, failedTurns: turns.filter(t => t.status !== 200).length,
    dialogueLines: turns.reduce((a, t) => a + t.dialogue, 0), liveEvents: turns.reduce((a, t) => a + t.liveEvents, 0),
    usage: (() => { const u = { calls: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0, cachedTokens: 0, estimateUSD: 0, byKind: { character: { calls: 0, promptTokens: 0 }, director: { calls: 0, promptTokens: 0, completionTokens: 0 }, start: { calls: 0, promptTokens: 0, completionTokens: 0 } } }; for (const t of turns) { const x = t.usage; if (!x) continue; u.calls += x.calls || 0; for (const k of ['promptTokens', 'completionTokens', 'totalTokens', 'cachedTokens', 'estimateUSD']) u[k] += x[k] || 0; for (const kind of ['character', 'director']) { const b = x.byKind && x.byKind[kind]; if (b) { u.byKind[kind].calls += b.calls || 0; u.byKind[kind].promptTokens += b.promptTokens || 0; if (u.byKind[kind].completionTokens != null) u.byKind[kind].completionTokens += b.completionTokens || 0; } } } u.estimateUSD = Math.round(u.estimateUSD * 1e6) / 1e6; return u; })(),
    director: { applied: turns.reduce((a, t) => a + (t.directorApplied ? t.directorApplied.split(',').filter(Boolean).length : 0), 0), rejected: turns.reduce((a, t) => a + t.directorRejected.length, 0), rejectedList: [...new Set(turns.flatMap(t => t.directorRejected))].slice(0, 12) },
    gatesOpened: runs.reduce((m, r) => { for (const [k, v] of Object.entries(r.story && r.story.gates || {})) if (v) m[k] = (m[k] || 0) + 1; return m; }, {}),
    witnessesBroken: runs.reduce((m, r) => { for (const w of (r.story && r.story.witnesses) || []) m[w] = (m[w] || 0) + 1; return m; }, {}),
    errors: runs.flatMap(r => r.errors.map(e => r.seed + '/' + r.style + ': ' + e))
  };
  report.finishedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log('\nSUMMARY', JSON.stringify(report.summary));
  console.log('saved', OUT);
  process.exit(runs.some(r => r.solved) && report.summary.failedTurns === 0 ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
