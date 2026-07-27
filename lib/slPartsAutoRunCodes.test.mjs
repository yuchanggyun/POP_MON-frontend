// slPartsAutoRunCodes 순수함수 단위 테스트 (node:test)
// 대상: 부품판매 자동 파이프라인 Phase 2 Task 2 — 수주→거래명세서 초안 빌더 매핑.
// 권위: docs/erp-sl-parts-auto/probes/order_to_invoice_jump.md §4.1(헤더)/§4.2(라인)/§5(진행연결)
//       — `.206` 운영 실측(EXEC 결과 OrderSeq=432426, §3.1/§3.2 실측 shape 기반).
// 실행: cd frontend && node --test lib/slPartsAutoRunCodes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WRITE_HEADER_KEYS, WRITE_ITEM_KEYS } from './slInvoiceCodes.mjs';
import {
  buildDraftHeader, mapOrderLineToInvoiceItem, recalcPartialAmounts, validateDraft, precheckFailReason,
  mapInvoiceToBillDraft, validateBillDraft,
  resolveOppAccSeqPure, OPP_ACC_SEQ_BY_BIZ_UNIT, OPP_ACC_SEQ_YUSANG_SAGUB, OPP_ACC_SEQ_YUSANG_SAGUB_BILL_KIND,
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

// ─── recalcPartialAmounts ───────────────────────────────────────────────────
// 권위: docs/erp-sl-parts-auto/probes/partial_amount_formula.md §3(의사식)/§4.1(검산 표본, 26행 중
// ①다수패턴 17건 — `InvPrice==OrderPrice`, 단가 고정×실수량 재계산). 아래 3건은 §4.1 표에서 그대로
// 가져온 실측 행이며, 재계산값이 ERP 실측 InvCurAmt와 정확히 일치해야 한다(fixture 검산).

// §4.1 표 1행: 417806/38, OrderQty 2→InvQty 1, Price(불변)=3000, OrderCurAmt=6000, 실측 InvCurAmt=3000.
test('recalcPartialAmounts: probe §4.1 실측 417806/38 — 2→1, Price=3000 → CurAmt=3000(ERP 실값 일치)', () => {
  const jumpRow = {
    ...JUMP_ITEM_ROW_1, Qty: 2, STDQty: 2, Price: 3000, VATRate: 10,
    CurAmt: 6000, CurVAT: 600, DomAmt: 6000, DomVAT: 600,
  };
  const mapped = mapOrderLineToInvoiceItem(jumpRow, 1); // remainQty=1(InvQty)
  const item = recalcPartialAmounts(mapped, 1);
  assert.equal(item.CurAmt, 3000, 'ERP 실측 InvCurAmt=3000과 일치해야 한다');
  assert.equal(item.CurVAT, 300, 'CurAmt×VATRate/100 = 3000×10/100');
  assert.equal(item.DomAmt, 3000, 'KRW/ExRate=1 — Dom은 Cur과 동일');
  assert.equal(item.DomVAT, 300);
});

// §4.1 표 2행: 417642/1, OrderQty 5→InvQty 4, Price(불변)=112000, OrderCurAmt=560000, 실측 InvCurAmt=448000.
test('recalcPartialAmounts: probe §4.1 실측 417642/1 — 5→4, Price=112000 → CurAmt=448000(ERP 실값 일치)', () => {
  const jumpRow = {
    ...JUMP_ITEM_ROW_1, Qty: 5, STDQty: 5, Price: 112000, VATRate: 10,
    CurAmt: 560000, CurVAT: 56000, DomAmt: 560000, DomVAT: 56000,
  };
  const mapped = mapOrderLineToInvoiceItem(jumpRow, 4);
  const item = recalcPartialAmounts(mapped, 4);
  assert.equal(item.CurAmt, 448000, 'ERP 실측 InvCurAmt=448000과 일치해야 한다');
  assert.equal(item.CurVAT, 44800);
});

// §4.1 표 3행: 404368/5, OrderQty 67→InvQty 57, Price(불변)=1000, OrderCurAmt=67000, 실측 InvCurAmt=57000.
test('recalcPartialAmounts: probe §4.1 실측 404368/5 — 67→57, Price=1000 → CurAmt=57000(ERP 실값 일치)', () => {
  const jumpRow = {
    ...JUMP_ITEM_ROW_1, Qty: 67, STDQty: 67, Price: 1000, VATRate: 10,
    CurAmt: 67000, CurVAT: 6700, DomAmt: 67000, DomVAT: 6700,
  };
  const mapped = mapOrderLineToInvoiceItem(jumpRow, 57);
  const item = recalcPartialAmounts(mapped, 57);
  assert.equal(item.CurAmt, 57000, 'ERP 실측 InvCurAmt=57000과 일치해야 한다');
  assert.equal(item.CurVAT, 5700);
});

// §4.1 표 17행: 219120/9, OrderQty 3→InvQty 2.9(소수 remainQty), Price(불변)=184100,
// OrderCurAmt=552300, 실측 InvCurAmt=533890 — 표준단위 소수 remainQty 케이스까지 검산.
test('recalcPartialAmounts: probe §4.1 실측 219120/9 — 3→2.9(소수), Price=184100 → CurAmt=533890(ERP 실값 일치)', () => {
  const jumpRow = {
    ...JUMP_ITEM_ROW_1, Qty: 3, STDQty: 3, Price: 184100, VATRate: 10,
    CurAmt: 552300, CurVAT: 55230, DomAmt: 552300, DomVAT: 55230,
  };
  const mapped = mapOrderLineToInvoiceItem(jumpRow, 2.9);
  const item = recalcPartialAmounts(mapped, 2.9);
  assert.equal(item.CurAmt, 533890, 'ERP 실측 InvCurAmt=533890과 일치해야 한다(184100×2.9)');
});

test('recalcPartialAmounts: 전량(원본Qty===remainQty) → 원본 금액 무변경 반환(재계산 우회, Global Constraint)', () => {
  const mapped = mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 50); // 원본 Qty=50=remainQty(전량)
  const item = recalcPartialAmounts(mapped, 50);
  assert.equal(item.CurAmt, JUMP_ITEM_ROW_1.CurAmt, '전량 라인은 원본 CurAmt 그대로');
  assert.equal(item.CurVAT, JUMP_ITEM_ROW_1.CurVAT);
  assert.equal(item.DomAmt, JUMP_ITEM_ROW_1.DomAmt);
  assert.equal(item.DomVAT, JUMP_ITEM_ROW_1.DomVAT);
});

