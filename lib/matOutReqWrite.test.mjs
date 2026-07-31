// frontend/lib/matOutReqWrite.test.mjs — 자재출고요청 저장 체인 단위 테스트
// 실행: node --test lib/matOutReqWrite.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import {
  MATOUT_REQ_PGM_SEQ, MATOUT_REQ_SERVICE_SEQ, MATOUT_REQ_EVDM_SERVICE_SEQ,
  CONFIRM_SERVICE_SEQ, SOURCE_DAILY_SERVICE_SEQ, PJT_SOURCE_DAILY_SERVICE_SEQ,
  FROM_TABLE_SEQ_BOMORDER, TO_TABLE_SEQ_OUTREQITEM,
  MATOUT_REQ_SAVE_STEPS, MATOUT_REQ_WRITE_SP_WHITELIST,
  isMatOutReqWriteEnabled, buildMatOutSourceDailyRows, buildMatOutPjtSourceDailyRows,
  buildStepEnvelope, execMatOutReqSave, mergeEcho,
} from './matOutReqWrite.mjs';

// ─── 게이트 ──────────────────────────────────────────────────────────────────

test('게이트는 기본 OFF — 환경변수 미설정이면 차단', () => {
  delete process.env.MATOUT_REQ_WRITE_ENABLED;
  assert.strictEqual(isMatOutReqWriteEnabled(), false);
});

test("게이트는 문자열 'true' 만 통과 — '1'·'yes'·'TRUE' 는 차단", () => {
  for (const v of ['1', 'yes', 'TRUE', 'True', 'on', '']) {
    process.env.MATOUT_REQ_WRITE_ENABLED = v;
    assert.strictEqual(isMatOutReqWriteEnabled(), false, `${v} 가 통과됨`);
  }
  process.env.MATOUT_REQ_WRITE_ENABLED = 'true';
  assert.strictEqual(isMatOutReqWriteEnabled(), true);
  delete process.env.MATOUT_REQ_WRITE_ENABLED;
});

test('게이트 OFF 면 execMatOutReqSave 는 DB 에 닿기 전에 예외', async () => {
  delete process.env.MATOUT_REQ_WRITE_ENABLED;
  await assert.rejects(
    () => execMatOutReqSave(null, { header: {}, items: [{}] }, 1),
    /MATOUT_REQ_WRITE_ENABLED/);
});

// ─── 체인 계약 (.206 원문 실측값 고정) ────────────────────────────────────────

