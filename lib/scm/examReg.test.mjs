// /scm/exam-plan-reg 유닛 — 쓰기 게이트 이중화 · 봉투 블록명 · 채번 위임 · 스코핑.
import { test } from 'node:test';
import assert from 'node:assert';
import {
  EXAM_WRITE_CHAINS, EXAM_PGM_SEQ, EXAM_SERVICE_SEQ, isExamWriteEnabled,
  buildExamQueryFields, validateExamQueryFilters, buildExamSaveRow,
  queryExamCandidates, saveExamReg,
} from './examReg.mjs';
import { resolveCustScope } from './scope.mjs';

const PICKED = { Seq: 2630440, PONo: '202607290019', CustSeq: 71235, ItemSeq: 430737 };
const FORM = { resDate: '20260805', reqDate: '20260729', examNote: '메모', remark: '비고' };

// ★계약 고정: 블록명이 DataBlock2면 OPENXML 0행 → 쓰기 없이 성공처럼 커밋된다.
test('EXAM_WRITE_CHAINS — 봉투 블록은 DataBlock1, 서비스/화면 확정값', () => {
  const c = EXAM_WRITE_CHAINS.save;
  assert.strictEqual(c.blockName, 'DataBlock1', 'DataBlock2면 조용한 무동작');
  assert.strictEqual(c.serviceSeq, 2000089, '@ServiceSeq는 스텝 ProcessServiceSeq(2000089)');
  assert.strictEqual(c.pgmSeq, 2000061);
  assert.strictEqual(EXAM_SERVICE_SEQ, 2000089);
  assert.strictEqual(EXAM_PGM_SEQ, 2000061);
});

// ★Check가 채번한 행을 Save가 받아야 하므로 2단계는 previous 여야 한다.
test('EXAM_WRITE_CHAINS — Check(original) → Save(previous) 순서', () => {
  const s = EXAM_WRITE_CHAINS.save.steps;
  assert.deepStrictEqual(s.map((x) => x.sp),
    ['evdm_SPDTDYexamRegListCheck', 'evdm_SPDTDYexamRegListSave']);
  assert.strictEqual(s[0].input, 'original');
  assert.strictEqual(s[1].input, 'previous', 'Check가 채번한 ExamSeq/ExamSerl을 Save가 받는다');
});

// ★게이트 이중화 — env만으로는 절대 열리지 않는다(코드 상수가 false).
test('isExamWriteEnabled — env=true 여도 코드 상수가 false면 닫힘', () => {
  const prev = process.env.SCM_EXAM_WRITE_ENABLED;
  try {
    process.env.SCM_EXAM_WRITE_ENABLED = 'true';
    assert.strictEqual(isExamWriteEnabled(), false, 'env 단독으로 열리면 이중화가 무의미');
    process.env.SCM_EXAM_WRITE_ENABLED = 'false';
    assert.strictEqual(isExamWriteEnabled(), false);
    delete process.env.SCM_EXAM_WRITE_ENABLED;
    assert.strictEqual(isExamWriteEnabled(), false);
  } finally {
    if (prev === undefined) delete process.env.SCM_EXAM_WRITE_ENABLED;
    else process.env.SCM_EXAM_WRITE_ENABLED = prev;
  }
});

test('buildExamQueryFields — 조회 봉투 7필드', () => {
  assert.deepStrictEqual(Object.keys(buildExamQueryFields({})),
    ['DateFr', 'DateTo', 'ResDateFr', 'ResDateTo', 'CustName', 'ItemName', 'ItemCheck']);
});

test('validateExamQueryFilters — 발주일자 필수', () => {
  assert.match(validateExamQueryFilters({}), /발주일자/);
  assert.match(validateExamQueryFilters({ dateFr: '20260201', dateTo: '20260101' }), /늦습니다/);
  assert.strictEqual(validateExamQueryFilters({ dateFr: '20260101', dateTo: '20260201' }), null);
});

