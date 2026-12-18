// Bounded-retry wrapper around client.call for slow or flaky gateway windows.
// Each attempt gets its own timeout, while the total time stays within totalMs.
// (The shared llm.js client treats timeoutMs as the total budget for one call(), so retries live here.)
'use strict';

async function callWithRetry(client, req, { totalMs = 20000, attemptMs = 9000, attempts = 2 } = {}) {
  if (!client || typeof client.call !== 'function') throw new Error('LLM client is not available');
  const deadline = Date.now() + Math.max(300, Number(totalMs) || 20000);
  const rounds = Math.max(1, Number(attempts) || 2);
  const per = Math.max(300, Number(attemptMs) || 9000);
  let lastErr = null;
  for (let i = 0; i < rounds; i++) {
    const remaining = deadline - Date.now();
    if (remaining < 250) break;
    try {
      return await client.call({ ...req, timeoutMs: Math.min(per, remaining), maxRetries: 0 });
    } catch (e) { lastErr = e; }
  }
  throw lastErr || Object.assign(new Error('Request timed out after ' + totalMs + 'ms'), { name: 'TimeoutError' });
}

module.exports = { callWithRetry };
