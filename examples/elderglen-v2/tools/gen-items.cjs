// Regenerates public/item-icons.js (100 items) and an HTML preview in the OS temp dir.
// Run: node tools/gen-items.cjs
// Generates 100 hand-crafted 16x16 pixel-art item sprites for Elderglen's inventory.
const fs = require('fs'); const path = require('path'); const os = require('os'); const { pathToFileURL } = require('url');
const W = 16, H = 16;
const G = () => Array.from({ length: H }, () => Array(W).fill('.'));
const P = (g, x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c; };
const R = (g, x, y, w, h, c) => { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) P(g, xx, yy, c); };
const brush = (g, x, y, c, w) => { const a = Math.floor(w / 2), b = a + (w % 2 ? 0 : 1); for (let yy = y - a; yy < y - a + w; yy++) for (let xx = x - a; xx < x - a + w; xx++) P(g, xx, yy, c); };
const line = (g, x0, y0, x1, y1, c, w = 1) => {
  let dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1, err = dx + dy;
  for (;;) { brush(g, x0, y0, c, w); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
};
const poly = (g, pts, c) => {
  let minY = Infinity, maxY = -Infinity; for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5; let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1]; if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside; }
    if (inside) P(g, x, y, c);
  }
};
const ell = (g, cx, cy, rx, ry, c) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) P(g, x, y, c); } };
const dia = (g, cx, cy, r, c) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.abs(x - cx) + Math.abs(y - cy) <= r) P(g, x, y, c); };
const mirror = g => { for (let y = 0; y < H; y++) for (let x = 0; x < 8; x++) if (g[y][x] !== '.') g[y][15 - x] = g[y][x]; return g; };
const outline = (g, c = 'K') => {
  const add = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (g[y][x] !== '.') continue;
    if ((x > 0 && g[y][x - 1] !== '.' && g[y][x - 1] !== c) || (x < W - 1 && g[y][x + 1] !== '.' && g[y][x + 1] !== c) || (y > 0 && g[y - 1][x] !== '.' && g[y - 1][x] !== c) || (y < H - 1 && g[y + 1][x] !== '.' && g[y + 1][x] !== c)) add.push([x, y]);
  }
  for (const [x, y] of add) g[y][x] = c; return g;
};
const rows = g => g.map(r => r.join(''));
const done = g => rows(outline(g));

const items = [];
const add = (id, name, category, keywords, draw) => { const g = draw(); items.push({ id: 'it_' + id, name, category, keywords, art: done(g) }); };

/* ============================== WEAPONS ============================== */
function sword(o) {
  const g = G(); const len = o.len || 6, w = o.w || 3, blade = o.blade || 'S', edge = o.edge || 'W', shade = o.shade || 's', guard = o.guard || 'G', grip = o.grip || 'N', pommel = o.pommel || 'h';
  const pt = k => [12 - k, 2 + k];
  for (let k = 0; k <= len; k++) {
    const [x, y] = pt(k); brush(g, x, y, blade, w);
  }
  for (let k = 1; k <= len - 1; k++) {
    const [x, y] = pt(k);
    if (w >= 3) { P(g, x + Math.floor(w / 2), y - Math.floor(w / 2), edge); P(g, x - Math.floor(w / 2), y + Math.floor(w / 2), shade); }
  }
  const [tipx, tipy] = pt(0); if (o.tip !== false) P(g, tipx, tipy - 1, edge);
  const [gx, gy] = pt(len + 1);
  for (let t = -2; t <= 2; t++) { P(g, gx + t, gy + t - 1, guard); P(g, gx + t, gy + t, guard); }
  if (o.basket) { for (const [dx, dy] of [[2, -1], [3, 0], [3, 1], [2, 2], [1, 3], [0, 3], [-1, 2], [4, 2]]) P(g, gx + dx, gy + dy, guard); P(g, gx + 2, gy, 'h'); }
  const [r0x, r0y] = pt(len + 2), [r1x, r1y] = pt(len + 4);
  line(g, r0x, r0y, r1x, r1y, grip, w - 1 > 0 ? w - 1 : 1);
  for (let k = len + 2; k <= len + 4; k += 2) { const [x, y] = pt(k); P(g, x, y, o.wrap || 'k'); }
  const [px, py] = pt(len + 5); brush(g, px, py, pommel, 2); P(g, px, py, 'W');
  return g;
}
add('rusty_dagger', 'Rusty Dagger', 'weapon', ['rusty dagger', 'rusted knife', 'old knife', 'shiv', 'knife', 'knives', 'cleaver', 'butcher knife', 'kitchen knife', 'small knife', 'bloody knife'], () => { const g = G(); line(g, 12, 3, 8, 7, 'H', 3); P(g, 12, 3, 'b'); P(g, 11, 4, 'd'); P(g, 10, 5, 'H'); for (let t = -1; t <= 1; t++) { P(g, 7 + t, 8 + t, 'd'); P(g, 7 + t, 9 + t, 'd'); } line(g, 6, 10, 5, 11, 'N', 2); P(g, 4, 12, 'H'); return g; });
add('iron_dagger', 'Iron Dagger', 'weapon', ['iron dagger', 'dagger', 'dirk'], () => sword({ len: 4, w: 3, blade: 'S', edge: 'W', shade: 's', guard: 'H', grip: 'N', pommel: 'H' }));
add('short_sword', 'Short Sword', 'weapon', ['short sword', 'shortsword', 'gladius'], () => sword({ len: 5, w: 3, blade: 'S', edge: 'W', shade: 's', guard: 'G', grip: 'N', pommel: 'h' }));
add('longsword', 'Longsword', 'weapon', ['longsword', 'long sword', 'sword', 'blade', 'steel sword', 'silver blade'], () => sword({ len: 7, w: 3, blade: 'S', edge: 'W', shade: 's', guard: 'G', grip: 'n', pommel: 'h' }));
add('broadsword', 'Broadsword', 'weapon', ['broadsword', 'broad sword', 'battle sword'], () => sword({ len: 6, w: 5, blade: 'S', edge: 'W', shade: 's', guard: 'G', grip: 'n', pommel: 'G' }));
add('greatsword', 'Greatsword', 'weapon', ['greatsword', 'great sword', 'two-handed sword', 'claymore'], () => sword({ len: 8, w: 5, blade: 'H', edge: 'W', shade: 's', guard: 'G', grip: 'n', pommel: 'h' }));
add('rapier', 'Rapier', 'weapon', ['rapier', 'foil', 'dueling sword'], () => { const g = G(); line(g, 13, 2, 6, 9, 'W', 1); line(g, 12, 3, 6, 9, 'S', 1); P(g, 13, 2, 'W'); for (const [x, y] of [[7, 8], [8, 8], [8, 7], [9, 7], [9, 6], [7, 9], [8, 9], [8, 10]]) P(g, x, y, 'G'); P(g, 7, 10, 'h'); line(g, 6, 10, 4, 12, 'N', 2); P(g, 3, 13, 'G'); return g; });
add('scimitar', 'Scimitar', 'weapon', ['scimitar', 'curved sword', 'cutlass', 'saber'], () => { const g = G(); poly(g, [[5, 10], [6, 7], [8, 4], [11, 2], [13, 2], [13, 4], [11, 6], [10, 8], [8, 11], [7, 10]], 'S'); for (const [x, y] of [[12, 2], [13, 3], [12, 4], [11, 3], [10, 4], [9, 4], [8, 6], [7, 8], [6, 9]]) P(g, x, y, 'W'); for (const [x, y] of [[7, 9], [8, 8], [9, 6], [8, 7]]) P(g, x, y, 's'); for (let t = -1; t <= 2; t++) P(g, 5 + t, 10 + (t > 0 ? 1 : 0), 'G'); line(g, 4, 11, 2, 13, 'N', 2); P(g, 2, 14, 'h'); return g; });
function axe(o) {
  const g = G(); line(g, 3, 13, 9, 5, 'N', 2); for (let k = 0; k < 6; k += 2) P(g, 3 + k, 13 - k, 'k');
  if (o.double) {
    poly(g, [[4, 5], [7, 2], [10, 2], [10, 7], [7, 7]], o.blade || 'S'); poly(g, [[12, 3], [14, 5], [14, 9], [12, 10], [10, 7], [10, 4]], o.blade || 'S');
    for (const [x, y] of [[5, 5], [6, 3], [7, 3], [8, 3], [13, 5], [13, 7], [13, 8]]) P(g, x, y, 'W');
  } else {
    poly(g, [[7, 3], [10, 2], [13, 4], [13, 8], [10, 9], [8, 7]], o.blade || 'S');
    for (const [x, y] of [[9, 3], [10, 3], [11, 4], [12, 5], [12, 6]]) P(g, x, y, 'W');
    for (const [x, y] of [[9, 8], [10, 8]]) P(g, x, y, 's');
  }
  P(g, 9, 5, o.accent || 'G'); P(g, 9, 6, o.accent || 'G'); return g;
}
add('hand_axe', 'Hand Axe', 'weapon', ['hand axe', 'hatchet', 'axe'], () => axe({ blade: 'S', accent: 'H' }));
add('battle_axe', 'Battle Axe', 'weapon', ['battle axe', 'battleaxe', 'double axe', 'war axe'], () => axe({ double: true, blade: 'S', accent: 'G' }));
add('warhammer', 'Warhammer', 'weapon', ['warhammer', 'war hammer', 'hammer', 'maul'], () => { const g = G(); line(g, 3, 13, 9, 5, 'N', 2); for (let k = 1; k < 8; k += 3) P(g, 3 + k, 13 - k, 'n'); poly(g, [[8, 2], [14, 2], [14, 8], [9, 8], [8, 6]], 'H'); R(g, 9, 3, 4, 2, 'S'); R(g, 9, 5, 4, 2, 's'); P(g, 10, 3, 'W'); P(g, 11, 3, 'W'); R(g, 9, 4, 1, 4, 'G'); return g; });
add('mace', 'Mace', 'weapon', ['mace', 'morning star', 'spiked club'], () => { const g = G(); line(g, 3, 13, 8, 7, 'N', 2); for (let k = 0; k < 6; k += 2) P(g, 3 + k, 13 - k, 'k'); ell(g, 10, 5, 3, 3, 'H'); ell(g, 9.7, 4.7, 2, 2, 'S'); P(g, 9, 4, 'W'); for (const [x, y] of [[10, 0], [10, 1], [10, 9], [10, 10], [5, 5], [6, 5], [14, 5], [15, 5], [7, 2], [12, 7]]) P(g, x, y, 'H'); P(g, 10, 1, 'G'); return g; });
add('spear', 'Spear', 'weapon', ['spear', 'pike', 'lance'], () => { const g = G(); line(g, 1, 14, 11, 4, 'N', 2); for (let k = 0; k < 9; k += 3) P(g, 1 + k, 14 - k, 'k'); poly(g, [[10, 4], [12, 2], [14, 1], [14, 3], [12, 5], [11, 5]], 'S'); P(g, 13, 2, 'W'); P(g, 12, 3, 'W'); P(g, 10, 4, 'H'); P(g, 11, 4, 'G'); return g; });
add('halberd', 'Halberd', 'weapon', ['halberd', 'poleaxe', 'polearm'], () => { const g = G(); line(g, 1, 14, 10, 5, 'N', 2); poly(g, [[9, 3], [12, 1], [13, 2], [11, 5]], 'S'); P(g, 11, 2, 'W'); poly(g, [[8, 5], [12, 4], [13, 8], [10, 9], [8, 7]], 'S'); P(g, 11, 5, 'W'); P(g, 11, 6, 'W'); P(g, 9, 6, 'H'); P(g, 9, 7, 'G'); return g; });
add('hunting_bow', 'Hunting Bow', 'weapon', ['hunting bow', 'short bow', 'longbow', 'bow'], () => { const g = G(); for (const [x, y] of [[4, 1], [3, 2], [2, 4], [2, 6], [2, 8], [3, 11], [4, 13], [5, 14]]) { ell(g, x + .5, y + .5, 1.2, 1.2, 'N'); P(g, x, y, 'b'); } for (const [x, y] of [[3, 3], [2, 5], [2, 7], [2, 9], [3, 12]]) P(g, x, y, 'k'); line(g, 4, 2, 4, 14, 'W', 1); line(g, 4, 8, 13, 8, 'N', 1); poly(g, [[13, 8], [11, 7], [11, 9]], 'S'); P(g, 13, 8, 'W'); for (const [x, y] of [[5, 7], [6, 7], [5, 9], [6, 9]]) P(g, x, y, 'R'); return g; });
add('crossbow', 'Crossbow', 'weapon', ['crossbow', 'arbalest'], () => { const g = G(); line(g, 3, 12, 10, 5, 'N', 2); P(g, 10, 5, 'k'); line(g, 4, 5, 12, 5, 'H', 2); P(g, 4, 4, 'W'); P(g, 12, 4, 'W'); line(g, 4, 5, 8, 9, 'B', 1); line(g, 12, 5, 8, 9, 'B', 1); line(g, 6, 7, 14, 3, 'S', 1); poly(g, [[14, 3], [12, 2], [13, 1]], 'W'); P(g, 8, 3, 'G'); return g; });
add('quarterstaff', 'Quarterstaff', 'weapon', ['quarterstaff', 'staff', 'bo staff'], () => { const g = G(); line(g, 2, 13, 13, 2, 'N', 2); for (let k = 1; k < 11; k += 3) P(g, 2 + k, 13 - k, 'b'); P(g, 13, 2, 'b'); P(g, 2, 13, 'b'); P(g, 8, 7, 'k'); P(g, 9, 6, 'k'); P(g, 6, 9, 'k'); P(g, 5, 10, 'k'); return g; });
add('scythe', 'Scythe', 'weapon', ['scythe', 'reaper', 'harvest blade'], () => { const g = G(); line(g, 3, 14, 9, 5, 'N', 2); for (let k = 0; k < 7; k += 3) P(g, 3 + k, 14 - k, 'k'); poly(g, [[8, 4], [9, 2], [12, 1], [15, 1], [14, 3], [12, 3], [10, 4], [9, 5]], 'S'); for (const [x, y] of [[11, 2], [13, 2], [14, 2], [10, 3]]) P(g, x, y, 'W'); P(g, 9, 4, 's'); P(g, 9, 5, 'G'); return g; });

