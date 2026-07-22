import { test } from 'node:test';
import assert from 'node:assert';
import { buildOspOrderFields } from './ospOrders.mjs';

const PARTNER = { custSeq: 73253, forced: true };
const INTERNAL = { custSeq: 0, forced: false };

test('봉투: 노출 필터 8종 + CustSeq만, 필드명 계약 일치', () => {
  const f = buildOspOrderFields({ dateFr: '20260701', dateTo: '20260722', progStatus: '1', factUnit: '2' }, INTERNAL);
  assert.deepStrictEqual(Object.keys(f).sort(),
    ['CustSeq', 'FactUnit', 'GoodItemName', 'GoodItemNo', 'ProgStatus', 'WorkOrderDate', 'WorkOrderDateTo', 'WorkOrderNo']);
  assert.strictEqual(f.WorkOrderDate, '20260701');
});
test('CustSeq는 scope 산출값만', () => {
  assert.strictEqual(buildOspOrderFields({ custSeq: 999 }, PARTNER).CustSeq, 73253);
});
test('비정상 날짜/타입은 빈 문자열', () => {
  const f = buildOspOrderFields({ dateFr: '2026-07-01', workOrderNo: 7 }, INTERNAL);
  assert.strictEqual(f.WorkOrderDate, '');
  assert.strictEqual(f.WorkOrderNo, '');
});
test('ProgStatus/FactUnit: 숫자 문자열만 통과, 그 외 빈값', () => {
  const f = buildOspOrderFields({ progStatus: 'abc', factUnit: '10' }, INTERNAL);
  assert.strictEqual(f.ProgStatus, '');
  assert.strictEqual(f.FactUnit, '10');
});
