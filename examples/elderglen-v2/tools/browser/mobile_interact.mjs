// Mobile interaction audit: gestures, lab actions, overlays, layout bounds.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'; const PORT = 9381;
const OUT = 'C:/Users/Рђ/AppData/Local/Temp/opencode/shots/mobile/interact'; fs.mkdirSync(OUT, { recursive: true });
const VW = Number(process.argv[2] || 390), VH = Number(process.argv[3] || 844);
const profileDir = path.join(os.tmpdir(), 'eg-interact-' + Date.now()); fs.mkdirSync(profileDir, { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', '--mute-audio', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profileDir}`, '--no-first-run', '--no-default-browser-check', '--window-size=' + VW + ',' + VH, '--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-software-rasterizer', '--enable-webgl', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const ok = (name, cond, detail = '') => { results.push({ name, pass: !!cond, detail }); console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail ? ' вЂ” ' + detail : '')); };
let ws, send, ev, logs = [], id = 0; const pending = new Map();
async function main() {
  for (let i = 0; i < 60; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(250); } }
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const page = targets.find(t => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)); else if (m.method === 'Runtime.consoleAPICalled' && /error/i.test(m.params.type)) logs.push('ERR ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 300)); };
  send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  ev = async (expression, awaitPromise = true) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise, timeout: 600000 }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
  const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.data, 'base64')); };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: VW, height: VH, deviceScaleFactor: 2, mobile: true, screenWidth: VW, screenHeight: VH });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  await send('Page.navigate', { url: 'http://127.0.0.1:8790/' });
  for (let i = 0; i < 250; i++) { if (await ev(`!!(window.EGTavernStage && document.getElementById('tavern-lab-open'))`).catch(() => false)) break; await sleep(150); }
  await sleep(500);
  ok('start: no horizontal overflow', await ev(`document.documentElement.scrollWidth <= innerWidth + 1`));
  const startInfo = await ev(`(() => { const b = document.getElementById('tavern-lab-open').getBoundingClientRect(); const s = document.getElementById('start-screen'); return { labVisible: b.top >= 0 && b.bottom <= innerHeight + 1, scrollH: s.scrollHeight, clientH: s.clientHeight, inputFont: getComputedStyle(document.getElementById('f-god')).fontSize }; })()`);
  ok('start: lab entry visible without scrolling', startInfo.labVisible, JSON.stringify(startInfo));
  ok('start: inputs >=16px (no iOS zoom)', parseFloat(startInfo.inputFont) >= 16, startInfo.inputFont);
  await ev(`document.getElementById('tavern-lab-open').click(); true`);
  for (let i = 0; i < 300; i++) { const d = await ev(`(() => { try { const d = window.EGTavernStage.debug(); return d.ready && d.lab.active; } catch { return false; } })()`).catch(() => false); if (d) break; await sleep(150); }
  await sleep(600);
  const labBox = await ev(`(() => { const r = s => { const el = document.querySelector(s); const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom) }; }; const p = document.querySelector('.eg-lab-panel'); return { overflow: document.documentElement.scrollWidth <= innerWidth + 1, top: r('.eg-lab-top'), mount: r('#tavern-lab-mount'), panel: r('.eg-lab-panel'), panelScrollable: p.scrollHeight > p.clientHeight + 10, panelPos: getComputedStyle(p).position }; })()`);
  ok('lab: no horizontal overflow', labBox.overflow);
  ok('lab: bottom-sheet layout (panel in normal flow, scrollable)', labBox.panelPos === 'relative' && labBox.panelScrollable && labBox.mount.bottom <= labBox.panel.y + 2, JSON.stringify(labBox.panel));
  // touch orbit drag on stage
  const stage = labBox.mount; const cx = stage.x + stage.w / 2, cy = stage.y + stage.h / 2;
  const yaw0 = await ev(`window.EGTavernStage.getCam().yaw`);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1, radiusX: 4, radiusY: 4, force: 1 }] });
  for (let k = 1; k <= 5; k++) { await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + k * 12, y: cy, id: 1, radiusX: 4, radiusY: 4, force: 1 }] }); await sleep(16); }
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(120);
  const yaw1 = await ev(`window.EGTavernStage.getCam().yaw`);
  ok('lab: one-finger touch orbits camera', Math.abs(yaw1 - yaw0) > 0.03, `yaw ${yaw0.toFixed(3)} -> ${yaw1.toFixed(3)}`);
  // pinch zoom
  const dist0 = await ev(`window.EGTavernStage.getCam().dist`);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - 35, y: cy, id: 11, radiusX: 4, radiusY: 4, force: 1 }, { x: cx + 35, y: cy, id: 12, radiusX: 4, radiusY: 4, force: 1 }] });
  for (let k = 1; k <= 4; k++) { await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - 35 - k * 15, y: cy, id: 11, radiusX: 4, radiusY: 4, force: 1 }, { x: cx + 35 + k * 15, y: cy, id: 12, radiusX: 4, radiusY: 4, force: 1 }] }); await sleep(16); }
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(150);
  const dist1 = await ev(`window.EGTavernStage.getCam().dist`);
  ok('lab: pinch-out zooms camera in', dist1 < dist0 - 0.3, `dist ${dist0.toFixed(2)} -> ${dist1.toFixed(2)}`);
  await ev(`document.getElementById('eg-lab-reset-cam').click(); true`); await sleep(150);
  // choose Bram + Sneak
  await ev(`document.querySelector('#eg-lab-actors button[data-actor="bram"]').click(); document.querySelector('#eg-lab-actions button[data-action="sneak"]').click(); true`);
  await sleep(500);
  const labState = await ev(`(() => { const d = window.EGTavernStage.debug(); const b = document.querySelector('#eg-lab-actions button[data-action="sneak"]'); const cur = document.getElementById('eg-lab-current'); return { bram: d.lab.current.bram, mira: d.lab.current.mira, actor: d.lab.actor, btnOn: b.classList.contains('on'), cur: cur.textContent }; })()`);
  ok('lab: actor/action selection updates scene + UI', labState.bram === 'sneak' && labState.actor === 'bram' && labState.btnOn && /Sneak/.test(labState.cur), JSON.stringify(labState));
  await shot('01_lab_sneak');
  // isolated view toggle
  await ev(`document.querySelector('#eg-lab-view button[data-view="studio"]').click(); true`); await sleep(1800);
  const iso = await ev(`(() => { const b = document.querySelector('#eg-lab-view button[data-view="studio"]'); return { on: b.classList.contains('on'), ready: window.EGTavernStage.debug().ready }; })()`);
  ok('lab: isolated black toggle works', iso.on && iso.ready, JSON.stringify(iso));
  await shot('02_lab_isolated');
  await ev(`document.querySelector('#eg-lab-view button[data-view="room"]').click(); true`); await sleep(450);
  // close lab
  await ev(`document.getElementById('eg-lab-close').click(); true`); await sleep(250);
  ok('lab: closes back to start screen', await ev(`document.getElementById('tavern-lab').classList.contains('hidden') && !document.getElementById('start-screen').classList.contains('hidden')`));
  // game screen
  await ev(`(async () => { await window.__elderglenV2.continueSession('eg2-0053425d42'); return true; })()`);
  for (let i = 0; i < 400; i++) { const d = await ev(`(() => { try { const d = window.EGTavernStage.debug(); return d.ready && d.running; } catch { return false; } })()`).catch(() => false); if (d) break; await sleep(150); }
  await sleep(900);
  const gameBox = await ev(`(() => { const r = s => { const el = document.querySelector(s); const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom) }; }; return { overflow: document.documentElement.scrollWidth <= innerWidth + 1, topbar: r('#topbar'), actions: r('.top-actions'), hud: r('.hud-left'), label: r('#scene-label'), bottom: r('#bottom-ui'), form: r('#action-form'), inputFont: getComputedStyle(document.getElementById('action-input')).fontSize }; })()`);
  ok('game: no horizontal overflow', gameBox.overflow);
  ok('game: single-row topbar (height <= 76)', gameBox.topbar.h <= 76, `h=${gameBox.topbar.h}`);
  ok('game: scene label clears topbar', gameBox.label.y >= gameBox.topbar.h - 2, `${gameBox.label.y} vs ${gameBox.topbar.h}`);
  ok('game: input 16px (no iOS zoom)', parseFloat(gameBox.inputFont) >= 16, gameBox.inputFont);
  await shot('03_game');
  // tap character -> tooltip bottom sheet
  const hit = await ev(`(() => { const h = window.__elderglenV2.stageHotspots()[0]; return h ? { id: h.id, x: Math.round(h.x), y: Math.round(h.y) } : null; })()`);
  ok('game: character hotspot found', !!hit, JSON.stringify(hit));
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: hit.x, y: hit.y, id: 1, radiusX: 2, radiusY: 2, force: 1 }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(350);
  const tipBox = await ev(`(() => { const el = document.getElementById('eg-tip'); const b = el.getBoundingClientRect(); return { hidden: el.classList.contains('hidden'), expanded: el.classList.contains('expanded'), x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom), right: Math.round(b.right), vw: innerWidth, vh: innerHeight }; })()`);
  ok('game: tapping character opens pinned card sheet inside viewport', !tipBox.hidden && tipBox.expanded && tipBox.x >= 0 && tipBox.right <= tipBox.vw && tipBox.bottom <= tipBox.vh, JSON.stringify(tipBox));
  await shot('04_tip');
  // full dossier modal
  await ev(`document.querySelector('#eg-tip [data-tip-dossier]').click(); true`); await sleep(400);
  const modalBox = await ev(`(() => { const m = document.getElementById('modal'); const s = m.querySelector('.sheet'); const b = s.getBoundingClientRect(); return { open: !m.classList.contains('hidden'), x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom), right: Math.round(b.right), vw: innerWidth, vh: innerHeight }; })()`);
  ok('game: dossier modal fits inside viewport', modalBox.open && modalBox.x >= 0 && modalBox.right <= modalBox.vw && modalBox.bottom <= modalBox.vh, JSON.stringify(modalBox));
  await shot('05_dossier');
  await ev(`document.getElementById('modal-close').click(); true`); await sleep(250);
  // speech bubbles non-overlap
  await ev(`window.__elderglenV2.speechShow([{id:'mira',name:'Mira',line:'Another round, and mind the sticky patch by the hearth.'},{id:'bram',name:'Bram',line:'I saw nothing. I was polishing the same tankard all evening.'}],{duration:20000}); true`);
  await sleep(700);
  const bub = await ev(`(() => { const els = [...document.querySelectorAll('.speech-bubble')]; const rs = els.map(e => { const b = e.getBoundingClientRect(); return { id: e.dataset.char, x: Math.round(b.x), y: Math.round(b.y), r: Math.round(b.right), b: Math.round(b.bottom) }; }); let overlap = false; for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const A = rs[i], B = rs[j]; if (A.x < B.r && B.x < A.r && A.y < B.b && B.y < A.b) overlap = true; } return { rs, overlap, inside: rs.every(r => r.x >= 0 && r.r <= innerWidth && r.y >= 0 && r.b <= innerHeight) }; })()`);
  ok('game: speech bubbles avoid each other and stay on screen', bub.rs.length === 2 && !bub.overlap && bub.inside, JSON.stringify(bub.rs));
  await shot('06_speech');
  // log hides speech bubbles
  await ev(`document.getElementById('btn-log').click(); true`); await sleep(300);
  ok('game: log drawer hides speech layer', await ev(`getComputedStyle(document.getElementById('speech-layer')).visibility === 'hidden'`));
  await ev(`document.getElementById('log-close').click(); true`); await sleep(200);
  ok('game: closing log restores speech layer', await ev(`getComputedStyle(document.getElementById('speech-layer')).visibility === 'visible'`));
  // bag: select item triggers detail scroll on mobile
  await ev(`document.getElementById('btn-bag').click(); true`); await sleep(400);
  const scroll0 = await ev(`document.querySelector('.pack-body').scrollTop`);
  await ev(`(() => { const b = document.querySelector('#bag-body [data-bagkey]'); if (b) { b.click(); } return !!b; })()`); await sleep(700);
  const bagState = await ev(`(() => { const body = document.querySelector('.pack-body'); const card = document.querySelector('#bag-body .pk-card'); const cb = card.getBoundingClientRect(); const bb = body.getBoundingClientRect(); return { scroll: body.scrollTop, cardTop: Math.round(cb.top), bodyTop: Math.round(bb.top), bodyBottom: Math.round(bb.bottom), cardVisible: cb.top < bb.bottom && cb.bottom > bb.top }; })()`);
  ok('game: selecting bag item reveals detail card on mobile', bagState.scroll > scroll0 || bagState.cardVisible, JSON.stringify(bagState));
  await shot('07_bag_detail');
  await ev(`document.getElementById('bag-close').click(); true`); await sleep(200);
  // chapter card
  await ev(`window.__elderglenV2.showChapter({ number: 2, title: 'A Debt Comes Due', summary: 'The tavern settles into an uneasy quiet. Behind the bar, Bram counts the same coins twice while Mira watches the door.', highlights: ['A clue was entered into the casebook', 'Bram remembers who paid with silver'], teaser: 'By dawn, someone will be missing.' }); true`); await sleep(300);
  const chBox = await ev(`(() => { const c = document.getElementById('chapter-card'); const s = c.querySelector('.sheet'); const b = s.getBoundingClientRect(); return { open: !c.classList.contains('hidden'), x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom), right: Math.round(b.right), vw: innerWidth, vh: innerHeight }; })()`);
  ok('game: chapter sheet fits inside viewport', chBox.open && chBox.x >= 0 && chBox.right <= chBox.vw && chBox.bottom <= chBox.vh && chBox.y >= 0, JSON.stringify(chBox));
  await shot('08_chapter');
  await ev(`document.getElementById('chapter-card').classList.add('hidden'); true`);
  console.log('console errors:', logs.length ? logs.slice(0, 8) : 'none');
  ok('no console errors', logs.length === 0);
  const failed = results.filter(r => !r.pass);
  console.log(`SUMMARY ${results.length - failed.length}/${results.length} passed`);
  ws.close();
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { try { ws && ws.close(); } catch {} try { chrome.kill(); } catch {} await sleep(200); try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {} process.exit(process.exitCode || 0); });
