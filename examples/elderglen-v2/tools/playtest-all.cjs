#!/usr/bin/env node
// Headless playtest orchestrator: runs every deterministic suite in this repo and writes a JSON report.
// Usage: node tools/playtest-all.cjs [--out=docs/playtest-headless-report.json]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const m = a.match(/^--([a-z]+)=(.*)$/i); return m ? [m[1], m[2]] : [a.replace(/^--/, ''), '1']; }));
const OUT = path.resolve(ROOT, args.out || 'docs/playtest-headless-report.json');
function runNode(argv, timeout = 180000) {
  const t0 = Date.now();
  const r = cp.spawnSync(process.execPath, argv, { cwd: ROOT, encoding: 'utf8', timeout, maxBuffer: 8 * 1024 * 1024, env: Object.assign({}, process.env, { EG_PLAYTESTS: '1' }) });
  const out = (r.stdout || '') + (r.stderr || '');
  const lines = out.split(/\r?\n/).filter(Boolean);
  return { argv: argv.join(' '), status: r.status == null ? -1 : r.status, ms: Date.now() - t0, tail: lines.slice(-6), out };
}
const report = { startedAt: new Date().toISOString(), node: process.version, platform: process.platform, suites: [], llmReport: null };
const add = (name, argv, parse) => {
  const r = runNode(argv);
  let metrics = null;
  try { metrics = parse ? parse(r.out) : null; } catch { /* ignore */ }
  report.suites.push({ name, ok: r.status === 0, status: r.status, ms: r.ms, metrics, tail: r.tail });
  console.log((r.status === 0 ? 'ok   ' : 'FAIL ') + name.padEnd(26), String(r.ms).padStart(6) + ' ms', metrics ? JSON.stringify(metrics) : '');
  return r;
};
// 1) node:test suites (engine/agents/story/director/mind)
add('node:test suites', ['--test', 'test/'], out => {
  const m = out.match(/# tests (\d+)[\s\S]*?# pass (\d+)[\s\S]*?# fail (\d+)/) || out.match(/tests (\d+)[\s\S]*?pass (\d+)[\s\S]*?fail (\d+)/);
  return m ? { tests: +m[1], pass: +m[2], fail: +m[3] } : null;
});
if (report.suites[0].status !== 0) {
  // fall back to explicit glob (Windows shell expansion)
  const files = fs.readdirSync(path.join(ROOT, 'test')).filter(f => f.endsWith('.test.js')).map(f => 'test/' + f);
  report.suites.shift();
  add('node:test suites', ['--test', ...files], out => { const m = out.match(/tests (\d+)[\s\S]*?pass (\d+)[\s\S]*?fail (\d+)/); return m ? { tests: +m[1], pass: +m[2], fail: +m[3] } : null; });
}
// 2) story core + gameplay controller
add('story-core tests', ['tools/test-story.cjs'], out => ({ line: out.split(/\r?\n/).find(l => /passed/.test(l)) || '' }));
add('story gameplay tests', ['tools/test-play.cjs'], out => { const m = out.match(/autoPlay: (\{[^\n]+\})/); return { autoPlay: m ? JSON.parse(m[1].replace(/(\w+):/g, '"$1":')) : null, line: out.split(/\r?\n/).find(l => /passed/.test(l)) || '' }; });
// 3) body / mind
add('body mind tests', ['tools/test-mind.cjs'], out => ({ line: out.split(/\r?\n/).find(l => /passed/.test(l)) || '' }));
add('living offline tests', ['tools/test-living.cjs'], out => ({ line: out.split(/\r?\n/).find(l => /passed/.test(l)) || '' }));
// 4) headless story playtest matrix
add('story playtest matrix', ['tools/playtest-story.cjs'], out => {
  const lines = out.split(/\r?\n/).filter(l => /matrix|summary|seed|solved|routes|gates|endings/i.test(l));
  const line = out.split(/\r?\n/).find(l => /playtests passed/.test(l)) || '';
  return { line, sample: lines.slice(-5) };
});
const llmFile = path.join(ROOT, 'docs', process.env.EG_LLM_REPORT || 'playtest-llm-report.json');
try { if (fs.existsSync(llmFile)) report.llmReport = { file: path.relative(ROOT, llmFile), summary: JSON.parse(fs.readFileSync(llmFile, 'utf8')).summary }; } catch { /* ignore */ }
report.ok = report.suites.every(s => s.ok);
report.finishedAt = new Date().toISOString();
fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log('\n' + (report.ok ? 'HEADLESS PLAYTEST SUITE: ok' : 'HEADLESS PLAYTEST SUITE: FAILED') + ' → ' + OUT);
if (report.llmReport && report.llmReport.summary) console.log('LLM report attached:', JSON.stringify({ runs: report.llmReport.summary.runs, solved: report.llmReport.summary.solved, verdicts: report.llmReport.summary.verdicts }));
process.exit(report.ok ? 0 : 1);
