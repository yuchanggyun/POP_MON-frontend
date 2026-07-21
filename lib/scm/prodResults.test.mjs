import { test } from 'node:test';
import assert from 'node:assert';
import { buildProdResultFields, enforceCustScope } from './prodResults.mjs';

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

// SP CustSeq 필터 무효 실측(docs/scm-web/probes/pilot_prod_equiv.md) — 앱 레이어 사후 필터 red-green.
test('enforceCustScope: custSeq≠0이면 타사행 제거 (SP 필터 무효 대비 앱 강제)', () => {
  const rows = [{ CustSeq: 50886, a: 1 }, { CustSeq: 0, a: 2 }, { CustSeq: 1, a: 3 }];
  const out = enforceCustScope(rows, { custSeq: 50886, forced: true });
  assert.deepStrictEqual(out.map((r) => r.a), [1]);
});

test('enforceCustScope: custSeq=0(사내 전체)은 무필터 통과', () => {
  const rows = [{ CustSeq: 0 }, { CustSeq: 7 }];
  assert.strictEqual(enforceCustScope(rows, { custSeq: 0, forced: false }).length, 2);
});

test('enforceCustScope: CustSeq 결측/문자행은 custSeq≠0에서 배제(안전측)', () => {
  const rows = [{ CustSeq: null }, {}, { CustSeq: '50886' }];
  assert.strictEqual(enforceCustScope(rows, { custSeq: 50886, forced: true }).length, 1); // '50886'→Number 일치만
});

test('enforceCustScope: scope 파손 시 예외', () => {
  assert.throws(() => enforceCustScope([], null), /custSeq/);
});
