// slInvoiceCodes 순수함수 단위 테스트 (node:test)
// 대상 화면: 거래명세서입력_evdm (PgmSeq=2002821) — BOMHub(2003497) 점프 수신측
// 권위: docs/erp-buyreq-web/probes/invoice_206_contract.md (T1, `.206` 운영 실측)
//       보조: docs/erp-buyreq-web/probes/screen_2002821_invoice.md §4(그리드 label/editable)
// 실행: cd frontend && node --test lib/slInvoiceCodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  JUMP_GRID_COLS, DOC_HEADER_COLS, DOC_ITEM_COLS, DEFAULTS,
  WRITE_HEADER_KEYS, WRITE_ITEM_KEYS, toWriteItem, pickJumpColumns,
  UM_ETC_OUT_KIND_OPTIONS, UM_ETC_OUT_KIND_DEFAULT, isValidUMEtcOutKind, seedItemDefaults,
  isEtcOutKindGuardViolated, PROC_TYPE, evaluatePrecheck,
} from './slInvoiceCodes.mjs';

// ─── plan Task 3 Step 1 원안 5종 ────────────────────────────────────────────
test('JUMP_GRID_COLS 정의 + editable 플래그 존재', () => {
  assert.ok(JUMP_GRID_COLS.length > 0);
  assert.ok(JUMP_GRID_COLS.some((c) => c.editable === true));
});

test('불변식: editable 컬럼은 전부 WRITE_ITEM_KEYS에 있다(편집 소실 함정 차단)', () => {
  const ed = JUMP_GRID_COLS.filter((c) => c.editable === true).map((c) => c.key);
  assert.ok(ed.length > 0);
  for (const k of ed) assert.ok(WRITE_ITEM_KEYS.includes(k), `editable ${k} not in WRITE_ITEM_KEYS`);
});

test('pickJumpColumns: 정의 키만 + 누락키 null', () => {
  const keys = JUMP_GRID_COLS.map((c) => c.key);
  const out = pickJumpColumns({ [keys[0]]: 1, _junk: 9 });
  assert.ok(!('_junk' in out));
  assert.equal(out[keys[1]], null);
});

test('toWriteItem: 화이트리스트 키만 통과, 여분 차단', () => {
  const out = toWriteItem({ [WRITE_ITEM_KEYS[0]]: 1, _junk: 9 });
  assert.ok(!('_junk' in out));
});

test('DOC_HEADER_COLS/DOC_ITEM_COLS 정의', () => {
  assert.ok(DOC_HEADER_COLS.length > 0 && DOC_ITEM_COLS.length > 0);
});

// ─── 보강: 실측 계약 회귀락 ────────────────────────────────────────────────
test('JUMP_GRID_COLS: 중복 key 없음 + §6.1 점프 실방출 27열 전량 포함', () => {
  const keys = JUMP_GRID_COLS.map((c) => c.key);
  assert.equal(new Set(keys).size, keys.length, 'key 중복 없음');
  // T1 §6.1 실방출(28항목 중 Spec 2회 중복 → 실효 27열). 카운트는 assert하지 않는다(probe 발산 선례).
  for (const k of ['IDX_NO', 'BizUnit', 'BizUnitName', 'BomOrderSeq', 'BomOrderSerl',
    'ItemSeq', 'ItemNo', 'ItemName', 'AssetSeq', 'AssetName', 'Qty', 'Spec',
    'UnitSeq', 'UnitName', 'STDUnitSeq', 'STDUnitName', 'Price', 'VATRate',
    'CurAmt', 'CurVAT', 'CurAmtTotal', 'DomAmt', 'DomVAT', 'DomAmtTotal',
    'WHSeq', 'WHName', 'Remark']) {
    assert.ok(keys.includes(k), `${k}는 §6.1 점프 실방출 — 그리드에 있어야 함`);
  }
});

test('JUMP_GRID_COLS: 사용자 편집 핵심(수량/단가/비고/기타출고구분)만 editable', () => {
  const ed = JUMP_GRID_COLS.filter((c) => c.editable === true).map((c) => c.key).sort();
  assert.deepEqual(ed, ['Price', 'Qty', 'Remark', 'UMEtcOutKind'].sort());
});

