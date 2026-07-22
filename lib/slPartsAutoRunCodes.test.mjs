// slPartsAutoRunCodes 순수함수 단위 테스트 (node:test)
// 대상: 부품판매 자동 파이프라인 Phase 2 Task 2 — 수주→거래명세서 초안 빌더 매핑.
// 권위: docs/erp-sl-parts-auto/probes/order_to_invoice_jump.md §4.1(헤더)/§4.2(라인)/§5(진행연결)
//       — `.206` 운영 실측(EXEC 결과 OrderSeq=432426, §3.1/§3.2 실측 shape 기반).
// 실행: cd frontend && node --test lib/slPartsAutoRunCodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WRITE_HEADER_KEYS, WRITE_ITEM_KEYS } from './slInvoiceCodes.mjs';
import {
  buildDraftHeader, mapOrderLineToInvoiceItem, validateDraft, precheckFailReason,
} from './slPartsAutoRunCodes.mjs';

// probe §3.1 실측 헤더(OrderSeq=432426) — 전 필드 원문 그대로.
const JUMP_HEADER_ROW = Object.freeze({
  OrderSeq: 432426, BizUnit: 5, BizUnitName: 'ATT', SMExpKind: 8009001,
  OrderNo: 'K1C00X26070071', OrderDate: '20260721', UMOrderKind: 8022003,
  DeptSeq: 864, DeptName: '부품판매팀', EmpSeq: 191, EmpName: '김경철',
  CustSeq: 110240, CustName: '신우산업(이선유)', BKCustSeq: 110240,
  CurrSeq: 1, CurrName: 'KRW', ExRate: 1,
  IsOverCredit: '0', IsMinAmt: '0', IsStockSales: '0',
  Remark: '세종부강 / 유제록 010-3661-6353', Memo: '',
  SMConsignKind: 8060001, SMConsignKindName: '일반', SMTransKind: 0,
  UMOutKind: 8020003, UMOutKindName: '부품(내수)',
  DVPlaceName: '', DVPlaceSeq: 0, UMDVConditionSeq: 0, AGCustSeq: 0,
});

// probe §3.2 실측 라인 1행(OrderSerl=1) — 요약표 필드 + 68열 중 매핑에 필요한 필드 보강.
// [리뷰 지적 Fix 3] probe 원문 실측은 ItemPrice/CustPrice/Price 세 값이 우연히 전부 49999.999로
// 동일해 필드 뒤바뀜(교차오배선)을 테스트가 잡지 못했다. 세 값을 서로 다르게 바꾼다 — Task 2 라이브
// 스모크(.superpowers/sdd/slpa-p2-task-2-report.md, OrderSeq=432426)가 실제로 ItemPrice=85000/
// CustPrice=50000처럼 서로 다른 값을 관측했으므로 이 분리가 비현실적 픽스처가 아니다. Price만
// probe 실측값을 유지(CurAmt=2,500,000 / Qty=50과 정합 — 49999.999*50≈2,500,000).
const JUMP_ITEM_ROW_1 = Object.freeze({
  OrderSeq: 432426, OrderSerl: 1, OrderSubSerl: 0,
  ItemNo: 'C300-4603_B00', ItemName: 'CUTTER BLADE', ItemSeq: 55501,
  UnitSeq: 1, ItemPrice: 85000, CustPrice: 50000, Price: 49999.999,
  Qty: 50, IsInclusedVAT: '1', VATRate: 10,
  CurAmt: 2500000, CurVAT: 250000, DomAmt: 2500000, DomVAT: 250000,
  STDUnitSeq: 1, STDQty: 50, WHSeq: 782,
  UMEtcOutKind: 0, LotNo: 'EHC30',
  PJTSeq: 704293, WBSSeq: 0, CCtrSeq: 4009,
  Remark: '',
});