/* ============================== ARMOR ============================== */
const torsoBase = (g, mat, hi, sh) => {
  // symmetric left half only (x 0..7), mirrored later
  poly(g, [[3, 3], [7, 2], [7, 13], [3, 13], [2, 8], [2, 5]], mat);
  R(g, 2, 3, 3, 3, mat); // shoulder
  P(g, 3, 3, hi); P(g, 4, 3, hi); P(g, 5, 3, hi);
  P(g, 2, 4, hi); P(g, 3, 4, hi);
  R(g, 3, 12, 5, 2, sh); // skirt/fauld shadow
};
add('leather_armor', 'Leather Armor', 'armor', ['leather armor', 'leather armour', 'jerkin', 'tunic armor'], () => { const g = G(); torsoBase(g, 'N', 'b', 'n'); for (let y = 4; y <= 10; y += 2) { P(g, 4, y, 'n'); P(g, 6, y + 1, 'k'); } R(g, 3, 10, 5, 1, 'k'); P(g, 4, 10, 'G'); mirror(g); return g; });
add('studded_leather', 'Studded Leather', 'armor', ['studded leather', 'studded armor', 'reinforced leather'], () => { const g = G(); torsoBase(g, 'N', 'b', 'n'); for (const [x, y] of [[3, 5], [5, 5], [4, 7], [6, 7], [3, 9], [5, 9], [6, 4], [4, 11], [6, 11]]) P(g, x, y, 'H'); R(g, 3, 10, 5, 1, 'k'); P(g, 4, 10, 'G'); mirror(g); return g; });
add('chainmail', 'Chainmail Shirt', 'armor', ['chainmail', 'chain mail', 'mail shirt', 'hauberk'], () => { const g = G(); torsoBase(g, 'H', 'S', 's'); for (let y = 3; y <= 12; y++) for (let x = 2; x <= 7; x++) if (g[y][x] === 'H' && ((x + y) % 2 === 0)) P(g, x, y, 's'); for (let y = 4; y <= 12; y += 3) P(g, 4, y, 'S'); R(g, 3, 10, 5, 1, 'k'); P(g, 4, 10, 'G'); mirror(g); return g; });
add('iron_breastplate', 'Iron Breastplate', 'armor', ['iron breastplate', 'breastplate', 'cuirass', 'plate mail'], () => { const g = G(); torsoBase(g, 'H', 'S', 'I'); R(g, 3, 3, 5, 2, 'H'); P(g, 3, 3, 'S'); P(g, 4, 3, 'S'); R(g, 3, 5, 1, 5, 'S'); P(g, 3, 5, 'W'); P(g, 3, 6, 'W'); R(g, 5, 6, 2, 4, 'I'); P(g, 4, 8, 'G'); P(g, 4, 9, 'G'); R(g, 3, 11, 5, 1, 'G'); mirror(g); return g; });
add('plate_armor', 'Plate Armor', 'armor', ['plate armor', 'plate armour', 'full plate', 'knight armor'], () => { const g = G(); torsoBase(g, 'S', 'W', 's'); R(g, 1, 3, 4, 3, 'S'); P(g, 1, 3, 'W'); P(g, 2, 3, 'W'); P(g, 1, 4, 'W'); R(g, 1, 6, 2, 2, 'H'); P(g, 1, 5, 'G'); R(g, 3, 5, 2, 5, 'H'); P(g, 3, 6, 'W'); P(g, 3, 7, 'W'); R(g, 5, 7, 2, 3, 'G'); P(g, 6, 8, 'h'); R(g, 3, 11, 5, 2, 'H'); P(g, 4, 12, 'G'); P(g, 4, 4, 'G'); mirror(g); return g; });
function shield(shape, base, hi, lo, accent, emblem) {
  const g = G();
  if (shape === 'round') { ell(g, 8, 8, 6.5, 6.5, 'H'); ell(g, 8, 8, 5.5, 5.5, base); ell(g, 8, 8, 4.2, 4.2, accent); ell(g, 8, 8, 2.2, 2.2, 'G'); P(g, 7, 6, 'h'); for (const [x, y] of [[4, 4], [5, 3], [6, 3], [3, 6]]) P(g, x, y, hi); if (emblem) { for (const [x, y] of [[7, 7], [8, 7], [7, 8], [8, 8]]) P(g, x, y, lo); } }
  else if (shape === 'kite') { poly(g, [[3, 2], [12, 2], [12, 8], [8, 14], [3, 8]], 'H'); poly(g, [[4, 3], [11, 3], [11, 8], [8, 12], [4, 8]], base); poly(g, [[6, 3], [9, 3], [9, 8], [8, 11], [6, 8]], accent); line(g, 7, 3, 7, 11, 'G', 1); R(g, 4, 4, 2, 1, hi); P(g, 4, 5, hi); }
  else if (shape === 'tower') { poly(g, [[4, 1], [11, 1], [12, 3], [12, 13], [3, 13], [3, 3]], 'H'); poly(g, [[5, 2], [10, 2], [11, 4], [11, 12], [4, 12], [4, 4]], base); R(g, 5, 3, 2, 8, accent); R(g, 9, 3, 2, 8, accent); R(g, 4, 7, 8, 2, accent); line(g, 7, 4, 7, 11, 'G', 1); line(g, 5, 8, 10, 8, 'G', 1); P(g, 5, 4, hi); P(g, 5, 5, hi); for (const [x, y] of [[4, 4], [4, 5], [4, 6], [4, 9], [4, 10]]) P(g, x, y, hi); }
  else { ell(g, 8, 8, 5.5, 5.5, 'H'); ell(g, 8, 8, 4.5, 4.5, base); ell(g, 8, 8, 1.5, 1.5, 'G'); P(g, 7, 7, 'W'); for (const [x, y] of [[4, 4], [5, 3], [3, 6], [4, 5]]) P(g, x, y, hi); for (const [x, y] of [[11, 11], [12, 10], [10, 12]]) P(g, x, y, lo); }
  return g;
}
add('buckler', 'Buckler', 'armor', ['buckler', 'small shield', 'parrying shield'], () => shield('round', 'S', 'W', 's', 'H'));
add('round_shield', 'Round Shield', 'armor', ['round shield', 'wooden shield', 'shield'], () => shield('round', 'N', 'b', 'k', 'R', 'boss'));
add('kite_shield', 'Kite Shield', 'armor', ['kite shield', 'heater shield'], () => shield('kite', 'H', 'W', 's', 'R'));
add('tower_shield', 'Tower Shield', 'armor', ['tower shield', 'pavise', 'great shield'], () => shield('tower', 'N', 'b', 'n', 'R'));
add('iron_helmet', 'Iron Helmet', 'armor', ['iron helmet', 'helm', 'nasal helm', 'kettle hat'], () => { const g = G(); poly(g, [[8, 2], [5, 4], [4, 7], [4, 10], [12, 10], [12, 5], [10, 3]], 'H'); poly(g, [[8, 3], [6, 5], [5, 8], [5, 9], [11, 9], [11, 6], [10, 4]], 'S'); R(g, 7, 3, 2, 6, 'W'); R(g, 8, 9, 1, 5, 'S'); R(g, 5, 9, 7, 2, 'H'); P(g, 5, 9, 'S'); P(g, 5, 10, 's'); P(g, 11, 10, 's'); P(g, 8, 2, 'W'); P(g, 8, 8, 'G'); R(g, 6, 7, 1, 1, 'K'); P(g, 10, 7, 'K'); return g; });
add('steel_gauntlets', 'Steel Gauntlets', 'armor', ['steel gauntlets', 'gauntlets', 'gloves of steel', 'armored gloves'], () => { const g = G(); R(g, 4, 6, 7, 4, 'S'); R(g, 3, 10, 9, 3, 'H'); R(g, 4, 5, 2, 5, 'S'); P(g, 4, 5, 'W'); P(g, 5, 5, 'W'); for (let x = 5; x <= 10; x += 2) P(g, x, 3, 'S'); P(g, 6, 4, 'H'); P(g, 8, 4, 'H'); P(g, 10, 4, 'H'); R(g, 5, 7, 5, 1, 'H'); P(g, 6, 6, 'W'); P(g, 7, 6, 'W'); R(g, 3, 11, 9, 1, 'G'); P(g, 4, 12, 'd'); P(g, 10, 12, 'd'); P(g, 7, 12, 'h'); return g; });
add('leather_boots', 'Leather Boots', 'armor', ['leather boots', 'boots', 'worn boots'], () => { const g = G(); poly(g, [[3, 2], [6, 2], [6, 10], [8, 12], [3, 12]], 'N'); R(g, 3, 13, 5, 1, 'K'); R(g, 3, 10, 4, 1, 'n'); line(g, 4, 5, 4, 7, 'k'); P(g, 3, 3, 'b'); R(g, 2, 2, 5, 1, 'b'); poly(g, [[9, 2], [12, 2], [12, 10], [14, 12], [9, 12]], 'N'); R(g, 9, 13, 5, 1, 'K'); R(g, 9, 10, 4, 1, 'n'); line(g, 10, 5, 10, 7, 'k'); P(g, 9, 3, 'b'); R(g, 8, 2, 5, 1, 'b'); P(g, 6, 8, 'G'); P(g, 12, 8, 'G'); return g; });