test('JUMP_GRID_COLS: NAME/표시·키 컬럼은 비편집(코드도움 미구현 → 편집 소실 방지)', () => {
  for (const k of ['ItemName', 'ItemNo', 'Spec', 'UnitName', 'STDUnitName', 'WHName',
    'AssetName', 'ItemSeq', 'UnitSeq', 'STDUnitSeq', 'WHSeq', 'IDX_NO']) {
    const col = JUMP_GRID_COLS.find((c) => c.key === k);
    assert.ok(col, `${k} 컬럼 존재해야 함`);
    assert.notEqual(col.editable, true, `${k}는 표시/키 전용 — editable 금지`);
  }
});

test('JUMP_GRID_COLS: 진행연결 From 키(BomOrderSeq/BomOrderSerl)는 pickJumpColumns 통과 + readonly', () => {
  // T1 §7.4: FromSeq := jump.BomOrderSeq / FromSerl := jump.BomOrderSerl → ord17 봉투 원천.
  const out = pickJumpColumns({ BomOrderSeq: 182, BomOrderSerl: 45, _junk: 1 });
  assert.equal(out.BomOrderSeq, 182);
  assert.equal(out.BomOrderSerl, 45);
  for (const k of ['BomOrderSeq', 'BomOrderSerl']) {
    assert.notEqual(JUMP_GRID_COLS.find((c) => c.key === k).editable, true);
  }
});

test('pickJumpColumns: 중복 방출된 Spec 배열을 마지막 스칼라로 접는다(리뷰 지적 Fix 2)', () => {
  const out = pickJumpColumns({ Spec: ['A', 'A'] });
  assert.equal(out.Spec, 'A');
});

test('pickJumpColumns: 입력 불변(원본 미변형)', () => {
  const row = { ItemSeq: 1 };
  pickJumpColumns(row);
  assert.deepEqual(row, { ItemSeq: 1 });
});

// ─── 케이싱 계약 (T1 §1.2/§1.4/§7.3) ───────────────────────────────────────
test('WRITE_ITEM_KEYS: §7.3 원문 케이싱 — 기준단위/부가세율 전부 대문자(구매요청 D1 역전 없음)', () => {
  assert.ok(WRITE_ITEM_KEYS.includes('STDUnitSeq'), '§1.2 실측: 대문자 STD');
  assert.ok(WRITE_ITEM_KEYS.includes('STDQty'), '§1.2 실측: 대문자 STD');
  assert.ok(WRITE_ITEM_KEYS.includes('VATRate'), '§1.2 실측: 대문자 VAT');
  // 소문자 변종은 `.206` 2328 DataBlock2 스키마에 없다 → 실리면 OPENXML 미매칭(#temp NULL).
  for (const bad of ['StdUnitSeq', 'StdQty', 'StdUnitQty', 'VatRate']) {
    assert.ok(!WRITE_ITEM_KEYS.includes(bad), `${bad}는 .206 스키마 미존재 — 금지`);
  }
});

test('WRITE_ITEM_KEYS: §7.3 웹 필수 6필드(NOT NULL·ISNULL 미래핑) 전량 포함', () => {
  for (const k of ['ItemPrice', 'CustPrice', 'UMEtcOutKind', 'TrustCustSeq', 'LotNo', 'SerialNo']) {
    assert.ok(WRITE_ITEM_KEYS.includes(k), `${k} 누락 시 에러 515(§3.2)`);
  }
  assert.equal(new Set(WRITE_ITEM_KEYS).size, WRITE_ITEM_KEYS.length, '중복 없음');
});

test('WRITE_ITEM_KEYS: SP주입/채번/자동 필드는 화이트리스트 밖(§7.3)', () => {
  for (const k of ['CompanySeq', 'InvoiceSeq', 'InvoiceSerl', 'LastUserSeq', 'LastDateTime',
    'PgmSeq', 'AccSeq', 'AccName', 'FromTableSeq', 'FromSeq', 'FromSerl', 'FromSubSerl']) {
    assert.ok(!WRITE_ITEM_KEYS.includes(k), `${k}는 웹 전송 대상 아님(§7.3)`);
  }
});

