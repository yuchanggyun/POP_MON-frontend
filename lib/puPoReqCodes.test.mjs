// puPoReqCodes 순수함수 단위 테스트 (node:test)
// 대상 화면: FrmPUORDPOReq (PgmSeq=1125, 구매요청입력) — BOMHub(2003497) 점프 수신측
// 근거: docs/erp-buyreq-web/probes/screen_1125_poreq.md (2026-07-13 실측, 소스 전용 조사)
// 실행: cd frontend && node --test lib/puPoReqCodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  JUMP_GRID_COLS, DOC_HEADER_COLS, DOC_ITEM_COLS, DEFAULTS, pickJumpColumns,
  toWriteItem, WRITE_ITEM_KEYS, normalizeFlag,
  SM_INOUT_TYPE_OPTIONS, SM_INOUT_TYPE_DEFAULT, isValidSMInOutType, seedItemDefaults,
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
  // ★ [E3] 케이싱 계약 회귀락 — svc 2222 DataBlock2는 **비대칭**이다(`.206`
  //   `_TCAServiceDataBlockSQL.CrTableSQL` 전수감사 실측, poreq_netzero_write.md §12):
  //     기준단위코드 = `STDUnitSeq`(대문자 STD) / 기준단위수량 = `StdUnitQty`(소문자 Std)
  //   OPENXML 요소매칭은 **대소문자 구분**이라 한 글자만 틀려도 #temp NULL이 된다.
  //   두 컬럼 모두 dest(`_TPUORDPOReqItem`)가 NOT NULL이라 미매칭 시 전 생성이 실패한다.
  //   ⚠ 어느 한쪽으로 일괄치환하지 말 것 — 이 4개 assert가 그 회귀를 잡는다.
  assert.ok(WRITE_ITEM_KEYS.includes('STDUnitSeq'), 'Seq는 대문자 STD');
  assert.ok(!WRITE_ITEM_KEYS.includes('StdUnitSeq'), 'Seq 소문자 변종 금지(.206 스키마 미존재)');
  assert.ok(WRITE_ITEM_KEYS.includes('StdUnitQty'), 'Qty는 소문자 Std');
  assert.ok(!WRITE_ITEM_KEYS.includes('STDUnitQty'), 'Qty 대문자 변종 금지(.206 스키마 미존재 → [E3])');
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

test('toWriteItem: 점프출력 shape(대문자 STDUnitQty) → 스키마 비대칭 케이싱으로 매핑 방출 ([E3])', () => {
  // 점프 출력(§1.1)/시트(§4.2)는 기준단위수량을 **대문자 STDUnitQty**로 준다. 스키마는 `StdUnitQty`
  // 이므로 toWriteItem이 여기서 매핑해야 한다 — 안 하면 #temp NULL → ord7 NOT NULL 위반(Task 20 실측).
  const out = toWriteItem({ ItemSeq: 10, UnitSeq: 2, Qty: 5, STDUnitSeq: 7, STDUnitQty: 3.5 });
  assert.equal(out.STDUnitSeq, 7, 'Seq는 대문자 그대로');
  assert.equal(out.StdUnitQty, 3.5, 'Qty는 스키마 케이싱(소문자 Std)으로 방출');
  assert.ok(!('StdUnitSeq' in out), 'Seq 소문자 변종 금지');
  assert.ok(!('STDUnitQty' in out), 'Qty 대문자 변종 금지 — 남아있으면 [E3] 회귀');
});

