// /scm/sales-ledger 유닛 — 스코핑 강제(red-green) + 봉투 20필드 계약 + 날짜 필수.
import { test } from 'node:test';
import assert from 'node:assert';
import { buildSalesLedgerFields, validateSalesLedgerFilters, querySalesLedger } from './salesLedger.mjs';
import { resolveCustScope } from './scope.mjs';

const BASE = { dateFr: '20260101', dateTo: '20261231' };

test('buildSalesLedgerFields — 봉투 20필드 (WITH 블록 육안 판독과 1:1)', () => {
  assert.deepStrictEqual(Object.keys(buildSalesLedgerFields(BASE, { custSeq: 0 })), [
    'DelvInDateFr', 'DelvInDateTo', 'CustSeq', 'ItemNo', 'PONo', 'SMAssetKind', 'SMImpType',
    'DelvInNo', 'ItemName', 'WHSeq', 'PJTName', 'PJTNo', 'BizUnit', 'DeptSeq', 'EmpSeq',
    'SMDelvInType', 'DelvNo', 'TopUnitName', 'TopUnitNo', 'Spec',
  ]);
});

// ★red-green: 협력사 세션이 타사를 요청해도 봉투엔 세션값만.
test('buildSalesLedgerFields — 요청 CustSeq를 무시하고 scope 값만 봉투에 넣는다', () => {
  const scope = resolveCustScope({ custSeq: 23862 }, 50886);
  assert.strictEqual(scope.custSeq, 23862);
  assert.strictEqual(scope.forced, true);
  assert.strictEqual(buildSalesLedgerFields({ ...BASE, custSeq: 50886 }, scope).CustSeq, 23862);
});

test('buildSalesLedgerFields — 사내 세션은 요청 거래처 필터를 수용', () => {
  const scope = resolveCustScope({ custSeq: 0 }, 23862);
  assert.strictEqual(scope.forced, false);
  assert.strictEqual(buildSalesLedgerFields(BASE, scope).CustSeq, 23862);
});

test('buildSalesLedgerFields — 형식 위반/초과 길이는 정규화', () => {
  const f = buildSalesLedgerFields(
    { dateFr: '2026-01-01', dateTo: 20261231, whSeq: 'x', poNo: 'P'.repeat(30), spec: 'S'.repeat(400) },
    { custSeq: 0 },
  );
  assert.strictEqual(f.DelvInDateFr, '');
  assert.strictEqual(f.DelvInDateTo, '');
  assert.strictEqual(f.WHSeq, '');
  assert.strictEqual(f.PONo.length, 12);
  assert.strictEqual(f.Spec.length, 200);
});

test('validateSalesLedgerFilters — 날짜 필수 (전기간 스캔 차단)', () => {
  assert.match(validateSalesLedgerFilters({}), /입고일자/);
  assert.match(validateSalesLedgerFilters({ dateFr: '20261231', dateTo: '20260101' }), /늦습니다/);
  assert.strictEqual(validateSalesLedgerFilters(BASE), null);
});

function fakePool(rows) {
  return {
    request: () => ({
      input() { return this; },
      async execute() { return { recordset: rows }; },
    }),
  };
}

// ★red-green: SP가 타사 행을 섞어 반환해도 앱 필터가 걷어낸다.
test('querySalesLedger — 협력사 스코프는 타사 행을 반환하지 않는다', async () => {
  const mixed = [
    { DelvInSeq: 1, CustSeq: 23862 },
    { DelvInSeq: 2, CustSeq: 50886 },   // 타사 혼입
    { DelvInSeq: 3, CustSeq: 23862 },
  ];
  const rows = await querySalesLedger(fakePool(mixed), { companySeq: 1, userSeq: 487 }, BASE,
    { custSeq: 23862, forced: true });
  assert.strictEqual(rows.length, 2);
  assert.ok(rows.every((r) => r.CustSeq === 23862));
});

test('querySalesLedger — 사내 스코프(custSeq=0)는 전 거래처 통과', async () => {
  const rows = await querySalesLedger(
    fakePool([{ CustSeq: 23862 }, { CustSeq: 50886 }]),
    { companySeq: 1, userSeq: 294 }, BASE, { custSeq: 0, forced: false },
  );
  assert.strictEqual(rows.length, 2);
});

test('querySalesLedger — 절단 없음: 반환 건수가 SP 결과와 일치', async () => {
  const many = Array.from({ length: 3000 }, (_, i) => ({ DelvInSeq: i, CustSeq: 0 }));
  const rows = await querySalesLedger(fakePool(many), { companySeq: 1, userSeq: 294 }, BASE, { custSeq: 0 });
  assert.strictEqual(rows.length, 3000);
});