/* ============================== POTIONS ============================== */
function potion(o) {
  const g = G(); const shape = o.shape || 'round'; const glass = o.glass || 'H', hi = o.hi || 'S', liquid = o.liquid || 'r', bright = o.bright || 'R', liqY = o.liqY || 7;
  // cork & neck
  R(g, 7, 1, 2, 2, 'N'); P(g, 7, 1, 'b'); R(g, 6, 3, 4, 1, 'b');
  if (shape === 'round') { ell(g, 8, 9.5, 4.6, 4.3, glass); ell(g, 8, 9.5, 3.6, 3.3, liquid); R(g, 6, 4, 4, 2, glass); R(g, 6, 6, 4, 1, liquid); ell(g, 8, 10, 3.6, 2.4, liquid); for (let y = 7; y <= 11; y++) for (let x = 4; x <= 11; x++) { const dx = (x + .5 - 8) / 4.6, dy = (y + .5 - 9.5) / 4.3; if (dx * dx + dy * dy <= 1 && y < liqY + 1) P(g, x, y, liquid); } for (const [x, y] of [[5, 6], [4, 8], [4, 9], [5, 11]]) P(g, x, y, hi); P(g, 7, 6, 'W'); P(g, 6, 7, 'W'); P(g, 7, 9, bright); P(g, 7, 10, bright); P(g, 6, 8, bright); }
  else if (shape === 'tall') { R(g, 6, 4, 4, 10, glass); R(g, 7, 4, 2, 10, liquid); R(g, 6, 9, 1, 4, bright); R(g, 6, 5, 1, 3, hi); P(g, 7, 6, 'W'); R(g, 6, 12, 4, 2, liquid); P(g, 7, 13, bright); }
  else if (shape === 'square') { R(g, 5, 4, 6, 10, glass); R(g, 6, 5, 4, 8, liquid); R(g, 5, 5, 1, 3, hi); P(g, 6, 6, 'W'); R(g, 6, 8, 4, 1, bright); P(g, 8, 10, bright); R(g, 5, 13, 6, 1, glass); }
  else if (shape === 'bomb') { ell(g, 8, 10, 4.2, 4.2, 'I'); ell(g, 8, 10, 3.2, 3.2, 'H'); R(g, 7, 4, 2, 2, 'd'); P(g, 6, 3, 'N'); P(g, 5, 2, 'F'); P(g, 4, 1, 'Y'); P(g, 6, 2, 'f'); P(g, 6, 8, 'S'); P(g, 5, 9, 'S'); P(g, 9, 12, 'I'); }
  else if (shape === 'vial') { R(g, 7, 4, 2, 3, glass); R(g, 6, 7, 4, 6, glass); R(g, 7, 8, 2, 4, liquid); P(g, 6, 8, hi); P(g, 7, 10, bright); R(g, 6, 12, 4, 1, glass); }
  if (o.cork === false) { P(g, 7, 1, '.'); P(g, 8, 1, '.'); P(g, 7, 2, '.'); P(g, 8, 2, '.'); }
  return g;
}
add('healing_potion', 'Healing Potion', 'potion', ['healing potion', 'health potion', 'potion of healing', 'red potion'], () => potion({ shape: 'round', liquid: 'r', bright: 'R', glass: 'H', hi: 'S' }));
add('greater_healing', 'Greater Healing Potion', 'potion', ['greater healing potion', 'greater healing', 'large healing potion', 'elixir of health'], () => potion({ shape: 'square', liquid: 'r', bright: 'O', glass: 'G', hi: 'h' }));
add('mana_potion', 'Mana Potion', 'potion', ['mana potion', 'blue potion', 'potion of mana', 'magic potion'], () => potion({ shape: 'tall', liquid: 'U', bright: 'C', glass: 'H', hi: 'S' }));
add('greater_mana', 'Greater Mana Potion', 'potion', ['greater mana potion', 'greater mana', 'large mana potion'], () => potion({ shape: 'round', liquid: 'U', bright: 'C', glass: 'G', hi: 'h' }));
add('antidote', 'Antidote', 'potion', ['antidote', 'cure poison', 'medicine', 'tonic'], () => potion({ shape: 'vial', liquid: 'V', bright: 'Y', glass: 'H', hi: 'S' }));
add('poison_vial', 'Poison Vial', 'potion', ['poison vial', 'poison', 'venom', 'toxin'], () => potion({ shape: 'vial', liquid: 'V', bright: 'C', glass: 'I', hi: 'H' }));
add('elixir_strength', 'Elixir of Strength', 'potion', ['elixir of strength', 'strength potion', 'brawn elixir'], () => potion({ shape: 'tall', liquid: 'F', bright: 'Y', glass: 'G', hi: 'h' }));
add('elixir_speed', 'Elixir of Speed', 'potion', ['elixir of speed', 'speed potion', 'swiftness'], () => potion({ shape: 'vial', liquid: 'C', bright: 'W', glass: 'H', hi: 'S' }));
add('invisibility_draught', 'Invisibility Draught', 'potion', ['invisibility draught', 'invisibility potion', 'ghost potion'], () => potion({ shape: 'round', liquid: 'b', bright: 'W', glass: 'H', hi: 'S' }));
add('fire_bomb', 'Fire Bomb', 'potion', ['fire bomb', 'flask of fire', 'alchemist fire', 'molotov'], () => potion({ shape: 'bomb' }));
add('smoke_bomb', 'Smoke Bomb', 'potion', ['smoke bomb', 'smokebomb', 'flash bomb'], () => { const g = G(); ell(g, 8, 10, 4.2, 4.2, 'H'); ell(g, 8, 10, 3.1, 3.1, 'S'); P(g, 6, 8, 'W'); P(g, 9, 12, 's'); R(g, 7, 4, 2, 2, 'N'); P(g, 6, 3, 'b'); for (const [x, y] of [[5, 2], [4, 3], [6, 1], [4, 5], [11, 3], [12, 4], [10, 2], [10, 5], [12, 1]]) P(g, x, y, 'B'); return g; });
add('sleeping_draught', 'Sleeping Draught', 'potion', ['sleeping draught', 'sleep potion', 'nightshade', 'narcotic'], () => potion({ shape: 'vial', liquid: 'P', bright: 'M', glass: 'H', hi: 'S' }));
add('panacea', 'Panacea', 'potion', ['panacea', 'cure all', 'remedy'], () => potion({ shape: 'square', liquid: 'C', bright: 'W', glass: 'G', hi: 'h' }));
add('alchemists_acid', "Alchemist's Acid", 'potion', ['alchemists acid', 'acid flask', 'acid', 'corrosive'], () => potion({ shape: 'round', liquid: 'Y', bright: 'V', glass: 'H', hi: 'S' }));