test('recalcPartialAmounts: 영단가(Price=0) 부분출고 라인 → 재계산해도 CurAmt/DomAmt=0(유효 결과, fail 아님)', () => {
  const jumpRow = {
    ...JUMP_ITEM_ROW_1, Qty: 15, STDQty: 15, Price: 0, VATRate: 10, CurAmt: 0, CurVAT: 0, DomAmt: 0, DomVAT: 0,
  };
  const mapped = mapOrderLineToInvoiceItem(jumpRow, 10); // 부분출고(15→10), probe §4.4 영단가 특이행 패턴
  const item = recalcPartialAmounts(mapped, 10);
  assert.equal(item.CurAmt, 0);
  assert.equal(item.CurVAT, 0);
  assert.equal(item.DomAmt, 0, '영단가 → 0/0 비율 폴백 없이 0으로 정상 산출(NaN 금지)');
  assert.equal(item.DomVAT, 0);
  assert.ok(Number.isFinite(item.DomAmt), 'NaN이 아니어야 한다');
});

test('recalcPartialAmounts: PARTIAL_SHIPMENT 심볼 제거 — 재계산 완료 후 더 이상 validateDraft 안전망 대상 아님', () => {
  const mapped = mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 30); // 부분출고
  const item = recalcPartialAmounts(mapped, 30);
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  const result = validateDraft({ header, items: [item] });
  assert.equal(result.ok, true, 'recalcPartialAmounts 적용 후 PARTIAL_SHIPMENT FAIL이 더 이상 발화하지 않아야 한다');
});

test('recalcPartialAmounts: WRITE_ITEM_KEYS(25) 키 집합 유지 — 재계산이 계약을 깨지 않는다', () => {
  const mapped = mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 30);
  const item = recalcPartialAmounts(mapped, 30);
  assert.deepEqual(Object.keys(item).sort(), [...WRITE_ITEM_KEYS].sort());
});

test('recalcPartialAmounts: 입력 item 불변', () => {
  const mapped = mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 30);
  const before = JSON.stringify(mapped);
  recalcPartialAmounts(mapped, 30);
  assert.equal(JSON.stringify(mapped), before);
});

// ─── recalcPartialAmounts — VATRate 결측 fail-loud (Phase 3 최종리뷰 Important I-2) ─────────
// 권위: slInvoiceCodes.mjs:69 자기 경고 — "⚠ 점프 LEFT JOIN → NULL 가능(§6.1)". 수정 전
// `Number(item.VATRate) || 0` 폴백은 VATRate가 NULL(비유한수)이면 CurVAT'를 무경고로 0으로
// 만든다 — 원본 CurVAT≠0인 부분출고 라인이 세금계산서에서 부가세 없이 조용히 과소청구된다.

