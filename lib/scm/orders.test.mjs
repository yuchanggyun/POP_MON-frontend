// /scm/orders 유닛 — 스코핑 강제(red-green) + 봉투 계약 + 날짜 필수 검증.
import { test } from 'node:test';
import assert from 'node:assert';
import { buildOrderFields, validateOrderFilters, queryOrders } from './orders.mjs';
import { resolveCustScope } from './scope.mjs';

const BASE = { dateFr: '20260101', dateTo: '20261231' };

test('buildOrderFields — 봉투 11필드 (probe §2 OPENXML WITH와 1:1)', () => {
  const fields = buildOrderFields(BASE, { custSeq: 0 });
  assert.deepStrictEqual(Object.keys(fields), [
    'FrDate', 'ToDate', 'ItemName', 'ItemNo', 'Spec', 'DeptName', 'WHName',
    'DelvStatus', 'CustSeq', 'OrderC', 'PONo',
  ]);
});

// ★red-green: 협력사 세션이 타사 CustSeq를 요청해도 봉투에는 세션값만 들어간다.
test('buildOrderFields — 요청 CustSeq를 무시하고 scope 값만 봉투에 넣는다', () => {
  const scope = resolveCustScope({ custSeq: 50886 }, 99999); // 협력사 세션 + 타사 요청
  assert.strictEqual(scope.custSeq, 50886);
  assert.strictEqual(scope.forced, true);
  const fields = buildOrderFields({ ...BASE, custSeq: 99999, CustSeq: 99999 }, scope);
  assert.strictEqual(fields.CustSeq, 50886, '요청값이 봉투에 새면 협력사가 타사를 조회한다');
});

test('buildOrderFields — 사내 세션은 요청 거래처 필터를 수용', () => {
  const scope = resolveCustScope({ custSeq: 0 }, 50886);
  assert.strictEqual(scope.forced, false);
  assert.strictEqual(buildOrderFields(BASE, scope).CustSeq, 50886);
});

test('buildOrderFields — 형식 위반 입력은 무필터로 정규화', () => {
  const f = buildOrderFields(
    { dateFr: '2026-01-01', dateTo: 20261231, delvStatus: 'abc', orderC: '-1' },
    { custSeq: 0 },
  );
  assert.strictEqual(f.FrDate, '');       // 8자 숫자 아님
  assert.strictEqual(f.ToDate, '');       // 문자열 아님
  assert.strictEqual(f.DelvStatus, '');
  assert.strictEqual(f.OrderC, '');
});

test('buildOrderFields — 텍스트는 SP 선언 길이로 절단', () => {
  const f = buildOrderFields({ ...BASE, itemName: 'x'.repeat(500), itemNo: 'y'.repeat(300) }, { custSeq: 0 });
  assert.strictEqual(f.ItemName.length, 400);
  assert.strictEqual(f.ItemNo.length, 200);
});

test('validateOrderFilters — 날짜 필수 (전기간 스캔 차단, probe §5)', () => {
  assert.match(validateOrderFilters({}), /납기일/);
  assert.match(validateOrderFilters({ dateFr: '20260101' }), /납기일/);
  assert.match(validateOrderFilters({ dateFr: '20261231', dateTo: '20260101' }), /늦습니다/);
  assert.strictEqual(validateOrderFilters(BASE), null);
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
test('queryOrders — 협력사 스코프는 타사 행을 반환하지 않는다', async () => {
  const mixed = [
    { POSeq: 1, CustSeq: 50886 },
    { POSeq: 2, CustSeq: 12 },      // 타사 혼입 (flags 오설정/SP 결함 시나리오)
    { POSeq: 3, CustSeq: 50886 },
  ];
  const scope = { custSeq: 50886, forced: true };
  const rows = await queryOrders(fakePool(mixed), { companySeq: 1, userSeq: 332 }, BASE, scope);
  assert.strictEqual(rows.length, 2);
  assert.ok(rows.every((r) => r.CustSeq === 50886), '타사 행이 통과하면 전사 노출이다');
});

test('queryOrders — 사내 스코프(custSeq=0)는 전 거래처 통과', async () => {
  const rows = await queryOrders(
    fakePool([{ POSeq: 1, CustSeq: 50886 }, { POSeq: 2, CustSeq: 12 }]),
    { companySeq: 1, userSeq: 1 }, BASE, { custSeq: 0, forced: false },
  );
  assert.strictEqual(rows.length, 2);
});

test('queryOrders — 절단 없음: 반환 건수가 SP 결과와 일치 (상한 미적용, 설계결정 2)', async () => {
  const many = Array.from({ length: 12000 }, (_, i) => ({ POSeq: i, CustSeq: 0 }));
  const rows = await queryOrders(fakePool(many), { companySeq: 1, userSeq: 1 }, BASE, { custSeq: 0 });
  assert.strictEqual(rows.length, 12000);
});
