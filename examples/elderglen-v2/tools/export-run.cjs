#!/usr/bin/env node
// Export a saved Elderglen run (sessions/<sessionId>.json) into a readable Markdown transcript
// or structured JSON for post-run dissection.
//
// Usage:
//   node tools/export-run.cjs                        latest session -> stdout Markdown
//   node tools/export-run.cjs latest --out=runs/x.md
//   node tools/export-run.cjs eg2-xxxx [--all] [--json] [--out=file]
//
// Notes: --all includes routine noise events (WORK/ROUTINE/LOOK/WAIT); --json emits structured data.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SESSIONS = path.join(ROOT, 'sessions');

function parseArgs(argv) {
  const opt = { input: null, out: null, json: false, all: false };
  for (const a of argv) {
    if (a === '--json') opt.json = true;
    else if (a === '--all') opt.all = true;
    else if (a.startsWith('--out=')) opt.out = a.slice(6);
    else if (!opt.input) opt.input = a;
  }
  return opt;
}
function listSessions() {
  if (!fs.existsSync(SESSIONS)) return [];
  return fs.readdirSync(SESSIONS).filter(f => /^eg2-[a-z0-9]+\.json$/i.test(f)).map(f => {
    const p = path.join(SESSIONS, f);
    const st = fs.statSync(p);
    return { id: f.replace(/\.json$/, ''), file: p, mtime: st.mtimeMs };
  }).sort((a, b) => b.mtime - a.mtime);
}
function findSession(input) {
  if (input && input !== 'latest') {
    if (input.endsWith('.json') && fs.existsSync(input)) return { id: path.basename(input, '.json'), file: path.resolve(input) };
    const direct = path.join(SESSIONS, input.replace(/\.json$/, '') + '.json');
    if (fs.existsSync(direct)) return { id: path.basename(direct, '.json'), file: direct };
    const hit = listSessions().find(s => s.id === input || s.id.startsWith(input));
    if (hit) return hit;
    throw new Error('session not found: ' + input);
  }
  const first = listSessions()[0];
  if (!first) throw new Error('no sessions found in ' + SESSIONS);
  return first;
}
const clean = (v, n = 400) => String(v == null ? '' : v).replace(/\r?\n+/g, ' ').replace(/[ \t]+/g, ' ').trim().slice(0, n);
const oneLine = s => clean(s, 100000);
function argSummary(args) {
  if (!args || typeof args !== 'object') return '';
  return Object.entries(args).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => k + '=' + (typeof v === 'object' ? JSON.stringify(v) : String(v))).map(s => s.slice(0, 120)).join(', ').slice(0, 240);
}
function eventLine(state, e) {
  const p = e.payload || {}; const t = e.type;
  if (t === 'SAY') return null;
  if (t === 'STORY_SOCIAL') return `[STORY_SOCIAL] ${e.actor} -> ${(e.targets || []).join(',')}: act=${p.act || ''} outcome=${p.outcome || ''} ${clean(p.text, 160)}`;
  const who = e.actor && e.actor !== 'system' ? e.actor : (e.actor || 'system');
  const targets = e.targets && e.targets.length ? ' -> ' + e.targets.join(',') : '';
  const text = p.text || p.fragment || p.label || p.kind || '';
  return `[${t}] ${who}${targets} @${e.location || '?'}: ${clean(text || argSummary(p), 260)}`;
}
function npcDecisionsForTurn(state, turn) {
  const out = [];
  for (const [id, sess] of Object.entries(state.agentSessions || {})) {
    const hist = (sess && sess.history) || [];
    const h = hist.find(x => x.turn === turn);
    if (!h) continue;
    const cmds = (h.commands || []).map(c => c.tool + (c.args ? '(' + argSummary(c.args) + ')' : '')).join('; ');
    const aff = h.affect_deltas && Object.keys(h.affect_deltas).length ? ' | deltas ' + JSON.stringify(h.affect_deltas) : '';
    out.push(`- **${id}**: ${cmds || '(no command)'}${aff}`);
  }
  return out;
}
function buildTurns(state, opt) {
  const maxTurn = Math.max(1, Number(state.meta && state.meta.turn) || 0);
  const recentByTurn = {}; for (const r of (state.recent || [])) recentByTurn[r.turn] = r;
  const runByTurn = {}; for (const r of (state.runLog || [])) runByTurn[r.turn] = r;
  const eventsByTurn = {}; for (const e of (state.eventLog || [])) (eventsByTurn[e.turn] = eventsByTurn[e.turn] || []).push(e);
  const skip = new Set(opt.all ? [] : ['WORK', 'ROUTINE', 'WAIT', 'LOOK']);
  const turns = [];
  for (let t = 1; t <= maxTurn; t++) {
    const evs = eventsByTurn[t] || []; const rec = recentByTurn[t] || {}; const rl = runByTurn[t] || {};
    const loc = rl.loc || rec.loc || null;
    const narration = rl.narration || rec.narration || '';
    const dialogue = evs.filter(e => e.type === 'SAY' && (!loc || e.location === loc || e.actor === 'player')).map(e => ({
      actor: e.actor, location: e.location, target: e.payload && e.payload.target || null, text: oneLine((e.payload && e.payload.text) || ''),
      name: e.actor === 'player' ? 'You' : (state.characters && state.characters[e.actor] && state.characters[e.actor].name) || (e.payload && e.payload.name) || e.actor
    }));
    const events = evs.filter(e => e.type !== 'SAY' && !skip.has(e.type)).map(e => eventLine(state, e)).filter(Boolean);
    turns.push({
      turn: t, at: rl.at || null, loc, action: rl.action || null, parser: rl.parser || null, intents: rl.intents || null,
      playerResults: rl.playerResults || null, narration, dialogue, events,
      director: rl.director || null, chapter: rl.chapter || null, ending: rl.ending || null,
      durationMs: rl.totalMs != null ? rl.totalMs : null, npcDecisions: npcDecisionsForTurn(state, t)
    });
  }
  return turns;
}
function buildReport(state) {
  const cs = state.case || {}; const truth = state.truth || {}; const ded = state.deduction || {};
  const clueRows = (state.clues || []).map(c => ({
    id: c.id, category: c.category, found: !!c.found, verified: !!c.verified, raw: !!c.raw, lost: c.state === 'destroyed' || !!c.lost,
    falseLead: !!c.falseLead, planted: !!c.planted, plantedExposed: !!c.plantedExposed, location: c.location, fragment: c.fragment, detail: c.detail
  }));
  return {
    sessionId: state.meta && state.meta.sessionId, seed: state.meta && state.meta.seed, config: state.config || {}, turn: state.meta && state.meta.turn, phase: state.meta && state.meta.phase,
    truth: { killer: truth.killer_id, killerName: truth.killer_id && state.characters && state.characters[truth.killer_id] && state.characters[truth.killer_id].name, frame: truth.frame, motive: truth.motive, method: truth.method, victim: truth.mask, political: cs.political || null },
    case: { witness: cs.witness || null, witness2: cs.witness2 || null, layers: (cs.layers || []).map(l => l.title), publicCaseNote: cs.publicCaseNote || null, site: cs.murder && cs.murder.placeLabel },
    clues: clueRows, notebook: (ded.notes || []).map(n => ({ turn: n.turn, source: n.source, text: n.text })), insights: (ded.insights || []).map(i => ({ slot: i.slot, suspectId: i.suspectId, suspectName: i.suspectName, text: i.text })), credibility: ded.credibility,
    prelude: (state.showrunner && state.showrunner.prelude && state.showrunner.prelude.events) || [],
    arbitration: (state.showrunner && state.showrunner.arbitrations) || [],
    chapters: ((state.chronicle && state.chronicle.chapters) || []),
    ending: state.ending || null, endingReason: state.endingReason || null, journal: state.journal || [], bootWarnings: state.bootWarnings || [],
    jail: (state.player && state.player.jailed) || null, improvised: state.improvised || [],
    usage: (state.meta && state.meta.usage) || null
  };
}
function renderMarkdown(report, turns, opt) {
  const L = [];
  const cfg = report.config || {}; const u = report.usage || {};
  L.push(`# Elderglen run — ${report.sessionId || '?'}`);
  L.push('');
  L.push(`- seed: **${report.seed}** | turn: **${report.turn}** | phase: **${report.phase}**`);
  L.push(`- director: **${cfg.godEntity || '?'}** | difficulty: **${cfg.difficulty || '?'}** | cast: **${cfg.maxChars || '?'}** | language: **${cfg.language || '?'}**`);
  L.push(`- persona: ${cfg.persona || '?'}`);
  if (report.ending) L.push(`- ending: **${report.ending.title || '?'}** [${report.ending.verdict || '?'}] — ${clean(report.endingReason && report.endingReason.text, 200)}`);
  if (u.calls) L.push(`- usage: ${u.calls} calls, ${u.promptTokens || 0} prompt + ${u.completionTokens || 0} completion tokens, est $${u.estimateUSD || 0}`);
  L.push('');
  L.push('## Turn-by-turn');
  for (const t of turns) {
    L.push('');
    L.push(`### Turn ${t.turn}${t.loc ? ' — ' + t.loc : ''}${t.durationMs ? ' (' + t.durationMs + ' ms)' : ''}`);
    if (t.action) L.push(`**Player action:** ${t.action}`);
    else if (t.intents) L.push(`**Player intents:** ${t.intents.map(i => i.tool + '(' + argSummary(i.args) + ')').join('; ')}`);
    if (t.playerResults && t.playerResults.length) L.push(`**Resolved:** ${t.playerResults.map(r => `${r.tool}${r.ok ? '' : ' FAILED'}${r.rejected ? ' (' + clean(r.rejected, 100) + ')' : ''}`).join('; ')}`);
    if (t.narration) { L.push(''); L.push(`> ${clean(t.narration, 2000)}`); }
    if (t.dialogue.length) { L.push(''); L.push('**Dialogue:**'); for (const d of t.dialogue) L.push(`- ${d.name}${d.target ? ' → ' + d.target : ''}: "${clean(d.text, 400)}"`); }
    if (t.events.length) { L.push(''); L.push('**Events:**'); for (const e of t.events) L.push('- ' + e); }
    if (t.director && ((t.director.applied && t.director.applied.length) || (t.director.rejected && t.director.rejected.length))) L.push(`**Director:** applied ${JSON.stringify(t.director.applied || [])} rejected ${JSON.stringify(t.director.rejected || [])}`);
    if (t.chapter) L.push(`**Chapter:** ${t.chapter.number} — ${t.chapter.title}`);
    if (t.npcDecisions.length) { L.push(''); L.push('<details><summary>NPC decisions (internal)</summary>'); L.push(''); for (const x of t.npcDecisions) L.push(x); L.push(''); L.push('</details>'); }
  }
  L.push(''); L.push('## Case file (spoilers)');
  const tr = report.truth || {};
  L.push(`- **Killer:** ${tr.killerName || tr.killer || '?'} (\`${tr.killer || '?'}\`)`);
  L.push(`- **Victim:** ${tr.victim && tr.victim.alias} — ${tr.victim && tr.victim.occupation} (found at ${tr.victim && tr.victim.found_at})`);
  L.push(`- **Motive:** ${tr.motive || '?'}`);
  L.push(`- **Method:** ${typeof tr.method === 'object' ? (tr.method && tr.method.label) || JSON.stringify(tr.method) : tr.method || '?'}`);
  L.push(`- **Frame:** ${tr.frame || 'none'}${tr.political ? ' | political execution: yes' : ''}`);
  if (report.case.witness) L.push(`- **Witness:** ${report.case.witness.name || report.case.witness.who} — saw: ${report.case.witness.saw}; breaksBy: ${JSON.stringify(report.case.witness.breaksBy)}`);
  if (report.case.witness2) L.push(`- **Witness 2:** ${report.case.witness2.name || report.case.witness2.who} — ${report.case.witness2.saw}`);
  L.push(''); L.push('### Clues'); L.push('');
  L.push('| id | category | found | verified | raw | lost | false/planted | location | fragment |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  for (const c of report.clues) L.push(`| ${c.id} | ${c.category} | ${c.found ? 'yes' : 'no'} | ${c.verified ? 'yes' : 'no'} | ${c.raw ? 'yes' : 'no'} | ${c.lost ? 'yes' : 'no'} | ${[c.falseLead && 'falseLead', c.planted && 'planted', c.plantedExposed && 'exposed'].filter(Boolean).join(',') || ''} | ${c.location || ''} | ${oneLine(c.fragment).replace(/\|/g, '/').slice(0, 140)} |`);
  if (report.insights.length) { L.push(''); L.push('### Theory insights'); for (const i of report.insights) L.push(`- [${i.slot} → ${i.suspectName}] ${clean(i.text, 500)}`); }
  if (report.notebook.length) { L.push(''); L.push('### Notebook'); for (const n of report.notebook) L.push(`- (T${n.turn}${n.source ? ', ' + n.source : ''}) ${clean(n.text, 300)}`); }
  if (report.prelude.length) { L.push(''); L.push('### Prelude (10 days before player)'); for (const e of report.prelude) L.push('- ' + clean(e.text || e, 300)); }
  if (report.chapters.length) { L.push(''); L.push('### Chapters'); for (const c of report.chapters) L.push(`- **${c.number}. ${c.title}** (${c.writtenBy || '?'}${c.error ? ', error: ' + clean(c.error, 80) : ''}) — ${clean(c.summary, 500)}${c.planBeats ? ' | plan: ' + c.planBeats.join(' / ') : ''}`); }
  if (report.arbitration.length) { L.push(''); L.push('### Arbitration ledger'); for (const a of report.arbitration) L.push(`- T${a.turn} **${a.winner}** — ${clean(a.topic, 120)}: ${clean(a.detail, 220)}`); }
  if (report.ending) {
    L.push(''); L.push('### Ending'); L.push(`**${report.ending.title}** [${report.ending.verdict}] (writtenBy: ${report.ending.writtenBy || '?'}${report.ending.failed ? ', failed: ' + clean(report.ending.error, 80) : ''})`);
    L.push(''); L.push(report.ending.epilogue || ''); L.push('');
    for (const f of (report.ending.fates || [])) L.push(`- **${f.id}**: ${f.fate}`);
  }
  if (report.usage && report.usage.byKind) { L.push(''); L.push('### Usage by kind'); for (const [k, v] of Object.entries(report.usage.byKind)) L.push(`- ${k}: ${v.calls} calls, ${v.promptTokens} prompt, ${v.completionTokens} completion, ${Math.round(v.latencyMs || 0)} ms, $${v.estimateUSD || 0}`); }
  if (report.bootWarnings && report.bootWarnings.length) { L.push(''); L.push('### Engine notes'); for (const w of report.bootWarnings) L.push('- ' + clean(w, 200)); }
  return L.join('\n') + '\n';
}
function main() {
  const opt = parseArgs(process.argv.slice(2));
  const hit = findSession(opt.input);
  const raw = JSON.parse(fs.readFileSync(hit.file, 'utf8'));
  const state = raw.state || raw;
  const turns = buildTurns(state, opt);
  const report = buildReport(state);
  let outText;
  if (opt.json) {
    outText = JSON.stringify({ sessionId: hit.id, file: hit.file, report, turns }, null, 2) + '\n';
  } else {
    outText = renderMarkdown(report, turns, opt);
  }
  if (opt.out) {
    const outPath = path.isAbsolute(opt.out) ? opt.out : path.resolve(process.cwd(), opt.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, outText);
    console.log('wrote ' + outPath + ' (' + Buffer.byteLength(outText) + ' bytes)');
  } else {
    process.stdout.write(outText);
  }
}
if (require.main === module) {
  try { main(); } catch (e) { console.error('export-run error:', e && e.message || e); process.exit(1); }
}
module.exports = { findSession, buildTurns, buildReport, renderMarkdown };