// probe §3.2 실측 라인 2행(OrderSerl=2) — LotNo 공란 실측 케이스.
// [리뷰 지적 Fix 3] 동일 근거로 ItemPrice/CustPrice/Price 분리(원 실측은 전부 60000). Price만 유지.
const JUMP_ITEM_ROW_2 = Object.freeze({
  OrderSeq: 432426, OrderSerl: 2, OrderSubSerl: 0,
  ItemNo: 'AC331-0124', ItemName: 'CUTTER BLADE', ItemSeq: 55502,
  UnitSeq: 1, ItemPrice: 65000, CustPrice: 62000, Price: 60000,
  Qty: 50, IsInclusedVAT: '1', VATRate: 10,
  CurAmt: 3000000, CurVAT: 300000, DomAmt: 3000000, DomVAT: 300000,
  STDUnitSeq: 1, STDQty: 50, WHSeq: 782,
  UMEtcOutKind: 0, LotNo: '',
  PJTSeq: 704293, WBSSeq: 0, CCtrSeq: 4009,
  Remark: '',
});

// ─── buildDraftHeader ────────────────────────────────────────────────────────

test('buildDraftHeader: WRITE_HEADER_KEYS(25)와 정확히 동일한 키 집합', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  assert.deepEqual(Object.keys(header).sort(), [...WRITE_HEADER_KEYS].sort());
});

test('buildDraftHeader: 19개 직결 매핑 필드가 jump 원문 값 그대로(probe §4.1 ✅)', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  assert.equal(header.BizUnit, 5);
  assert.equal(header.SMExpKind, 8009001);
  assert.equal(header.UMOutKind, 8020003);
  assert.equal(header.DeptSeq, 864);
  assert.equal(header.EmpSeq, 191);
  assert.equal(header.CustSeq, 110240);
  assert.equal(header.BKCustSeq, 110240);
  assert.equal(header.AGCustSeq, 0);
  assert.equal(header.DVPlaceSeq, 0);
  assert.equal(header.CurrSeq, 1);
  assert.equal(header.ExRate, 1);
  assert.equal(header.IsOverCredit, '0');
  assert.equal(header.IsMinAmt, '0');
  assert.equal(header.IsStockSales, '0');
  assert.equal(header.Remark, '세종부강 / 유제록 010-3661-6353');
  assert.equal(header.Memo, '');
  assert.equal(header.SMConsignKind, 8060001);
  assert.equal(header.SMTransKind, 0);
  assert.equal(header.UMDVConditionSeq, 0);
});

test('buildDraftHeader: 미공급 6필드 — probe §4.1 지정 소싱 규칙(엔진 기본/센티널)', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  // InvoiceDate: invoiceDate 파라미터 미지정 시 null(하위호환 기본) — [Phase 2 Task 5 리뷰 지적
  // Critical] 정상 경로(queryInvoiceDraft)는 항상 서버 오늘을 넘긴다. 아래 별도 테스트 참조.
  assert.equal(header.InvoiceDate, null, 'invoiceDate 인자 미지정 시 기본값 null');
  assert.equal(header.ArrivalDate, '', '국내 부품판매 무관 — UI 미입력 시 공란');
  assert.equal(header.ArrivalTime, '', '상동');
  assert.equal(header.IsDelvCfm, '0', '생성 시 미확정 기본');
  assert.equal(header.SMSalesCrtKind, null, 'UI 선택 필요 — 기본값 없음');
  assert.equal(header.IsPJT, null, '세션상태(_base.LinkCreateID)로 결정 — Task 3 책임');
});

// [Phase 2 Task 5 리뷰 지적 Critical] InvoiceDate 파라미터 주입 — 헤드리스 배치는 UI가 없어 이 값이
// null로 남으면 `_SCOMCloseCheck`(마감통제)가 전건 'F' 처리한다. 호출자(queryInvoiceDraft, 서버
// 코드)가 서버 오늘(YYYYMMDD)을 계산해 넘긴다 — 이 순수함수 자체는 Date.now()를 부르지 않는다.
test('buildDraftHeader: invoiceDate 파라미터 주입 시 header.InvoiceDate에 그대로 반영', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191, '20260722');
  assert.equal(header.InvoiceDate, '20260722');
});