test('WRITE_HEADER_KEYS: §7.2 웹 전송(업무) 필드 포함 + SP주입/채번 제외', () => {
  for (const k of ['BizUnit', 'SMExpKind', 'InvoiceDate', 'UMOutKind', 'DeptSeq', 'EmpSeq',
    'CustSeq', 'CurrSeq', 'ExRate', 'Remark', 'Memo', 'IsDelvCfm', 'UMDVConditionSeq']) {
    assert.ok(WRITE_HEADER_KEYS.includes(k), `${k}는 §7.2 웹 전송(업무)`);
  }
  for (const k of ['CompanySeq', 'InvoiceSeq', 'InvoiceNo', 'LastUserSeq', 'LastDateTime',
    'PgmSeq', 'DelvCfmEmpSeq', 'DelvCfmDate']) {
    assert.ok(!WRITE_HEADER_KEYS.includes(k), `${k}는 SP주입/채번(§7.2) — 웹 전송 금지`);
  }
  assert.equal(new Set(WRITE_HEADER_KEYS).size, WRITE_HEADER_KEYS.length, '중복 없음');
});

test('toWriteItem: 점프 방출 케이싱 입력 → §7.3 스키마 키로 방출, 잘못된 케이스 키 부재', () => {
  const out = toWriteItem({ STDUnitSeq: 7, STDQty: 3.5, VATRate: 10, ItemSeq: 100, Qty: 5 });
  assert.equal(out.STDUnitSeq, 7);
  assert.equal(out.STDQty, 3.5);
  assert.equal(out.VATRate, 10);
  for (const bad of ['StdUnitSeq', 'StdQty', 'StdUnitQty', 'VatRate', 'TotVat']) {
    assert.ok(!(bad in out), `${bad} 방출 금지 — 케이싱 회귀`);
  }
});

test('toWriteItem: 소문자 변종 입력은 폴백 수용하지 않는다(근거 없는 매핑 금지)', () => {
  // `.206` 실측상 점프/스키마 양쪽 모두 대문자 → 소문자 shape는 존재 근거가 없다.
  const out = toWriteItem({ StdUnitSeq: 7, StdQty: 3.5 });
  assert.ok(!('STDUnitSeq' in out));
  assert.ok(!('STDQty' in out));
});

// ─── 센티널 (§4/§7.3) ──────────────────────────────────────────────────────
test('toWriteItem: 웹 필수 6필드는 누락돼도 센티널로 항상 방출(에러 515 차단)', () => {
  const out = toWriteItem({ ItemSeq: 1 });
  assert.equal(out.ItemPrice, 0);
  assert.equal(out.CustPrice, 0);
  assert.equal(out.TrustCustSeq, 0);
  assert.equal(out.UMEtcOutKind, 0);
  assert.equal(out.LotNo, '');
  assert.equal(out.SerialNo, '');
});

test('toWriteItem: 필수필드 실값은 센티널로 덮지 않는다(원본 충실)', () => {
  const out = toWriteItem({ UMEtcOutKind: 8025023, LotNo: 'RHQ705', ItemPrice: 300 });
  assert.equal(out.UMEtcOutKind, 8025023);
  assert.equal(out.LotNo, 'RHQ705');
  assert.equal(out.ItemPrice, 300);
});

test('toWriteItem: 비필수 빈값은 생략 → 서버 optional 코어스에 위임', () => {
  const out = toWriteItem({ ItemSeq: 1, WHSeq: null, Remark: '', PJTSeq: undefined });
  assert.equal(out.ItemSeq, 1);
  assert.ok(!('WHSeq' in out));
  assert.ok(!('Remark' in out));
  assert.ok(!('PJTSeq' in out));
});

test('toWriteItem: 진행연결 From 키(BomOrderSeq/BomOrderSerl)가 라인 페이로드에 보존된다(회귀락 — 리뷰 지적 Fix 1)', () => {
  // §7.4: FromSeq := jump.BomOrderSeq / FromSerl := jump.BomOrderSerl. 이 두 키가 toWriteItem에서
  // 탈락하면 ord17(_SCOMSourceDailySave)이 조용히 스킵돼 진행연결이 기록되지 않는다.
  const out = toWriteItem({ ItemSeq: 100, BomOrderSeq: 1886, BomOrderSerl: 1161 });
  assert.equal(out.BomOrderSeq, 1886);
  assert.equal(out.BomOrderSerl, 1161);
  assert.ok(WRITE_ITEM_KEYS.includes('BomOrderSeq'));
  assert.ok(WRITE_ITEM_KEYS.includes('BomOrderSerl'));
});