test('recalcPartialAmounts: VATRate NULL(비유한수) 부분출고 → CurAmt는 정상 재계산되지만 CurVAT는 0(원본 250000에서 무경고 축소 — 이 결과 자체가 위험, 아래 validateDraft가 반드시 차단해야 함)', () => {
  const jumpRow = {
    ...JUMP_ITEM_ROW_1, Qty: 50, STDQty: 50, Price: 49999.999, VATRate: null,
    CurAmt: 2500000, CurVAT: 250000, DomAmt: 2500000, DomVAT: 250000,
  };
  const mapped = mapOrderLineToInvoiceItem(jumpRow, 30); // 부분출고(원본 Qty=50 ≠ remainQty=30)
  const item = recalcPartialAmounts(mapped, 30);
  assert.equal(item.CurAmt, 49999.999 * 30, 'CurAmt 자체는 정상 재계산(Price×remainQty) — VATRate와 무관');
  assert.equal(item.CurVAT, 0, 'VATRate 결측 시 CurVAT는 여전히 0으로 산출됨(재계산 로직 자체는 유지)');
});

test('recalcPartialAmounts + validateDraft: 부분출고 + VATRate NULL + 원본 CurVAT≠0 → FAIL(부가세 결측 무경고 과소청구 차단, I-2)', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  const jumpRow = {
    ...JUMP_ITEM_ROW_1, Qty: 50, STDQty: 50, Price: 49999.999, VATRate: null,
    CurAmt: 2500000, CurVAT: 250000, DomAmt: 2500000, DomVAT: 250000,
  };
  const mapped = mapOrderLineToInvoiceItem(jumpRow, 30); // 부분출고
  const item = recalcPartialAmounts(mapped, 30);
  const result = validateDraft({ header, items: [item] });
  assert.equal(result.ok, false, 'VATRate 결측(NaN) + 원본 CurVAT≠0인 부분출고 라인은 무경고 통과가 아니라 FAIL해야 한다');
  assert.match(result.reason, /VATRate/, 'FAIL 사유에 VATRate 결측이 명시되어야 한다');
});

test('recalcPartialAmounts + validateDraft: VATRate가 문자열/undefined 등 비유한수여도 동일하게 FAIL(NaN 경로 전부 포괄)', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  const jumpRow = {
    ...JUMP_ITEM_ROW_1, Qty: 50, STDQty: 50, Price: 49999.999, VATRate: undefined,
    CurAmt: 2500000, CurVAT: 250000, DomAmt: 2500000, DomVAT: 250000,
  };
  const mapped = mapOrderLineToInvoiceItem(jumpRow, 30);
  const item = recalcPartialAmounts(mapped, 30);
  const result = validateDraft({ header, items: [item] });
  assert.equal(result.ok, false, 'VATRate=undefined도 Number()가 NaN이라 동일하게 FAIL해야 한다');
});

test('recalcPartialAmounts + validateDraft: VATRate 결측이라도 원본 CurVAT=0(영단가 라인)이면 FAIL 아님(과소청구 위험 없음, 무해)', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  // UMEtcOutKind=1(≠0)로 지정 — isEtcOutKindGuardViolated(CurAmt=0 && UMEtcOutKind=0)라는 별개
  // 기존 가드가 이 테스트(VATRate 가드 격리 검증)에 끼어들지 않도록 방지.
  const jumpRow = {
    ...JUMP_ITEM_ROW_1, Qty: 15, STDQty: 15, Price: 0, VATRate: null, CurAmt: 0, CurVAT: 0, DomAmt: 0, DomVAT: 0,
    UMEtcOutKind: 1,
  };
  const mapped = mapOrderLineToInvoiceItem(jumpRow, 10); // 부분출고, §4.4 영단가 특이행 패턴
  const item = recalcPartialAmounts(mapped, 10);
  const result = validateDraft({ header, items: [item] });
  assert.equal(result.ok, true, '원본 CurVAT=0이면 VATRate 결측이어도 과소청구 위험이 없어 FAIL 대상이 아니다');
});