test('buildDraftHeader(invoiceDate 주입) + validateDraft: 정상 초안 ok:true — InvoiceDate 채움이 검증을 막지 않는다', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191, '20260722');
  // remainQty=50(=JUMP_ITEM_ROW_1.Qty) — 전량출고. [Phase 2 최종 리뷰 지적 Critical] 부분출고 안전망
  // 도입 후 remainQty≠원본Qty는 validateDraft가 FAIL시키므로, 이 테스트는 InvoiceDate 주입만 격리
  // 검증하기 위해 전량출고로 맞춘다(부분출고 FAIL은 별도 테스트에서 검증).
  const items = [mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 50)];
  const result = validateDraft({ header, items });
  assert.deepEqual(result, { ok: true, reason: null });
});

test('buildDraftHeader: 원본 jumpHeaderRow 불변', () => {
  const before = JSON.stringify(JUMP_HEADER_ROW);
  buildDraftHeader(JUMP_HEADER_ROW, 191);
  assert.equal(JSON.stringify(JUMP_HEADER_ROW), before);
});

// ─── mapOrderLineToInvoiceItem ───────────────────────────────────────────────

test('mapOrderLineToInvoiceItem: WRITE_ITEM_KEYS(25)와 정확히 동일한 키 집합', () => {
  const item = mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 30);
  assert.deepEqual(Object.keys(item).sort(), [...WRITE_ITEM_KEYS].sort());
});

test('mapOrderLineToInvoiceItem: 21개 직결 매핑 필드가 jump 원문 값 그대로(probe §4.2 ✅)', () => {
  const item = mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 30);
  // [리뷰 지적 Fix 3] ItemPrice/CustPrice/Price 세 값이 서로 다르므로(픽스처 상단 주석 참조) 각각
  // 정확한 대상 키로 갔는지 — 뒤바뀜(교차오배선) 없이 — 이 단언들이 실제로 증명한다.
  assert.equal(item.ItemPrice, 85000, 'ItemPrice가 CustPrice/Price와 뒤바뀌면 실패');
  assert.equal(item.CustPrice, 50000, 'CustPrice가 ItemPrice/Price와 뒤바뀌면 실패');
  assert.equal(item.Price, 49999.999, 'Price가 ItemPrice/CustPrice와 뒤바뀌면 실패');
  assert.equal(item.UMEtcOutKind, 0);
  assert.equal(item.LotNo, 'EHC30');
  assert.equal(item.ItemSeq, 55501);
  assert.equal(item.UnitSeq, 1);
  assert.equal(item.IsInclusedVAT, '1');
  assert.equal(item.VATRate, 10);
  assert.equal(item.CurAmt, 2500000);
  assert.equal(item.CurVAT, 250000);
  assert.equal(item.DomAmt, 2500000);
  assert.equal(item.DomVAT, 250000);
  assert.equal(item.STDUnitSeq, 1);
  assert.equal(item.WHSeq, 782);
  assert.equal(item.Remark, '');
  assert.equal(item.PJTSeq, 704293);
  assert.equal(item.WBSSeq, 0);
  assert.equal(item.CCtrSeq, 4009);
});

// [리뷰 지적 Fix 1 — Critical] 부분출고 STDQty. remainQty는 표준단위(Sub1 queryBacklog). STDQty도
// remainQty로 맞춰 부분출고 정합. 환산비≠1은 validateDraft에서 FAIL(probe 미다룸, Task2 설계).
test('mapOrderLineToInvoiceItem: 부분출고 — remainQty(3) < 원본 STDQty(10) → Qty/STDQty 둘 다 remainQty', () => {
  const jumpRow = { ...JUMP_ITEM_ROW_1, Qty: 10, STDQty: 10 }; // 환산비 1(관리단위=표준단위) 정상 라인
  const item = mapOrderLineToInvoiceItem(jumpRow, 3);
  assert.equal(item.Qty, 3, 'Qty는 remainQty로 교체');
  assert.equal(item.STDQty, 3, 'STDQty도 remainQty로 교체 — 부분출고 시 원본(10) 그대로면 진행연결 과대집계');
});