test('저장 체인은 ord 순서 10스텝', () => {
  assert.strictEqual(MATOUT_REQ_SAVE_STEPS.length, 10);
  assert.deepStrictEqual(MATOUT_REQ_SAVE_STEPS.map((s) => s.ord), [2, 3, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepStrictEqual(MATOUT_REQ_SAVE_STEPS.map((s) => s.sp), [
    '_SCOMConfirmDelete', '_SPDMMOutReqCheck', '_SPDMMOutReqGoodCheck', '_SPDMMOutReqItemCheck',
    '_SPDMMOutReqSave', '_SPDMMOutReqGoodSave', '_SCOMSourceDailySave',
    'evdm_SPDMMOutReqItemSave', '_SCOMSourceDailySave', '_SCOMConfirmCreate',
  ]);
});

test('★ 스텝별 @ServiceSeq — 평면 바인딩하면 부수 SP 가 0행을 커밋한다', () => {
  const byOrd = Object.fromEntries(MATOUT_REQ_SAVE_STEPS.map((s) => [s.ord, s.serviceSeq]));
  assert.strictEqual(byOrd[2], CONFIRM_SERVICE_SEQ);            // 2609
  assert.strictEqual(byOrd[3], MATOUT_REQ_SERVICE_SEQ);         // 2988
  assert.strictEqual(byOrd[7], MATOUT_REQ_SERVICE_SEQ);
  assert.strictEqual(byOrd[9], SOURCE_DAILY_SERVICE_SEQ);       // 3181
  assert.strictEqual(byOrd[10], MATOUT_REQ_EVDM_SERVICE_SEQ);   // 2000182 ← 저장만 EVDM 판
  assert.strictEqual(byOrd[11], PJT_SOURCE_DAILY_SERVICE_SEQ);  // 5419
  assert.strictEqual(byOrd[12], CONFIRM_SERVICE_SEQ);
});

test('★ 같은 SP 를 다른 서비스로 두 번 부른다 (_SCOMSourceDailySave 3181/5419)', () => {
  const sd = MATOUT_REQ_SAVE_STEPS.filter((s) => s.sp === '_SCOMSourceDailySave');
  assert.strictEqual(sd.length, 2);
  assert.deepStrictEqual(sd.map((s) => s.serviceSeq), [3181, 5419]);
});

test('★ 자재저장은 EVDM 판이다 — 표준 _SPDMMOutReqItemSave 는 체인에 없다', () => {
  // 섞으면 EVDM_TPDMMOutReqItem(SerialNo 확장)이 기록되지 않는다.
  assert.ok(MATOUT_REQ_WRITE_SP_WHITELIST.has('evdm_SPDMMOutReqItemSave'));
  assert.ok(!MATOUT_REQ_WRITE_SP_WHITELIST.has('_SPDMMOutReqItemSave'));
});

test('화이트리스트는 체인 등재분과 정확히 일치 (감사 밖 SP 차단)', () => {
  assert.deepStrictEqual([...MATOUT_REQ_WRITE_SP_WHITELIST].sort(),
    [...new Set(MATOUT_REQ_SAVE_STEPS.map((s) => s.sp))].sort());
});

test('PgmSeq 는 2002642 고정 (SP 내부 분기·진행연결 스탬프)', () => {
  assert.strictEqual(MATOUT_REQ_PGM_SEQ, 2002642);
});

// ─── 진행연결 링크행 ─────────────────────────────────────────────────────────

// `.206` 실측 표본 그대로 — 링크행 From 축은 라인의 ProgFrom* 를 옮긴 것이다.
const ITEM = {
  ProgFromTableSeq: 2000006, ProgFromSeq: 1347, ProgFromSerl: 7417, ProgFromSubSerl: 0,
  OutReqItemSerl: 1, Qty: 4, StdUnitQty: 4,
};

test('링크행 To 축은 24(_TPDMMOutReqItem) — 구매요청의 12 가 아니다', () => {
  const [r] = buildMatOutSourceDailyRows([ITEM], 119509);
  assert.strictEqual(r.ToTableSeq, TO_TABLE_SEQ_OUTREQITEM);
  assert.strictEqual(r.ToTableSeq, 24);
  assert.strictEqual(r.ToSeq, 119509);
  assert.strictEqual(r.ToSerl, 1);
  assert.strictEqual(r.ToSubSerl, 0);
});

test('★ From 축은 라인의 ProgFrom* 를 그대로 옮긴다 (하드코딩 아님)', () => {
  const [r] = buildMatOutSourceDailyRows([ITEM], 119509);
  assert.strictEqual(r.FromTableSeq, 2000006);
  assert.strictEqual(r.FromTableSeq, FROM_TABLE_SEQ_BOMORDER); // 이 표본은 BOM 오더 축
  assert.strictEqual(r.FromSeq, 1347);
  assert.strictEqual(r.FromSerl, 7417);
  assert.strictEqual(r.FromSubSerl, 0);
});

test('★ From 테이블축은 하드코딩되지 않는다 — 다른 상류면 그 값이 실린다', () => {
  // `.206` 라인의 ProgFromTableSeq 는 NULL / 2000006 두 부류다. 하드코딩하면 NULL 라인에
  // 없는 상류를 붙이게 되고, 다른 상류가 생기면 조용히 틀린 축으로 연결된다.
  const [r] = buildMatOutSourceDailyRows([{ ...ITEM, ProgFromTableSeq: 5 }], 1);
  assert.strictEqual(r.FromTableSeq, 5);
});

test('링크행 수량은 From/To 동일, 금액·부가세는 0 (실측 표본과 일치)', () => {
  const [r] = buildMatOutSourceDailyRows([ITEM], 119509);
  assert.strictEqual(r.FromQty, 4);
  assert.strictEqual(r.ToQty, 4);
  assert.strictEqual(r.FromSTDQty, 4);
  assert.strictEqual(r.ToSTDQty, 4);
  for (const k of ['FromAmt', 'FromVAT', 'ToAmt', 'ToVAT', 'PrevFromTableSeq']) {
    assert.strictEqual(r[k], 0, `${k} 가 0 이 아님`);
  }
  assert.strictEqual(r.WorkingTag, 'A');
});

test('★ 상류 없는 라인은 스킵한다 (.206 2026년 203,254행이 ProgFromTableSeq NULL)', () => {
  const rows = buildMatOutSourceDailyRows([
    ITEM,
    { OutReqItemSerl: 2, Qty: 1 },                                            // ProgFrom* 전무
    { ...ITEM, OutReqItemSerl: 3, ProgFromTableSeq: null },                   // 테이블축 없음
    { ...ITEM, OutReqItemSerl: 4, ProgFromSeq: 0 },                           // 상류 Seq 0
  ], 119509);
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].FromSeq, 1347);
});

test('StdUnitQty 케이싱 폴백 — STDUnitQty(대문자) 도 받는다', () => {
  const [r] = buildMatOutSourceDailyRows(
    [{ ...ITEM, StdUnitQty: undefined, STDUnitQty: 9 }], 1);
  assert.strictEqual(r.FromSTDQty, 9);
});