/* ============================== SCROLLS & BOOKS ============================== */
function scrollBase(g, ribbon, rune) {
  // horizontal rolled scroll: wooden/parchment rolls at top & bottom, sheet between
  R(g, 3, 2, 10, 2, 'b'); R(g, 4, 3, 8, 1, 'B'); P(g, 3, 2, 'd'); P(g, 12, 2, 'd'); P(g, 3, 3, 'd'); P(g, 12, 3, 'd');
  R(g, 5, 4, 6, 8, 'B'); R(g, 5, 4, 1, 8, 'b');
  R(g, 3, 11, 10, 2, 'b'); R(g, 4, 11, 8, 1, 'B'); P(g, 3, 11, 'd'); P(g, 12, 11, 'd'); P(g, 3, 12, 'd'); P(g, 12, 12, 'd');
  if (rune) { for (let y = 6; y <= 9; y += 2) { R(g, 6, y, 4, 1, 'k'); } P(g, 7, 5, rune); P(g, 8, 8, rune); P(g, 7, 9, rune); P(g, 8, 6, rune); }
  else { R(g, 6, 6, 4, 1, 'k'); R(g, 6, 8, 4, 1, 'k'); R(g, 6, 9, 3, 1, 'k'); }
  if (ribbon) { R(g, 10, 5, 2, 5, ribbon); P(g, 10, 10, ribbon); P(g, 11, 10, ribbon); P(g, 9, 11, ribbon); P(g, 12, 11, ribbon); P(g, 10, 6, 'W'); }
}
add('scroll_fireball', 'Scroll of Fireball', 'scroll', ['scroll of fireball', 'fireball scroll', 'fire scroll', 'spell scroll'], () => { const g = G(); scrollBase(g, 'R', 'F'); P(g, 7, 6, 'Y'); P(g, 8, 7, 'F'); return g; });
add('scroll_healing', 'Scroll of Healing', 'scroll', ['scroll of healing', 'healing scroll', 'scroll of cure'], () => { const g = G(); scrollBase(g, 'V', 'V'); P(g, 8, 8, 'W'); return g; });
add('scroll_warding', 'Scroll of Warding', 'scroll', ['scroll of warding', 'warding scroll', 'protection scroll', 'shield scroll'], () => { const g = G(); scrollBase(g, 'U', 'C'); P(g, 7, 7, 'C'); P(g, 8, 7, 'C'); return g; });
add('torn_letter', 'Torn Letter', 'scroll', ['torn letter', 'letter', 'note', 'missive', 'parchment'], () => { const g = G(); poly(g, [[3, 2], [12, 2], [12, 8], [10, 9], [11, 11], [8, 10], [6, 12], [5, 10], [3, 11]], 'B'); for (const [x, y] of [[4, 3], [4, 4], [4, 5], [4, 6]]) P(g, x, y, 'b'); for (const y of [4, 6, 8]) R(g, 5, y, 6, 1, 'k'); P(g, 5, 9, 'k'); P(g, 6, 9, 'k'); P(g, 8, 10, 'r'); return g; });
add('sealed_letter', 'Sealed Letter', 'scroll', ['sealed letter', 'wax sealed letter', 'envelope', 'official letter'], () => { const g = G(); R(g, 2, 4, 12, 8, 'B'); R(g, 2, 4, 12, 1, 'W'); for (const [x, y] of [[3, 5], [4, 5], [5, 6], [6, 6], [7, 7], [8, 7], [9, 6], [10, 6], [11, 5], [12, 5]]) P(g, x, y, 'b'); ell(g, 8, 8, 2.2, 2.2, 'r'); ell(g, 8, 8, 1.2, 1.2, 'R'); P(g, 7, 7, 'W'); P(g, 7, 8, 'W'); P(g, 3, 10, 'b'); P(g, 12, 10, 'b'); return g; });
function bookIcon(g, cover, hi, lo, pages, emblem, strap) {
  R(g, 2, 2, 11, 12, cover); R(g, 2, 2, 11, 1, hi); R(g, 2, 2, 1, 12, hi); R(g, 2, 13, 11, 1, lo); R(g, 12, 2, 1, 12, lo);
  R(g, 4, 3, 7, 10, lo); R(g, 5, 4, 6, 8, cover);
  R(g, 13, 3, 1, 10, pages); P(g, 13, 3, 'W'); R(g, 14, 4, 1, 8, 'b');
  if (strap) { R(g, 12, 6, 2, 2, strap); P(g, 12, 6, 'h'); }
  if (emblem) { R(g, 6, 5, 5, 5, emblem); P(g, 7, 6, 'W'); P(g, 6, 5, 'h'); P(g, 9, 8, emblem); P(g, 8, 7, 'b'); }
}
add('weathered_notebook', 'Weathered Notebook', 'scroll', ['weathered notebook', 'notebook', 'journal', 'diary', 'detective notebook', 'ledger', 'casebook', 'logbook', 'notes', 'torn page', 'page', 'torn pages'], () => { const g = G(); bookIcon(g, 'N', 'b', 'n', 'B', null, 'G'); line(g, 3, 4, 9, 4, 'k'); line(g, 3, 6, 9, 6, 'k'); P(g, 3, 12, 'n'); P(g, 4, 13, 'n'); P(g, 2, 3, 'b'); return g; });
add('grimoire', 'Grimoire', 'scroll', ['grimoire', 'black book', 'necrotic tome', 'spellbook'], () => { const g = G(); bookIcon(g, 'M', 'P', 'n', 'B', 'K', 'G'); P(g, 7, 6, 'r'); P(g, 8, 6, 'r'); P(g, 7, 8, 'r'); P(g, 8, 8, 'r'); R(g, 6, 7, 1, 1, 'P'); R(g, 9, 7, 1, 1, 'P'); return g; });
add('spell_tome', 'Spell Tome', 'scroll', ['spell tome', 'tome', 'book of spells', 'codex'], () => { const g = G(); bookIcon(g, 'U', 'C', 'M', 'B', 'R', 'G'); P(g, 7, 6, 'h'); P(g, 8, 6, 'h'); P(g, 7, 7, 'h'); P(g, 8, 8, 'h'); return g; });
add('worn_map', 'Worn Map', 'scroll', ['worn map', 'map', 'parchment map', 'chart'], () => { const g = G(); poly(g, [[2, 3], [5, 2], [8, 3], [11, 2], [13, 3], [13, 12], [10, 13], [8, 12], [5, 13], [2, 12]], 'B'); for (const [x, y] of [[5, 2], [5, 12], [8, 3], [8, 13], [11, 2], [11, 12]]) P(g, x, y, 'b'); for (const [x, y] of [[3, 5], [4, 5], [4, 6], [5, 6], [5, 7], [6, 7], [6, 8], [7, 8], [9, 5], [10, 5], [10, 6], [11, 7], [10, 8], [9, 9], [9, 10], [10, 10]]) P(g, x, y, 'd'); P(g, 7, 9, 'r'); P(g, 8, 9, 'r'); P(g, 7, 10, 'r'); P(g, 8, 10, 'r'); return g; });
add('treasure_map', 'Treasure Map', 'scroll', ['treasure map', 'hidden map', 'secret map'], () => { const g = G(); poly(g, [[3, 2], [12, 2], [13, 5], [12, 13], [3, 13], [2, 5]], 'B'); poly(g, [[2, 5], [3, 2], [5, 3], [4, 6]], 'b'); for (const [x, y] of [[4, 4], [5, 5], [6, 5], [6, 6], [7, 7], [8, 7], [9, 8], [10, 8]]) P(g, x, y, 'd'); P(g, 10, 10, 'r'); P(g, 11, 9, 'r'); P(g, 11, 10, 'r'); P(g, 10, 11, 'r'); P(g, 11, 11, 'r'); P(g, 8, 11, 'F'); P(g, 7, 11, 'F'); return g; });
add('deed_ownership', 'Deed of Ownership', 'scroll', ['deed of ownership', 'deed', 'title deed', 'property deed'], () => { const g = G(); R(g, 2, 2, 12, 12, 'B'); R(g, 2, 2, 1, 12, 'b'); for (const y of [4, 5, 7, 8, 10]) R(g, 4, y, 8, 1, 'k'); P(g, 4, 4, 'd'); P(g, 5, 4, 'd'); P(g, 4, 5, 'd'); R(g, 9, 10, 3, 2, 'R'); P(g, 10, 11, 'r'); ell(g, 11, 12, 1.6, 1.6, 'r'); P(g, 11, 12, 'G'); return g; });
add('contract_debt', 'Contract of Debt', 'scroll', ['contract of debt', 'contract', 'promissory note', 'debt note', 'iou'], () => { const g = G(); R(g, 3, 1, 10, 14, 'B'); for (const y of [3, 5, 7, 9, 11]) R(g, 5, y, 6, 1, 'k'); P(g, 9, 11, 'k'); line(g, 8, 11, 10, 9, 'k'); P(g, 5, 12, 'r'); P(g, 6, 12, 'r'); ell(g, 11, 11, 1.8, 1.8, 'r'); P(g, 11, 11, 'R'); P(g, 10, 10, 'W'); return g; });

