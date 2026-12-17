// Desktop steady-state frame pacing probe: usage node probe_deskperf.mjs <label> <cfgJson> [seconds=8] [VW=1440] [VH=900]
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'; const PORT = 9435;
const label = process.argv[2] || 'desk', cfg = JSON.parse(process.argv[3] || '{}'), secs = Number(process.argv[4] || 8), VW = Number(process.argv[5] || 1440), VH = Number(process.argv[6] || 900);
const profileDir = path.join(os.tmpdir(), 'eg-dp-' + Date.now()); fs.mkdirSync(profileDir, { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', '--mute-audio', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profileDir}`, '--no-first-run', '--window-size=' + VW + ',' + VH, '--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-software-rasterizer', '--enable-webgl', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeOcclusion', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let ws, send, ev, id = 0; const pending = new Map(); const logs = [];
async function main() {
  for (let i = 0; i < 80; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(200); } }
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const page = targets.find(t => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)); };
  send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  ev = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, timeout: 600000 }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
  await send('Page.enable'); await send('Runtime.enable');
  if (process.env.INJECT_CAST) await send('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(process.env.INJECT_CAST, 'utf8') });
  await send('Emulation.setDeviceMetricsOverride', { width: VW, height: VH, deviceScaleFactor: 1, mobile: false, screenWidth: VW, screenHeight: VH });
  await send('Page.navigate', { url: 'http://127.0.0.1:8790/' });
  for (let i = 0; i < 400; i++) { if (await ev(`!!(window.EGTavernStage && document.getElementById('tavern-lab-open'))`).catch(() => false)) break; await sleep(50); }
  if (Object.keys(cfg).length) await ev(`window.EGGraphics.set(${JSON.stringify(cfg)}); true`);
  await ev(`document.getElementById('tavern-lab-open').click(); true`);
  for (let i = 0; i < 800; i++) { const d = await ev(`(() => { try { const d = window.EGTavernStage.debug(); return d.ready && d.lab.active; } catch { return false; } })()`).catch(() => false); if (d) break; await sleep(50); }
  await sleep(2000);
  const r = await ev(`(async () => { const d = []; let last = performance.now(); const end = last + ${secs * 1000}; const longs = []; const t0 = last; await new Promise(res => { function f(now) { const dt = now - last; d.push(dt); if (dt > 20) longs.push([Math.round(now - t0), +dt.toFixed(1)]); last = now; if (now >= end) res(); else requestAnimationFrame(f); } requestAnimationFrame(f); }); d.shift(); const s = d.slice().sort((a, b) => a - b); const avg = d.reduce((a, b) => a + b, 0) / d.length; return { frames: d.length, secs: ${secs}, fps: +(1000 / avg).toFixed(2), avgMs: +avg.toFixed(2), p50: +s[s.length >> 1].toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2), p99: +s[Math.floor(s.length * 0.99)].toFixed(2), max: +s[s.length - 1].toFixed(2), longs: longs.slice(0, 14), longCount: longs.length }; })()`);
  const info = await ev(`(() => { const d = window.EGTavernStage.debug(); const st = window.EGGraphics.state; const at = window.EGGraphics.pixels(); const ar = window.EGGraphics.artPixels(); return { state: st, pixels: at, art: ar, gl: [document.querySelector('.eg-tav-gl').width, document.querySelector('.eg-tav-gl').height], splats: window.EGTavernStage.world().count, fps: d.fps }; })()`);
  console.log(label, JSON.stringify({ frame: r, info }));
  console.log('errors', logs.length ? logs.slice(0, 3) : 'none');
  ws.close();
}
main().catch(e => { console.error('ERR', e.message); process.exitCode = 1; }).finally(async () => { try { ws && ws.close(); } catch {} try { chrome.kill(); } catch {} await sleep(200); try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {} process.exit(process.exitCode || 0); });
