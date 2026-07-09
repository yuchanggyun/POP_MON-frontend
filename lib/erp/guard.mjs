export function makeRateLimiter({ max = 10, windowMs = 60000 } = {}) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) { hits.set(key, arr); return { ok: false, retryAfter: Math.ceil(windowMs / 1000) }; }
    arr.push(now); hits.set(key, arr); return { ok: true };
  };
}
export function sameOrigin(req) {
  const origin = req.headers.origin || '';
  const host = req.headers.host || '';
  if (!origin) return true; // 동일출처 폼 전송(Origin 없음) 허용
  try { return new URL(origin).host === host; } catch { return false; }
}
export const loginLimiter = makeRateLimiter({ max: 10, windowMs: 5 * 60 * 1000 });
