// Server-only helper (no "use client" — used from Next.js API routes).
// Gemini occasionally returns 503 (model overloaded) or 429 (rate limited) —
// both are transient, so a short backoff-and-retry clears most of them
// without the caller needing to manually retry.

export function isRetryableError(err) {
  const status = err?.status || err?.code || err?.error?.code;
  const message = err?.message || err?.error?.message || "";
  return status === 503 || status === 429 || /UNAVAILABLE|overloaded|RESOURCE_EXHAUSTED/i.test(message);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateWithRetry(ai, params, maxRetries = 2) {
  let lastErr;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err) {
      lastErr = err;
      if (!isRetryableError(err) || attempt === maxRetries) throw err;
      await sleep(1000 * 2 ** attempt); // 1s, then 2s
    }
  }
  throw lastErr;
}
