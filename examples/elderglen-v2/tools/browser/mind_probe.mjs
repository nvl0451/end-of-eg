// M0 browser probe: Lab ambient, brainMode 'llm' (body without utility), directives via EGTavernStage.simPerform,
// percept->directive mini loop (scripted "mock mind" in page), overlays, speech queue, fps + console errors, then offline resumes.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'; const PORT = 9441;
const outDir = path.join(os.tmpdir(), 'opencode', 'shots'); fs.mkdirSync(outDir, { recursive: true });
const VW = 1280, VH = 800;
const profileDir = path.join(os.tmpdir(), 'eg-mind-' + Date.now()); fs.mkdirSync(profileDir, { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', '--mute-audio', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profileDir}`, '--no-first-run', `--window-size=${VW},${VH}`, '--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-software-rasterizer', '--enable-webgl', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let ws, send, ev, id = 0; const pending = new Map(); const logs = [];
async function main() {
  for (let i = 0; i < 80; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(200); } }
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const page = targets.find(t => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)); else if (m.method === 'Runtime.consoleAPICalled' && /error/i.test(m.params.type)) logs.push('ERR ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 400)); };
  send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  ev = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, timeout: 600000 }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
  const shot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); const f = path.join(outDir, name + '.png'); fs.writeFileSync(f, Buffer.from(s.data, 'base64')); console.log('shot', f); };
  const st = async () => ev(`(() => { const s = EGTavernStage.sim(); return { t: s.time, mode: s.brainMode, fps: EGTavernStage.debug().fps, acts: s.activeActors().map(a => a.id + ':' + (a.overlay ? a.overlay : '') + ':' + a.mode + (a.walking ? '/walk' : '') + '@' + a.x.toFixed(1) + ',' + a.z.toFixed(1) + ' [' + a.activity + ']') }; })()`);
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: VW, height: VH, deviceScaleFactor: 1, mobile: false, screenWidth: VW, screenHeight: VH });
  await send('Page.navigate', { url: 'http://127.0.0.1:8790/' });
  for (let i = 0; i < 400; i++) { if (await ev(`!!(window.EGInkCast && typeof window.makeBuilder === 'function' && window.EGLiving && document.getElementById('tavern-lab-open'))`).catch(() => false)) break; await sleep(50); }
  const t0 = Date.now();
  await ev(`document.getElementById('tavern-lab-open').click(); true`);
  for (let i = 0; i < 900; i++) { const d = await ev(`(() => { try { const d = window.EGTavernStage.debug(); return d.ready && d.lab.active; } catch { return false; } })()`).catch(() => false); if (d) break; await sleep(50); }
  console.log('lab ready', Date.now() - t0, 'ms');
  await sleep(1000);
  // catalog in the browser
  console.log('catalog', await ev(`(() => { const c = EGTavernStage.describeActions(); const sit = c.filter(d => d.posture.includes('sit')).map(d => d.id); return JSON.stringify({ n: c.length, sit: sit.length, sample: c.find(d => d.id === 'serve') }); })()`));
  await ev(`EGTavernStage.labMode('ambient'); true`);
  await sleep(1500);
  // 1) switch the body to llm mode: utility decisions stop
  console.log('setBrainMode', await ev(`EGTavernStage.simSetBrainMode('llm')`), await ev(`EGTavernStage.simBrainMode()`));
  await ev(`EGTavernStage.resetScene(); EGTavernStage.labMode('ambient'); EGTavernStage.simSetBrainMode('llm'); true`);
  await sleep(600);
  console.log('llm idle +1s', JSON.stringify(await st()));
  await sleep(5000);
  const idle = await st(); console.log('llm idle +6s', JSON.stringify(idle));
  await shot('mind_01_llm_idle');
  // 2) directive: Mira walks with a tray, greets Igan, serves, nods, goes to the bar and works
  const r = await ev(`EGTavernStage.simPerform('mira', { intent: 'greet Igan and bring his stew', label: 'serving Igan', priority: 6, ttl: 40, steps: [
    { op: 'go_to', anchor: 'tableA_side', gait: 'walk_tray', speed: 1.15 },
    { op: 'say', text: 'Evening, Igan. Stew and an ale?', target: 'igan', volume: 'public' },
    { op: 'act', action: 'serve', dur: 1.4, face: 'igan' },
    { op: 'emote', name: 'nod', target: 'igan' },
    { op: 'go_to', zone: 'bar_front', gait: 'walk_tray', speed: 1.15 },
    { op: 'act', action: 'work', dur: 1.6, face: 90 }
  ] })`);
  console.log('perform', JSON.stringify(r));
  let bubble = null, modesSeen = new Set(), traySeen = false, done = null, notes = 0;
  for (let i = 0; i < 44; i++) {
    await sleep(500);
    const info = await ev(`(() => { const s = EGTavernStage.sim(); const a = s.actors.get('mira'); return { t: +s.time.toFixed(1), mode: a.mode, walk: a.walking, gait: a.gait, act: a.activity, label: a.label, ov: a.overlay && (a.overlay.kind + ':' + a.overlay.action), plan: a.plan && a.plan.intent, last: a.lastResult && (a.lastResult.ok + ':' + a.lastResult.label + ':' + (a.lastResult.code || '')), q: EGTavernStage.speechQueue(), x: +a.x.toFixed(2), z: +a.z.toFixed(2), props: (EGTavernStage.world().choreo ? '' : '') }; })()`);
    modesSeen.add(info.walk ? 'walk:' + (info.gait || 'walk') : info.mode);
    if (info.ov) modesSeen.add(info.ov);
    if (info.walk && info.gait === 'walk_tray') traySeen = true;
    const lb = info.q.lab.find(b => b.actor === 'mira' && /Evening, Igan/.test(b.text)); if (lb && !bubble) { bubble = lb.text; await shot('mind_02_mira_greet'); }
    if (info.last && info.last.startsWith('true')) { done = info; break; }
  }
  console.log('mira plan: bubble=' + JSON.stringify(bubble), 'traySeen=' + traySeen, 'modes=' + [...modesSeen].join(','), 'done=' + JSON.stringify(done && { t: done.t, last: done.last, x: done.x, z: done.z }));
  await shot('mind_03_mira_after');
  console.log('percepts mira (last 6):', await ev(`JSON.stringify(EGTavernStage.simObserveMind('mira', 0).percepts.slice(-6).map(p => p.kind + ':' + p.salience + ':' + p.summary))`));
  // 3) percept -> directive loop ("mock mind" in page): Bram hears his name and answers through the same body API
  await ev(`(() => {
    const sim = EGTavernStage.sim();
    window.__mindSince = { bram: sim.observeForMind('bram', 0).lastSeq };
    window.__mindLoop = setInterval(() => {
      const s = EGTavernStage.sim(); if (!s || s.brainMode === 'offline') return;
      const om = s.observeForMind('bram', window.__mindSince.bram); if (!om) return;
      for (const p of om.percepts) {
        window.__mindSince.bram = Math.max(window.__mindSince.bram, p.seq);
        if (p.kind === 'sound' && p.data && p.data.text && /Bram/.test(p.data.text) && !window.__bramReplied) {
          window.__bramReplied = true;
          const a = s.actors.get('bram');
          EGTavernStage.simPerform('bram', { intent: 'answer Mira', priority: 6, ttl: 8, steps: [
            { op: 'face', actor: 'mira' },
            { op: 'say', text: 'Coming right up, Mira.', target: 'mira', volume: 'public' },
            { op: 'emote', name: 'nod' },
            { op: 'act', action: 'pour', dur: 2.2, face: 90 }
          ] });
        }
      }
    }, 150);
  })(); true`);
  // Mira calls Bram from the bar side
  await ev(`EGTavernStage.simPerform('mira', { intent: 'call the order', priority: 6, steps: [{ op: 'go_to', anchor: 'bar_front_2' }, { op: 'say', text: 'Bram! One stew and an ale for Igan.', target: 'bram', volume: 'shout' }] }); true`);
  let reply = null, bramState = null;
  for (let i = 0; i < 30; i++) {
    await sleep(400);
    const info = await ev(`(() => { const s = EGTavernStage.sim(); const b = s.actors.get('bram'); return { q: EGTavernStage.speechQueue(), intent: b.plan && b.plan.intent, mode: b.mode, act: b.activity, replied: !!window.__bramReplied, bPer: s.observeForMind('bram', 0).percepts.slice(-4).map(p => p.kind + ':' + p.summary) }; })()`);
    const rb = info.q.lab.find(b => b.actor === 'bram' && /Coming right up/.test(b.text));
    if (rb) { reply = rb.text; bramState = info; await shot('mind_04_bram_reply'); break; }
  }
  console.log('mock-mind loop: reply=' + JSON.stringify(reply), 'bram=' + JSON.stringify(bramState && { intent: bramState.intent, mode: bramState.mode, act: bramState.act, bPer: bramState.bPer }));
  await sleep(3500);
  console.log('bram after reply:', await ev(`JSON.stringify((() => { const b = EGTavernStage.sim().actors.get('bram'); return { mode: b.mode, last: b.lastResult && b.lastResult.label + ':' + b.lastResult.ok }; })())`));
  // 4) model hooks: explicit rig play/overlay + clear
  console.log('modelPlay', await ev(`EGTavernStage.modelPlay('elyra', 'juggle', { dur: 1.6 })`), await ev(`JSON.stringify(EGTavernStage.world().model.active('elyra'))`));
  await sleep(500); console.log('elyra during modelPlay:', await ev(`JSON.stringify((() => { const e = EGTavernStage.sim().actors.get('elyra'); const ch = EGTavernStage.sim().choreo({}, 'elyra', {}, 0, 0); return { simMode: e.mode, choreoMode: ch.mode, overlay: EGTavernStage.world().model.active('elyra') }; })())`));
  await shot('mind_05_model_play');
  await sleep(1600); console.log('modelPlay after dur:', await ev(`JSON.stringify(EGTavernStage.world().model.active('elyra'))`), 'simPlayOverlay', await ev(`EGTavernStage.simPlayOverlay('igan', 'laugh', 1.2, 'emote')`), 'igan choreo', await ev(`EGTavernStage.sim().choreo({}, 'igan', {}, 0, 0).mode`));
  // 5) flinch reflex pauses the plan, then resumes (bram pours; shake)
  await ev(`EGTavernStage.simStimulus({ type: 'shake', intensity: 0.6 }); true`);
  await sleep(120); console.log('after shake:', await ev(`JSON.stringify((() => { const s = EGTavernStage.sim(); return s.activeActors().map(a => a.id + ':' + a.overlay + ':' + a.mode); })())`));
  // 6) fire in llm mode: notice percepts, no template barks, evacuation, then reset + offline demo resumes
  await ev(`window.__bramReplied = false; EGTavernStage.startFire(); true`);
  await sleep(2500);
  console.log('fire +2.5s:', await ev(`JSON.stringify((() => { const s = EGTavernStage.sim(); return { acts: s.activeActors().map(a => a.id + ':' + (a.overlay ? a.overlay.kind + ':' : '') + a.mode + ':' + (a.intent || '')), bubbles: EGTavernStage.speechQueue().lab.length, sayEv: 0 }; })())`));
  await shot('mind_06_fire');
  await sleep(9000);
  console.log('fire +11.5s:', JSON.stringify(await st()));
  await ev(`clearInterval(window.__mindLoop); EGTavernStage.resetScene(); EGTavernStage.labMode('ambient'); EGTavernStage.simSetBrainMode('offline'); true`);
  await sleep(9000);
  console.log('offline again +9s:', JSON.stringify(await st()));
  await shot('mind_07_offline_again');
  const perf = await ev(`(() => { const d = EGTavernStage.debug(); return { fps: +d.fps.toFixed(1), splats: d.splats, worldCount: d.worldCount }; })()`);
  console.log('perf', JSON.stringify(perf));
  console.log('errors', logs.length ? logs.slice(0, 6) : 'none');
  ws.close();
}
main().catch(e => { console.error('ERR', e.message); process.exitCode = 1; }).finally(async () => { try { ws && ws.close(); } catch {} try { chrome.kill(); } catch {} await sleep(200); try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {} process.exit(process.exitCode || 0); });
