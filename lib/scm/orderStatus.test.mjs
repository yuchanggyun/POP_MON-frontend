// /scm/order-status 유닛 — 스코핑 강제(red-green) + 봉투 계약 + 날짜 필수.
import { test } from 'node:test';
import assert from 'node:assert';
import { buildOrderStatusFields, validateOrderStatusFilters, queryOrderStatus } from './orderStatus.mjs';
import { resolveCustScope } from './scope.mjs';

const BASE = { dateFr: '20260101', dateTo: '20261231' };

test('buildOrderStatusFields — 봉투 10필드 (orders 11필드에서 PONo 제외)', () => {
  assert.deepStrictEqual(Object.keys(buildOrderStatusFields(BASE, { custSeq: 0 })), [
    'FrDate', 'ToDate', 'ItemName', 'ItemNo', 'Spec', 'DeptName', 'WHName',
    'DelvStatus', 'CustSeq', 'OrderC',
  ]);
});

// ★red-green: 협력사 세션이 타사를 요청해도 봉투엔 세션값만.
test('buildOrderStatusFields — 요청 CustSeq를 무시하고 scope 값만 봉투에 넣는다', () => {
  const scope = resolveCustScope({ custSeq: 62206 }, 23862);
  assert.strictEqual(scope.custSeq, 62206);
  assert.strictEqual(scope.forced, true);
  assert.strictEqual(buildOrderStatusFields({ ...BASE, custSeq: 23862 }, scope).CustSeq, 62206);
});

test('buildOrderStatusFields — 사내 세션은 요청 거래처 필터를 수용', () => {
  const scope = resolveCustScope({ custSeq: 0 }, 62206);
  assert.strictEqual(scope.forced, false);
  assert.strictEqual(buildOrderStatusFields(BASE, scope).CustSeq, 62206);
});

test('buildOrderStatusFields — 형식 위반 입력은 무필터로 정규화', () => {
  const f = buildOrderStatusFields(
    { dateFr: '2026-01-01', dateTo: 20261231, delvStatus: 'abc', orderC: '-1' }, { custSeq: 0 },
  );
  assert.strictEqual(f.FrDate, '');
  assert.strictEqual(f.ToDate, '');
  assert.strictEqual(f.DelvStatus, '');
  assert.strictEqual(f.OrderC, '');
});

test('validateOrderStatusFilters — 날짜 필수 (전기간 스캔 차단)', () => {
  assert.match(validateOrderStatusFilters({}), /납기일/);
  assert.match(validateOrderStatusFilters({ dateFr: '20261231', dateTo: '20260101' }), /늦습니다/);
  assert.strictEqual(validateOrderStatusFilters(BASE), null);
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
test('queryOrderStatus — 협력사 스코프는 타사 행을 반환하지 않는다', async () => {
  const mixed = [
    { POSeq: 1, CustSeq: 62206 },
    { POSeq: 2, CustSeq: 23862 },   // 타사 혼입
    { POSeq: 3, CustSeq: 62206 },
  ];
  const rows = await queryOrderStatus(fakePool(mixed), { companySeq: 1, userSeq: 766 }, BASE,
    { custSeq: 62206, forced: true });
  assert.strictEqual(rows.length, 2);
  assert.ok(rows.every((r) => r.CustSeq === 62206));
});

test('queryOrderStatus — 사내 스코프(custSeq=0)는 전 거래처 통과', async () => {
  const rows = await queryOrderStatus(
    fakePool([{ CustSeq: 62206 }, { CustSeq: 23862 }]),
    { companySeq: 1, userSeq: 1 }, BASE, { custSeq: 0, forced: false },
  );
  assert.strictEqual(rows.length, 2);
});

test('queryOrderStatus — 절단 없음: 반환 건수가 SP 결과와 일치', async () => {
  const many = Array.from({ length: 5000 }, (_, i) => ({ POSeq: i, CustSeq: 0 }));
  const rows = await queryOrderStatus(fakePool(many), { companySeq: 1, userSeq: 1 }, BASE, { custSeq: 0 });
  assert.strictEqual(rows.length, 5000);
});