test('toWriteItem: dup-column 배열은 마지막 스칼라로 접힘 + 입력 불변', () => {
  const row = { Qty: [1, 9] };
  const out = toWriteItem(row);
  assert.equal(out.Qty, 9);
  assert.deepEqual(row, { Qty: [1, 9] }, '원본 pristine');
});

test('toWriteItem: IsInclusedVAT 플래그 패딩/Y 정규화(→1/0), 빈값은 생략', () => {
  assert.equal(toWriteItem({ IsInclusedVAT: '1 ' }).IsInclusedVAT, '1');
  assert.equal(toWriteItem({ IsInclusedVAT: 'Y' }).IsInclusedVAT, '1');
  assert.equal(toWriteItem({ IsInclusedVAT: '0' }).IsInclusedVAT, '0');
  assert.ok(!('IsInclusedVAT' in toWriteItem({ IsInclusedVAT: '' })));
});

// ─── UMEtcOutKind 코드도움 (§4.1) ──────────────────────────────────────────
test('UM_ETC_OUT_KIND_OPTIONS: 비어있지 않고 value 정수 + label 비어있지 않음', () => {
  assert.ok(UM_ETC_OUT_KIND_OPTIONS.length > 0);
  for (const o of UM_ETC_OUT_KIND_OPTIONS) {
    assert.ok(Number.isInteger(o.value), `value는 정수여야 함: ${o.value}`);
    assert.equal(typeof o.label, 'string');
    assert.ok(o.label.length > 0, `label 비어있음: ${o.value}`);
  }
});

test('UM_ETC_OUT_KIND_OPTIONS: §4.1 활성 34행 + 중복 없음 + 전부 8025 대역', () => {
  assert.equal(UM_ETC_OUT_KIND_OPTIONS.length, 34, '.206 _TDAUMinor(MajorSeq=8025, CompanySeq=1) IsUse=1 실측');
  const vals = UM_ETC_OUT_KIND_OPTIONS.map((o) => o.value);
  assert.equal(new Set(vals).size, vals.length);
  for (const v of vals) assert.ok(String(v).startsWith('8025'), `8025 대역 밖: ${v}`);
  // §4 실데이터 상위 활성코드 표본
  assert.equal(UM_ETC_OUT_KIND_OPTIONS.find((o) => o.value === 8025023).label, '기본부품출고(수출)');
  assert.equal(UM_ETC_OUT_KIND_OPTIONS.find((o) => o.value === 8025020).label, '기본부품출고(내수)');
});

test('isValidUMEtcOutKind: 목록 내 코드만 true(문자열 관대), 0/목록 밖/빈값은 false', () => {
  assert.equal(isValidUMEtcOutKind(8025023), true);
  assert.equal(isValidUMEtcOutKind('8025020'), true, '문자열 관대 판정');
  assert.equal(isValidUMEtcOutKind(0), false, '0은 저장 가능 센티널이지만 선택 가능한 코드가 아님');
  assert.equal(isValidUMEtcOutKind(8025999), false);
  assert.equal(isValidUMEtcOutKind(null), false);
  assert.equal(isValidUMEtcOutKind(''), false);
});

test('UM_ETC_OUT_KIND_DEFAULT: 센티널 0(§4 최빈 83.9%) — OPTIONS 멤버 아님', () => {
  assert.equal(UM_ETC_OUT_KIND_DEFAULT, 0);
  assert.ok(!UM_ETC_OUT_KIND_OPTIONS.some((o) => o.value === UM_ETC_OUT_KIND_DEFAULT),
    '0은 활성 코드가 아니다 — 드롭다운 "미지정" 상태로 렌더해야 함(§4.2)');
});

