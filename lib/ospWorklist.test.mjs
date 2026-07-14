import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flattenWorklist, deriveCustSeq } from './ospWorklist.mjs';

const CELLS = [
  { model: 'A', wanNo: 'W1', part: '몸통', proc: 256, amount: 999, byPlan: [
    { prodPlanNo: 'P1', itemNo: 'I1', vendorName: '신진', pendingQty: 5, custSeq: 50886, amount: 111 },
    { prodPlanNo: 'P2', itemNo: 'I2', vendorName: '미성', pendingQty: 3, custSeq: 73253, amount: 222 },
  ] },
];
const ACT = { 'W1|256': { activeCount: 2, lastStart: '2026-07-14T09:00:00' } };

test('flattenWorklist: 미스코프 → 전체, 금액 필드 없음', () => {
  const rows = flattenWorklist(CELLS, ACT, { scoped: false });
  assert.equal(rows.length, 2);
  assert.equal('amount' in rows[0], false);
  assert.equal(rows[0].activeCount, 2);
  assert.equal(rows[0].procName, '가공');
});

test('flattenWorklist: 스코프 → 자기 custSeq 행만', () => {
  const rows = flattenWorklist(CELLS, ACT, { scoped: true, custSeq: 50886 });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].prodPlanNo, 'P1');
});

test('deriveCustSeq: (wanNo,proc,prodPlanNo) 매칭 행의 custSeq', () => {
  assert.equal(deriveCustSeq(CELLS, { wanNo: 'W1', proc: 256, prodPlanNo: 'P2' }), 73253);
  assert.equal(deriveCustSeq(CELLS, { wanNo: 'W1', proc: 256, prodPlanNo: 'ZZZ' }), null);
  assert.equal(deriveCustSeq(CELLS, { wanNo: 'NOPE', proc: 256, prodPlanNo: 'P1' }), null);
});
