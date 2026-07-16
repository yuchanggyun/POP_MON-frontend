export function makeRateLimiter({ max = 10, windowMs = 60000 }: { max?: number; windowMs?: number } = {}) {
  const hits = new Map<string, number[]>();
  return (key: string): { ok: boolean; retryAfter?: number } => {
    const now = Date.now();
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) {
      hits.set(key, arr);
      return { ok: false, retryAfter: Math.ceil(windowMs / 1000) };
    }
    arr.push(now);
    hits.set(key, arr);
    return { ok: true };
  };
}

export const loginLimiter = makeRateLimiter({ max: 10, windowMs: 5 * 60 * 1000 });

export function sameOriginFromHeaders(origin: string | null, host: string | null): boolean {
  if (!origin) return true; // 동일출처 폼 전송(Origin 없음) 허용
  try {
    return new URL(origin).host === (host || '');
  } catch {
    return false;
  }
}