test('mapOrderLineToInvoiceItem: 전량출고 — remainQty===원본STDQty → Qty/STDQty 둘 다 그 값', () => {
  const jumpRow = { ...JUMP_ITEM_ROW_1, Qty: 10, STDQty: 10 };
  const item = mapOrderLineToInvoiceItem(jumpRow, 10);
  assert.equal(item.Qty, 10);
  assert.equal(item.STDQty, 10);
});

test('mapOrderLineToInvoiceItem + validateDraft: 환산비≠1(원본 Qty≠STDQty) → 추측 스케일 없이 validateDraft가 FAIL', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  // 이 부품 모집단 가정(Qty=STDQty 100%, Sub1 §4 실측)을 위반하는 라인 — 관리단위≠표준단위.
  const jumpRow = { ...JUMP_ITEM_ROW_1, Qty: 10, STDQty: 8 };
  const item = mapOrderLineToInvoiceItem(jumpRow, 3);
  const result = validateDraft({ header, items: [item] });
  assert.equal(result.ok, false, '환산비≠1 라인은 조용히 통과시키지 않고 반드시 FAIL해야 한다');
  assert.match(result.reason, /환산비/);
});

test('mapOrderLineToInvoiceItem: 센티널 2개(TrustCustSeq=0, SerialNo=\'\') — 점프 미방출 필드', () => {
  const item = mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 30);
  assert.equal(item.TrustCustSeq, 0);
  assert.equal(item.SerialNo, '');
});

test('mapOrderLineToInvoiceItem: LotNo 공란 실측 라인(OrderSerl=2)도 센티널 규칙으로 빈문자 유지', () => {
  const item = mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_2, 40);
  assert.equal(item.LotNo, '', 'jump LotNo 공란 → 센티널 규칙(빈값→센티널) 적용, 여전히 빈 문자열');
});

test('mapOrderLineToInvoiceItem: 원천키 치환 2개 — BomOrderSeq/Serl은 jump.OrderSeq/OrderSerl에서 옴(probe §4.2/§5)', () => {
  const item = mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 30);
  assert.equal(item.BomOrderSeq, 432426, 'jump.OrderSeq 값이어야 함 — jump.BomOrderSeq는 애초에 존재하지 않음');
  assert.equal(item.BomOrderSerl, 1, 'jump.OrderSerl 값이어야 함');
});

test('mapOrderLineToInvoiceItem: 원본 jumpRow 불변', () => {
  const before = JSON.stringify(JUMP_ITEM_ROW_1);
  mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 30);
  assert.equal(JSON.stringify(JUMP_ITEM_ROW_1), before);
});

// ─── validateDraft ────────────────────────────────────────────────────────────

test('validateDraft: 정상 초안 → ok:true', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  // remainQty를 각 라인 원본 Qty(50)와 동일하게(전량출고) — 부분출고 안전망 도입 후 정상 케이스는
  // 전량출고여야 한다(부분출고 FAIL은 별도 전용 테스트에서 검증).
  const items = [
    mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 50),
    mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_2, 50),
  ];
  const result = validateDraft({ header, items });
  assert.deepEqual(result, { ok: true, reason: null });
});

test('validateDraft: 기타출고구분 가드 위반(CurAmt=0 && UMEtcOutKind=0) → ok:false', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  const badRow = { ...JUMP_ITEM_ROW_1, CurAmt: 0, UMEtcOutKind: 0 };
  // remainQty=50(전량출고) — 부분출고 체크가 이 테스트가 실제로 노리는 기타출고구분 가드보다
  // 먼저 FAIL시키지 않도록 격리한다.
  const items = [mapOrderLineToInvoiceItem(badRow, 50)];
  const result = validateDraft({ header, items });
  assert.equal(result.ok, false);
  assert.match(result.reason, /기타출고구분/);
});

test('validateDraft: 헤더 없음 → ok:false', () => {
  const items = [mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 50)];
  const result = validateDraft({ header: null, items });
  assert.equal(result.ok, false);
});