/* ============================== TOOLS & KEYS ============================== */
function keyIcon(o) {
  const g = G(); const metal = o.metal || 'S', hi = o.hi || 'W', lo = o.lo || 's', len = o.len || 7;
  ell(g, 4, 5, 3, 3, metal); ell(g, 4, 5, 1.4, 1.4, '.'); // bow ring (hollow)
  for (let y = 4; y <= 6; y++) for (let x = 3; x <= 5; x++) { const dx = (x + .5 - 4) / 3, dy = (y + .5 - 5) / 3; if (dx * dx + dy * dy <= 1 && !(dx * dx + dy * dy <= 0.32)) P(g, x, y, metal); }
  P(g, 2, 4, hi); P(g, 3, 3, hi); P(g, 5, 6, lo); P(g, 6, 6, lo);
  R(g, 6, 5, len, 2, metal); P(g, 7, 5, hi); P(g, 8, 6, lo);
  R(g, 6 + len - 2, 7, 2, 3, metal); P(g, 6 + len - 2, 7, hi); P(g, 6 + len - 1, 9, lo);
  if (o.complex) { R(g, 6 + len - 4, 7, 1, 2, metal); P(g, 6 + len - 4, 8, lo); }
  if (o.ornate) { P(g, 2, 5, 'G'); P(g, 4, 2, 'G'); P(g, 6, 5, 'G'); }
  return g;
}
add('rusty_key', 'Rusty Key', 'tool', ['rusty key', 'old key', 'corroded key'], () => keyIcon({ metal: 'b', hi: 'B', lo: 'd', len: 6 }));
add('iron_key', 'Iron Key', 'tool', ['iron key', 'key'], () => keyIcon({ metal: 'S', hi: 'W', lo: 's', len: 6 }));
add('skeleton_key', 'Skeleton Key', 'tool', ['skeleton key', 'master key', 'ornate key', 'pass key'], () => keyIcon({ metal: 'G', hi: 'h', lo: 'd', len: 7, ornate: true }));
add('lockpick_set', 'Lockpick Set', 'tool', ['lockpick set', 'lockpicks', 'lock pick', 'thieves tools', 'picks'], () => { const g = G(); R(g, 2, 7, 12, 6, 'N'); R(g, 2, 7, 12, 1, 'b'); R(g, 2, 12, 12, 1, 'n'); R(g, 3, 6, 1, 8, 'k'); R(g, 12, 6, 1, 8, 'k'); for (let i = 0; i < 3; i++) { R(g, 4 + i * 3, 2, 1, 10, 'S'); P(g, 4 + i * 3, 2, 'W'); P(g, 4 + i * 3 + (i === 1 ? 1 : 0), 4, 'S'); } P(g, 9, 3, 'G'); return g; });
add('rope_coil', 'Rope Coil', 'tool', ['rope coil', 'rope', 'hemp rope', 'cord'], () => { const g = G(); ell(g, 8, 8.5, 5.5, 5, 'N'); ell(g, 8, 8.5, 3.8, 3.4, 'b'); ell(g, 8, 8.5, 2.6, 2.3, 'k'); for (let a = 0; a < 16; a++) { const ang = a / 16 * Math.PI * 2; for (const rr of [4.7, 3.2]) { const x = Math.round(8 + Math.cos(ang) * rr - .5), y = Math.round(8.5 + Math.sin(ang) * rr * .88 - .5); P(g, x, y, (a % 2 ? 'b' : 'n')); } } line(g, 11, 11, 13, 13, 'N', 2); P(g, 13, 13, 'b'); return g; });
add('grappling_hook', 'Grappling Hook', 'tool', ['grappling hook', 'grapnel', 'climbing hook', 'hook and rope'], () => { const g = G(); R(g, 6, 1, 4, 1, 'H'); P(g, 6, 2, 'H'); P(g, 9, 2, 'H'); P(g, 6, 1, 'h'); P(g, 9, 2, 's'); R(g, 7, 2, 2, 9, 'S'); P(g, 7, 3, 'W'); P(g, 7, 4, 'W'); P(g, 8, 3, 's'); P(g, 8, 4, 's'); R(g, 7, 4, 2, 1, 'N'); P(g, 7, 4, 'b'); P(g, 8, 4, 'n'); R(g, 7, 5, 2, 1, 'N'); P(g, 7, 5, 'b'); P(g, 8, 5, 'n'); const claw = [[6, 10], [5, 10], [4, 10], [3, 9], [3, 8], [2, 7], [2, 6], [3, 5], [3, 4], [4, 3], [4, 2], [5, 1]]; for (const [x, y] of claw) { P(g, x, y, 'S'); P(g, 15 - x, y, 'S'); } for (const [x, y] of [[5, 10], [4, 9], [3, 7], [3, 6], [4, 4], [5, 2], [4, 2], [5, 1]]) { P(g, x, y, 'W'); P(g, 15 - x, y, 'W'); } P(g, 2, 6, 's'); P(g, 13, 6, 's'); P(g, 3, 9, 's'); P(g, 12, 9, 's'); R(g, 6, 11, 4, 2, 'N'); R(g, 6, 11, 4, 1, 'b'); P(g, 6, 12, 'n'); P(g, 9, 12, 'n'); P(g, 7, 13, 'N'); P(g, 8, 13, 'N'); return g; });
add('torch', 'Torch', 'tool', ['torch', 'lit torch', 'firebrand'], () => { const g = G(); line(g, 3, 14, 8, 8, 'N', 2); P(g, 3, 14, 'n'); P(g, 8, 8, 'k'); R(g, 7, 6, 3, 2, 'H'); P(g, 7, 6, 'S'); P(g, 9, 7, 's'); ell(g, 9, 4, 2.4, 3, 'F'); ell(g, 9, 4.5, 1.5, 2.2, 'f'); P(g, 9, 3, 'Y'); P(g, 8, 2, 'F'); P(g, 10, 1, 'O'); P(g, 7, 4, 'O'); P(g, 11, 4, 'O'); P(g, 8, 4, 'Y'); return g; });
add('lantern', 'Lantern', 'tool', ['lantern', 'oil lamp', 'storm lantern'], () => { const g = G(); ell(g, 8, 2.5, 2.5, 2.2, 'H'); ell(g, 8, 2.5, 1.4, 1.2, '.'); R(g, 7, 1, 2, 1, 'S'); R(g, 5, 5, 6, 2, 'H'); R(g, 5, 5, 6, 1, 'S'); R(g, 6, 7, 4, 5, 'F'); ell(g, 8, 9.5, 1.8, 2.6, 'f'); P(g, 8, 9, 'Y'); P(g, 8, 10, 'W'); P(g, 7, 8, 'O'); R(g, 5, 7, 1, 5, 'H'); R(g, 10, 7, 1, 5, 'H'); P(g, 5, 8, 'S'); R(g, 4, 12, 8, 2, 'H'); R(g, 5, 12, 6, 1, 'S'); P(g, 4, 13, 's'); return g; });
add('wax_candle', 'Wax Candle', 'tool', ['wax candle', 'candle', 'tallow candle'], () => { const g = G(); R(g, 6, 7, 4, 7, 'B'); R(g, 6, 7, 1, 7, 'W'); R(g, 6, 12, 4, 1, 'b'); P(g, 7, 6, 'B'); P(g, 8, 5, 'B'); P(g, 9, 7, 'W'); R(g, 5, 13, 6, 1, 'H'); R(g, 6, 14, 4, 1, 'I'); P(g, 8, 4, 'K'); ell(g, 8, 2, 1.5, 2, 'F'); ell(g, 8, 2.5, 0.8, 1.3, 'Y'); P(g, 8, 1, 'O'); return g; });
add('shovel', 'Shovel', 'tool', ['shovel', 'spade', 'digging shovel'], () => { const g = G(); line(g, 4, 2, 10, 11, 'N', 2); for (let k = 0; k < 7; k += 2) P(g, 4 + k, 2 + k, 'k'); R(g, 3, 1, 3, 2, 'H'); P(g, 3, 1, 'S'); poly(g, [[8, 10], [12, 9], [14, 12], [12, 15], [9, 14]], 'S'); for (const [x, y] of [[9, 11], [10, 11], [11, 12], [12, 13], [10, 13], [11, 14]]) P(g, x, y, 'H'); P(g, 12, 10, 'W'); P(g, 10, 10, 'W'); return g; });
add('pickaxe', 'Pickaxe', 'tool', ['pickaxe', 'pick axe', 'mining pick', 'pick'], () => { const g = G(); line(g, 8, 3, 5, 14, 'N', 2); P(g, 5, 14, 'k'); for (let k = 0; k < 6; k += 2) P(g, 8 - Math.round(k * .5), 4 + k, 'b'); poly(g, [[2, 5], [5, 2], [9, 1], [13, 2], [14, 4], [12, 4], [9, 3], [6, 4], [4, 7], [2, 7]], 'H'); for (const [x, y] of [[4, 4], [5, 3], [6, 3], [7, 2], [8, 2], [10, 2], [11, 2], [12, 3]]) P(g, x, y, 'W'); P(g, 8, 3, 'G'); P(g, 8, 4, 'G'); return g; });
add('compass', 'Compass', 'tool', ['compass', 'brass compass', 'wayfinder'], () => { const g = G(); ell(g, 8, 8.5, 6, 6, 'G'); ell(g, 8, 8.5, 5, 5, 'd'); ell(g, 8, 8.5, 4.2, 4.2, 'B'); R(g, 7, 1, 2, 2, 'H'); P(g, 7, 1, 'S'); poly(g, [[8, 4], [9.5, 8.5], [8, 12], [7, 8.5]], 'r'); poly(g, [[8, 8.5], [9.5, 8.5], [8, 12], [7, 8.5]], 'R'); P(g, 8, 5, 'W'); P(g, 8, 12, 'S'); for (const [x, y] of [[4, 5], [5, 5], [4, 6], [11, 11], [12, 11]]) P(g, x, y, 'h'); P(g, 8, 8, 'G'); return g; });

