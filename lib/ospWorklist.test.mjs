import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flattenWorklist, deriveCustSeq, statsToMap } from './ospWorklist.mjs';

const CELLS = [
  { model: 'A', wanNo: 'W1', part: '몸통', proc: 258, byPlan: [
    { prodPlanNo: 'P1', itemNo: 'I1', vendorName: '신진', pendingQty: 5, custSeq: 50886, amount: 111 },
    { prodPlanNo: 'P2', itemNo: 'I2', vendorName: '미성', pendingQty: 3, custSeq: 73253 },
  ] },
];
const STATS = statsToMap([
  { WanNo: 'W1', ProcSeq: 258, ProdPlanNo: 'P1', ActiveCount: 1, ActiveQty: 5, PausedCount: 2, PausedQty: 8, DoneCount: 3, DoneQty: 20 },
]);
const COMPLETED = new Set(['P2|258']);
const WO = { 'P1|258': 'WO-P1-258', 'P2|258': 'WO-P2-258' };

test('flattenWorklist: 진행중/일시중단/완료 + 작업지시, 금액 없음', () => {
  const rows = flattenWorklist(CELLS, STATS, { scoped: false }, COMPLETED, WO);
  const p1 = rows.find(r => r.prodPlanNo === 'P1');
  assert.equal(p1.activeCount, 1); assert.equal(p1.activeQty, 5);
  assert.equal(p1.pausedCount, 2); assert.equal(p1.pausedQty, 8);
  assert.equal(p1.doneCount, 3); assert.equal(p1.doneQty, 20);
  assert.equal(p1.workOrderNo, 'WO-P1-258');
  assert.equal(p1.locked, false);
  assert.equal('amount' in p1, false);
});

test('flattenWorklist: 통계없으면 0, 완료→locked, WO없으면 빈문자', () => {
  const rows = flattenWorklist(CELLS, STATS, { scoped: false }, COMPLETED, {});
  const p2 = rows.find(r => r.prodPlanNo === 'P2');
  assert.equal(p2.activeCount, 0); assert.equal(p2.pausedCount, 0); assert.equal(p2.doneCount, 0);
  assert.equal(p2.locked, true);
  assert.equal(p2.workOrderNo, '');
});

test('flattenWorklist: 스코프 필터 + woByKey 생략 안전', () => {
  const rows = flattenWorklist(CELLS, STATS, { scoped: true, custSeq: 50886 }, COMPLETED);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].prodPlanNo, 'P1');
  assert.equal(rows[0].workOrderNo, '');
});

test('deriveCustSeq 유지', () => {
  assert.equal(deriveCustSeq(CELLS, { wanNo: 'W1', proc: 258, prodPlanNo: 'P2' }), 73253);
});