test('toWriteItem: 조회출력 shape(소문자 Std*) 입력도 스키마 케이싱으로 정규화(입력 shape 관대)', () => {
  const out = toWriteItem({ StdUnitSeq: 4, StdUnitQty: 2 });
  assert.equal(out.STDUnitSeq, 4, '소문자 Seq 입력 → 스키마 대문자로 승격');
  assert.equal(out.StdUnitQty, 2, '소문자 Qty 입력 → 스키마 소문자 그대로');
  assert.ok(!('StdUnitSeq' in out));
  assert.ok(!('STDUnitQty' in out));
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

// ─── Task 22: 라인 조달구분(SMInOutType) 코드도움 ───────────────────────────
// 근거: probe §13 — `.206` 실측 체인(_TCAPgmSheets 1125/30 Col15 CodeHelpConst=19998,
// CodeHelpParams='8008|1004|1|' → _TCACodeHelpData(19998) SP _SCACodeHelpSMinor/_TDASMinor
// → MajorSeq=8008 13행). 값·표시명은 `.206` 실측 그대로.

test('SM_INOUT_TYPE_OPTIONS: 비어있지 않고 value는 정수 + label은 비어있지 않음', () => {
  assert.ok(SM_INOUT_TYPE_OPTIONS.length > 0);
  for (const o of SM_INOUT_TYPE_OPTIONS) {
    assert.ok(Number.isInteger(o.value), `value는 정수여야 함: ${o.value}`);
    assert.equal(typeof o.label, 'string');
    assert.ok(o.label.length > 0, `label 비어있음: ${o.value}`);
  }
});

test('SM_INOUT_TYPE_OPTIONS: 8008001(내수) 포함 + 기본값이 목록 안에 있음', () => {
  const 내수 = SM_INOUT_TYPE_OPTIONS.find((o) => o.value === 8008001);
  assert.ok(내수, '8008001 옵션 존재해야 함');
  assert.equal(내수.label, '내수', '.206 _TDASMinor(MajorSeq=8008) 실측 표시명');
  assert.equal(SM_INOUT_TYPE_DEFAULT, 8008001, '프리필 기본값 = 실데이터 최빈(95.4%)');
  assert.ok(SM_INOUT_TYPE_OPTIONS.some((o) => o.value === SM_INOUT_TYPE_DEFAULT),
    '기본값은 반드시 코드도움 목록 안에 있어야 함(선택 불가 값 프리필 금지)');
});

test('SM_INOUT_TYPE_OPTIONS: 13행(.206 MajorSeq=8008 실측) + value 중복 없음 + 전부 8008 대역', () => {
  assert.equal(SM_INOUT_TYPE_OPTIONS.length, 13, '.206 _TDASMinor MajorSeq=8008 실측 13행');
  const vals = SM_INOUT_TYPE_OPTIONS.map((o) => o.value);
  assert.equal(new Set(vals).size, vals.length, 'value 중복 없음');
  // MajorSeq=8008 목록이므로 8007xxx(내자/외자 — 타화면 유입)는 1125 코드도움에 없다(데스크톱 충실).
  for (const v of vals) assert.ok(v >= 8008001 && v <= 8008013, `8008 대역 밖: ${v}`);
});

test('isValidSMInOutType: 목록 내 코드만 true(문자열 관대), 목록 밖/빈값은 false', () => {
  assert.equal(isValidSMInOutType(8008001), true);
  assert.equal(isValidSMInOutType('8008004'), true, '문자열 관대 판정');
  assert.equal(isValidSMInOutType(8007001), false, '8007(내외자구분)은 1125 코드도움 목록 밖');
  assert.equal(isValidSMInOutType(0), false);
  assert.equal(isValidSMInOutType(null), false);
  assert.equal(isValidSMInOutType(''), false);
});

test('seedItemDefaults: 점프행(SMInOutType 미방출)마다 기본값 시드', () => {
  const seeded = seedItemDefaults([{ ItemSeq: 1 }, { ItemSeq: 2, SMInOutType: null }]);
  assert.equal(seeded.size, 2);
  assert.deepEqual(seeded.get(0), { SMInOutType: SM_INOUT_TYPE_DEFAULT });
  assert.deepEqual(seeded.get(1), { SMInOutType: SM_INOUT_TYPE_DEFAULT });
});

test('seedItemDefaults: 유효 원본값은 덮어쓰지 않음(원본 충실) — dup-column 배열도 접어서 판정', () => {
  const seeded = seedItemDefaults([{ SMInOutType: 8008004 }, { SMInOutType: [8008001, 8008013] }]);
  assert.equal(seeded.has(0), false, '유효 원본값 존재 → 시드 없음');
  assert.equal(seeded.has(1), false, 'dup-column 마지막 스칼라(8008013)가 유효 → 시드 없음');
});

test('seedItemDefaults: 목록 밖 값(레거시 8007/0)은 기본값으로 시드 + 빈배열/비배열 방어', () => {
  const seeded = seedItemDefaults([{ SMInOutType: 8007001 }, { SMInOutType: 0 }]);
  assert.deepEqual(seeded.get(0), { SMInOutType: SM_INOUT_TYPE_DEFAULT });
  assert.deepEqual(seeded.get(1), { SMInOutType: SM_INOUT_TYPE_DEFAULT });
  assert.equal(seedItemDefaults([]).size, 0);
  assert.equal(seedItemDefaults(null).size, 0, '비배열은 빈 Map(방어)');
});

test('seedItemDefaults: 입력 불변(원본 rows 미변형)', () => {
  const rows = [{ ItemSeq: 1 }];
  seedItemDefaults(rows);
  assert.deepEqual(rows, [{ ItemSeq: 1 }], '점프 payload는 pristine 유지');
});

test('SMInOutType: JUMP_GRID_COLS editable:true (게이트 개방 전제 — UI가 유일 공급원)', () => {
  const col = JUMP_GRID_COLS.find((c) => c.key === 'SMInOutType');
  assert.equal(col.editable, true);
  assert.ok(WRITE_ITEM_KEYS.includes('SMInOutType'), '편집값이 저장까지 도달해야 함');
  // 페어 NAME 열은 표시 전용 유지(코드도움 위젯이 코드열을 직접 편집)
  const nameCol = JUMP_GRID_COLS.find((c) => c.key === 'SMInOutTypeName');
  assert.notEqual(nameCol.editable, true, 'SMInOutTypeName은 표시 전용(write 화이트리스트 밖)');
});

test('seed → toWriteItem 종단: 시드값이 write 페이로드에 실린다(400 방어선 충족)', () => {
  const rows = [{ ItemSeq: 100, UnitSeq: 1, Qty: 5, DelvDate: '20260801' }];
  const seeded = seedItemDefaults(rows);
  const item = toWriteItem({ ...rows[0], ...(seeded.get(0) ?? {}) });
  assert.equal(item.SMInOutType, SM_INOUT_TYPE_DEFAULT);
  assert.equal(item.DelvDate, '20260801');
});
