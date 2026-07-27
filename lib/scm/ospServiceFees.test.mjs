// /scm/osp-service-fees 유닛 — 스코핑 강제(red-green) + 봉투 계약 + UserSeq 전달 고정.
import { test } from 'node:test';
import assert from 'node:assert';
import { buildOspFeeFields, validateOspFeeFilters, queryOspServiceFees } from './ospServiceFees.mjs';
import { resolveCustScope } from './scope.mjs';

const BASE = { dateFr: '20260101', dateTo: '20261231' };

test('buildOspFeeFields — 봉투 8필드 (거래처는 CustSeq가 아니라 OutCustSeq)', () => {
  assert.deepStrictEqual(Object.keys(buildOspFeeFields(BASE, { custSeq: 0 })), [
    'FactUnit', 'WorkDate', 'WorkDateTo', 'DeptName', 'GoodItemName', 'GoodItemNo',
    'OutCustSeq', 'ProcName',
  ]);
});

// ★red-green: 협력사 세션이 타사를 요청해도 봉투엔 세션값만.
test('buildOspFeeFields — 요청 거래처를 무시하고 scope 값만 봉투에 넣는다', () => {
  const scope = resolveCustScope({ custSeq: 73253 }, 50886);
  assert.strictEqual(scope.custSeq, 73253);
  assert.strictEqual(scope.forced, true);
  const f = buildOspFeeFields({ ...BASE, outCustSeq: 50886, custSeq: 50886 }, scope);
  assert.strictEqual(f.OutCustSeq, 73253);
});

test('buildOspFeeFields — 사내 세션은 요청 거래처 필터를 수용', () => {
  const scope = resolveCustScope({ custSeq: 0 }, 73253);
  assert.strictEqual(scope.forced, false);
  assert.strictEqual(buildOspFeeFields(BASE, scope).OutCustSeq, 73253);
});

test('buildOspFeeFields — 형식 위반 입력은 무필터로 정규화', () => {
  const f = buildOspFeeFields({ dateFr: '2026-01-01', dateTo: 20261231, factUnit: 'x' }, { custSeq: 0 });
  assert.strictEqual(f.WorkDate, '');
  assert.strictEqual(f.WorkDateTo, '');
  assert.strictEqual(f.FactUnit, '');
});

test('validateOspFeeFilters — 날짜 필수', () => {
  assert.match(validateOspFeeFilters({}), /작업일자/);
  assert.match(validateOspFeeFilters({ dateFr: '20261231', dateTo: '20260101' }), /늦습니다/);
  assert.strictEqual(validateOspFeeFilters(BASE), null);
});

function capturingPool(rows) {
  const seen = {};
  return {
    seen,
    request: () => ({
      input(name, _t, v) { seen[name] = v; return this; },
      async execute(sp) { seen.sp = sp; return { recordset: rows }; },
    }),
  };
}

// ★이 화면 고유: @UserSeq가 스코핑의 입력이다. 0으로 새면 SP가 0행을 반환한다(실측).
test('queryOspServiceFees — 세션 UserSeq를 SP에 그대로 전달한다', async () => {
  const pool = capturingPool([]);
  await queryOspServiceFees(pool, { companySeq: 1, userSeq: 332 }, BASE, { custSeq: 73253 });
  assert.strictEqual(pool.seen.UserSeq, 332, 'UserSeq 미전달 시 SP가 0행을 반환한다');
  assert.strictEqual(pool.seen.sp, 'EVDM_SPDSFCOutsourcingListQuery_WEB');
});

// ★red-green: SP가 타사 행을 섞어 반환해도 앱 필터가 걷어낸다.
test('queryOspServiceFees — 협력사 스코프는 타사 행을 반환하지 않는다', async () => {
  const mixed = [
    { WorkReportSeq: 1, CustSeq: 73253 },
    { WorkReportSeq: 2, CustSeq: 50886 },   // 타사 혼입(IsInEmp 오분류 시나리오)
    { WorkReportSeq: 3, CustSeq: 73253 },
  ];
  const rows = await queryOspServiceFees(capturingPool(mixed), { companySeq: 1, userSeq: 332 }, BASE,
    { custSeq: 73253, forced: true });
  assert.strictEqual(rows.length, 2);
  assert.ok(rows.every((r) => r.CustSeq === 73253));
});

test('queryOspServiceFees — 사내 스코프(custSeq=0)는 전 거래처 통과', async () => {
  const rows = await queryOspServiceFees(
    capturingPool([{ CustSeq: 73253 }, { CustSeq: 50886 }]),
    { companySeq: 1, userSeq: 294 }, BASE, { custSeq: 0, forced: false },
  );
  assert.strictEqual(rows.length, 2);
});
