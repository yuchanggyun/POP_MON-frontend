// /scm/exam-plans 유닛 — 봉투 4필드 계약 + 날짜 필수 + **앱 필터 단독 방어**(red-green).
// ★이 화면은 SP 에 거래처 필터가 없다. enforceCustScope 가 무너지면 곧바로 전사 노출이다.
import { test } from 'node:test';
import assert from 'node:assert';
import { buildExamPlansFields, validateExamPlansFilters, queryExamPlans } from './examPlans.mjs';
import { resolveCustScope } from './scope.mjs';

const BASE = { dateFr: '20140101', dateTo: '20141231' };

test('buildExamPlansFields — 봉투 4필드 (.206 원문 OPENXML WITH 절과 1:1)', () => {
  assert.deepStrictEqual(Object.keys(buildExamPlansFields(BASE)),
    ['ResDateFr', 'ResDateTo', 'ItemNo', 'ItemName']);
});

// ★봉투에 CustSeq 를 넣을 자리가 없다는 사실 자체를 못 박는다.
//   누군가 "다른 화면처럼 CustSeq 를 실어 보내자"고 고치면 SP 가 조용히 무시하고
//   앱 필터만 남았다는 사실이 가려진다.
test('buildExamPlansFields — CustSeq 필드는 존재하지 않는다(SP 계약에 없음)', () => {
  const f = buildExamPlansFields({ ...BASE, custSeq: 23862 });
  assert.strictEqual('CustSeq' in f, false);
  assert.strictEqual(Object.keys(f).length, 4);
});

test('buildExamPlansFields — 형식 위반/초과 길이는 정규화(NVARCHAR(80) = 80자)', () => {
  const f = buildExamPlansFields({ dateFr: '2014-01-01', dateTo: 20141231, itemNo: 'A'.repeat(200), itemName: 42 });
  assert.strictEqual(f.ResDateFr, '');
  assert.strictEqual(f.ResDateTo, '');
  assert.strictEqual(f.ItemNo.length, 80);
  assert.strictEqual(f.ItemName, '');
});

test('validateExamPlansFilters — 날짜 필수 (빈값이면 SP가 전기간 스캔)', () => {
  assert.match(validateExamPlansFilters({}), /검사예정일/);
  assert.match(validateExamPlansFilters({ dateFr: '20141231', dateTo: '20140101' }), /늦습니다/);
  assert.strictEqual(validateExamPlansFilters(BASE), null);
});

function fakePool(rows) {
  return {
    request: () => ({
      input() { return this; },
      async execute() { return { recordset: rows }; },
    }),
  };
}

// ★red-green 핵심: SP 가 전 거래처를 돌려주는 것이 **정상 동작**이다(필터가 없으므로).
//   앱 필터가 유일한 방어선임을 이 테스트가 고정한다.
test('queryExamPlans — 협력사 스코프는 타사 행을 반환하지 않는다 (앱 필터 단독 방어)', async () => {
  const mixed = [
    { ExamSeq: 1, ExamSerl: 1, CustSeq: 23862 },
    { ExamSeq: 2, ExamSerl: 1, CustSeq: 51442 }, // 타사 — SP 는 걸러주지 않는다
    { ExamSeq: 3, ExamSerl: 1, CustSeq: 23862 },
  ];
  const rows = await queryExamPlans(fakePool(mixed), { companySeq: 1, userSeq: 487 }, BASE,
    { custSeq: 23862, forced: true });
  assert.strictEqual(rows.length, 2);
  assert.ok(rows.every((r) => r.CustSeq === 23862));
});

test('queryExamPlans — 사내 스코프(custSeq=0)는 전 거래처 통과', async () => {
  const rows = await queryExamPlans(
    fakePool([{ CustSeq: 23862 }, { CustSeq: 51442 }]),
    { companySeq: 1, userSeq: 294 }, BASE, { custSeq: 0, forced: false },
  );
  assert.strictEqual(rows.length, 2);
});

// ★SP 의 ORDER BY(ExamSeq, ExamSerl)가 계약 — 웹이 재정렬하면 원화면과 순서가 달라진다.
test('queryExamPlans — SP 반환 순서를 그대로 보존한다(재정렬 금지)', async () => {
  const ordered = [
    { ExamSeq: 1, ExamSerl: 1, CustSeq: 0 },
    { ExamSeq: 1, ExamSerl: 2, CustSeq: 0 },
    { ExamSeq: 2, ExamSerl: 1, CustSeq: 0 },
  ];
  const rows = await queryExamPlans(fakePool(ordered), { companySeq: 1, userSeq: 294 }, BASE, { custSeq: 0 });
  assert.deepStrictEqual(rows.map((r) => `${r.ExamSeq}-${r.ExamSerl}`), ['1-1', '1-2', '2-1']);
});

test('queryExamPlans — 절단 없음: 반환 건수가 SP 결과와 일치', async () => {
  const many = Array.from({ length: 3000 }, (_, i) => ({ ExamSeq: i, CustSeq: 0 }));
  const rows = await queryExamPlans(fakePool(many), { companySeq: 1, userSeq: 294 }, BASE, { custSeq: 0 });
  assert.strictEqual(rows.length, 3000);
});

// 세션 파손 시 조용히 전사 조회가 되지 않도록 — resolveCustScope 계약 재확인
test('resolveCustScope — 협력사 세션은 요청값을 무시하고 forced', () => {
  const scope = resolveCustScope({ custSeq: 23862 }, 51442);
  assert.strictEqual(scope.custSeq, 23862);
  assert.strictEqual(scope.forced, true);
});