test('recalcPartialAmounts: 전량출고 + VATRate NULL → 재계산 자체가 우회되므로 fail-loud 가드 영향 없음(원본 그대로 통과)', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  const jumpRow = { ...JUMP_ITEM_ROW_1, VATRate: null };
  const mapped = mapOrderLineToInvoiceItem(jumpRow, 50); // remainQty===원본Qty(50) → 전량
  const item = recalcPartialAmounts(mapped, 50);
  const result = validateDraft({ header, items: [item] });
  assert.equal(result.ok, true, '전량 라인은 recalcPartialAmounts가 재계산을 우회하므로 VATRate 결측 가드 대상이 아니다');
});

test('recalcPartialAmounts: VATRate 정상값(부분출고) → fail-loud 가드 미발화, 기존 재계산 그대로', () => {
  const mapped = mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 30); // VATRate=10(정상)
  const item = recalcPartialAmounts(mapped, 30);
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  const result = validateDraft({ header, items: [item] });
  assert.equal(result.ok, true, 'VATRate가 유한수면 이 가드는 발화하지 않아야 한다(회귀 방지)');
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

// [Phase 3 Task 2 — red-green 교체] Phase 2엔 "부분출고 → validateDraft FAIL(PARTIAL_SHIPMENT)"
// 안전망 테스트가 있었다(재계산 미구현 상태에서 GREEN — 보고서 slpp3-task-2-report.md에 교체 전
// 실행 로그 보존). 이제 recalcPartialAmounts가 실제 금액을 재계산하므로, 동일 시나리오
// (mapOrderLineToInvoiceItem → recalcPartialAmounts → validateDraft)는 ok:true여야 한다.
test('validateDraft: 부분출고(원본 Qty=50, remainQty=30) — recalcPartialAmounts 적용 후 ok:true + 금액 재계산됨', () => {
  const header = buildDraftHeader(JUMP_HEADER_ROW, 191);
  const mapped = mapOrderLineToInvoiceItem(JUMP_ITEM_ROW_1, 30); // 원본 Qty=50 ≠ remainQty=30
  const item = recalcPartialAmounts(mapped, 30);
  const result = validateDraft({ header, items: [item] });
  assert.deepEqual(result, { ok: true, reason: null }, '재계산 적용 후에는 부분출고 안전망이 더 이상 FAIL시키지 않아야 한다');
  assert.equal(item.CurAmt, 49999.999 * 30, 'Price(49999.999, 원 수주 단가 불변) × remainQty(30)로 재계산');
  assert.equal(item.Qty, 30, 'Qty는 mapOrderLineToInvoiceItem이 이미 remainQty로 교체');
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

// ─── mapInvoiceToBillDraft / validateBillDraft ─────────────────────────────────
// 대상: Phase 4 Task 2 — 거래명세서→세금계산서 초안 빌더 순수 매핑.
// 권위: docs/erp-sl-parts-auto/probes/invoice_to_bill_jump.md §2.2(EXEC 실측)/§2.3(NOT NULL 매핑표)
//       — `.206` 운영 실측. 아래 헤더/라인 fixture는 이번 태스크가 동일 InvoiceSeq=347327로
//       `_SSLInvoiceJumpQuery`(@ServiceSeq=2328)/`_SSLInvoiceItemJumpQuery`(@ServiceSeq=2328)를
//       직접 재실행(READ-ONLY EXEC)해 얻은 실측 원문 그대로다(probe §2.2가 요약만 남기고 원시 JSON을
//       보존하지 않아, TDD fixture 확보를 위해 동일 파라미터로 재현). CPT/내수/서비스공임비 3라인,
//       TotCurAmt=684000/TotVat=68400/TotAmt=752400 — probe §2.2 서술과 정합.
const BILL_JUMP_HEADER_ROW = Object.freeze({
  InvoiceSeq: 347327, BizUnitName: 'CPT', BizUnit: 1, InvoiceNo: '202607220041', InvoiceDate: '20260722',
  SMExpKindName: '내수', SMExpKind: 8009001, UMOutKindName: '서비스(내수)', UMOutKind: 8020005,
  DeptName: 'CP서비스파트', DeptSeq: 885, EmpName: '이윤호', EmpSeq: 1405,
  CustName: '성민건기(박월균)', CustSeq: 86810, CustNo: '', BKCustName: null, BKCustSeq: 0,
  AGCustName: null, AGCustSeq: 0, DVPlaceName: null, DVPlaceSeq: 0, CurrName: 'KRW', CurrSeq: 1, ExRate: 1,
  IsOverCredit: '0', IsMinAmt: '0', IsStockSales: ['0', '0'], Remark: '', Memo: '',
  ArrivalDate: '        ', ArrivalTime: '    ', TotCurAmt: 684000, TotVat: 68400, TotAmt: 752400,
  IsSalesWith: '0', IsDelvCfm: '1', SalesSeq: 1597268,
});

const BILL_JUMP_ITEM_ROW_1 = Object.freeze({
  InvoiceSeq: 347327, InvoiceSerl: 1, ItemName: 'PLATE', ItemSeq: 604917, ItemNo: 'CP970-3110', Spec: '',
  ItemPrice: 0, CustPrice: 0, UnitName: 'EA', UnitSeq: 1, Qty: 1, IsInclusedVAT: '0', VATRate: 10,
  CurAmt: 12000, CurVAT: 1200, TotAmt: 13200, DomAmt: 12000, DomVAT: 1200, TotDomAmt: 13200, Price: 12000,
  STDUnitName: 'EA', STDUnitSeq: 1, STDQty: 1, WHName: 'CPT 부품창고', WHSeq: 265, Remark: '',
  UMEtcOutKind: 0, TrustCustSeq: 0, LotNo: 'ECP32CX-5', SerialNo: '54', AccSeq: 185,
  PJTSeq: 704575, WBSSeq: 0, CustSeq: 86810, DeptSeq: 885, EmpSeq: 1405, CCtrSeq: 6,
});

const BILL_JUMP_ITEM_ROW_2 = Object.freeze({
  ...BILL_JUMP_ITEM_ROW_1, InvoiceSerl: 2, ItemSeq: 604916, ItemNo: 'CP970-3111',
});

// 서비스 공임비 라인 — ItemNo가 품목코드가 아니라 텍스트("서비스 공임비")인 실측 케이스.
const BILL_JUMP_ITEM_ROW_3 = Object.freeze({
  InvoiceSeq: 347327, InvoiceSerl: 3, ItemName: '서비스 공임비', ItemSeq: 157874, ItemNo: '서비스 공임비', Spec: '',
  ItemPrice: 0, CustPrice: 0, UnitName: 'EA', UnitSeq: 1, Qty: 1, IsInclusedVAT: '0', VATRate: 10,
  CurAmt: 660000, CurVAT: 66000, TotAmt: 726000, DomAmt: 660000, DomVAT: 66000, TotDomAmt: 726000, Price: 660000,
  STDUnitName: 'EA', STDUnitSeq: 1, STDQty: 1, WHName: 'CPT 부품창고', WHSeq: 265, Remark: '',
  UMEtcOutKind: 0, TrustCustSeq: 0, LotNo: 'ECP32CX-5', SerialNo: '54', AccSeq: 0,
  PJTSeq: 704575, WBSSeq: 0, CustSeq: 86810, DeptSeq: 885, EmpSeq: 1405, CCtrSeq: 6,
});

const BILL_JUMP_ITEM_ROWS = [BILL_JUMP_ITEM_ROW_1, BILL_JUMP_ITEM_ROW_2, BILL_JUMP_ITEM_ROW_3];

test('mapInvoiceToBillDraft: 헤더 direct(8) — probe §2.3 그대로 통과', () => {
  const { header } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  assert.equal(header.BizUnit, 1);
  assert.equal(header.SMExpKind, 8009001);
  assert.equal(header.DeptSeq, 885);
  assert.equal(header.EmpSeq, 1405);
  assert.equal(header.CustSeq, 86810);
  assert.equal(header.CurrSeq, 1);
  assert.equal(header.ExRate, 1);
  assert.equal(header.Remark, '');
});

test('mapInvoiceToBillDraft: 헤더 미공급(15) — 업무값을 지어내지 않고 null', () => {
  const { header } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  for (const key of [
    'BillDate', 'SMBillType', 'UMBillKind', 'Gwon', 'Ho', 'FundArrangeDate', 'PrnReqDate',
    'SMBilling', 'IsPrint', 'IsDate', 'IsCust', 'EvidSeq', 'AccSeq', 'VatAccSeq', 'OppAccSeq',
  ]) {
    assert.equal(header[key], null, `${key}는 미공급이라 null이어야 한다`);
  }
});

test('mapInvoiceToBillDraft: 채번키·서버주입 컬럼(BillSeq/BillNo/BillSerl/CompanySeq/LastUserSeq/LastDateTime)은 아예 없다', () => {
  const { header, items } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  for (const key of ['BillSeq', 'BillNo', 'CompanySeq', 'LastUserSeq', 'LastDateTime']) {
    assert.equal(key in header, false, `헤더에 ${key}가 있으면 안 된다(선채번 대상, Task 3 소관)`);
  }
  for (const key of ['BillSeq', 'BillSerl', 'CompanySeq', 'LastUserSeq', 'LastDateTime']) {
    assert.equal(key in items[0], false, `라인에 ${key}가 있으면 안 된다(선채번 대상, Task 3 소관)`);
  }
});

test('mapInvoiceToBillDraft: 헤더 합계 echo(TotCurAmt/TotVat/TotAmt) — 검증 전용, m6 원문 그대로', () => {
  const { header } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  assert.equal(header.TotCurAmt, 684000);
  assert.equal(header.TotVat, 68400);
  assert.equal(header.TotAmt, 752400);
});

test('mapInvoiceToBillDraft: 라인 direct(7) — probe §2.3 그대로 통과, 3행', () => {
  const { items } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  assert.equal(items.length, 3);
  assert.equal(items[0].Qty, 1);
  assert.equal(items[0].Price, 12000);
  assert.equal(items[0].CurAmt, 12000);
  assert.equal(items[0].CurVAT, 1200);
  assert.equal(items[0].DomAmt, 12000);
  assert.equal(items[0].DomVAT, 1200);
  assert.equal(items[0].Remark, '');
  assert.equal(items[2].CurAmt, 660000); // 서비스 공임비 라인
});

test('mapInvoiceToBillDraft: 라인 미공급(2, BillPrtDate/KorPrice) — null', () => {
  const { items } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  for (const item of items) {
    assert.equal(item.BillPrtDate, null);
    assert.equal(item.KorPrice, null);
  }
});

test('mapInvoiceToBillDraft: itemRows가 빈 배열/undefined여도 예외 없이 items=[]', () => {
  assert.deepEqual(mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, []).items, []);
  assert.deepEqual(mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, undefined).items, []);
});

// ─── [Phase 4 Task 4 Step 0] Sales 라인 보강(7) + sourceLinks ────────────────────
// 권위: invoice_to_bill_jump.md §6/§7.1(9종 중 7종은 m6 라인조회가 이미 동일 키명으로 방출 —
// 2026-07-26 라이브 재확인, InvoiceSeq=347307 EXEC: ItemSeq/UnitSeq/STDUnitSeq/STDQty/WHSeq/LotNo/
// SerialNo 전부 PRESENT). 나머지 2종(MngSalesSerl/IsSetItem)은 buildBillSaveStepRows가 `?? 0`/`?? '0'`
// 폴백을 이미 갖고 있어 여기서 옮길 필요가 없다(§7.1 "가드 불필요" 판정).

test('mapInvoiceToBillDraft: Sales 라인 보강 7필드(ItemSeq/UnitSeq/STDUnitSeq/STDQty/WHSeq/LotNo/SerialNo) — m6 원문 그대로 통과', () => {
  const { items } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  assert.equal(items[0].ItemSeq, 604917);
  assert.equal(items[0].UnitSeq, 1);
  assert.equal(items[0].STDUnitSeq, 1);
  assert.equal(items[0].STDQty, 1);
  assert.equal(items[0].WHSeq, 265);
  assert.equal(items[0].LotNo, 'ECP32CX-5');
  assert.equal(items[0].SerialNo, '54');
  assert.equal(items[2].ItemSeq, 157874); // 서비스 공임비 라인도 동일하게 보강됨
});

test('mapInvoiceToBillDraft: 라인 보강 필드가 점프 원문에 없으면 null(추측 금지, 기존 미공급 필드와 동일 원칙)', () => {
  const { items } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, [{ InvoiceSeq: 1, InvoiceSerl: 1 }]);
  for (const key of ['ItemSeq', 'UnitSeq', 'STDUnitSeq', 'STDQty', 'WHSeq', 'LotNo', 'SerialNo']) {
    assert.equal(items[0][key], null);
  }
});

