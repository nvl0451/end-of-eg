// Token & cost accounting for a session. Uses the gateway's real list_cost/allowance plus local estimates.
'use strict';
const DATA = require('./data.js');

const zero = () => ({ calls: 0, ok: 0, failed: 0, totalTokens: 0, promptTokens: 0, completionTokens: 0, reasoningTokens: 0, cachedTokens: 0, inputTokens: 0, outputTokens: 0, listCost: 0, allowance: 0, estimate: 0, latencyMs: 0 });

function add(into, e) {
  into.calls++;
  if (e.ok) into.ok++; else into.failed++;
  into.totalTokens += e.totalTokens || ((e.promptTokens || 0) + (e.completionTokens || 0));
  into.promptTokens += e.promptTokens || 0;
  into.completionTokens += e.completionTokens || 0;
  into.reasoningTokens += e.reasoningTokens || 0;
  into.cachedTokens += e.cachedTokens || 0;
  into.inputTokens += e.inputTokens || 0;
  into.outputTokens += e.outputTokens || 0;
  into.listCost += e.listCost || 0;
  into.allowance += e.allowance || 0;
  into.estimate += e.estimate || 0;
  into.latencyMs += e.latencyMs || 0;
}

const r6 = v => Math.round(v * 1e6) / 1e6;
const r4 = v => Math.round(v * 1e4) / 1e4;

function summarize(entries, state) {
  const totals = zero(), byKind = {}, byAgent = {}, turns = new Map();
  for (const e of entries || []) {
    add(totals, e);
    const k = e.kind || 'other';
    byKind[k] = byKind[k] || zero(); add(byKind[k], e);
    const a = e.agent || k;
    byAgent[a] = byAgent[a] || zero(); add(byAgent[a], e);
    const t = Number.isFinite(e.turn) ? e.turn : 0;
    if (!turns.has(t)) turns.set(t, { turn: t, ...zero(), time: null, breakdown: {} });
    const row = turns.get(t); add(row, e);
    if (e.ts) row.time = e.ts;
    const key = e.kind === 'npc' ? 'npc' : e.kind || 'other';
    row.breakdown[key] = (row.breakdown[key] || 0) + (e.allowance || 0);
  }
  const turnRows = [...turns.values()].sort((a, b) => a.turn - b.turn);
  const playedTurns = turnRows.filter(t => t.turn > 0).length;
  const avgPerTurn = playedTurns ? totals.allowance / playedTurns : 0;
  const cap = state ? state.config.budgetUSD : 2;
  const model = DATA.MODEL;
  const out = {
    model: { id: model.id, name: model.name, provider: model.provider },
    pricing: { inputPerM: model.rates.input, cacheReadPerM: model.rates.cacheRead, outputPerM: model.rates.output, peakMultiplier: model.peakMultiplier, goMonthlyAllowanceUSD: model.goMonthlyAllowanceUSD, peakNote: 'List prices double Mon-Fri 01:00-04:00 and 06:00-10:00 UTC. Go plan usage is counted at the discounted allowance value shown below.' },
    totals: { ...totals, listCost: r6(totals.listCost), allowance: r6(totals.allowance), estimate: r6(totals.estimate) },
    byKind: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, { ...v, listCost: r6(v.listCost), allowance: r6(v.allowance), estimate: r6(v.estimate) }])),
    byAgent: Object.fromEntries(Object.entries(byAgent).map(([k, v]) => [k, { ...v, listCost: r6(v.listCost), allowance: r6(v.allowance), estimate: r6(v.estimate) }])),
    turns: turnRows.map(t => ({ ...t, listCost: r6(t.listCost), allowance: r6(t.allowance), estimate: r6(t.estimate) })),
    playedTurns,
    avgPerTurn: r6(avgPerTurn),
    projectedTotal: r6(avgPerTurn * (state ? state.maxTurns : 50)),
    budget: { capUSD: cap, usedUSD: r6(totals.allowance), remainingUSD: r6(Math.max(0, cap - totals.allowance)), blocked: totals.allowance >= cap },
    projectedTurnsLeft: avgPerTurn > 0 ? Math.max(0, Math.floor((cap - totals.allowance) / avgPerTurn)) : null,
    recentEntries: (entries || []).slice(-24).map(e => ({ id: e.id, ts: e.ts, kind: e.kind, agent: e.agent, ok: e.ok, turn: e.turn, latencyMs: e.latencyMs, promptTokens: e.promptTokens, completionTokens: e.completionTokens, reasoningTokens: e.reasoningTokens, cachedTokens: e.cachedTokens, listCost: r6(e.listCost || 0), allowance: r6(e.allowance || 0), error: e.error || null }))
  };
  return out;
}

module.exports = { summarize, zero, r6, r4 };
