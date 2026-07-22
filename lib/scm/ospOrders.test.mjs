import { test } from 'node:test';
import assert from 'node:assert';
import { buildOspOrderFields, normalizeDupColumns } from './ospOrders.mjs';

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

// mssql 동명 중복 컬럼 배열 병합(docs/scm-web/probes/osp_orders_equiv.md §3) 표시 정규화.
test('normalizeDupColumns: 전 요소 동일 배열은 스칼라로', () => {
  const out = normalizeDupColumns([{ CustSeq: [73253, 73253], a: 1 }]);
  assert.strictEqual(out[0].CustSeq, 73253);
  assert.strictEqual(out[0].a, 1);
});
test('normalizeDupColumns: 불일치 배열은 원본 유지(정보 보존)', () => {
  const out = normalizeDupColumns([{ CustSeq: [73253, 0] }]);
  assert.deepStrictEqual(out[0].CustSeq, [73253, 0]);
});
test('normalizeDupColumns: 입력 불변(원본 rows/객체 미변형)', () => {
  const input = [{ CustSeq: [1, 1] }];
  const snapshot = JSON.parse(JSON.stringify(input));
  normalizeDupColumns(input);
  assert.deepStrictEqual(input, snapshot);
});