test('mapInvoiceToBillDraft: sourceLinks — items와 1:1 인덱스, invoiceSeq/invoiceSerl/qty/stdQty를 점프 원문에서 그대로 취함', () => {
  const { items, sourceLinks } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  assert.equal(sourceLinks.length, items.length);
  assert.deepEqual(sourceLinks[0], { invoiceSeq: 347327, invoiceSerl: 1, qty: 1, stdQty: 1 });
  assert.deepEqual(sourceLinks[1], { invoiceSeq: 347327, invoiceSerl: 2, qty: 1, stdQty: 1 });
  assert.deepEqual(sourceLinks[2], { invoiceSeq: 347327, invoiceSerl: 3, qty: 1, stdQty: 1 });
});

test('mapInvoiceToBillDraft: itemRows가 비어있으면 sourceLinks도 빈 배열', () => {
  assert.deepEqual(mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, []).sourceLinks, []);
  assert.deepEqual(mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, undefined).sourceLinks, []);
});

// ─── validateBillDraft ──────────────────────────────────────────────────────────

test('validateBillDraft: m6 직결 매핑만으로는 미공급 필드 때문에 항상 ok:false(정직한 FAIL, 센티널로 지어내지 않음)', () => {
  const draft = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  const result = validateBillDraft(draft);
  assert.equal(result.ok, false);
  assert.match(result.reason, /헤더 필수 필드 누락/);
});