test('★ 프로젝트 진행연결(5419)은 계약 미확정 — PJT 라인이 있으면 막는다', () => {
  assert.deepStrictEqual(buildMatOutPjtSourceDailyRows([ITEM]), []);
  assert.deepStrictEqual(buildMatOutPjtSourceDailyRows([{ ...ITEM, PJTSeq: 0 }]), []);
  assert.throws(() => buildMatOutPjtSourceDailyRows([{ ...ITEM, PJTSeq: 123 }]), /미확정/);
});

// ─── Serl 브리지 병합 (.71 통제 1·2차가 잡은 결함의 회귀 가드) ────────────────

test('★ mergeEcho 는 교체가 아니라 병합 — echo 에 없는 필드가 지워지면 안 된다', () => {
  // 실사고: Check echo 는 svc 2988 DataBlock3(41필드) 스키마라 `SerialNo` 가 없다.
  //        통째로 교체했더니 EVDM_TPDMMOutReqItem.SerialNo(NOT NULL) INSERT 가 깨졌다.
  const orig = [{ ItemSeq: 1, SerialNo: 'SN-1', Qty: 4 }];
  const echo = [{ ItemSeq: 1, Qty: 4, OutReqItemSerl: 7 }];
  const [m] = mergeEcho(orig, echo);
  assert.strictEqual(m.SerialNo, 'SN-1', 'echo 에 없는 필드가 사라짐');
  assert.strictEqual(m.OutReqItemSerl, 7, '채번된 Serl 이 안 들어옴');
});

test('mergeEcho: echo 값이 원본을 이긴다 (채번 결과 우선)', () => {
  const [m] = mergeEcho([{ Qty: 4, OutReqSeq: 0 }], [{ Qty: 4, OutReqSeq: 18990 }]);
  assert.strictEqual(m.OutReqSeq, 18990);
});

test('mergeEcho: 행수가 다르면 대응을 신뢰할 수 없어 echo 를 쓴다', () => {
  const out = mergeEcho([{ A: 1 }, { A: 2 }], [{ B: 9 }]);
  assert.deepStrictEqual(out, [{ B: 9 }]);
});

test('mergeEcho: echo 가 비면 원본을 보존한다', () => {
  const orig = [{ A: 1 }];
  assert.strictEqual(mergeEcho(orig, []), orig);
  assert.strictEqual(mergeEcho(orig, null), orig);
});

// ─── 봉투 ────────────────────────────────────────────────────────────────────

const CTX = {
  headerRows: [{ FactUnit: 4, ReqDate: '20260729' }],
  goodRows: [{ ProcSeq: 1, AssyItemSeq: 2 }],
  itemRows: [ITEM],
  outReqSeq: 119509,
};

test('shared 봉투는 3계층을 각 블록에 싣는다 (DataBlock1/2/3)', () => {
  const xml = buildStepEnvelope('shared', CTX);
  assert.match(xml, /<DataBlock1>.*FactUnit.*<\/DataBlock1>/s);
  assert.match(xml, /<DataBlock2>.*ProcSeq.*<\/DataBlock2>/s);
  assert.match(xml, /<DataBlock3>.*ProgFromSeq.*<\/DataBlock3>/s);
});

test('sourceDaily 봉투는 DataBlock1 에 링크행만 싣는다 (헤더 스키마 아님)', () => {
  const xml = buildStepEnvelope('sourceDaily', CTX);
  assert.match(xml, /<FromTableSeq>2000006<\/FromTableSeq>/);
  assert.match(xml, /<ToTableSeq>24<\/ToTableSeq>/);
  // 헤더 필드가 섞이면 3181 스키마가 오염된다.
  assert.ok(!xml.includes('<FactUnit>'), '헤더 필드가 진행연결 봉투에 섞임');
  assert.ok(!xml.includes('<DataBlock2>'), '진행연결 봉투에 DataBlock2 가 실림');
});

test('confirmCreate 봉투의 CfmSeq 는 채번된 OutReqSeq — 0 이면 고아 확정행', () => {
  const xml = buildStepEnvelope('confirmCreate', CTX);
  assert.match(xml, /<CfmSeq>119509<\/CfmSeq>/);
  assert.match(xml, /<TableName>_TPDMMOutReqM<\/TableName>/);
});

test('알 수 없는 봉투 종류는 거부', () => {
  assert.throws(() => buildStepEnvelope('nope', CTX), /알 수 없는 봉투/);
});

test('전 스텝의 envelope 종류가 buildStepEnvelope 에 구현돼 있다', () => {
  for (const s of MATOUT_REQ_SAVE_STEPS) {
    if (s.envelope === 'pjtSourceDaily') continue; // PJT 없으면 빈 배열 — 위에서 별도 검증
    assert.doesNotThrow(() => buildStepEnvelope(s.envelope, CTX), `${s.sp} 봉투 실패`);
  }
});