/* ============================== TREASURE ============================== */
function coin(o) {
  const g = G(); const c = o.c || 'G', hi = o.hi || 'h', lo = o.lo || 'd', mark = o.mark || 'G';
  ell(g, 8, 8, 5.6, 5.6, lo); ell(g, 8, 7.6, 5.4, 5.4, c); ell(g, 8, 7.6, 4, 4, hi); ell(g, 8, 7.6, 3.2, 3.2, c);
  for (let x = 5; x <= 10; x++) { P(g, x, 4, hi); } P(g, 4, 6, hi); P(g, 4, 7, hi);
  if (mark === 'rune') { P(g, 8, 6, lo); P(g, 7, 7, lo); P(g, 8, 7, lo); P(g, 9, 8, lo); P(g, 7, 9, lo); P(g, 8, 10, lo); P(g, 9, 6, lo); R(g, 6, 11, 4, 1, 'd'); }
  else if (mark === 'stack') { R(g, 2, 11, 10, 1, lo); R(g, 3, 12, 9, 2, c); P(g, 4, 12, hi); R(g, 2, 13, 11, 1, 'd'); P(g, 8, 7, lo); P(g, 8, 8, lo); }
  else { P(g, 8, 6, lo); P(g, 7, 8, lo); P(g, 9, 8, lo); P(g, 8, 10, lo); R(g, 8, 7, 1, 2, hi); }
  return g;
}
add('gold_coin', 'Gold Coin', 'treasure', ['gold coin', 'gold piece', 'coins', 'gold', 'gp', 'money'], () => coin({ c: 'G', hi: 'h', lo: 'd', mark: 'stack' }));
add('silver_coin', 'Silver Coin', 'treasure', ['silver coin', 'silver piece', 'silver', 'sp'], () => coin({ c: 'S', hi: 'W', lo: 's', mark: 'plain' }));
add('copper_coin', 'Copper Coin', 'treasure', ['copper coin', 'copper piece', 'copper', 'cp', 'coin'], () => coin({ c: 'F', hi: 'O', lo: 'd', mark: 'plain' }));
function gem(o) {
  const g = G(); const a = o.a || 'r', b = o.b || 'R', hi = o.hi || 'W', lo = o.lo || 'K';
  poly(g, [[8, 2], [12, 4], [13, 8], [10, 13], [8, 14], [6, 13], [3, 8], [4, 4]], b);
  poly(g, [[8, 3], [11, 5], [12, 8], [9, 12], [8, 13], [7, 12], [4, 8], [5, 5]], a);
  poly(g, [[8, 3], [11, 5], [8, 7], [5, 5]], hi);
  for (const [x, y] of [[8, 3], [7, 3], [8, 4], [6, 4], [9, 4], [5, 5], [6, 5]]) P(g, x, y, hi);
  line(g, 8, 7, 8, 12, o.deep || b, 1); line(g, 8, 7, 4, 8, b, 1); line(g, 8, 7, 12, 8, b, 1);
  P(g, 9, 8, a); P(g, 10, 9, hi); P(g, 7, 9, lo); P(g, 11, 7, hi); P(g, 4, 7, b);
  return g;
}
add('ruby_gem', 'Ruby Gem', 'treasure', ['ruby gem', 'ruby', 'red gem', 'red jewel'], () => gem({ a: 'r', b: 'R', hi: 'W', deep: 'R' }));
add('sapphire_gem', 'Sapphire Gem', 'treasure', ['sapphire gem', 'sapphire', 'blue gem', 'blue jewel'], () => gem({ a: 'U', b: 'u', hi: 'C', deep: 'u' }));
add('emerald_gem', 'Emerald Gem', 'treasure', ['emerald gem', 'emerald', 'green gem', 'green jewel'], () => gem({ a: 'V', b: 'v', hi: 'W', deep: 'v' }));
add('diamond', 'Diamond', 'treasure', ['diamond', 'white gem', 'clear gem', 'jewel'], () => gem({ a: 'C', b: 'S', hi: 'W', deep: 's' }));
add('silver_ring', 'Silver Ring', 'treasure', ['silver ring', 'ring', 'band of silver'], () => { const g = G(); ell(g, 8, 9, 4.2, 4.6, 'S'); ell(g, 8, 9, 2.4, 2.8, '.'); P(g, 5, 7, 'W'); P(g, 6, 6, 'W'); P(g, 9, 12, 's'); P(g, 5, 10, 's'); poly(g, [[6, 4], [9, 4], [10, 6], [8, 7], [5, 6]], 'C'); P(g, 7, 5, 'W'); P(g, 8, 5, 'S'); return g; });
add('signet_ring', 'Signet Ring', 'treasure', ['signet ring', 'gold ring', 'seal ring', 'noble ring'], () => { const g = G(); ell(g, 8, 10, 4.4, 4.2, 'G'); ell(g, 8, 10, 2.5, 2.5, '.'); P(g, 5, 8, 'h'); P(g, 6, 7, 'h'); P(g, 10, 13, 'd'); R(g, 5, 3, 6, 5, 'G'); R(g, 6, 4, 4, 3, 'R'); P(g, 7, 5, 'h'); P(g, 8, 5, 'h'); P(g, 7, 6, 'h'); P(g, 6, 3, 'h'); P(g, 10, 3, 'd'); return g; });
add('amulet', 'Amulet', 'treasure', ['amulet', 'pendant', 'talisman', 'necklace', 'charm', 'locket', 'silver locket'], () => { const g = G(); for (const [x, y] of [[3, 1], [4, 2], [5, 3], [6, 4], [7, 5], [8, 5], [9, 4], [10, 3], [11, 2], [12, 1]]) { P(g, x, y, 'G'); P(g, x, y + 1, 'd'); } ell(g, 8, 10, 3.6, 3.8, 'G'); ell(g, 8, 10, 2.25, 2.45, 'P'); ell(g, 8, 10, 1.25, 1.4, 'r'); P(g, 7, 8, 'h'); P(g, 9, 12, 'd'); P(g, 8, 1, 'h'); P(g, 7, 10, 'W'); return g; });
add('gold_chalice', 'Gold Chalice', 'treasure', ['gold chalice', 'chalice', 'goblet', 'grail', 'cup'], () => { const g = G(); R(g, 4, 2, 8, 1, 'h'); R(g, 4, 3, 8, 4, 'G'); R(g, 5, 7, 6, 1, 'G'); R(g, 6, 8, 4, 1, 'd'); R(g, 7, 9, 2, 4, 'G'); R(g, 5, 13, 6, 2, 'G'); R(g, 4, 14, 8, 1, 'd'); P(g, 5, 3, 'h'); P(g, 5, 4, 'h'); P(g, 6, 2, 'h'); P(g, 8, 5, 'R'); P(g, 7, 5, 'r'); P(g, 9, 15 - 3, 'd'); P(g, 4, 3, 'h'); P(g, 11, 4, 'd'); R(g, 7, 13, 2, 1, 'h'); return g; });
add('pearl_necklace', 'Pearl Necklace', 'treasure', ['pearl necklace', 'pearls', 'necklace of pearl'], () => { const g = G(); const pts = [[3, 3], [5, 6], [8, 8], [11, 6], [13, 3]]; for (let i = 0; i < 6; i++) { const x = 3 + i * 2; const y = [2, 4, 6, 7, 7, 6, 4, 2][i] || 3; ell(g, x, y + 1, 1.25, 1.25, 'B'); P(g, x, y, 'W'); P(g, x - 1, y + 1, 'W'); P(g, x + 1, y + 2, 'b'); } P(g, 8, 11, 'G'); P(g, 7, 12, 'G'); P(g, 9, 12, 'G'); P(g, 8, 13, 'r'); P(g, 8, 12, 'h'); P(g, 8, 2, 'G'); return g; });
add('cursed_idol', 'Cursed Idol', 'treasure', ['cursed idol', 'idol', 'dark idol', 'fetish', 'statue'], () => { const g = G(); R(g, 4, 12, 8, 2, 'I'); R(g, 5, 11, 6, 1, 'H'); R(g, 5, 5, 6, 6, 'I'); R(g, 4, 3, 2, 3, 'I'); R(g, 10, 3, 2, 3, 'I'); R(g, 6, 2, 4, 3, 'I'); R(g, 6, 6, 4, 1, 'H'); R(g, 6, 8, 1, 1, 'r'); R(g, 9, 8, 1, 1, 'r'); P(g, 7, 9, 'K'); P(g, 8, 9, 'K'); P(g, 7, 6, 'H'); P(g, 5, 7, 'H'); P(g, 10, 7, 'H'); P(g, 6, 13, 'G'); P(g, 9, 13, 'G'); P(g, 7, 4, 's'); P(g, 8, 3, 's'); return g; });
add('ancient_coin', 'Ancient Coin', 'treasure', ['ancient coin', 'old coin', 'strange coin', 'relic coin'], () => { const g = G(); ell(g, 8, 8, 5.8, 5.8, 'd'); ell(g, 8, 8, 5, 5, 'b'); ell(g, 8, 8, 4, 4, 'd'); for (const [x, y] of [[5, 5], [6, 4], [7, 4], [5, 6]]) P(g, x, y, 'h'); P(g, 8, 5, 'K'); P(g, 7, 6, 'K'); P(g, 9, 6, 'K'); P(g, 6, 7, 'K'); P(g, 8, 7, 'K'); P(g, 10, 7, 'K'); P(g, 7, 8, 'K'); P(g, 9, 8, 'K'); P(g, 8, 9, 'K'); P(g, 7, 10, 'K'); P(g, 9, 10, 'K'); P(g, 8, 11, 'K'); P(g, 8, 6, 'r'); P(g, 8, 7, 'r'); P(g, 6, 10, 'h'); P(g, 10, 9, 'd'); return g; });

