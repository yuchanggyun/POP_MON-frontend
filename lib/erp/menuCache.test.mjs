// 실행: cd frontend && node --test lib/erp/menuCache.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
const { getMenuCached, setMenuCached, _clearMenuCache } = await import('./menuCache.mjs');

test('저장 후 만료 전 → 히트(동일 value)', () => {
  _clearMenuCache();
  const now = 1000;
  const tree = [{ seq: 1, name: 'A' }];
  setMenuCached('1:603', tree, now);
  assert.deepEqual(getMenuCached('1:603', now + 1000), tree);
});

test('만료 후 → miss(null)', () => {
  _clearMenuCache();
  process.env.ERP_MENU_CACHE_TTL_SEC = '300';
  const now = 1000;
  setMenuCached('1:603', [{ seq: 1 }], now);
  assert.equal(getMenuCached('1:603', now + 300 * 1000 + 1), null);
  delete process.env.ERP_MENU_CACHE_TTL_SEC;
});

test('키 격리 — 다른 user 누출 없음', () => {
  _clearMenuCache();
  const now = 1000;
  setMenuCached('1:603', [{ a: 1 }], now);
  assert.equal(getMenuCached('1:999', now), null);
});

test('TTL env 오버라이드 — 10초', () => {
  _clearMenuCache();
  process.env.ERP_MENU_CACHE_TTL_SEC = '10';
  const now = 1000;
  setMenuCached('1:603', [{ a: 1 }], now);
  assert.notEqual(getMenuCached('1:603', now + 9 * 1000), null);   // 9s < 10s → 히트
  assert.equal(getMenuCached('1:603', now + 11 * 1000), null);     // 11s > 10s → miss
  delete process.env.ERP_MENU_CACHE_TTL_SEC;
});
