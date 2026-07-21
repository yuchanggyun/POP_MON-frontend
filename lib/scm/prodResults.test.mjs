import { test } from 'node:test';
import assert from 'node:assert';
import { buildProdResultFields } from './prodResults.mjs';

const PARTNER = { custSeq: 50886, forced: true };
const INTERNAL = { custSeq: 0, forced: false };

test('봉투 필드: 노출 필터 + CustSeq만, 계약 필드명 정확', () => {
  const f = buildProdResultFields({ dateFr: '20260701', dateTo: '20260721', goodItemNo: 'AB', workOrderNo: 'W1' }, INTERNAL);
  assert.deepStrictEqual(Object.keys(f).sort(),
    ['CustSeq', 'GoodItemName', 'GoodItemNo', 'WorkDate', 'WorkDateTo', 'WorkOrderNo']);
  assert.strictEqual(f.WorkDate, '20260701');
  assert.strictEqual(f.WorkDateTo, '20260721');
});

test('CustSeq는 scope 산출값만 — 요청 custSeq 무시', () => {
  const f = buildProdResultFields({ custSeq: 12345 }, PARTNER);
  assert.strictEqual(f.CustSeq, 50886);
});

test('기간 미지정 시 빈 문자열(SP 무필터) — 크래시 없음', () => {
  const f = buildProdResultFields({}, INTERNAL);
  assert.strictEqual(f.WorkDate, '');
  assert.strictEqual(f.WorkDateTo, '');
});

test('비정상 날짜는 빈 문자열로', () => {
  assert.strictEqual(buildProdResultFields({ dateFr: '2026-07-01' }, INTERNAL).WorkDate, '');
});
