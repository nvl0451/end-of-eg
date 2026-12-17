// Desktop UI-flow probe: Lab buttons (Living sim / Fire starts / Reset scene / venues) + game FIRE cue + speech barks.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'; const PORT = 9434;
const outDir = 'C:/Users/А/AppData/Local/Temp/opencode/shots/living_ui'; fs.mkdirSync(outDir, { recursive: true });
const profileDir = path.join(os.tmpdir(), 'eg-lui-' + Date.now()); fs.mkdirSync(profileDir, { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', '--mute-audio', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profileDir}`, '--no-first-run', '--window-size=1280,800', '--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-software-rasterizer', '--enable-webgl', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let ws, send, ev, id = 0; const pending = new Map(); const logs = [];
async function main() {
  for (let i = 0; i < 80; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(200); } }
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const page = targets.find(t => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)); else if (m.method === 'Runtime.consoleAPICalled' && /error/i.test(m.params.type)) logs.push('ERR ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 400)); };
  send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  ev = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, timeout: 600000 }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
  const shot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(outDir, name + '.png'), Buffer.from(s.data, 'base64')); console.log('shot', name); };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false, screenWidth: 1280, screenHeight: 800 });
  await send('Page.navigate', { url: 'http://127.0.0.1:8790/' });
  for (let i = 0; i < 400; i++) { if (await ev(`!!(window.EGLiving && window.EGTavernStage && document.getElementById('tavern-lab-open'))`).catch(() => false)) break; await sleep(50); }
  await ev(`document.getElementById('tavern-lab-open').click(); true`);
  for (let i = 0; i < 900; i++) { const d = await ev(`(() => { try { const d = window.EGTavernStage.debug(); return d.ready && d.lab.active; } catch { return false; } })()`).catch(() => false); if (d) break; await sleep(50); }
  await sleep(800);
  // click Living sim, wait, click Fire starts
  await ev(`document.querySelector('#eg-lab-modes button[data-mode="ambient"]').click(); true`);
  await sleep(3000);
  console.log('mode', await ev(`JSON.stringify({ mode: EGTavernStage.debug().lab.mode, sim: !!EGTavernStage.sim(), actors: EGTavernStage.sim().activeActors().map(a => a.id), venue: EGTavernStage.sim().venueId })`));
  await ev(`document.querySelector('[data-fx="fire"]').click(); true`);
  await sleep(4000); await shot('ui_01_fire');
  console.log('fire', await ev(`JSON.stringify(EGTavernStage.simSnapshot().fire) + ' outside=' + EGTavernStage.simSnapshot().actors.filter(a=>a.outside).length`));
  // reset scene via button
  await ev(`document.querySelector('[data-fx="resetworld"]').click(); true`);
  await sleep(1200);
  console.log('after reset', await ev(`JSON.stringify({ objs: Object.keys(EGTavernStage.simSnapshot().objects).length, outside: EGTavernStage.simSnapshot().actors.filter(a=>a.outside).length, venue: EGTavernStage.sim().venueId })`));
  // venue buttons
  await ev(`document.querySelector('#eg-lab-venues button[data-venue="fight_club"]').click(); true`);
  await sleep(5000); await shot('ui_02_club');
  console.log('club', await ev(`JSON.stringify({ venue: EGTavernStage.sim().venueId, mode: EGTavernStage.debug().lab.mode, phase: EGTavernStage.simSnapshot().match.phase, parts: Object.keys(EGTavernStage.world().stageFx.parts), want: EGTavernStage.debug().camera })`));
  await ev(`document.querySelector('#eg-lab-venues button[data-venue="tavern"]').click(); true`);
  await sleep(1200);
  console.log('tavern again', await ev(`JSON.stringify({ venue: EGTavernStage.sim().venueId, parts: Object.keys(EGTavernStage.world().stageFx.parts) })`));
  // close lab, continue saved session, trigger game FIRE cue
  await ev(`document.getElementById('eg-lab-close').click(); true`); await sleep(400);
  await ev(`window.__elderglenV2.continueSession("eg2-0053425d42")`);
  for (let i = 0; i < 600; i++) { const d = await ev(`(() => { try { const d = EGTavernStage.debug(); return d.ready && d.game.tavern && !d.lab.active; } catch { return false; } })()`).catch(() => false); if (d) break; await sleep(100); }
  await sleep(1200);
  console.log('game', await ev(`JSON.stringify({ actors: EGTavernStage.debug().game.actors, sim: EGTavernStage.simSnapshot().actors.filter(a=>a.active).map(a=>a.id+':'+a.role) })`));
  await ev(`EGTavernStage.applyCue({ type: 'FIRE' }); true`);
  await sleep(2500); await shot('ui_03_game_fire1');
  console.log('speech1', await ev(`Array.from(document.querySelectorAll('#speech-layer .speech-bubble')).map(e => e.textContent).join(' | ')`));
  await sleep(3500); await shot('ui_04_game_fire2');
  console.log('speech2', await ev(`Array.from(document.querySelectorAll('#speech-layer .speech-bubble')).map(e => e.textContent).join(' | ')`));
  console.log('game fire', await ev(`JSON.stringify({ fire: EGTavernStage.simSnapshot().fire, actors: EGTavernStage.simSnapshot().actors.filter(a=>a.active).map(a=>a.id+':'+(a.outside?'OUT':a.intent||a.mode)), burning: Object.entries(EGTavernStage.simSnapshot().objects).map(([k,v])=>k+':'+v.state[0]).join(' ') })`));
  await sleep(5000); await shot('ui_05_game_fire3');
  console.log('game fire later', await ev(`JSON.stringify({ outside: EGTavernStage.simSnapshot().actors.filter(a=>a.active&&a.outside).map(a=>a.id), speech: Array.from(document.querySelectorAll('#speech-layer .speech-bubble')).map(e => e.textContent).join(' | '), running: EGTavernStage.debug().running, hotspots: (EGTavernStage.world().getHotspots? EGTavernStage.world().getHotspots().filter(h=>h.kind==='char').length : -1) })`));
  console.log('errors', logs.length ? logs.slice(0, 6) : 'none');
  ws.close();
}
main().catch(e => { console.error('ERR', e.message); process.exitCode = 1; }).finally(async () => { try { ws && ws.close(); } catch {} try { chrome.kill(); } catch {} await sleep(200); try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {} process.exit(process.exitCode || 0); });