// ★채번을 웹이 하지 않는다 — 0으로 보내고 Check에 위임.
test('buildExamSaveRow — ExamSeq/ExamSerl은 0(Check가 채번), WorkingTag=A', () => {
  const r = buildExamSaveRow(PICKED, FORM);
  assert.strictEqual(r.ExamSeq, 0);
  assert.strictEqual(r.ExamSerl, 0);
  assert.strictEqual(r.WorkingTag, 'A');
});

// ★수주 4필드는 선택 행에서 그대로 — 웹이 만들어내면 안 된다.
test('buildExamSaveRow — 수주 4필드는 선택 행 값 그대로', () => {
  const r = buildExamSaveRow(PICKED, FORM);
  assert.strictEqual(r.Seq, 2630440);
  assert.strictEqual(r.PONo, '202607290019');
  assert.strictEqual(r.CustSeq, 71235);
  assert.strictEqual(r.ItemSeq, 430737);
});

// ★.206 NOT NULL 9개가 전부 실려야 한다(.226엔 제약이 없어 거기선 통과해도 운영에서 실패).
test('buildExamSaveRow — NOT NULL 컬럼 전부 채움(ReqDate만 빈 값 허용)', () => {
  const r = buildExamSaveRow(PICKED, { resDate: '20260805' });
  for (const k of ['Seq', 'PONo', 'CustSeq', 'ItemSeq', 'ResDate', 'ExamNote', 'Remark', 'ExamSeq', 'ExamSerl']) {
    assert.ok(r[k] !== null && r[k] !== undefined, `${k}가 비어 있으면 .206에서 실패한다`);
  }
  assert.strictEqual(r.ExamNote, ''); // NOT NULL이지만 빈 문자열은 허용
  assert.strictEqual(r.ReqDate, '');  // 유일한 NULL 허용
});

test('buildExamSaveRow — 선택 행/필수 입력 누락은 거부', () => {
  assert.throws(() => buildExamSaveRow({}, FORM), /Seq/);
  assert.throws(() => buildExamSaveRow({ ...PICKED, CustSeq: 0 }, FORM), /CustSeq/);
  assert.throws(() => buildExamSaveRow({ ...PICKED, PONo: '' }, FORM), /PONo/);
  assert.throws(() => buildExamSaveRow(PICKED, {}), /검사예정일/);
});

function fakePool(rows) {
  return {
    request: () => ({
      input() { return this; },
      async execute() { return { recordset: rows }; },
    }),
  };
}

// ★red-green: 협력사 스코프는 타사 후보를 보지 못한다.
test('queryExamCandidates — 협력사 스코프는 타사 행 제거', async () => {
  const mixed = [{ Seq: 1, CustSeq: 71235 }, { Seq: 2, CustSeq: 99999 }, { Seq: 3, CustSeq: 71235 }];
  const rows = await queryExamCandidates(fakePool(mixed), { companySeq: 1, userSeq: 294 },
    { dateFr: '20260101', dateTo: '20261231' }, { custSeq: 71235, forced: true });
  assert.strictEqual(rows.length, 2);
  assert.ok(rows.every((r) => r.CustSeq === 71235));
});

// ★게이트 OFF면 DB에 닿기 전에 막힌다 — poisoned pool로 경계 증명.
test('saveExamReg — 게이트 OFF면 DB 접촉 없이 거부', async () => {
  const poisoned = { request: () => { throw new Error('DB에 접촉하면 안 된다'); } };
  await assert.rejects(
    () => saveExamReg(poisoned, { userSeq: 294 }, buildExamSaveRow(PICKED, FORM)),
    /SCM_EXAM_WRITE_ENABLED/,
    '게이트 라벨이 담긴 오류로 SP EXEC 전에 차단되어야 한다',
  );
});

test('buildExamSaveRow — scope 강제값과 선택 행 거래처가 다르면 API가 걸러야 한다(계약 확인)', () => {
  // buildExamSaveRow 자체는 선택 행을 신뢰한다 — 소유 검증은 API의 선검증 책임임을 고정한다.
  const scope = resolveCustScope({ custSeq: 71235 }, 0);
  assert.strictEqual(scope.custSeq, 71235);
  assert.strictEqual(buildExamSaveRow(PICKED, FORM).CustSeq, scope.custSeq);
});
