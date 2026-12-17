// Tiny helpers for the item catalogue data files.
'use strict';

// U(name, desc, effect, opts) — one of the ten "interesting uses" of an item.
// opts: { target?: 'other', check?: { skill, difficulty }, fail?: effectObject, failText?: string, consume?: boolean, visualCue?: object }
function U(name, desc, effect, opts = {}) {
  return { name, desc, effect: effect || {}, ...opts };
}

// D(id, name, category, desc, consumable, uses[10], extra?) — an item definition.
function D(id, name, category, desc, consumable, uses, extra = {}) {
  if (!Array.isArray(uses) || uses.length !== 10) throw new Error(id + ' must define exactly 10 uses, got ' + (uses ? uses.length : 0));
  const seen = new Set();
  for (const u of uses) {
    if (!u || !u.name || !u.desc || !u.effect || typeof u.effect !== 'object') throw new Error(id + ': bad use entry ' + (u && u.name));
    if (u.target && !['other'].includes(u.target)) throw new Error(id + ': bad target ' + u.target);
    if (u.check && (!['observation', 'charm', 'stealth', 'combat'].includes(u.check.skill) || !['easy', 'standard', 'hard'].includes(u.check.difficulty))) throw new Error(id + ': bad check in ' + u.name);
  }
  return {
    id, name, category, desc, consumable: !!consumable, defaultUse: 'u1',
    keywords: [name.toLowerCase()],
    uses: uses.map((u, i) => {
      const id2 = 'u' + (i + 1);
      if (seen.has(id2)) throw new Error(id + ': duplicate use id');
      seen.add(id2);
      return { id: id2, ...u };
    }),
    ...extra
  };
}
module.exports = { U, D };
