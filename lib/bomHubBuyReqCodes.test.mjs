// bomHubBuyReqCodes 순수함수 단위 테스트 (node:test)
// 대상 화면: FrmPDGroupStructureBuyReq_evdm (PgmSeq=2003497, BOMHub조회_일괄품의_EVDM)
// 근거: docs/erp-buyreq-web/probes/screen_2003497.md (2026-07-08 실측)
// 실행: cd frontend && node --test lib/bomHubBuyReqCodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PO_STATUS_OPTIONS, BOM_GRID_COLS, DEFAULT_BOM_KEYS, PRODUCT_COLS, DEFAULTS,
  rowColor, normalizeFlag, pickBomColumns, selEligible, FLAG_COLS,
} from './bomHubBuyReqCodes.mjs';

test('PO_STATUS_OPTIONS 6종, 선택안함 포함', () => {
  assert.equal(PO_STATUS_OPTIONS.length, 6);
  assert.equal(PO_STATUS_OPTIONS[0].label, '선택안함');
});

test('normalizeFlag', () => {
  assert.equal(normalizeFlag('1'), true);
  assert.equal(normalizeFlag(0), false);
  assert.equal(normalizeFlag('Y'), true);
});

// probe §3.2 정정: 색상은 POStatus가 아니라 POYn(구매대상 여부)에 키잉된다.
// (plan의 원래 placeholder 테스트는 POStatus 기준이었으나 실측과 불일치 — 여기서 교정)
test('rowColor: 구매대상여부(POYn)별 행배경색 매핑(probe §3.2 Lua 이식)', () => {
  const onColor = rowColor({ POYn: '1' });
  const offColor = rowColor({ POYn: '0' });
  assert.equal(typeof onColor, 'string');
  assert.equal(typeof offColor, 'string');
  assert.notEqual(onColor, offColor);
  assert.equal(rowColor({}), null);
});

test('pickBomColumns: 정의된 키만 남김', () => {
  const keys = new Set(BOM_GRID_COLS.map((c) => c.key));
  const out = pickBomColumns({ ...Object.fromEntries([...keys].map((k) => [k, 1])), _junk: 9 });
  assert.ok(!('_junk' in out));
});

// 아래는 plan 범위를 넘는 보강 테스트 — 실측 계약을 회귀로 고정
test('BOM_GRID_COLS: SP 미반환 클라이언트 전용 필드(§3.1 교차검증) 제외', () => {
  const keys = new Set(BOM_GRID_COLS.map((c) => c.key));
  for (const k of ['Sel', 'Select', 'EBOMCheck', 'ChildRev', 'ParentRev', 'Price', 'Amt']) {
    assert.ok(!keys.has(k), `${k}는 SP 미반환 필드라 제외되어야 함`);
  }
});

test('BOM_GRID_COLS: 케이싱 정정 — 시트 MrpYN 대신 SP 실반환 MRPYN 키 사용', () => {
  assert.ok(!BOM_GRID_COLS.some((c) => c.key === 'MrpYN'), 'MrpYN(시트 표기)은 키로 쓰지 않음');
  const mrp = BOM_GRID_COLS.find((c) => c.key === 'MRPYN');
  assert.ok(mrp, 'MRPYN(SP 실반환 케이싱) 키 존재해야 함');
});

test('BOM_GRID_COLS: 중복 key 없음', () => {
  const keys = BOM_GRID_COLS.map((c) => c.key);
  assert.equal(new Set(keys).size, keys.length);
});

test('BOM_GRID_COLS: CellType=1(숫자) 컬럼은 align=right', () => {
  const qty = BOM_GRID_COLS.find((c) => c.key === 'Qty');
  assert.ok(qty);
  assert.equal(qty.align, 'right');
  const itemNo = BOM_GRID_COLS.find((c) => c.key === 'ItemNo');
  assert.notEqual(itemNo.align, 'right');
});

