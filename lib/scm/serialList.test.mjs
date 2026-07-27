// /scm/serial-list 유닛 — 스코핑 강제(red-green) + 봉투 계약 + 원본 결함 흡수 검증.
import { test } from 'node:test';
import assert from 'node:assert';
import { buildSerialFields, validateSerialFilters, querySerialList } from './serialList.mjs';
import { resolveCustScope } from './scope.mjs';

const BASE = { dateFr: '20260101', dateTo: '20261231' };

test('buildSerialFields — 봉투 7필드 (probe §1 OPENXML WITH와 1:1)', () => {
  assert.deepStrictEqual(Object.keys(buildSerialFields(BASE, { custSeq: 0 })), [
    'ItemName', 'DealNo', 'SerialNo', 'ItemNo', 'DateFr', 'DateTo', 'CustSeq',
  ]);
});

// ★원본 결함 흡수: SP가 @ItemNo를 D.ItemName에 비교하므로 품명 입력이 ItemNo로 실려야 한다.
test('buildSerialFields — 품명 입력은 봉투 ItemNo로, 죽은 ItemName은 항상 공란', () => {
  const f = buildSerialFields({ ...BASE, itemName: '실린더' }, { custSeq: 0 });
  assert.strictEqual(f.ItemNo, '실린더', 'SP가 ItemNo를 품명 컬럼에 비교한다(probe §1)');
  assert.strictEqual(f.ItemName, '', 'ItemName은 SP가 쓰지 않는 죽은 필드');
});

// ★red-green: 협력사 세션이 타사를 요청해도 봉투엔 세션값만.
test('buildSerialFields — 요청 CustSeq를 무시하고 scope 값만 봉투에 넣는다', () => {
  const scope = resolveCustScope({ custSeq: 62206 }, 23862);
  assert.strictEqual(scope.custSeq, 62206);
  assert.strictEqual(scope.forced, true);
  assert.strictEqual(buildSerialFields({ ...BASE, custSeq: 23862 }, scope).CustSeq, 62206);
});

test('buildSerialFields — 형식 위반/초과 길이는 정규화', () => {
  const f = buildSerialFields(
    { dateFr: '2026-01-01', dateTo: 20261231, dealNo: 'D'.repeat(30), serialNo: 'S'.repeat(80) },
    { custSeq: 0 },
  );
  assert.strictEqual(f.DateFr, '');
  assert.strictEqual(f.DateTo, '');
  assert.strictEqual(f.DealNo.length, 12);
  assert.strictEqual(f.SerialNo.length, 50);
});

test('validateSerialFilters — 날짜 필수 (전기간 스캔 차단)', () => {
  assert.match(validateSerialFilters({}), /명세서일자/);
  assert.match(validateSerialFilters({ dateFr: '20261231', dateTo: '20260101' }), /늦습니다/);
  assert.strictEqual(validateSerialFilters(BASE), null);
});

function fakePool(rows) {
  return {
    request: () => ({
      input() { return this; },
      async execute() { return { recordset: rows }; },
    }),
  };
}

// ★red-green: 웹 사본이 CustSeq를 출력하므로 앱 필터가 실제로 동작해야 한다.
// (원본 SP였다면 CustSeq 부재 → custSeqOf가 NaN → 전행 제거되어 이 테스트는 0행으로 실패한다.)
test('querySerialList — 협력사 스코프는 타사 행을 반환하지 않는다', async () => {
  const mixed = [
    { SCMInvoiceSeq: 1, SerialNo: 'A', CustSeq: 62206 },
    { SCMInvoiceSeq: 2, SerialNo: 'B', CustSeq: 23862 },   // 타사 혼입
    { SCMInvoiceSeq: 3, SerialNo: 'C', CustSeq: 62206 },
  ];
  const rows = await querySerialList(fakePool(mixed), { companySeq: 1, userSeq: 1 }, BASE,
    { custSeq: 62206, forced: true });
  assert.strictEqual(rows.length, 2);
  assert.ok(rows.every((r) => r.CustSeq === 62206));
});

// 웹 사본을 쓰는 이유 자체를 고정 — CustSeq가 빠지면 앱 필터가 전행을 지운다.
test('querySerialList — CustSeq 미출력 결과는 협력사 스코프에서 전행 제거된다(사본 필요성 근거)', async () => {
  const noCust = [{ SCMInvoiceSeq: 1, SerialNo: 'A' }, { SCMInvoiceSeq: 2, SerialNo: 'B' }];
  const rows = await querySerialList(fakePool(noCust), { companySeq: 1, userSeq: 1 }, BASE,
    { custSeq: 62206, forced: true });
  assert.strictEqual(rows.length, 0, '원본 SP(CustSeq 미출력)로는 협력사 조회가 성립하지 않는다');
});

test('querySerialList — 사내 스코프(custSeq=0)는 전 거래처 통과', async () => {
  const rows = await querySerialList(
    fakePool([{ CustSeq: 62206 }, { CustSeq: 23862 }]),
    { companySeq: 1, userSeq: 1 }, BASE, { custSeq: 0, forced: false },
  );
  assert.strictEqual(rows.length, 2);
});