// 아래는 Task 3(UI 입력/저장체인)이 §3.6 canonical 후보값(SMBillType=8026001 등, "추론")을 포함해
// 나머지 필드를 채웠다고 가정한 합성 fixture다 — mapInvoiceToBillDraft가 이 값을 만들지 않는다는
// 점이 위 테스트로 이미 확정됐으므로, 여기서는 validateBillDraft의 ok:true 통과 경로만 별도로 검증한다.
function fullSyntheticHeader() {
  const { header } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  return {
    ...header,
    BillDate: '20260726', SMBillType: 8026001, UMBillKind: 8027001, Gwon: '', Ho: '',
    FundArrangeDate: '20260726', PrnReqDate: '20260726', SMBilling: 0, IsPrint: '0', IsDate: '0',
    IsCust: '0', EvidSeq: 84, AccSeq: 185, VatAccSeq: 0, OppAccSeq: 0,
  };
}

test('validateBillDraft: 헤더 필수 전부 채움 + 라인 필수 전부 채움 + 금액 정합 → ok:true', () => {
  const { items } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  const filledItems = items.map((it) => ({ ...it, BillPrtDate: '20260726', KorPrice: it.Price }));
  const result = validateBillDraft({ header: fullSyntheticHeader(), items: filledItems });
  assert.deepEqual(result, { ok: true, reason: null });
});

