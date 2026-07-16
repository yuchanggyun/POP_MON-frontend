import { describe, it, expect } from 'vitest';
import { makeRateLimiter, sameOriginFromHeaders } from './guard';

describe('rate limiter', () => {
  it('max 초과 시 ok:false + retryAfter', () => {
    const rl = makeRateLimiter({ max: 2, windowMs: 60000 });
    expect(rl('k').ok).toBe(true);
    expect(rl('k').ok).toBe(true);
    const third = rl('k');
    expect(third.ok).toBe(false);
    expect(third.retryAfter).toBeGreaterThan(0);
  });
  it('키가 다르면 독립 카운트', () => {
    const rl = makeRateLimiter({ max: 1, windowMs: 60000 });
    expect(rl('a').ok).toBe(true);
    expect(rl('b').ok).toBe(true);
  });
});

describe('sameOrigin', () => {
  it('origin 없음(동일출처 폼) 허용', () => {
    expect(sameOriginFromHeaders(null, '172.18.100.155:3002')).toBe(true);
  });
  it('host 일치 허용 / 불일치 거부', () => {
    expect(sameOriginFromHeaders('http://172.18.100.155:3002', '172.18.100.155:3002')).toBe(true);
    expect(sameOriginFromHeaders('http://evil.com', '172.18.100.155:3002')).toBe(false);
  });
});
