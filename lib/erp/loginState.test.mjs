// 실행: cd frontend && node --test lib/erp/loginState.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { nextFailState } from './loginState.mjs';

const policy = { maxLoginFailToMin: 30 };

test('첫 실패 → cnt 1, 창 시작 now', () => {
  const now = new Date('2026-07-13T10:00:00');
  const s = nextFailState({ loginFailCnt: 0, loginFailFirstTime: null, policy, now });
  assert.equal(s.cnt, 1);
  assert.equal(s.firstFailTime, now);
});

test('창 안 연속 실패 → 누적 +1, 창 시작 유지', () => {
  const first = new Date('2026-07-13T10:00:00');
  const now = new Date('2026-07-13T10:10:00'); // 10분 경과(<30)
  const s = nextFailState({ loginFailCnt: 2, loginFailFirstTime: first, policy, now });
  assert.equal(s.cnt, 3);
  assert.equal(s.firstFailTime.getTime(), first.getTime());
});

test('창 밖 실패 → 1로 리셋, 창 시작 now', () => {
  const first = new Date('2026-07-13T10:00:00');
  const now = new Date('2026-07-13T10:40:00'); // 40분 경과(>30)
  const s = nextFailState({ loginFailCnt: 4, loginFailFirstTime: first, policy, now });
  assert.equal(s.cnt, 1);
  assert.equal(s.firstFailTime, now);
});