test('isEtcOutKindGuardViolated: §4.2 순수 술어 — CurAmt==0 && UMEtcOutKind==0만 차단(리뷰 지적 Fix 3)', () => {
  // 데스크톱 m3 ex1: "판매금액이 0인 건이 기타출고 구분이 없습니다."
  assert.equal(isEtcOutKindGuardViolated({ CurAmt: 0, UMEtcOutKind: 0 }), true);
  assert.equal(isEtcOutKindGuardViolated({ CurAmt: 0, UMEtcOutKind: 8025023 }), false);
  assert.equal(isEtcOutKindGuardViolated({ CurAmt: 1000, UMEtcOutKind: 0 }), false);
  assert.equal(isEtcOutKindGuardViolated({ CurAmt: '0', UMEtcOutKind: '0' }), true, '문자열 숫자 강제');
  assert.equal(isEtcOutKindGuardViolated(null), false, 'null 입력은 가드 안전(위반 아님)');
});

test('seedItemDefaults: 점프행(UMEtcOutKind 미방출)마다 센티널 프리필', () => {
  const seeded = seedItemDefaults([{ ItemSeq: 1 }, { ItemSeq: 2, UMEtcOutKind: null }]);
  assert.equal(seeded.size, 2);
  assert.deepEqual(seeded.get(0), { UMEtcOutKind: UM_ETC_OUT_KIND_DEFAULT });
  assert.deepEqual(seeded.get(1), { UMEtcOutKind: UM_ETC_OUT_KIND_DEFAULT });
});

test('seedItemDefaults: 유효 원본 코드는 덮어쓰지 않음(원본 충실) — dup-column도 접어서 판정', () => {
  const seeded = seedItemDefaults([{ UMEtcOutKind: 8025023 }, { UMEtcOutKind: [8025020, 8025026] }]);
  assert.equal(seeded.has(0), false);
  assert.equal(seeded.has(1), false, 'dup-column 마지막 스칼라(8025026)가 유효 → 시드 없음');
});

test('seedItemDefaults: 빈배열/비배열 방어 + 입력 불변', () => {
  assert.equal(seedItemDefaults([]).size, 0);
  assert.equal(seedItemDefaults(null).size, 0);
  const rows = [{ ItemSeq: 1 }];
  seedItemDefaults(rows);
  assert.deepEqual(rows, [{ ItemSeq: 1 }], '점프 payload는 pristine 유지');
});

test('seed → toWriteItem 종단: 시드값이 write 페이로드에 실린다', () => {
  const rows = [{ ItemSeq: 100, UnitSeq: 1, Qty: 5, Price: 1000 }];
  const seeded = seedItemDefaults(rows);
  const item = toWriteItem({ ...rows[0], ...(seeded.get(0) ?? {}) });
  assert.equal(item.UMEtcOutKind, UM_ETC_OUT_KIND_DEFAULT);
  assert.equal(item.Qty, 5);
});

// ─── DOC 컬럼 (§1.1/§1.2/§9) ───────────────────────────────────────────────
test('DOC_HEADER_COLS: 중복 없음 + §10 조회 SP 실출력 케이싱(TotVat)', () => {
  const keys = DOC_HEADER_COLS.map((c) => c.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const k of ['InvoiceSeq', 'InvoiceNo', 'InvoiceDate', 'CustSeq', 'CustName', 'TotAmt']) {
    assert.ok(keys.includes(k), `${k}는 DOC_HEADER_COLS에 있어야 함`);
  }
  // ★ Task 5b 정정: 읽기 패널의 권위는 §1.4 *스키마*(2328=TotVAT)가 아니라 **조회 SP SELECT 실출력**
  //   (§10 = TotVat). 스키마 케이싱을 쓰면 JS 키 조회가 undefined → 부가세 조용한 빈칸(실측 결함 #1).
  assert.ok(keys.includes('TotVat'), '§10 실출력 케이싱은 TotVat');
  assert.ok(!keys.includes('TotVAT'), 'TotVAT은 스키마/쓰기 케이싱 — 읽기 표 혼입 금지');
});