test('validateDraft: 헤더 필수 필드 누락(BizUnit) → ok:false', () => {
  const header = { ...buildDraftHeader(JUMP_HEADER_ROW, 191), BizUnit: null };
  const items = [mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 50)];
  const result = validateDraft({ header, items });
  assert.equal(result.ok, false);
  assert.match(result.reason, /BizUnit/);
});

// [Phase 2 최종 리뷰 지적 Critical] 부분출고 금액축 안전망 — remainQty(잔량) ≠ 점프 원본 Qty(전체
// 수주수량)인 라인은 금액열(CurAmt 등)이 아직 전체분 그대로라 자동 생성을 보류(FAIL)해야 한다.
test('validateDraft: 부분출고(원본 Qty=50, remainQty=30) → FAIL(사유에 "부분출고")', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  const item = mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 30); // 원본 Qty=50 ≠ remainQty=30
  const result = validateDraft({ header, items: [item] });
  assert.equal(result.ok, false, '부분출고 라인은 금액 재계산 미구현으로 자동 생성 보류되어야 한다');
  assert.match(result.reason, /부분출고/);
});

test('validateDraft: 전량출고(원본 Qty=1, remainQty=1) → ok:true', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  const jumpRow = { ...JUMP_ITEM_ROW_1, Qty: 1, STDQty: 1 };
  const item = mapOrderLineToInvoiceItem(jumpRow, 1);
  const result = validateDraft({ header, items: [item] });
  assert.deepEqual(result, { ok: true, reason: null });
});

test('validateDraft: 전량출고(원본 Qty=2, remainQty=2) → ok:true', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  const jumpRow = { ...JUMP_ITEM_ROW_1, Qty: 2, STDQty: 2 };
  const item = mapOrderLineToInvoiceItem(jumpRow, 2);
  const result = validateDraft({ header, items: [item] });
  assert.deepEqual(result, { ok: true, reason: null });
});

test('validateDraft: 라인 없음 → ok:false', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  const result = validateDraft({ header, items: [] });
  assert.equal(result.ok, false);
});

test('validateDraft: 라인 필수(NOT NULL 6필드) 누락 → ok:false', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  const item = mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 30);
  delete item.LotNo; // 인위적 결측(정상 매핑 경로에선 발생하지 않음 — 방어 검사용)
  const result = validateDraft({ header, items: [item] });
  assert.equal(result.ok, false);
  assert.match(result.reason, /LotNo/);
});

// ─── precheckFailReason ────────────────────────────────────────────────────────
// [Phase 2 Task 5 리뷰 지적 정책 Fix 4] WARN 자동통과 차단 — 무인 배치는 'warn'도 'block'과 동일하게
// F 처리한다(안전 기본값). block/warn 텍스트가 서로 구별되는지, 'pass'는 통과(null)하는지 검증.

test('precheckFailReason: block → 사유 문자열("(차단)" 포함), F 처리', () => {
  const reason = precheckFailReason('block', '여신한도 초과');
  assert.equal(reason, '여신한도 초과(차단)');
});

test('precheckFailReason: warn → block과 동일하게 F 처리(문자열 반환) — "경고" 포함, block과 텍스트로 구별됨', () => {
  const reason = precheckFailReason('warn', '여신한도 초과');
  assert.ok(reason, 'warn도 F 처리되어야 한다 — null(통과)이면 안 됨');
  assert.match(reason, /경고/, 'warn 사유에는 "경고" 문구가 포함되어야 한다');
  assert.notEqual(reason, precheckFailReason('block', '여신한도 초과'), 'block과 warn의 사유 문구는 서로 달라야 한다');
});

test('precheckFailReason: pass → null(통과, F 처리 안 함)', () => {
  assert.equal(precheckFailReason('pass', '여신한도 초과'), null);
});

test('precheckFailReason: 최저판매가 라벨도 동일 규칙(block "(차단)" / warn "경고")', () => {
  assert.equal(precheckFailReason('block', '최저판매가 미달'), '최저판매가 미달(차단)');
  assert.match(precheckFailReason('warn', '최저판매가 미달'), /경고/);
  assert.equal(precheckFailReason('pass', '최저판매가 미달'), null);
});