test('validateBillDraft: 헤더 없음 → ok:false', () => {
  const result = validateBillDraft({ header: null, items: [{}] });
  assert.equal(result.ok, false);
  assert.match(result.reason, /헤더가 없습니다/);
});

test('validateBillDraft: 라인 없음 → ok:false', () => {
  const result = validateBillDraft({ header: fullSyntheticHeader(), items: [] });
  assert.equal(result.ok, false);
  assert.match(result.reason, /라인이 없습니다/);
});

test('validateBillDraft: 라인 필수 필드(BillPrtDate/KorPrice) 결측 → ok:false', () => {
  const { items } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  const result = validateBillDraft({ header: fullSyntheticHeader(), items });
  assert.equal(result.ok, false);
  assert.match(result.reason, /라인\[0\] 필수 필드 누락: (BillPrtDate|KorPrice)/);
});

test('validateBillDraft: 금액 정합 위반(라인 CurAmt 합 ≠ 헤더 TotCurAmt) → ok:false', () => {
  const { items } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  const filledItems = items.map((it) => ({ ...it, BillPrtDate: '20260726', KorPrice: it.Price }));
  filledItems[0] = { ...filledItems[0], CurAmt: filledItems[0].CurAmt + 1 }; // 라인 합 어긋나게 변조
  const result = validateBillDraft({ header: fullSyntheticHeader(), items: filledItems });
  assert.equal(result.ok, false);
  assert.match(result.reason, /금액 정합 위반.*CurAmt/);
});

test('validateBillDraft: 금액 정합 위반(라인 CurVAT 합 ≠ 헤더 TotVat) → ok:false', () => {
  const { items } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  const filledItems = items.map((it) => ({ ...it, BillPrtDate: '20260726', KorPrice: it.Price }));
  filledItems[0] = { ...filledItems[0], CurVAT: filledItems[0].CurVAT + 1 };
  const result = validateBillDraft({ header: fullSyntheticHeader(), items: filledItems });
  assert.equal(result.ok, false);
  assert.match(result.reason, /금액 정합 위반.*CurVAT/);
});

test('validateBillDraft: 완전 정상 초안(라인 전부 채움, 금액 정합) → ok:true', () => {
  const { items } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  const filledItems = items.map((it) => ({ ...it, BillPrtDate: '20260726', KorPrice: it.Price }));
  const result = validateBillDraft({ header: fullSyntheticHeader(), items: filledItems });
  assert.deepEqual(result, { ok: true, reason: null });
});

