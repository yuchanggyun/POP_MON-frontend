// puPoReqCodes 순수함수 단위 테스트 (node:test)
// 대상 화면: FrmPUORDPOReq (PgmSeq=1125, 구매요청입력) — BOMHub(2003497) 점프 수신측
// 근거: docs/erp-buyreq-web/probes/screen_1125_poreq.md (2026-07-13 실측, 소스 전용 조사)
// 실행: cd frontend && node --test lib/puPoReqCodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  JUMP_GRID_COLS, DOC_HEADER_COLS, DOC_ITEM_COLS, DEFAULTS, pickJumpColumns,
  toWriteItem, WRITE_ITEM_KEYS, normalizeFlag,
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

// Task 13 리뷰게이트: editable:true인 컬럼은 반드시 write 화이트리스트(WRITE_ITEM_KEYS)에
// 있어야 한다 — NAME/표시 필드(PJTName 등)를 편집해도 페어 Seq만 저장돼 조용히 소실되는
// 함정을 회귀로 잠근다(불변식). 미래에 누군가 editable:true를 다시 켜면 이 테스트가 실패한다.
test('JUMP_GRID_COLS: editable:true 컬럼은 전부 WRITE_ITEM_KEYS에 존재(편집 소실 함정 봉쇄)', () => {
  const editableKeys = JUMP_GRID_COLS.filter((c) => c.editable === true).map((c) => c.key);
  assert.ok(editableKeys.length > 0, '최소 하나 이상 editable 컬럼이 있어야 함(회귀 무의미화 방지)');
  for (const k of editableKeys) {
    assert.ok(WRITE_ITEM_KEYS.includes(k),
      `${k}는 editable:true인데 WRITE_ITEM_KEYS에 없음 — 편집해도 저장 시 소실됨`);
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

// ─── Task 12 쓰기 배선 순수함수 ──────────────────────────────────────────────
test('WRITE_ITEM_KEYS: write.ts ITEM_FIELDS와 동일 39키 계약(중복 없음)', () => {
  // 37 → 39 (Task 16 STEP 0=CASE 2): 진행연결 From 키 BomOrderSeq/BomOrderSerl 편입.
  assert.equal(WRITE_ITEM_KEYS.length, 39);
  assert.equal(new Set(WRITE_ITEM_KEYS).size, 39);
  // [D1] .226 결정실측: svc 2222 DataBlock2 OPENXML 요소=대문자 STD* — 화이트리스트도 대문자여야
  //   seam 성립(소문자면 #temp NULL → NOT NULL 컬럼 삽입 실패로 전 생성 실패).
  assert.ok(WRITE_ITEM_KEYS.includes('STDUnitSeq'));
  assert.ok(WRITE_ITEM_KEYS.includes('STDUnitQty'));
  assert.ok(!WRITE_ITEM_KEYS.includes('StdUnitSeq'));
  assert.ok(WRITE_ITEM_KEYS.includes('SourceSerl'));
  // Task 16 진행연결 From 키 — 링크행 FromSeq/FromSerl 원천(.226 실측 CASE 2).
  assert.ok(WRITE_ITEM_KEYS.includes('BomOrderSeq'));
  assert.ok(WRITE_ITEM_KEYS.includes('BomOrderSerl'));
});

test('JUMP_GRID_COLS: 진행연결 From 키(BomOrderSeq/BomOrderSerl)는 pickJumpColumns 통과 + readonly (Task 16 CASE 2)', () => {
  // pickJumpColumns 화이트리스트를 통과해야 클라 payload에 남아 write API까지 전달된다.
  for (const k of ['BomOrderSeq', 'BomOrderSerl']) {
    const col = JUMP_GRID_COLS.find((c) => c.key === k);
    assert.ok(col, `${k} 컬럼이 JUMP_GRID_COLS에 있어야 pickJumpColumns가 유지`);
    assert.notEqual(col.editable, true, `${k}는 내부 원천키 — readonly`);
  }
  const out = pickJumpColumns({ BomOrderSeq: 182, BomOrderSerl: 45, _junk: 1 });
  assert.equal(out.BomOrderSeq, 182);
  assert.equal(out.BomOrderSerl, 45);
});

test('toWriteItem: STD 대문자 입력 → 대문자 STD 키로 출력 ([D1] OPENXML 대문자 요소)', () => {
  const out = toWriteItem({ ItemSeq: 10, UnitSeq: 2, Qty: 5, STDUnitSeq: 7, STDUnitQty: 3.5 });
  assert.equal(out.STDUnitSeq, 7);
  assert.equal(out.STDUnitQty, 3.5);
  assert.ok(!('StdUnitSeq' in out), '소문자 키는 출력에 없어야(OPENXML 미매칭 방지)');
  assert.ok(!('StdUnitQty' in out));
});

test('toWriteItem: 소문자 Std 입력 → 대문자 STD 키로 폴백 방출(입력 shape 관대)', () => {
  const out = toWriteItem({ StdUnitSeq: 4, StdUnitQty: 2 });
  assert.equal(out.STDUnitSeq, 4);
  assert.equal(out.STDUnitQty, 2);
  assert.ok(!('StdUnitSeq' in out), '소문자 입력이어도 대문자 키로만 방출');
  assert.ok(!('StdUnitQty' in out));
});

test('toWriteItem: 화이트리스트 외 키 제거(필드 밀반입 차단)', () => {
  const out = toWriteItem({ ItemSeq: 1, PJTName: '프로젝트', ItemName: 'x', _junk: 9 });
  assert.equal(out.ItemSeq, 1);
  assert.ok(!('PJTName' in out));
  assert.ok(!('ItemName' in out));
  assert.ok(!('_junk' in out));
});

test('toWriteItem: 빈값(null/undefined/공백)은 생략 → 서버 optional 코어스에 위임', () => {
  const out = toWriteItem({ ItemSeq: 1, MakerSeq: null, WHSeq: undefined, Remark: '' });
  assert.equal(out.ItemSeq, 1);
  assert.ok(!('MakerSeq' in out));
  assert.ok(!('WHSeq' in out));
  assert.ok(!('Remark' in out));
});

test('toWriteItem: dup-column 배열은 마지막 스칼라로 접힘', () => {
  const out = toWriteItem({ Qty: [1, 9] });
  assert.equal(out.Qty, 9);
});

test('toWriteItem: IsVAT 플래그 패딩/Y 정규화(→ 1/0), 빈값은 생략', () => {
  assert.equal(toWriteItem({ IsVAT: '1 ' }).IsVAT, '1');
  assert.equal(toWriteItem({ IsVAT: 'Y' }).IsVAT, '1');
  assert.equal(toWriteItem({ IsVAT: '0' }).IsVAT, '0');
  assert.ok(!('IsVAT' in toWriteItem({ IsVAT: '' })), '빈 플래그는 생략(서버 optian 위임)');
});

test('normalizeFlag: 1/Y/패딩 true, 그 외 false', () => {
  assert.equal(normalizeFlag('1 '), true);
  assert.equal(normalizeFlag('y'), true);
  assert.equal(normalizeFlag('0'), false);
  assert.equal(normalizeFlag(null), false);
});
