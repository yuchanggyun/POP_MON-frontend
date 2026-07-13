// puPoReqCodes 순수함수 단위 테스트 (node:test)
// 대상 화면: FrmPUORDPOReq (PgmSeq=1125, 구매요청입력) — BOMHub(2003497) 점프 수신측
// 근거: docs/erp-buyreq-web/probes/screen_1125_poreq.md (2026-07-13 실측, 소스 전용 조사)
// 실행: cd frontend && node --test lib/puPoReqCodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  JUMP_GRID_COLS, DOC_HEADER_COLS, DOC_ITEM_COLS, DEFAULTS, pickJumpColumns,
} from './puPoReqCodes.mjs';

test('JUMP_GRID_COLS 정의+editable 플래그', () => {
  assert.ok(JUMP_GRID_COLS.length > 0);
  assert.ok(JUMP_GRID_COLS.some((c) => c.editable === true));
});

test('pickJumpColumns: 정의 키만+누락키 null', () => {
  const keys = JUMP_GRID_COLS.map((c) => c.key);
  const out = pickJumpColumns({ [keys[0]]: 1, _junk: 9 });
  assert.ok(!('_junk' in out));
  assert.equal(out[keys[1]], null);
});

test('DOC_HEADER_COLS/DOC_ITEM_COLS 정의', () => {
  assert.ok(DOC_HEADER_COLS.length > 0);
  assert.ok(DOC_ITEM_COLS.length > 0);
});

// 아래는 plan 범위를 넘는 보강 테스트 — 실측 계약을 회귀로 고정
test('JUMP_GRID_COLS: 중복 key 없음(72열, dup 없음 — probe §4.2)', () => {
  const keys = JUMP_GRID_COLS.map((c) => c.key);
  assert.equal(new Set(keys).size, keys.length);
});

test('JUMP_GRID_COLS: CellType=1(숫자) 컬럼은 align=right (probe §4.2 CellType 범례)', () => {
  const qty = JUMP_GRID_COLS.find((c) => c.key === 'Qty');
  assert.equal(qty.align, 'right');
  const itemName = JUMP_GRID_COLS.find((c) => c.key === 'ItemName');
  assert.notEqual(itemName.align, 'right');
});

test('JUMP_GRID_COLS: 채번/키 컬럼은 readonly(POReqSerl/POReqSeq/ItemSeq)', () => {
  for (const k of ['POReqSerl', 'POReqSeq', 'ItemSeq']) {
    const col = JUMP_GRID_COLS.find((c) => c.key === k);
    assert.ok(col, `${k} 컬럼 존재해야 함`);
    assert.notEqual(col.editable, true, `${k}는 readonly여야 함`);
  }
});

test('JUMP_GRID_COLS: 점프 원천 필드(41~50열, _SCOMSourceDailyJumpQuery)는 readonly', () => {
  for (const k of ['FromTableSeq', 'FromSeq', 'FromSerl', 'FromSubSerl', 'ToTableSeq',
    'FromQty', 'FromSTDQty', 'FromAmt', 'FromVAT', 'PrevFromTableSeq']) {
    const col = JUMP_GRID_COLS.find((c) => c.key === k);
    assert.ok(col, `${k} 컬럼 존재해야 함`);
    assert.notEqual(col.editable, true, `${k}는 진행연결 readonly여야 함(probe §4.2)`);
  }
});

test('JUMP_GRID_COLS: 사용자 편집 핵심 필드(수량/납기/단가/비고)는 editable', () => {
  for (const k of ['Qty', 'DelvDate', 'Price', 'Remark']) {
    const col = JUMP_GRID_COLS.find((c) => c.key === k);
    assert.equal(col.editable, true, `${k}는 editable이어야 함(probe §4.2)`);
  }
});

test('DOC_HEADER_COLS: 헤더 12열(probe §3 _SPUORDPOReqQuery 출력)', () => {
  const keys = DOC_HEADER_COLS.map((c) => c.key);
  for (const k of ['POReqSeq', 'POReqNo', 'UMPOReqType', 'ReqDate', 'DeptSeq', 'EmpSeq',
    'Remark', 'IsPJT', 'EmpName', 'DeptName', 'SMInOutType', 'IsStop']) {
    assert.ok(keys.includes(k), `${k}는 DOC_HEADER_COLS에 있어야 함`);
  }
});

test('DOC_ITEM_COLS: 라인 원본+enrichment+금액재계산 필드 포함(probe §3/§2.4)', () => {
  const keys = DOC_ITEM_COLS.map((c) => c.key);
  for (const k of ['ItemSeq', 'UnitSeq', 'Qty', 'ItemName', 'ItemNo', 'Spec',
    'CurAmt', 'CurVAT', 'TotCurAmt', 'DomAmt', 'DomVAT', 'TotDomAmt']) {
    assert.ok(keys.includes(k), `${k}는 DOC_ITEM_COLS에 있어야 함`);
  }
});

test('DOC_HEADER_COLS/DOC_ITEM_COLS: 중복 key 없음', () => {
  for (const cols of [DOC_HEADER_COLS, DOC_ITEM_COLS]) {
    const keys = cols.map((c) => c.key);
    assert.equal(new Set(keys).size, keys.length);
  }
});

test('DEFAULTS: 단건조회 초기값(poReqSeq=null)+점프모드 WorkingTag 기본값', () => {
  assert.equal(DEFAULTS.poReqSeq, null);
  assert.equal(DEFAULTS.jumpWorkingTag, 'A');
});