/* ============================== FOOD & PROVISIONS ============================== */
add('loaf_bread', 'Loaf of Bread', 'food', ['loaf of bread', 'bread', 'loaf', 'stale bread'], () => { const g = G(); poly(g, [[2, 9], [3, 6], [5, 4], [9, 3], [12, 4], [14, 7], [13, 10], [11, 12], [5, 12], [3, 11]], 'N'); poly(g, [[3, 8], [4, 6], [6, 5], [9, 4], [12, 5], [13, 7], [12, 9], [10, 10], [5, 10], [4, 9]], 'b'); for (const [x, y] of [[5, 6], [6, 5], [7, 5], [5, 7], [6, 6]]) P(g, x, y, 'B'); for (const [x0, y0] of [[6, 5], [9, 5], [11, 7]]) { P(g, x0, y0, 'N'); P(g, x0 + 1, y0 + 1, 'n'); P(g, x0 + 2, y0 + 2, 'N'); } P(g, 12, 8, 'k'); P(g, 10, 11, 'n'); return g; });
add('cheese_wheel', 'Cheese Wheel', 'food', ['cheese wheel', 'cheese', 'wedge of cheese'], () => { const g = G(); poly(g, [[2, 8], [8, 3], [14, 6], [14, 11], [8, 14], [2, 11]], 'G'); poly(g, [[2, 8], [8, 5], [14, 6], [8, 9]], 'h'); poly(g, [[2, 11], [8, 14], [14, 11], [14, 9], [8, 11], [2, 8]], 'd'); for (const [x, y] of [[5, 7], [9, 6], [11, 9], [6, 11], [10, 12], [4, 10]]) { P(g, x, y, 'd'); P(g, x, y + 1, 'd'); } P(g, 8, 4, 'W'); return g; });
add('red_apple', 'Red Apple', 'food', ['red apple', 'apple', 'fruit'], () => { const g = G(); ell(g, 8, 9, 4.6, 4.8, 'r'); ell(g, 7.4, 8.6, 3.4, 3.8, 'R'); for (let y = 5; y <= 13; y++) for (let x = 3; x <= 12; x++) if (g[y][x] === 'R') { const dx = (x + .5 - 8) / 4.6, dy = (y + .5 - 9) / 4.8; if (dx * dx + dy * dy <= 0.62) P(g, x, y, 'r'); } R(g, 7, 4, 2, 3, 'N'); P(g, 8, 3, 'N'); P(g, 9, 3, 'V'); P(g, 10, 2, 'V'); P(g, 10, 3, 'v'); P(g, 11, 2, 'V'); P(g, 6, 6, 'W'); P(g, 5, 8, 'W'); P(g, 6, 7, 'W'); P(g, 10, 12, 'R'); P(g, 8, 10, 'R'); return g; });
add('dried_meat', 'Dried Meat', 'food', ['dried meat', 'jerky', 'meat', 'ration', 'salted meat'], () => { const g = G(); poly(g, [[2, 6], [5, 3], [9, 2], [13, 3], [14, 6], [12, 10], [8, 12], [4, 11], [2, 9]], 'R'); poly(g, [[4, 6], [6, 4], [9, 3], [12, 4], [12, 6], [10, 9], [7, 10], [4, 9]], 'r'); for (const [x, y] of [[5, 5], [7, 5], [9, 4], [11, 5], [6, 7], [8, 7], [10, 7], [5, 8], [7, 9]]) P(g, x, y, 'b'); for (const [x, y] of [[8, 5], [9, 6], [6, 6], [11, 8], [8, 10]]) P(g, x, y, 'R'); P(g, 3, 8, 'n'); P(g, 4, 10, 'n'); return g; });
add('waterskin', 'Waterskin', 'food', ['waterskin', 'water skin', 'water flask', 'canteen'], () => { const g = G(); poly(g, [[4, 4], [11, 4], [13, 8], [12, 12], [8, 14], [4, 12], [3, 8]], 'N'); poly(g, [[5, 5], [10, 5], [12, 8], [11, 11], [8, 13], [5, 11], [4, 8]], 'b'); R(g, 7, 2, 2, 2, 'n'); R(g, 6, 1, 4, 1, 'd'); P(g, 8, 1, 'b'); P(g, 8, 3, 'G'); P(g, 8, 4, 'G'); line(g, 4, 6, 10, 12, 'd', 1); line(g, 5, 6, 11, 11, 'n', 1); P(g, 5, 7, 'W'); P(g, 6, 6, 'W'); P(g, 8, 10, 'U'); P(g, 9, 10, 'C'); R(g, 11, 3, 2, 4, 'n'); P(g, 11, 3, 'G'); return g; });
add('tankard_ale', 'Tankard of Ale', 'food', ['tankard of ale', 'tankard', 'mug of ale', 'ale', 'beer', 'mug'], () => { const g = G(); R(g, 4, 4, 7, 9, 'N'); R(g, 4, 4, 1, 9, 'b'); R(g, 10, 4, 1, 9, 'n'); R(g, 4, 11, 7, 2, 'n'); for (const y of [6, 8, 10]) { R(g, 5, y, 5, 1, 'd'); P(g, 5, y, 'H'); } R(g, 11, 6, 2, 5, 'H'); R(g, 13, 7, 1, 3, 'H'); R(g, 11, 10, 2, 1, 'H'); R(g, 4, 3, 7, 2, 'B'); R(g, 4, 3, 7, 1, 'W'); P(g, 3, 3, 'B'); P(g, 11, 2, 'B'); P(g, 12, 2, 'W'); P(g, 3, 10, 'b'); P(g, 4, 12, 'K'); P(g, 10, 12, 'K'); return g; });
add('bottle_wine', 'Bottle of Wine', 'food', ['bottle of wine', 'wine', 'wine bottle', 'red wine'], () => { const g = G(); R(g, 7, 1, 2, 3, 'v'); P(g, 7, 1, 'd'); R(g, 6, 4, 4, 1, 'v'); R(g, 5, 5, 6, 9, 'V'); R(g, 5, 5, 1, 9, 'v'); R(g, 5, 10, 6, 4, 'R'); R(g, 6, 7, 4, 3, 'B'); P(g, 6, 7, 'W'); R(g, 7, 8, 2, 1, 'k'); P(g, 7, 9, 'd'); P(g, 9, 12, 'r'); P(g, 8, 6, 'W'); P(g, 8, 5, 'W'); R(g, 6, 13, 4, 1, 'v'); return g; });
add('healing_herbs', 'Healing Herbs', 'food', ['healing herbs', 'herbs', 'herb bundle', 'medicinal herbs', 'sage', 'mint'], () => { const g = G(); line(g, 8, 13, 8, 4, 'v', 1); line(g, 8, 12, 5, 8, 'v', 1); line(g, 8, 11, 11, 7, 'v', 1); line(g, 8, 9, 5, 5, 'v', 1); line(g, 8, 8, 11, 4, 'v', 1); for (const [cx, cy, col] of [[5, 4, 'V'], [11, 3, 'V'], [4, 7, 'V'], [12, 6, 'V'], [6, 9, 'V'], [10, 9, 'V'], [8, 2, 'V'], [4, 10, 'v'], [12, 9, 'v']]) { ell(g, cx + .5, cy + .5, 1.8, 1.3, col); P(g, cx, cy, 'W'); } ell(g, 8, 4, 1.2, 1.5, 'V'); P(g, 7, 3, 'W'); R(g, 6, 11, 5, 1, 'R'); P(g, 8, 12, 'G'); P(g, 7, 11, 'r'); P(g, 8, 14, 'v'); return g; });

/* ============================== GEAR ============================== */
add('travelers_cloak', "Traveler's Cloak", 'gear', ['travelers cloak', 'traveller cloak', 'cloak', 'hooded cloak', 'mantle'], () => { const g = G(); poly(g, [[6, 2], [8, 1], [10, 2], [12, 5], [14, 13], [10, 14], [8, 12], [6, 14], [2, 13], [4, 5]], 'V'); poly(g, [[7, 2], [8, 2], [10, 4], [11, 8], [12, 12], [8, 11], [5, 12], [5, 7], [6, 4]], 'v'); R(g, 6, 3, 4, 2, 'V'); P(g, 7, 3, 'W'); P(g, 8, 3, 'W'); R(g, 7, 7, 2, 5, 'N'); P(g, 8, 8, 'd'); P(g, 8, 9, 'd'); poly(g, [[8, 11], [10, 12], [11, 13], [8, 13]], 'V'); P(g, 10, 13, 'k'); P(g, 4, 9, 'v'); P(g, 12, 10, 'v'); return g; });
add('hooded_cloak', 'Hooded Cloak', 'gear', ['hooded cloak', 'dark cloak', 'rogue cloak', 'hood'], () => { const g = G(); poly(g, [[8, 1], [11, 3], [12, 6], [13, 13], [10, 14], [8, 12], [6, 14], [3, 13], [4, 6], [5, 3]], 'I'); poly(g, [[8, 2], [10, 4], [11, 7], [11, 12], [8, 11], [5, 12], [5, 7], [6, 4]], 'D'); ell(g, 8, 5, 2.2, 2.6, 'K'); R(g, 7, 6, 2, 1, 's'); P(g, 7, 4, 'H'); P(g, 9, 4, 'H'); R(g, 7, 2, 2, 1, 'H'); R(g, 5, 8, 6, 1, 'H'); P(g, 8, 9, 'G'); P(g, 8, 10, 'G'); P(g, 6, 11, 'H'); P(g, 10, 11, 'H'); return g; });
add('leather_belt', 'Leather Belt', 'gear', ['leather belt', 'belt', 'waist belt'], () => { const g = G(); R(g, 2, 6, 12, 4, 'N'); R(g, 2, 6, 12, 1, 'b'); R(g, 2, 9, 12, 1, 'n'); P(g, 1, 7, 'N'); P(g, 1, 8, 'N'); P(g, 14, 7, 'n'); P(g, 14, 8, 'n'); P(g, 2, 7, 'b'); P(g, 3, 8, 'k'); P(g, 12, 8, 'k'); R(g, 6, 4, 5, 2, 'G'); P(g, 6, 4, 'h'); P(g, 7, 4, 'h'); P(g, 10, 5, 'd'); R(g, 6, 10, 5, 1, 'G'); P(g, 6, 10, 'd'); P(g, 10, 10, 'd'); R(g, 6, 6, 1, 4, 'G'); R(g, 10, 6, 1, 4, 'd'); P(g, 6, 6, 'h'); R(g, 7, 7, 3, 2, 'K'); R(g, 8, 6, 1, 4, 'h'); R(g, 11, 10, 2, 4, 'N'); P(g, 11, 10, 'b'); P(g, 12, 11, 'k'); P(g, 12, 13, 'k'); P(g, 11, 13, 'n'); P(g, 12, 14, 'n'); return g; });
add('belt_pouch', 'Belt Pouch', 'gear', ['belt pouch', 'pouch', 'coin purse', 'purse', 'bag', 'sack', 'small sack', 'knapsack', 'satchel'], () => { const g = G(); poly(g, [[4, 6], [11, 6], [13, 10], [12, 13], [8, 14], [4, 13], [3, 10]], 'N'); poly(g, [[5, 7], [10, 7], [12, 10], [11, 12], [8, 13], [5, 12], [4, 10]], 'b'); poly(g, [[4, 6], [8, 4], [11, 6], [10, 8], [5, 8]], 'n'); poly(g, [[5, 6], [8, 5], [10, 6], [9, 7], [6, 7]], 'N'); P(g, 8, 8, 'G'); P(g, 7, 8, 'h'); R(g, 3, 5, 10, 1, 'n'); P(g, 3, 5, 'd'); P(g, 4, 8, 'k'); P(g, 11, 9, 'n'); P(g, 6, 10, 'W'); return g; });
add('gloves', 'Leather Gloves', 'gear', ['gloves', 'leather gloves', 'hand wraps', 'gauntlets of leather'], () => { const g = G(); for (const [x0, x1, y0] of [[2, 3, 4], [5, 6, 2], [8, 9, 2], [11, 12, 3]]) { R(g, x0, y0, x1 - x0 + 1, 8 - y0, 'N'); R(g, x0, y0, 1, 8 - y0, 'b'); } R(g, 2, 7, 11, 5, 'N'); R(g, 2, 7, 11, 1, 'b'); R(g, 3, 9, 9, 2, 'n'); P(g, 2, 8, 'b'); P(g, 1, 8, 'N'); P(g, 1, 9, 'N'); P(g, 1, 10, 'n'); P(g, 12, 8, 'b'); P(g, 4, 7, 'K'); P(g, 7, 7, 'K'); P(g, 10, 7, 'K'); R(g, 2, 11, 11, 3, 'n'); R(g, 2, 11, 11, 1, 'b'); R(g, 7, 12, 2, 2, 'G'); P(g, 7, 12, 'h'); P(g, 8, 13, 'd'); P(g, 4, 12, 'k'); P(g, 10, 12, 'k'); P(g, 3, 13, 'k'); P(g, 11, 13, 'k'); P(g, 2, 13, 'K'); P(g, 12, 13, 'K'); return g; });
add('bandage_roll', 'Bandage Roll', 'gear', ['bandage roll', 'bandage', 'bandages', 'linen strip', 'dressing'], () => { const g = G(); ell(g, 8, 8, 5.5, 5, 'B'); ell(g, 8, 8, 4.2, 3.7, 'W'); ell(g, 8, 8, 2.4, 2, 'b'); ell(g, 8, 8, 1.2, 1, 'K'); for (let a = 0; a < 18; a++) { const ang = a / 18 * Math.PI * 2; const x = Math.round(8 + Math.cos(ang) * 3.4 - .5), y = Math.round(8 + Math.sin(ang) * 2.8 - .5); P(g, x, y, 'b'); } ell(g, 6.5, 6.5, 1.3, 1, 'W'); line(g, 12, 10, 14, 13, 'B', 2); P(g, 14, 13, 'W'); P(g, 4, 9, 'r'); P(g, 5, 9, 'r'); R(g, 4, 10, 2, 1, 'r'); return g; });
add('bedroll', 'Bedroll', 'gear', ['bedroll', 'bed roll', 'blanket roll', 'sleeping roll'], () => { const g = G(); R(g, 2, 4, 10, 8, 'b'); R(g, 2, 4, 10, 1, 'B'); R(g, 2, 11, 10, 1, 'n'); R(g, 3, 5, 1, 6, 'v'); P(g, 3, 6, 'V'); P(g, 3, 9, 'V'); R(g, 8, 5, 1, 6, 'v'); P(g, 8, 6, 'V'); P(g, 8, 9, 'V'); R(g, 5, 4, 2, 8, 'N'); P(g, 5, 4, 'b'); P(g, 5, 5, 'b'); R(g, 6, 4, 1, 8, 'n'); P(g, 5, 8, 'G'); P(g, 6, 8, 'h'); P(g, 5, 7, 'h'); ell(g, 12.5, 8, 2.8, 4.4, 'N'); ell(g, 12.5, 8, 2.0, 3.5, 'B'); ell(g, 12.5, 8, 1.0, 1.8, 'b'); P(g, 12, 7, 'W'); P(g, 13, 8, 'K'); P(g, 12, 8, 'n'); P(g, 11, 5, 'W'); R(g, 2, 12, 9, 1, 'n'); P(g, 3, 13, 'k'); P(g, 9, 13, 'k'); return g; });
add('tinderbox', 'Tinderbox', 'gear', ['tinderbox', 'tinder box', 'flint and steel', 'fire starter'], () => { const g = G(); R(g, 3, 7, 9, 6, 'H'); R(g, 3, 7, 9, 1, 'S'); R(g, 3, 12, 9, 1, 'I'); R(g, 4, 6, 7, 1, 's'); R(g, 6, 5, 3, 1, 'G'); P(g, 6, 5, 'h'); P(g, 8, 5, 'd'); R(g, 4, 9, 3, 2, 'I'); P(g, 5, 9, 'S'); line(g, 10, 3, 13, 5, 'S', 2); P(g, 13, 4, 'W'); P(g, 12, 2, 'F'); P(g, 13, 1, 'Y'); P(g, 11, 2, 'f'); P(g, 9, 3, 'O'); P(g, 5, 10, 'G'); P(g, 8, 10, 'b'); return g; });