test('DEFAULT_BOM_KEYS: 전부 BOM_GRID_COLS에 존재 + 핵심 컬럼 포함', () => {
  const validKeys = new Set(BOM_GRID_COLS.map((c) => c.key));
  for (const k of DEFAULT_BOM_KEYS) assert.ok(validKeys.has(k), `${k}는 BOM_GRID_COLS에 존재해야 함`);
  for (const k of ['SortKey', 'ItemNo', 'Qty', 'POYn']) assert.ok(DEFAULT_BOM_KEYS.includes(k));
});

test('PRODUCT_COLS: 제품/수주정보 그리드 7개 데이터 컬럼(선택 체크박스는 UI 전용이라 제외)', () => {
  const keys = PRODUCT_COLS.map((c) => c.key);
  assert.deepEqual(keys, ['ModelName', 'SerialNo', 'SpecDate', 'SalesArea', 'TargetDvDate', 'DvDate', 'Qty']);
});

test('DEFAULTS: 구매진행상황 기본값 = 선택안함(2000279001, §2 DefaultValue 실측)', () => {
  assert.equal(DEFAULTS.poStatus, 2000279001);
  assert.equal(DEFAULTS.poStatus, PO_STATUS_OPTIONS[0].value);
});

// A(체크박스 표현): ERP 그리드에서 CellType=4(체크박스)인 데이터 플래그 컬럼 집합.
// 근거: probe §3.1 시트열 CellType=4 목록 중 SP 반환(=BOM_GRID_COLS에 존재)하는 데이터 컬럼.
// Sel(품의점프)은 별도 선택 컬럼(그리드 선두, 데이터 아님)이라 제외, Select은 SP 미반환 템플릿 잔재.
test('FLAG_COLS: ERP CellType=4 체크박스 컬럼 — 전부 BOM_GRID_COLS 키 + Sel/Select 제외', () => {
  const validKeys = new Set(BOM_GRID_COLS.map((c) => c.key));
  const expected = ['POYn', 'PDYn', 'MatYn', 'MRPYN', 'IsStop', 'PlmYN',
    'InOutCheckYN', 'IsResQC', 'ConsignedMatYN', 'AddPBOM', 'RequestYN'];
  for (const k of expected) {
    assert.ok(FLAG_COLS.has(k), `${k}는 체크박스 플래그 컬럼이어야 함`);
    assert.ok(validKeys.has(k), `${k}는 BOM_GRID_COLS에 존재해야 함(오타/드리프트 가드)`);
  }
  assert.equal(FLAG_COLS.size, expected.length, 'FLAG_COLS는 정확히 11종');
  assert.ok(!FLAG_COLS.has('Sel'), 'Sel(품의점프)은 별도 선택 컬럼 — 플래그 표시 아님');
  assert.ok(!FLAG_COLS.has('Select'), 'Select은 SP 미반환 템플릿 잔재 — 제외');
});

test('selEligible: 품의점프 자격 (probe 2003497 §3.2)', () => {
  const base = { POYn: '1', OrderQty: 10, ApproReqQty: 0, DelvInQty: 0, IsStop: '0', AddPBOM: '0', MRPYN: '0' };
  assert.equal(selEligible(base), true);
  assert.equal(selEligible({ ...base, POYn: '0' }), false);            // 구매대상 아님
  assert.equal(selEligible({ ...base, ApproReqQty: 10 }), false);      // Fqty<=0 (품의 전량 진행)
  assert.equal(selEligible({ ...base, DelvInQty: 10 }), false);        // InQty<=0 (입고 완료)
  assert.equal(selEligible({ ...base, IsStop: '1' }), false);          // 구매중단
  assert.equal(selEligible({ ...base, AddPBOM: '1' }), false);         // 생산BOM추가
  assert.equal(selEligible({ ...base, MRPYN: '1' }), false);           // MRP 집계완료
  assert.equal(selEligible({ ...base, POYn: '1 ' }), true);            // 패딩 플래그 내성(normalizeFlag)
});
