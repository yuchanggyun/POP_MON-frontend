import { test } from 'node:test';
import assert from 'node:assert';
import { makeRateLimiter } from './guard.mjs';
test('5회 초과 차단', () => {
  const rl = makeRateLimiter({ max: 5, windowMs: 1000 });
  for (let i = 0; i < 5; i++) assert.equal(rl('k').ok, true);
  assert.equal(rl('k').ok, false);
});