test('DOC_ITEM_COLS: 중복 없음 + §4.1 캡션 재사용 + 진행연결 스탬프열 제외', () => {
  const keys = DOC_ITEM_COLS.map((c) => c.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const k of ['InvoiceSerl', 'ItemName', 'ItemNo', 'Qty', 'Price', 'CurAmt',
    'UMEtcOutKind', 'UMEtcOutKindName', 'LotNo', 'SerialNo', 'STDQty']) {
    assert.ok(keys.includes(k), `${k}는 DOC_ITEM_COLS에 있어야 함`);
  }
  // ord13 미소비 + ord17 전용 스탬프열은 조회 표시 대상 아님(§7.3)
  for (const k of ['FromTableSeq', 'FromSeq', 'FromSerl', 'ToTableSeq', 'PrevFromTableSeq']) {
    assert.ok(!keys.includes(k), `${k}는 진행연결 전용 — 조회 표시 제외`);
  }
  // AssetName은 SS1 시트엔 있으나 2328 DataBlock2 스키마(§1.2)에 없다 → 조회 출력 불가
  assert.ok(!keys.includes('AssetName'), 'AssetName은 §1.2 스키마 미존재');
});

// ─── 읽기 출력 계약 동결 스냅샷 (Task 5b) ──────────────────────────────────
// .206/evdm 실측 2026-07-16 (InvoiceSeq 346943·346939, 47/59열 동일). 권위=SP _SSLInvoiceQuery(2328) SELECT 출력. 갱신 시 재실측 필수.
// ⚠ 이 스냅샷은 **읽기 출력** 계약이다 — 쓰기(WRITE_*_KEYS) 계약은 probe §1/§7이 권위. 혼동 금지.
const HEADER_ACTUAL = [
  'InvoiceSeq', 'BizUnitName', 'BizUnit', 'InvoiceNo', 'InvoiceDate', 'SMExpKindName', 'SMExpKind',
  'UMOutKindName', 'UMOutKind', 'DeptName', 'DeptSeq', 'EmpName', 'EmpSeq', 'CustName', 'CustSeq',
  'CustNo', 'BKCustName', 'BKCustSeq', 'AGCustName', 'AGCustSeq', 'DVPlaceName', 'DVPlaceSeq',
  'CurrName', 'CurrSeq', 'ExRate', 'IsOverCredit', 'IsMinAmt', 'IsStockSales', 'Remark', 'Memo',
  'ArrivalDate', 'ArrivalTime', 'TotCurAmt', 'TotVat', 'TotAmt', 'SMConsignKind', 'SMConsignKindName',
  'IsSalesWith', 'IsDelvCfm', 'SMSalesCrtKind', 'SMSalesCrtKindName', 'SalesSeq', 'CustRptName',
  'SMTransKind', 'SMTransKindName', 'UMDVConditionSeq', 'UMDVConditionName',
];
const ITEM_ACTUAL = [
  'InvoiceSeq', 'InvoiceSerl', 'ItemName', 'ItemSeq', 'ItemNo', 'Spec', 'ItemPrice', 'CustPrice',
  'UnitName', 'UnitSeq', 'Qty', 'IsInclusedVAT', 'VATRate', 'CurAmt', 'CurVAT', 'TotAmt', 'DomAmt',
  'DomVAT', 'TotDomAmt', 'Price', 'IsQtyChange', 'CurAmtTotal', 'DomAmtTotal', 'STDUnitName',
  'STDUnitSeq', 'STDQty', 'WHName', 'WHSeq', 'Remark', 'UMEtcOutKind', 'UMEtcOutKindName',
  'TrustCustSeq', 'TrustCustName', 'LotNo', 'SerialNo', 'AccSeq', 'AccName', 'PJTSeq', 'WBSSeq',
  'PJTName', 'PJTNo', 'WBSName', 'CCtrName', 'CCtrSeq', 'ValiDate', 'IDX_NO', 'CustItemName',
  'CustItemNo', 'CustItemSpec', 'Dummy1', 'Dummy2', 'Dummy3', 'Dummy4', 'Dummy5', 'Dummy6',
  'Dummy7', 'Dummy8', 'Dummy9', 'Dummy10',
];

test('스냅샷 비공허성: 실측 목록·선언 표 모두 비어있지 않다(통과 자명화 방지)', () => {
  assert.equal(HEADER_ACTUAL.length, 47);
  assert.equal(ITEM_ACTUAL.length, 59);
  assert.ok(DOC_HEADER_COLS.length > 0);
  assert.ok(DOC_ITEM_COLS.length > 0);
});

