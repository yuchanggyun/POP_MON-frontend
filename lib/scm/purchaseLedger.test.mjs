// /scm/purchase-ledger 유닛 — 스코핑 강제(red-green) + 봉투 21필드 + IsDelvCfm 고정.
import { test } from 'node:test';
import assert from 'node:assert';
import {
  buildPurchaseLedgerFields, validatePurchaseLedgerFilters, queryPurchaseLedger,
} from './purchaseLedger.mjs';
import { resolveCustScope } from './scope.mjs';

const BASE = { dateFr: '20260101', dateTo: '20260331' };

test('buildPurchaseLedgerFields — 봉투 21필드 (WITH 블록 육안 판독과 1:1)', () => {
  assert.deepStrictEqual(Object.keys(buildPurchaseLedgerFields(BASE, { custSeq: 0 })), [
    'BizUnit', 'InvoiceDateFr', 'InvoiceDateTo', 'UMOutKind', 'InvoiceNo', 'DeptSeq', 'EmpSeq',
    'CustSeq', 'CustNo', 'ItemSeq', 'ItemNo', 'PJTName', 'PJTNo', 'WBSName', 'SMProgressType',
    'SourceTableSeq', 'SourceNo', 'SourceRefNo', 'SMExpKind', 'IsDelvCfm', 'WHSeq',
  ]);
});

// ★probe §2 실측: 빈값이면 SP가 조용히 0행. 클라이언트가 덮어쓸 수 없게 고정한다.
test('buildPurchaseLedgerFields — IsDelvCfm은 항상 "0" (빈값이면 SP가 0행 반환)', () => {
  assert.strictEqual(buildPurchaseLedgerFields(BASE, { custSeq: 0 }).IsDelvCfm, '0');
  // 요청으로 덮어쓰기 시도해도 무시
  assert.strictEqual(buildPurchaseLedgerFields({ ...BASE, isDelvCfm: '1', IsDelvCfm: '' },
    { custSeq: 0 }).IsDelvCfm, '0');
});

// ★red-green: 이 화면의 원본 SP는 외주계약형 협력사를 스코핑하지 못한다(probe §3).
// 웹은 scope 산출값을 봉투에 강제 주입해 그 결함을 덮는다 — 이 단언이 그 방어선이다.
test('buildPurchaseLedgerFields — 요청 CustSeq를 무시하고 scope 값만 봉투에 넣는다', () => {
  const scope = resolveCustScope({ custSeq: 23862 }, 0);   // 외주계약형: 세션에 해석된 값
  assert.strictEqual(scope.custSeq, 23862);
  assert.strictEqual(scope.forced, true);
  const f = buildPurchaseLedgerFields({ ...BASE, custSeq: 0 }, scope);
  assert.strictEqual(f.CustSeq, 23862, '0이 새면 원화면과 같은 전사 노출이 된다');
});

test('buildPurchaseLedgerFields — 사내 세션은 요청 거래처 필터를 수용', () => {
  const scope = resolveCustScope({ custSeq: 0 }, 23862);
  assert.strictEqual(scope.forced, false);
  assert.strictEqual(buildPurchaseLedgerFields(BASE, scope).CustSeq, 23862);
});

test('buildPurchaseLedgerFields — 형식 위반/초과 길이는 정규화', () => {
  const f = buildPurchaseLedgerFields(
    { dateFr: '2026-01-01', dateTo: 20260331, whSeq: 'x', invoiceNo: 'I'.repeat(40), itemNo: 'N'.repeat(50) },
    { custSeq: 0 },
  );
  assert.strictEqual(f.InvoiceDateFr, '');
  assert.strictEqual(f.InvoiceDateTo, '');
  assert.strictEqual(f.WHSeq, '');
  assert.strictEqual(f.InvoiceNo.length, 20);
  assert.strictEqual(f.ItemNo.length, 30);
});

test('validatePurchaseLedgerFilters — 날짜 필수', () => {
  assert.match(validatePurchaseLedgerFilters({}), /전표일자/);
  assert.match(validatePurchaseLedgerFilters({ dateFr: '20260331', dateTo: '20260101' }), /늦습니다/);
  assert.strictEqual(validatePurchaseLedgerFilters(BASE), null);
});

function fakePool(rows) {
  return {
    request: () => ({
      input() { return this; },
      async execute() { return { recordset: rows }; },
    }),
  };
}

// ★red-green: SP가 타사 행을 섞어 반환해도(= 원화면 결함 시나리오) 앱 필터가 걷어낸다.
test('queryPurchaseLedger — 협력사 스코프는 타사 행을 반환하지 않는다', async () => {
  const mixed = [
    { InvoiceSeq: 1, CustSeq: 23862 },
    { InvoiceSeq: 2, CustSeq: 12 },      // 타사 혼입
    { InvoiceSeq: 3, CustSeq: 23862 },
  ];
  const rows = await queryPurchaseLedger(fakePool(mixed), { companySeq: 1, userSeq: 487 }, BASE,
    { custSeq: 23862, forced: true });
  assert.strictEqual(rows.length, 2);
  assert.ok(rows.every((r) => r.CustSeq === 23862));
});

test('queryPurchaseLedger — 사내 스코프(custSeq=0)는 전 거래처 통과', async () => {
  const rows = await queryPurchaseLedger(
    fakePool([{ CustSeq: 23862 }, { CustSeq: 12 }]),
    { companySeq: 1, userSeq: 294 }, BASE, { custSeq: 0, forced: false },
  );
  assert.strictEqual(rows.length, 2);
});
