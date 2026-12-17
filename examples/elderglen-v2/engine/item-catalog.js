// 100-item icon catalogue + 10 typed uses per item (+ bonus fishing rod, since the icon sheet has no rod).
// Pure data module: no engine dependencies so world.js and intent.js can require it safely.
'use strict';
const weapons = require('./items-data/weapons.js');
const armor = require('./items-data/armor.js');
const potions = require('./items-data/potions.js');
const scrolls = require('./items-data/scrolls.js');
const tools = require('./items-data/tools.js');
const treasure = require('./items-data/treasure.js');
const food = require('./items-data/food.js');
const gear = require('./items-data/gear.js');
const quest = require('./items-data/quest.js');
const extra = require('./items-data/extra.js');

const ITEMS = [...weapons, ...armor, ...potions, ...scrolls, ...tools, ...treasure, ...food, ...gear, ...quest, ...extra];
const ITEM_MAP = {};
for (const it of ITEMS) {
  if (ITEM_MAP[it.id]) throw new Error('duplicate item id ' + it.id);
  ITEM_MAP[it.id] = it;
}
const CATALOG_ITEMS = ITEMS.filter(i => !i.extra);
const EXTRA_ITEMS = ITEMS.filter(i => i.extra);

function getItemDef(id) { return ITEM_MAP[String(id || '')] || null; }
function listItems() { return ITEMS; }
function catalogSize() { return CATALOG_ITEMS.length; }
function usesCount() { return ITEMS.reduce((n, it) => n + it.uses.length, 0); }

function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9а-яё ]+/gi, ' ').replace(/\s+/g, ' ').trim(); }
function findItemId(text, opts = {}) {
  const t = norm(text);
  if (!t) return null;
  const pool = Array.isArray(opts.only) && opts.only.length ? opts.only.map(getItemDef).filter(Boolean) : ITEMS;
  let best = null;
  for (const it of pool) {
    const names = new Set([norm(it.name), String(it.id).toLowerCase().replace(/_/g, ' '), ...(it.keywords || []).map(norm)]);
    for (const k of names) {
      if (k.length < 3) continue;
      const idx = t.indexOf(k);
      if (idx < 0) continue;
      const before = idx > 0 ? t[idx - 1] : ' '; const after = idx + k.length < t.length ? t[idx + k.length] : ' ';
      if (/[a-zа-яё0-9]/.test(before) || /[a-zа-яё0-9]/.test(after)) continue;
      const score = k.length * 10 + (/\b(exact|the)\b/.test(k) ? 0 : 0);
      if (!best || score > best.score) best = { id: it.id, score };
    }
  }
  return best ? best.id : null;
}

function matchItemUse(def, useRef, opts = {}) {
  if (!def) return null;
  const ref = String(useRef || '').trim().toLowerCase();
  if (ref) {
    const m = ref.match(/^u?(\d{1,2})$/);
    if (m) { const id = 'u' + m[1]; const hit = def.uses.find(u => u.id === id); if (hit) return hit; }
    const exact = def.uses.find(u => u.id.toLowerCase() === ref || u.name.toLowerCase() === ref);
    if (exact) return exact;
    const partial = def.uses.find(u => u.name.toLowerCase().includes(ref) || ref.includes(u.name.toLowerCase()));
    if (partial) return partial;
    // "u3"/"3" handled above; unknown but numeric-looking should not silently fall back
    if (/^u?\d+$/.test(ref)) return null;
  }
  const text = norm(opts.text || '');
  const hasTarget = !!opts.hasTarget;
  let best = null;
  for (const u of def.uses) {
    if (hasTarget && u.target !== 'other') continue;
    if (!text) continue;
    const hay = norm(u.name + ' ' + u.desc);
    const words = text.split(' ').filter(w => w.length >= 4 && !['with', 'from', 'that', 'this', 'item', 'use', 'using', 'your', 'into', 'onto'].includes(w));
    let score = 0;
    for (const w of words) if (hay.includes(w)) score++;
    if (score > 0 && (!best || score > best.score)) best = { u, score };
  }
  if (best) return best.u;
  if (hasTarget) return def.uses.find(u => u.target === 'other') || def.uses.find(u => u.id === def.defaultUse) || def.uses[0];
  return def.uses.find(u => u.id === def.defaultUse) || def.uses[0];
}

function describeItem(id) {
  const d = getItemDef(id); if (!d) return null;
  return { id: d.id, name: d.name, category: d.category, desc: d.desc, consumable: d.consumable, extra: !!d.extra, uses: d.uses.map(u => ({ id: u.id, name: u.name, desc: u.desc, target: u.target || 'self', check: u.check || null })) };
}
function catalogSummary() { return ITEMS.map(d => ({ id: d.id, name: d.name, category: d.category, consumable: d.consumable, uses: d.uses.length, extra: !!d.extra })); }

module.exports = {
  ITEMS, CATALOG_ITEMS, EXTRA_ITEMS, ITEM_MAP, getItemDef, listItems, catalogSize, usesCount,
  findItemId, matchItemUse, describeItem, catalogSummary, norm
};
