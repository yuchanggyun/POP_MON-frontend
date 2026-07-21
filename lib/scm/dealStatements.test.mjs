import { test } from 'node:test';
import assert from 'node:assert';
import { buildDealStatementFields } from './dealStatements.mjs';

const SCOPE_PARTNER = { custSeq: 50886, forced: true };
const SCOPE_INTERNAL_ALL = { custSeq: 0, forced: false };

test('봉투 필드: SP 계약 7필드 정확히, 여분 없음', () => {
  const f = buildDealStatementFields({ dateFr: '20260701', dateTo: '20260721' }, SCOPE_INTERNAL_ALL);
  assert.deepStrictEqual(Object.keys(f).sort(),
    ['CustSeq', 'DateFr', 'DateTo', 'DealNo', 'ItemName', 'ItemNo', 'PONo']);
});

test('CustSeq는 scope에서만 온다 — filters의 custSeq류 키는 무시', () => {
  const f = buildDealStatementFields({ custSeq: 99999, CustSeq: 88888 }, SCOPE_PARTNER);
  assert.strictEqual(f.CustSeq, 50886);
});

test('날짜: YYYYMMDD 8자만 통과, 그 외는 빈 문자열(SP 기본값 위임)', () => {
  const ok = buildDealStatementFields({ dateFr: '20260701', dateTo: '20260721' }, SCOPE_INTERNAL_ALL);
  assert.strictEqual(ok.DateFr, '20260701');
  const bad = buildDealStatementFields({ dateFr: '2026-07-01', dateTo: 'x' }, SCOPE_INTERNAL_ALL);
  assert.strictEqual(bad.DateFr, '');
  assert.strictEqual(bad.DateTo, '');
});

test('텍스트 필터: 문자열 아닌 값은 빈 문자열, 최대 100자 절단', () => {
  const f = buildDealStatementFields({ itemNo: 'A'.repeat(200), dealNo: 7 }, SCOPE_INTERNAL_ALL);
  assert.strictEqual(f.ItemNo.length, 100);
  assert.strictEqual(f.DealNo, '');
});

test('입력 객체 불변', () => {
  const filters = { dateFr: '20260701' };
  const snap = JSON.stringify(filters);
  buildDealStatementFields(filters, SCOPE_INTERNAL_ALL);
  assert.strictEqual(JSON.stringify(filters), snap);
});