/* ============================== QUEST / EVIDENCE ============================== */
add('bloody_cloth', 'Bloody Cloth', 'quest', ['bloody cloth', 'bloodstained cloth', 'torn cloth', 'cloth scrap', 'rag'], () => { const g = G(); poly(g, [[3, 3], [9, 2], [12, 4], [13, 8], [11, 12], [9, 10], [7, 13], [5, 11], [2, 10], [4, 7]], 'B'); for (const [x, y] of [[3, 3], [4, 4], [5, 3], [6, 3], [8, 2], [3, 5], [2, 8], [3, 9]]) P(g, x, y, 'b'); for (const [x, y] of [[8, 6], [9, 6], [9, 7], [10, 7], [8, 8], [9, 9], [7, 9], [8, 10], [10, 9], [6, 11], [9, 11], [7, 7]]) P(g, x, y, 'R'); for (const [x, y] of [[9, 6], [8, 7], [8, 9], [10, 8]]) P(g, x, y, 'r'); P(g, 10, 11, 'R'); P(g, 11, 10, 'r'); return g; });
add('wax_seal', 'Wax Seal', 'quest', ['wax seal', 'seal', 'stamp', 'broken seal', 'signet seal'], () => { const g = G(); poly(g, [[4, 10], [6, 10], [5, 14], [3, 13]], 'P'); poly(g, [[9, 10], [11, 10], [12, 13], [10, 14]], 'P'); ell(g, 8, 7, 4.8, 4.6, 'r'); ell(g, 8, 7, 4, 3.8, 'R'); ell(g, 8, 7, 2.8, 2.6, 'r'); for (const [x, y] of [[8, 4], [8, 5], [7, 6], [8, 6], [9, 6], [7, 7], [8, 7], [9, 7], [8, 8], [8, 9], [6, 5], [10, 5], [6, 9], [10, 9]]) P(g, x, y, 'R'); for (const [x, y] of [[5, 5], [6, 4], [7, 3], [6, 5]]) P(g, x, y, 'W'); P(g, 8, 7, 'h'); P(g, 7, 7, 'h'); P(g, 11, 9, 'R'); P(g, 4, 11, 'M'); P(g, 11, 12, 'M'); return g; });

/* ---------- finish / emit ---------- */
// verify grid integrity
for (const it of items) { if (it.art.length !== 16 || it.art.some(r => r.length !== 16)) { console.log('BAD', it.id, it.art.length, it.art.map(r => r.length)); throw new Error('bad grid ' + it.id); } }
const palette = {
  K: '#060509', I: '#2a2933', H: '#58576a', D: '#111017', G: '#c99746', h: '#f0cf86', d: '#7a5726', R: '#7a1f28', r: '#c23b45',
  B: '#e8d9b5', b: '#b39c72', W: '#f8f0db', N: '#6e4a2c', n: '#3d2817', S: '#a9b2c0', s: '#5a6274', F: '#e08a3a', f: '#ffc45e',
  O: '#ffb45a', V: '#6f8f5a', v: '#3f5636', k: '#33251a', P: '#8a5ca8', M: '#4a2d61', C: '#62c6d2', c: '#2f6f7d', Y: '#d9c74e', y: '#8a7a26', U: '#4a7fc0', u: '#27406b'
};
const out = `// Elderglen item icon catalogue: 100 common dark-fantasy RPG items, each with a crisp 16x16 pixel-art sprite.\n// Generated pixel grids; rendered by pixelSvg() in app.js. Match items to icons with EGItemIcons.find().\n(function () {\n  const colors = ${JSON.stringify(palette)};\n  const items = ${JSON.stringify(items, null, 1)};\n  const byId = Object.fromEntries(items.map(i => [i.id, i]));\n  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();\n  function find(name, desc) {\n    const n = norm(name), d = norm(desc), all = (n + ' ' + d).trim();\n    if (!all) return null;\n    let best = null, bestScore = 0;\n    for (const it of items) {\n      const iname = norm(it.name); let score = 0;\n      if (n === iname) score += 100;\n      else if (n.includes(iname) || iname.includes(n)) score += 40 + Math.min(20, iname.length);\n      for (const kw of it.keywords || []) {\n        const k = norm(kw); if (!k) continue;\n        if (n === k) score += 60; else if (n.includes(k)) score += 18 + Math.min(12, k.length); else if (d.includes(k)) score += 5 + Math.min(6, k.length);\n      }\n      if (score > bestScore) { bestScore = score; best = it; }\n    }\n    if (best && bestScore >= 12) return best;\n    return null;\n  }\n  window.EGItemIcons = { items, byId, colors, find, pixelSvg: function (id) {\n    const it = byId[id] || byId['it_' + id]; if (!it) return '';\n    const grid = it.art, w = grid[0].length, h = grid.length, paths = {};\n    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const col = colors[grid[y][x]]; if (!col) continue; (paths[col] = paths[col] || []).push('M' + x + ' ' + y + 'h1v1h-1z'); }\n    const body = Object.entries(paths).map(([fill, ds]) => '<path fill=\"' + fill + '\" d=\"' + ds.join('') + '\"/>').join('');\n    return '<svg class=\"px-art\" viewBox=\"0 0 ' + w + ' ' + h + '\" width=\"' + w + '\" height=\"' + h + '\" shape-rendering=\"crispEdges\" aria-hidden=\"true\">' + body + '</svg>';\n  } };\n})();\n`;
const outFile = path.join(__dirname, '..', 'public', 'item-icons.js');
fs.writeFileSync(outFile, out, 'utf8');
console.log('items:', items.length, 'bytes:', out.length);
const cats = {}; for (const it of items) cats[it.category] = (cats[it.category] || 0) + 1; console.log(cats);
// preview html
const preview = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#15121a;color:#e8d9b5;font-family:Consolas,monospace}h2{font-size:14px;margin:10px 12px 4px;letter-spacing:.12em;text-transform:uppercase;color:#c9a45e}.grid{display:grid;grid-template-columns:repeat(10,1fr);gap:6px;padding:0 12px 12px}.cell{display:flex;align-items:center;gap:6px;background:#221b17;border:2px solid #050406;padding:4px 6px}.cell svg{width:40px;height:40px;flex:0 0 auto}.nm{font-size:9px;line-height:1.2;color:#e8d9b5}.id{display:block;color:#88785f;font-size:8px}</style></head><body><div id="out"></div><script src="item-icons.js"></script><script>const cats={};for(const it of EGItemIcons.items){(cats[it.category]=cats[it.category]||[]).push(it)};let h='';for(const [c,list] of Object.entries(cats)){h+='<h2>'+c+' ('+list.length+')</h2><div class="grid">';for(const it of list){h+='<div class="cell">'+EGItemIcons.pixelSvg(it.id)+'<span class="nm">'+it.name+'<span class="id">'+it.id+'</span></span></div>'}h+='</div>'}document.getElementById('out').innerHTML=h;</script></body></html>`;
const previewFile = path.join(os.tmpdir(), 'elderglen-item-preview.html');
fs.writeFileSync(previewFile, preview.replace('src="item-icons.js"', 'src="' + pathToFileURL(outFile).href + '"'), 'utf8');
console.log('preview:', previewFile);