test('불변식: DOC_HEADER_COLS ⊆ 실출력(대소문자 정확일치) — 어긋나면 JS 조용한 빈칸', () => {
  const actual = new Set(HEADER_ACTUAL);
  const missing = DOC_HEADER_COLS.map((c) => c.key).filter((k) => !actual.has(k));
  assert.deepEqual(missing, [], `SP _SSLInvoiceQuery(2328) 미출력 키: ${missing.join(', ')}`);
});

test('불변식: DOC_ITEM_COLS ⊆ 실출력(대소문자 정확일치)', () => {
  const actual = new Set(ITEM_ACTUAL);
  const missing = DOC_ITEM_COLS.map((c) => c.key).filter((k) => !actual.has(k));
  assert.deepEqual(missing, [], `SP _SSLInvoiceItemQuery(2328) 미출력 키: ${missing.join(', ')}`);
});

test('노이즈 배제 회귀: DOC_ITEM_COLS에 Dummy* 열 0개', () => {
  assert.deepEqual(DOC_ITEM_COLS.map((c) => c.key).filter((k) => k.startsWith('Dummy')), []);
});

test('DOC_*_COLS: 표 내부 key 중복 0', () => {
  for (const cols of [DOC_HEADER_COLS, DOC_ITEM_COLS]) {
    const keys = cols.map((c) => c.key);
    assert.equal(new Set(keys).size, keys.length);
  }
});

test('DOC_*_COLS: 모든 항목이 {key,label} shape', () => {
  for (const cols of [DOC_HEADER_COLS, DOC_ITEM_COLS, JUMP_GRID_COLS]) {
    for (const c of cols) {
      assert.equal(typeof c.key, 'string');
      assert.ok(c.key.length > 0);
      assert.equal(typeof c.label, 'string');
      assert.ok(c.label.length > 0, `label 비어있음: ${c.key}`);
    }
  }
});

test('DEFAULTS: 단건조회 초기값 + 점프 WorkingTag', () => {
  assert.equal(DEFAULTS.invoiceSeq, null);
  assert.equal(DEFAULTS.jumpWorkingTag, 'A');
});

// ─── Task 9: 사전통제 강도 코드 + 판정(★ procType 오차단 함정 회귀락) ──────────
test('PROC_TYPE: 강도 코드값 동결(1086001/1086002/1086003)', () => {
  assert.equal(PROC_TYPE.PASS, 1086001);
  assert.equal(PROC_TYPE.WARN, 1086002);
  assert.equal(PROC_TYPE.BLOCK, 1086003);
});

test('evaluatePrecheck: ★ 정상 건(isViolated=false)은 procType=BLOCK이 와도 통과', () => {
  // _SSLCustCreditLimitCheck가 위반과 무관하게 @ProcInv=1086003을 방출하는 함정 — 오차단 금지.
  assert.equal(evaluatePrecheck(false, PROC_TYPE.BLOCK), 'pass');
  assert.equal(evaluatePrecheck(false, PROC_TYPE.WARN), 'pass');
  assert.equal(evaluatePrecheck(false, PROC_TYPE.PASS), 'pass');
});

test('evaluatePrecheck: 위반(true)일 때만 procType이 강도를 결정', () => {
  assert.equal(evaluatePrecheck(true, PROC_TYPE.BLOCK), 'block');
  assert.equal(evaluatePrecheck(true, PROC_TYPE.WARN), 'warn');
  assert.equal(evaluatePrecheck(true, PROC_TYPE.PASS), 'pass');
});

test('evaluatePrecheck: null/undefined 위반값은 통과(최저단가 통제 OFF 정상 응답)', () => {
  assert.equal(evaluatePrecheck(null, null), 'pass');       // isMinPrice=null, procType=null
  assert.equal(evaluatePrecheck(undefined, PROC_TYPE.BLOCK), 'pass');
  assert.equal(evaluatePrecheck(null, PROC_TYPE.BLOCK), 'pass');
});

test('evaluatePrecheck: 위반이나 procType 미상(null)이면 통과(강도 미상은 차단 아님)', () => {
  assert.equal(evaluatePrecheck(true, null), 'pass');
  assert.equal(evaluatePrecheck(true, undefined), 'pass');
  assert.equal(evaluatePrecheck(true, 999999), 'pass'); // 미지정 코드
});