// ─── resolveOppAccSeqPure ────────────────────────────────────────────────────
// 대상: Phase 4 마지막 블로커(OppAccSeq) 정정 — invoice_to_bill_jump.md §8(뒤집힌 판정: ③확인불가 →
// ①결정 규칙 존재, 통제변수를 CustSeq/DeptSeq→BizUnit×UMBillKind로 교체). 라이브 재검증(2026-07-26,
// `.206`): 최근3개월 내수 1,997건, BizUnit×UMBillKind 24그룹 전원 distinct(OppAccSeq)=1(위반 0) —
// 대조군 CustSeq 단독 그룹핑은 772그룹 중 20그룹 위반.

test('resolveOppAccSeqPure: UMBillKind=8027011(유상사급) → OppAccSeq=1581, BizUnit 무관(§8.3 142/142 100%)', () => {
  assert.equal(resolveOppAccSeqPure(1, OPP_ACC_SEQ_YUSANG_SAGUB_BILL_KIND), OPP_ACC_SEQ_YUSANG_SAGUB);
  assert.equal(resolveOppAccSeqPure(999999, OPP_ACC_SEQ_YUSANG_SAGUB_BILL_KIND), 1581, 'BizUnit이 맵에 없어도 유상사급 분기는 무관하게 결정');
});

test('resolveOppAccSeqPure: 일반매출(UMBillKind=8027001) — BizUnit별 실측 맵 그대로(12종 전부)', () => {
  for (const [bizUnit, expected] of Object.entries(OPP_ACC_SEQ_BY_BIZ_UNIT)) {
    assert.equal(resolveOppAccSeqPure(Number(bizUnit), 8027001), expected, `BizUnit=${bizUnit}`);
  }
});

test('resolveOppAccSeqPure: 782 population 실사용 2종(BizUnit=5→ATT/21, BizUnit=1→CPT/16) 명시 검증', () => {
  assert.equal(resolveOppAccSeqPure(5, 8027001), 21);
  assert.equal(resolveOppAccSeqPure(1, 8027001), 16);
});

test('resolveOppAccSeqPure: 미관측 BizUnit(맵에 없음) → throw(추측 대입 금지, fail-loud)', () => {
  assert.throws(() => resolveOppAccSeqPure(9999, 8027001), /BizUnit=9999.*매핑이 없습니다/s);
});

test('resolveOppAccSeqPure: BizUnit이 비정상값(null/undefined/문자열비숫자) → throw', () => {
  assert.throws(() => resolveOppAccSeqPure(null, 8027001), /매핑이 없습니다/);
  assert.throws(() => resolveOppAccSeqPure(undefined, 8027001), /매핑이 없습니다/);
  assert.throws(() => resolveOppAccSeqPure('abc', 8027001), /매핑이 없습니다/);
});

test('resolveOppAccSeqPure: validAccSeqSet 생략 시 드리프트 확인 건너뜀(순수 규칙만 검증)', () => {
  assert.equal(resolveOppAccSeqPure(1, 8027001, undefined), 16);
});

test('resolveOppAccSeqPure: validAccSeqSet에 해석값 포함 → 통과(정상)', () => {
  const validSet = new Set([16, 21, 1581]);
  assert.equal(resolveOppAccSeqPure(1, 8027001, validSet), 16);
  assert.equal(resolveOppAccSeqPure(5, OPP_ACC_SEQ_YUSANG_SAGUB_BILL_KIND, validSet), 1581);
});

test('resolveOppAccSeqPure: 해석값이 validAccSeqSet에 없음(드리프트) → throw', () => {
  const staleSet = new Set([999, 998]); // 계정 마스터가 바뀌어 16이 더 이상 후보에 없다고 가정
  assert.throws(() => resolveOppAccSeqPure(1, 8027001, staleSet), /드리프트|후보 목록에 없습니다/);
});

test('validateBillDraft: 헤더 합계 echo(TotCurAmt) 결측 → 금액 정합 검사 불가로 ok:false(추측 대신 정직한 FAIL)', () => {
  const { items } = mapInvoiceToBillDraft(BILL_JUMP_HEADER_ROW, BILL_JUMP_ITEM_ROWS);
  const filledItems = items.map((it) => ({ ...it, BillPrtDate: '20260726', KorPrice: it.Price }));
  const header = { ...fullSyntheticHeader(), TotCurAmt: null };
  const result = validateBillDraft({ header, items: filledItems });
  assert.equal(result.ok, false);
  assert.match(result.reason, /헤더 합계 필드 누락/);
});
