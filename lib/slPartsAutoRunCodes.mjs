// frontend/lib/slPartsAutoRunCodes.mjs
// 부품판매 자동 파이프라인 Phase 2 Task 2 — 수주→거래명세서 초안 빌더 순수 매핑 (DB 의존 0).
// Phase 3 Task 2 — 부분출고 금액 재계산(recalcPartialAmounts) 추가.
//
// ★ 권위(유일 필드 계약 근거): docs/erp-sl-parts-auto/probes/order_to_invoice_jump.md
//   (Phase 2 Task 1 probe, `.206` 운영 실측) §4.1(헤더 매핑표) / §4.2(라인 매핑표) / §5(진행연결 원천키).
//   여기 없는 매핑은 만들지 않는다 — probe에 없는 필드는 추측 금지.
// ★ 금액 재계산 권위: docs/erp-sl-parts-auto/probes/partial_amount_formula.md (Phase 3 Task 1 probe,
//   `.206` 운영 실측) §3(재계산 의사식) / §4(검산 표본, InvPrice==OrderPrice 다수패턴 17/26건).
//   이 점프 SP는 CurAmt/CurVAT/DomAmt/DomVAT를 계산하지 않는다(원본 통과) — 재계산은 ERP 공식 이식이
//   아니라 §4 관찰에서 역산한 **웹 자체 정책**이다(문서 §3 경고 참조, "ERP 공식"으로 오인 표기 금지).
//
// 재사용: lib/slInvoiceCodes.mjs 의 WRITE_HEADER_KEYS(25)/WRITE_ITEM_KEYS(25)/isEtcOutKindGuardViolated.
//   이 모듈은 서버(mssql)/db.mjs를 import하지 않는다 — 화면(클라이언트)이 직접 import할 수 있어야 한다
//   (slPartsAuto.mjs/slPartsAutoRun.mjs와의 순수/서버 분리 원칙, slPartsAutoCodes.mjs와 동일 관례).
import { WRITE_HEADER_KEYS, WRITE_ITEM_KEYS, isEtcOutKindGuardViolated } from './slInvoiceCodes.mjs';

// ─── 헤더 매핑 (probe §4.1) ─────────────────────────────────────────────────
//
// WRITE_HEADER_KEYS(25) 중 19개는 `_SSLOrderQuery`(svc 2178 m6) 출력에 **동일 키명**으로 직결(✅ 매핑).
// 나머지 6개는 미공급(❌) — probe §4.1 "판정" 열의 근거 그대로만 기본값을 준다. 근거 없는 필드는
// null로 두고 확정하지 않는다(추측 금지 원칙).
//   · ArrivalDate/ArrivalTime → '' — probe: "국내 부품판매 무관 추정. UI 미입력 시 공란"(상동 2회).
//   · IsDelvCfm → '0' — probe: "명세서 자체 후속 상태 플래그. 생성 시 미확정(0/'') 기본".
//     (이 화면 다른 Is* 헤더 필드가 실측상 문자 '0'/'1'이므로 그 관례를 따른다.)
//   · InvoiceDate — [Phase 2 Task 5 리뷰 지적 Critical, 정정] 이전엔 여기 표에서 항상 null로 고정
//     했었다("UI가 채운다"). 그러나 헤드리스 배치(runInvoiceStep)엔 UI가 없어 `_SCOMCloseCheck`
//     (마감통제, InvoiceDate가 YYYYMMDD 아니면 throw)가 전건을 'F'로 만들었다 — 이 함수를 순수하게
//     유지한 채(Date.now()를 여기서 부르지 않음) **`invoiceDate` 파라미터로 호출자가 주입**하도록
//     바꾼다. 소싱 근거: probe "UI 기본값(오늘자) 필요"(§4.1) + 자매 화면 `pages/sl-invoice/index.js`
//     `todayYmd()`(InvoiceDate 오늘 프리필, 동일 확립 관례) — 생성 시점=오늘이 맞다. 미지정(undefined)
//     시엔 기존 동작대로 null(하위호환, 호출자가 값을 안 줄 이유가 없어야 정상 경로).
//   · SMSalesCrtKind → null — probe: "명세서 전용 매출발생구분 분류. UI 선택 필요"(기본값 없음).
//   · IsPJT → null — probe §4.1: SP측 미출력 + "세션상태(`_base.LinkCreateID`)로 결정 — 이 화면
//     저장 로직(Task 2/3)이 동일하게 처리하면 됨". 세션상태는 이 순수 함수의 책임이 아니다(Task 3).
const HEADER_UNSUPPLIED_DEFAULTS = Object.freeze({
  ArrivalDate: '',
  ArrivalTime: '',
  IsDelvCfm: '0',
  SMSalesCrtKind: null,
  IsPJT: null,
});

/**
 * 수주 헤더 점프 조회 결과(`_SSLOrderQuery` 1행) → 거래명세서 초안 헤더(WRITE_HEADER_KEYS 25키).
 * 순수함수. jumpHeaderRow는 변형하지 않는다(새 객체 반환).
 *
 * @param {object} jumpHeaderRow `_SSLOrderQuery` 출력 1행(probe §3.1 실측 shape).
 * @param {number|null} [userSeq] 현재 probe §4.1 매핑표상 userSeq를 소싱하는 헤더 필드가 없다
 *   (확인된 근거 없음). 시그니처만 유지하고 값은 쓰지 않는다 — 근거 없는 배선을 지어내지 않는다.
 *   미래에 probe가 갱신되어 근거가 생기면 그때 배선할 것.
 * @param {string|null} [invoiceDate] 거래명세서일자(YYYYMMDD). [Phase 2 Task 5 리뷰 지적 Critical]
 *   순수함수 내부에서 `Date.now()`를 부르지 않는다 — 호출자(queryInvoiceDraft/runInvoiceStep, 서버
 *   코드)가 서버 오늘 날짜를 만들어 주입한다. 미지정 시 null(HEADER_UNSUPPLIED_DEFAULTS와 동형 기본).
 * @returns {object} WRITE_HEADER_KEYS와 정확히 동일한 키 집합을 가진 헤더 초안.
 */
export function buildDraftHeader(jumpHeaderRow, userSeq, invoiceDate) {
  void userSeq; // 위 JSDoc 참조 — 현재 어떤 헤더 필드도 이 값을 소싱하지 않는다.
  const src = jumpHeaderRow ?? {};
  const out = {};
  for (const key of WRITE_HEADER_KEYS) {
    if (key === 'InvoiceDate') {
      out[key] = invoiceDate ?? null;
      continue;
    }
    if (key in HEADER_UNSUPPLIED_DEFAULTS) {
      out[key] = HEADER_UNSUPPLIED_DEFAULTS[key];
      continue;
    }
    out[key] = src[key] ?? null;
  }
  return out;
}

// ─── 라인 매핑 (probe §4.2) ─────────────────────────────────────────────────
//
// WRITE_ITEM_KEYS(25) 중 21개는 `_SSLOrderJumpItemQuery`(svc 2178 m12) 출력에 **동일 키명**으로
// 직결(✅ 매핑). 2개는 점프 미방출이라 센티널(TrustCustSeq=0/SerialNo=''), 2개는 원천키 치환
// (BomOrderSeq/Serl는 이 SP에 없다 — 값은 jump.OrderSeq/OrderSerl에서 온다, probe §4.2 ⚠️행 + §5).
//
// ★ NOT NULL 6필드(ItemPrice/CustPrice/UMEtcOutKind/TrustCustSeq/LotNo/SerialNo) — 4개(★행 중
//   TrustCustSeq/SerialNo 제외)는 점프가 값을 방출하긴 하지만 특정 라인에서 공란일 수 있다
//   (probe §3.2 실측: OrderSerl=2 행의 LotNo가 공란). `_SSLInvoiceSave`가 이 6필드를 ISNULL로
//   감싸지 않으므로(slInvoiceCodes.mjs toWriteItem 주석) 여기서도 동일하게 방어적으로 센티널
//   폴백을 적용한다 — toWriteItem과 동일 규칙(빈값이면 센티널, 값 있으면 그대로).
const ITEM_SENTINELS = Object.freeze({
  ItemPrice: 0,
  CustPrice: 0,
  UMEtcOutKind: 0,
  TrustCustSeq: 0, // 점프 미방출 — probe §4.2
  LotNo: '',
  SerialNo: '', // 점프 미방출 — probe §4.2
});

/** WRITE_ITEM_KEYS 중 점프가 원천키를 다른 이름(OrderSeq/OrderSerl)으로 내는 2개 (probe §4.2/§5). */
const ITEM_SOURCE_KEY_OVERRIDE = Object.freeze({
  BomOrderSeq: 'OrderSeq',
  BomOrderSerl: 'OrderSerl',
});

/** Qty류 중 remainQty(표준단위, Sub1 `queryBacklog` 산식)로 덮어쓰는 필드.
 * ⚠ [리뷰 지적 Fix 1 — Critical] `STDQty`도 포함한다. probe §4.2는 "STDQty는 원본값 그대로 사용
 * 가능"이라 적었으나 그 서술은 **전량출고 가정**이다 — 부분출고 시 jump 원본 STDQty(수주 헤더
 * 전체수량 기준)를 그대로 두면 Qty(=remainQty)와 어긋나, 진행연결(SourceDaily가 STDQty를 SUM
 * 원장으로 쓴다, `ref_sourcedaily_add_del_weighting`)이 과대 집계된다.
 * 이 부품 국내수주 모집단은 `Qty = STDQty` 100%(Sub1 `queryBacklog` 설계 §4 실측, 16,379행) —
 * 즉 관리단위=표준단위(환산비 1). remainQty는 이미 표준단위이므로 Qty/STDQty 둘 다 remainQty로
 * 맞춰야 부분출고 라인이 정합한다.
 * 환산비≠1(jump 원본 Qty≠STDQty, 이 모집단 가정 위반)인 라인은 추측으로 스케일하지 않고
 * validateDraft가 FAIL시킨다(probe 미다룸, Task2 설계) — QTY_RATIO_MISMATCH 참조.
 *
 * ⚠ [Phase 2 최종 리뷰 지적 Critical — 금액축 안전망] 이 Set은 수량열만 덮어쓴다. 금액열
 * (CurAmt/CurVAT/DomAmt/DomVAT)은 이 함수 자체에서는 여전히 점프 원본(전체 수주수량 기준)을 그대로
 * 통과시킨다 — 부분출고(remainQty < 점프 원본 Qty) 라인이면 수량은 줄었는데 금액은 전체분 그대로라
 * 명세서·영업집계가 과대계상된다. [Phase 3 Task 2 갱신] 이 fail-loud 안전망(PARTIAL_SHIPMENT 플래그
 * → validateDraft FAIL)은 여전히 이 함수/validateDraft 안에 살아있지만(직접 호출 시 방어), 실제
 * 파이프라인(queryInvoiceDraft)은 이제 이 함수 출력을 `recalcPartialAmounts`(아래 정의)에 통과시켜
 * 금액을 재계산한 뒤 플래그를 제거한다 — 정상 경로에서는 이 FAIL이 더 이상 발화하지 않는다(probe
 * `partial_amount_formula.md` §3 실측 이식). */
const QTY_OVERRIDE_KEYS = new Set(['Qty', 'STDQty']);

/** 환산비(jump 원본 Qty/STDQty)≠1 감지 플래그 키. Symbol이라 `Object.keys`/`JSON.stringify`/OPENXML
 * 직렬화 어디에도 나타나지 않는다 — WRITE_ITEM_KEYS(25) 계약을 건드리지 않고 validateDraft에만
 * 보이는 사이드카. 모듈 내부 전용(export 안 함). */
const QTY_RATIO_MISMATCH = Symbol('qtyRatioMismatch');

/** 부분출고(점프 원본 Qty ≠ remainQty) 감지 플래그 키. [Phase 2 최종 리뷰 지적 Critical]
 * QTY_RATIO_MISMATCH와 동형 — Symbol이라 직렬화에 나타나지 않는 사이드카, 모듈 내부 전용.
 * [Phase 3 Task 2] `recalcPartialAmounts`가 이 플래그를 재계산 여부 판정에 재사용하고, 재계산
 * 완료 후 제거한다. 이 함수를 거치지 않고 `validateDraft`로 바로 들어가면 여전히 안전망으로
 * FAIL시킨다(QTY_OVERRIDE_KEYS 주석 참조). */
const PARTIAL_SHIPMENT = Symbol('partialShipment');

/** [Phase 3 최종리뷰 Important I-2] 부분출고 재계산 시 VATRate 결측(비유한수) 감지 플래그.
 * 권위: `slInvoiceCodes.mjs:69` 자기 경고 — "⚠ 점프 LEFT JOIN → NULL 가능(§6.1)". `recalcPartialAmounts`가
 * `Number(item.VATRate) || 0`으로 폴백하면 VATRate가 NULL일 때 CurVAT'가 무경고로 0이 되어, 원본
 * CurVAT≠0인 라인이 세금계산서에서 부가세 없이 조용히 과소청구된다. QTY_RATIO_MISMATCH/
 * PARTIAL_SHIPMENT와 동형 사이드카(Symbol, 비열거) — `validateDraft`가 FAIL시킨다. 전량 라인은
 * `recalcPartialAmounts`가 재계산 자체를 우회하므로 이 플래그가 세워지지 않는다(영향 없음). */
const VAT_RATE_MISSING = Symbol('vatRateMissing');

/**
 * 수주 라인 점프 조회 결과(`_SSLOrderJumpItemQuery` 1행) + 부분출고 잔량 → 거래명세서 초안 라인
 * (WRITE_ITEM_KEYS 25키). 순수함수. jumpRow는 변형하지 않는다(새 객체 반환).
 *
 * remainQty는 표준단위(Sub1 queryBacklog). STDQty도 remainQty로 맞춰 부분출고 정합. 환산비≠1은
 * validateDraft에서 FAIL(probe 미다룸, Task2 설계) — 판정에 필요한 원본 Qty/STDQty는 반환 객체에
 * 비열거 Symbol(QTY_RATIO_MISMATCH) 플래그로만 실어 validateDraft에게 전달한다(WRITE_ITEM_KEYS
 * 25키 계약·다운스트림 직렬화엔 영향 없음).
 *
 * [Phase 2 최종 리뷰 지적 Critical] 금액열(CurAmt/CurVAT/DomAmt/DomVAT)은 이 함수 자체에서는
 * remainQty로 스케일하지 않고 점프 원본(전체 수주수량 기준)을 그대로 통과시킨다. 따라서 부분출고
 * (점프 원본 Qty≠remainQty) 라인은 비열거 Symbol(PARTIAL_SHIPMENT) 플래그를 싣는다 — [Phase 3
 * Task 2] 호출자(queryInvoiceDraft)가 이 출력을 `recalcPartialAmounts`에 통과시켜 실제 금액 재계산을
 * 적용하고 플래그를 제거한다(probe `partial_amount_formula.md` §3). 이 함수를 거치지 않고 바로
 * validateDraft로 넘기면 여전히 안전망으로 FAIL한다(QTY_RATIO_MISMATCH와 동일 사이드카 패턴).
 *
 * @param {object} jumpRow `_SSLOrderJumpItemQuery` 출력 1행(probe §3.2 실측 shape).
 * @param {number} remainQty 백로그 잔량(부분출고, 표준단위) — `Qty`/`STDQty` 둘 다 이 값으로
 *   덮어쓴다(환산비 1 모집단 가정, 리뷰 지적 Fix 1). 점프 원본 Qty와 다르면 부분출고로 간주되어
 *   PARTIAL_SHIPMENT 플래그가 실린다(`recalcPartialAmounts` 참조).
 * @returns {object} WRITE_ITEM_KEYS와 정확히 동일한 키 집합을 가진 라인 초안
 *   (+ 비열거 QTY_RATIO_MISMATCH/PARTIAL_SHIPMENT 플래그, Object.keys/직렬화엔 나타나지 않음).
 */
export function mapOrderLineToInvoiceItem(jumpRow, remainQty) {
  const src = jumpRow ?? {};
  const out = {};
  for (const key of WRITE_ITEM_KEYS) {
    if (QTY_OVERRIDE_KEYS.has(key)) {
      out[key] = remainQty;
      continue;
    }
    const sourceKey = ITEM_SOURCE_KEY_OVERRIDE[key] ?? key;
    const v = src[sourceKey];
    if (key in ITEM_SENTINELS) {
      // NOT NULL 6필드만 "빈값(undefined/null/'')→센티널" 규칙 적용(toWriteItem과 동일).
      const isEmpty = v === undefined || v === null || v === '';
      out[key] = isEmpty ? ITEM_SENTINELS[key] : v;
      continue;
    }
    // 그 외 필드는 원본값을 그대로 통과시킨다(''/0도 정당한 값 — null로 뭉개지 않는다).
    // 필드 자체가 없을 때(undefined)만 null로 정규화(JSON 직렬화 안정성).
    out[key] = v === undefined ? null : v;
  }
  // 환산비 판정: 점프 원본(덮어쓰기 전 src) Qty/STDQty. 이 모집단 가정(관리단위=표준단위, 환산비 1)이
  // 깨진 라인에 remainQty를 STDQty에 그대로 대입하면 조용히 틀린다 — 추측 스케일 대신 플래그만 싣고
  // validateDraft가 FAIL하게 한다. 둘 중 하나라도 없으면(원본 미방출) 판단 불가 → 위반으로 취급하지
  // 않는다(근거 없는 FAIL도 추측이다).
  const origQty = src.Qty;
  const origSTDQty = src.STDQty;
  const ratioKnown =
    origQty !== undefined && origQty !== null && origSTDQty !== undefined && origSTDQty !== null;
  out[QTY_RATIO_MISMATCH] = ratioKnown && Number(origQty) !== Number(origSTDQty);
  // 부분출고 판정: 점프 원본 Qty(전체 수주수량 기준) vs remainQty(백로그 잔량). 다르면 금액열이
  // 여전히 전체분이라 부정합 — 원본 Qty 미방출(판단 불가)이면 위반으로 취급하지 않는다(근거 없는
  // FAIL도 추측이다, QTY_RATIO_MISMATCH와 동일 원칙).
  const origQtyKnown = origQty !== undefined && origQty !== null;
  out[PARTIAL_SHIPMENT] = origQtyKnown && Number(origQty) !== Number(remainQty);
  return out;
}

/**
 * [Phase 3 Task 2] 부분출고 라인 금액 재계산 — `mapOrderLineToInvoiceItem` 출력(item, WRITE_ITEM_KEYS
 * 25키 + PARTIAL_SHIPMENT 심볼)을 받아 CurAmt/CurVAT/DomAmt/DomVAT를 재계산한 새 item을 반환한다.
 * 순수함수. item은 변형하지 않는다.
 *
 * 권위: docs/erp-sl-parts-auto/probes/partial_amount_formula.md §3(의사식) — ERP SP가 강제하는
 * 공식이 아니라 §4 검산 표본(26행 중 ①다수패턴 17건, `InvPrice==OrderPrice`)에서 역산한 웹 자체
 * 정책이다. 이 함수는 §3 의사식만 그대로 구현한다(문서에 없는 규칙 발명 금지) — ②소수패턴(금액고정)·
 * ③단가변경·④영단가/영금액·⑤이상값(§4.2~§4.5)은 자동화 비지원이며 항상 기본 정책(①)으로 처리한다.
 *
 * 판정: `item[PARTIAL_SHIPMENT]`를 그대로 재사용한다 — `mapOrderLineToInvoiceItem`이 이미
 * "점프 원본 Qty ≠ remainQty"를 계산해 둔 값과 Global Constraint의 "원본Qty=remainQty이면 전량"이
 * 정확히 동치라, 여기서 원본 Qty를 다시 받을 필요가 없다(중복 배선 방지).
 *   · false(전량 또는 원본Qty 판단불가) → **원본 금액 무변경 반환**(통제 PASS 경로 보존, Global
 *     Constraint) — PARTIAL_SHIPMENT 플래그만 제거한다(재계산 판정이 끝났으므로).
 *   · true(부분출고) → `CurAmt' = Price × remainQty`(Price는 mapOrderLineToInvoiceItem이 그대로
 *     통과시킨 점프 원본 판매단가 — remainQty로 덮어써지지 않는 필드), `CurVAT' = CurAmt' ×
 *     VATRate/100`(§3, ROUND 없음 — 문서에 없는 반올림 발명 금지, §5). DomAmt'/DomVAT'는 이 파이프
 *     라인이 내수(KRW) 전용이라 원 라인의 Dom/Cur 비율(수량과 무관한 상수, ExRate/BasicAmt에 해당)을
 *     그대로 곱해 재현한다 — `DomAmt' = CurAmt' × (원본DomAmt/원본CurAmt)`. 이는 §3의
 *     `DomAmt' = DomPrice_source × remainQty`와 대수적으로 동치다(`DomPrice_source = 원본DomAmt/원본
 *     Qty`, `CurAmt' = Price×remainQty`이므로). 원본CurAmt=0(영단가/영금액 특이행, §4.4)이면 비율이
 *     정의되지 않아 0으로 폴백 — 영단가 라인은 재계산해도 0이며 **0은 유효한 결과**다(fail 아님).
 *
 * `isEtcOutKindGuardViolated`(CurAmt==0 && UMEtcOutKind==0) 기존 가드는 이 함수가 건드리지 않는다 —
 * 재계산 후 CurAmt가 0이 되는 라인(영단가)은 여전히 validateDraft가 그 가드로 정상 발화한다.
 *
 * @param {object} item `mapOrderLineToInvoiceItem` 출력.
 * @param {number} remainQty 백로그 잔량(표준단위) — item.Qty와 이미 동일 값이지만, 재계산 산식이
 *   remainQty를 직접 쓴다는 것을 시그니처로 명시하기 위해 별도로 받는다(mapOrderLineToInvoiceItem과
 *   동일 관례).
 * @returns {object} 금액 재계산이 적용된(또는 전량이면 무변경) 새 item. PARTIAL_SHIPMENT 심볼은
 *   판정 완료 후 항상 제거한다(재계산이 끝났으니 validateDraft의 안전망 FAIL 대상이 아니다).
 */
export function recalcPartialAmounts(item, remainQty) {
  if (!item || typeof item !== 'object') return item;
  const isPartial = Boolean(item[PARTIAL_SHIPMENT]);
  const out = { ...item };
  delete out[PARTIAL_SHIPMENT];
  if (!isPartial) {
    return out; // 전량(또는 원본Qty 판단불가) — 원본 금액 무변경 반환(Global Constraint).
  }
  const price = Number(item.Price);
  const priceKnown = Number.isFinite(price);
  // [I-2] VATRate 결측(NULL 등 비유한수) 감지 — 폴백은 여전히 0을 쓰지만(재계산 로직 자체는
  // 유지), 원본 CurVAT≠0인 라인에서 이 폴백이 실제로 발동했는지는 아래 VAT_RATE_MISSING 플래그로
  // validateDraft에 넘겨 fail-loud시킨다(무경고 과소청구 차단).
  // ⚠ `Number(null)`은 `0`(유한수)이라 `Number.isFinite`만으로는 점프 LEFT JOIN NULL을 못 잡는다
  // (slInvoiceCodes.mjs:69 경고 대상이 정확히 이 케이스) — null/undefined는 원본값 단계에서
  // 먼저 결측으로 판정하고, 그 외의 값만 Number() 변환 후 유한수 여부를 검사한다.
  const vatRateSrc = item.VATRate;
  const vatRateNullish = vatRateSrc === null || vatRateSrc === undefined;
  const vatRateNum = Number(vatRateSrc);
  const vatRateFinite = !vatRateNullish && Number.isFinite(vatRateNum);
  const vatRate = vatRateFinite ? vatRateNum : 0;
  const curAmt = priceKnown ? price * remainQty : 0;
  const curVat = (curAmt * vatRate) / 100;
  const origCurAmt = Number(item.CurAmt);
  const origDomAmt = Number(item.DomAmt);
  const origCurVat = Number(item.CurVAT);
  const domRatio =
    curAmt !== 0 && origCurAmt !== 0 && Number.isFinite(origCurAmt) && Number.isFinite(origDomAmt)
      ? origDomAmt / origCurAmt
      : 0;
  const domAmt = curAmt * domRatio;
  const domVat = (domAmt * vatRate) / 100;
  out.CurAmt = curAmt;
  out.CurVAT = curVat;
  out.DomAmt = domAmt;
  out.DomVAT = domVat;
  // 원본 CurVAT=0(영단가/영금액 특이행)이면 VATRate 결측이어도 과소청구 위험이 없다(0×무엇이든 0,
  // 재계산 결과도 정상적으로 0) — 그 경우는 플래그를 세우지 않는다(근거 없는 FAIL 금지 원칙,
  // QTY_RATIO_MISMATCH와 동일 태도).
  out[VAT_RATE_MISSING] = !vatRateFinite && origCurVat !== 0;
  return out;
}

// ─── 초안 검증 ───────────────────────────────────────────────────────────────

/** 헤더 필수 존재 검사 대상 — probe §4.1 ✅ 직결 매핑이라 결측이면 상류(SP/점프) 이상 신호. */
const HEADER_REQUIRED_KEYS = ['BizUnit', 'CustSeq', 'DeptSeq', 'EmpSeq', 'CurrSeq'];

/** 라인 NOT NULL 6필드 — slInvoiceCodes.mjs 주석과 동일(§7.3). 존재 검사(undefined 여부)만 —
 * ''/0은 유효 센티널이라 결측이 아니다. */
const ITEM_REQUIRED_KEYS = Object.keys(ITEM_SENTINELS);

/**
 * 초안 검증 — `isEtcOutKindGuardViolated` 라인 가드 + 필수 필드 존재 검사.
 * 순수함수. 입력을 변형하지 않는다.
 *
 * [Phase 2 최종 리뷰 지적 Critical, Phase 3 Task 2 갱신] 부분출고(PARTIAL_SHIPMENT) 라인도 여기서
 * FAIL시킨다 — `recalcPartialAmounts`를 거치지 않고 `mapOrderLineToInvoiceItem` 출력을 바로 넘긴
 * 경우의 안전망(QTY_OVERRIDE_KEYS/mapOrderLineToInvoiceItem 주석 참조). 정상 파이프라인
 * (queryInvoiceDraft)은 `recalcPartialAmounts`가 재계산 후 이 플래그를 제거하므로 이 분기가
 * 발화하지 않는다 — 직접 호출자를 위한 방어층으로 남겨둔다.
 *
 * @param {{header: object, items: object[]}} draft
 * @returns {{ok: boolean, reason: string|null}}
 */
export function validateDraft({ header, items } = {}) {
  if (!header || typeof header !== 'object') {
    return { ok: false, reason: '헤더가 없습니다' };
  }
  for (const key of HEADER_REQUIRED_KEYS) {
    if (header[key] === undefined || header[key] === null) {
      return { ok: false, reason: `헤더 필수 필드 누락: ${key}` };
    }
  }
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, reason: '라인이 없습니다' };
  }
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    for (const key of ITEM_REQUIRED_KEYS) {
      if (item?.[key] === undefined) {
        return { ok: false, reason: `라인[${i}] 필수 필드 누락: ${key}` };
      }
    }
    if (item?.[QTY_RATIO_MISMATCH]) {
      return {
        ok: false,
        reason: `라인[${i}] 환산비(Qty≠STDQty) 위반 — 관리단위=표준단위 가정이 깨진 라인은 웹 자동처리 미지원(점프 원본 확인 필요)`,
      };
    }
    if (item?.[PARTIAL_SHIPMENT]) {
      return {
        ok: false,
        reason: `라인[${i}] 부분출고 — 금액 재계산 미구현으로 자동 생성 보류(전체수량과 remainQty 불일치)`,
      };
    }
    if (item?.[VAT_RATE_MISSING]) {
      return {
        ok: false,
        reason: `라인[${i}] 부분출고 VATRate 결측(점프 LEFT JOIN NULL 가능성) — 부가세 재계산 불가(원본 CurVAT≠0), 무경고 과소청구 방지를 위해 자동 생성 보류`,
      };
    }
    if (isEtcOutKindGuardViolated(item)) {
      return { ok: false, reason: `라인[${i}] 기타출고구분 가드 위반(CurAmt=0 && UMEtcOutKind=0)` };
    }
  }
  return { ok: true, reason: null };
}

// ─── 사전통제 정책 (여신/최저단가 공용) ─────────────────────────────────────────

/**
 * [Phase 2 Task 5 리뷰 지적 정책 Fix] `evaluatePrecheck`(slInvoiceCodes.mjs) 결과를 무인 배치의
 * 'F' 처리 여부/사유로 변환한다. 순수함수 — DB/세션 접근 없음.
 *
 * ★ 정책 기본값(안전 쪽): `'warn'`도 `'block'`과 동일하게 F 처리한다. 데스크톱은 경고 시 사람이
 *   화면에서 확인 후 계속 진행할 수 있지만, 이 파이프라인은 무인 배치라 확인할 사람이 없다 —
 *   재무 문서(거래명세서)를 경고를 조용히 뚫고 자동 생성하면 안 된다.
 * ⚠ **정책 완화 지점**: 나중에 "WARN은 통과시켜도 된다"는 결정이 내려지면(Task 7 게이트에서 사용자가
 *   결정할 사안 — 지금은 보류) 아래 `outcome === 'warn'` 분기만 지우면 pass처럼 통과한다.
 *
 * @param {'pass'|'warn'|'block'} outcome `evaluatePrecheck` 반환값.
 * @param {string} label 사유 문구 베이스(예: '여신한도 초과', '최저판매가 미달') — block 텍스트와
 *   완전히 동일하게 유지하려면 이미 "미달/초과" 등 서술어를 포함해 넘긴다.
 * @returns {string|null} F 처리해야 하면 사유 문자열('경고' 포함 시 warn 분기 식별 가능), 통과(pass)면 null.
 */
export function precheckFailReason(outcome, label) {
  if (outcome === 'block') return `${label}(차단)`;
  if (outcome === 'warn') return `${label} 경고 — 자동 생성 보류(정책: WARN=보류)`;
  return null;
}

// ─── Phase 4 Task 2 — 세금계산서(Bill) 초안 빌더 순수 매핑 ──────────────────────
//
// ★ 권위(유일 필드 계약 근거): docs/erp-sl-parts-auto/probes/invoice_to_bill_jump.md §2.2(EXEC
//   실측, InvoiceSeq=347327)/§2.3(NOT NULL 매핑표) + docs/erp-sl-parts-auto/probes/screen_3569_bill.md
//   §4-2(NOT NULL 열거)/§6(케이싱 STD 대문자 정본). 여기 없는 매핑은 만들지 않는다.
//
// ★ 쓰기 0 — 이 태스크는 조회(m6 재현)+순수 매핑까지다. 채번키(BillSeq/BillNo/BillSerl류)·
//   서버주입 컬럼(CompanySeq/LastUserSeq/LastDateTime)은 반환 객체에 아예 넣지 않는다 —
//   `_SSLBillCheck`가 선(先)채번한다(screen_3569_bill.md §3, Save가 아니라 Check가 채번 주체).
//   이 4개 키는 Task 3(저장 체인)의 책임이다.
//
// ★ 업무값을 지어내지 않는다: probe §2.3 "❌ 미공급" 헤더 15 + 라인 2 필드는 null로 남긴다.
//   §3.6은 782 population에 대한 canonical 후보값(SMBillType=8026001/EvidSeq=84/UMBillKind=8027001)을
//   "추론"(관측 아님, §3.6 명시)으로만 제시했을 뿐이다 — 이 매핑 함수는 그 추론값도 적용하지 않는다.
//   validateBillDraft가 이 결측을 FAIL 사유로 정직하게 보고한다(추측 대신 실패를 택한다).

/** 헤더 direct(8) — probe §2.3 "✅ 직접" 매핑. m6 헤더 조회(`_SSLInvoiceJumpQuery`) 출력에
 * 동일 키명으로 존재. CustSeq는 SP 내부에 청구처(UpperCustSeq) 대체로직이 이미 내장돼 있어(probe
 * §2.3 비고) 추가 변환 없이 그대로 통과한다. */
const BILL_HEADER_DIRECT_KEYS = [
  'BizUnit', 'SMExpKind', 'DeptSeq', 'EmpSeq', 'CustSeq', 'CurrSeq', 'ExRate', 'Remark',
];

/** 헤더 미공급(15) — probe §2.3 "❌ 미공급". null로 남긴다(업무값을 지어내지 않는다). */
const BILL_HEADER_MISSING_KEYS = [
  'BillDate', 'SMBillType', 'UMBillKind', 'Gwon', 'Ho', 'FundArrangeDate', 'PrnReqDate',
  'SMBilling', 'IsPrint', 'IsDate', 'IsCust', 'EvidSeq', 'AccSeq', 'VatAccSeq', 'OppAccSeq',
];

/** 헤더 합계 echo(3) — `_TSLBill` 쓰기 컬럼이 **아니다**(probe §2.3/screen_3569_bill.md §4-2의
 * NOT NULL 27열에 없음). m6 헤더 조회가 항상 방출하는 TotCurAmt/TotVat/TotAmt를 그대로 실어,
 * validateBillDraft가 "라인 합 = 헤더 합" 정합 검사를 하도록 하는 검증 전용 사이드 필드다.
 * `_TSLSalesBillRelation`(probe §3.7)의 NOT NULL CurAmt/CurVAT 컬럼과 개념상 대응하나, 그 관계
 * 테이블 자체 초안 조립은 Task 3 범위다 — 여기서는 정합성 검증 근거로만 쓴다. */
const BILL_HEADER_TOTAL_ECHO_KEYS = ['TotCurAmt', 'TotVat', 'TotAmt'];

/** 라인 direct(7) — probe §2.3 "✅ 직접" 매핑. m6 라인 조회(`_SSLInvoiceItemJumpQuery`) 출력에
 * 동일 키명으로 존재. */
const BILL_ITEM_DIRECT_KEYS = ['Qty', 'Price', 'CurAmt', 'CurVAT', 'DomAmt', 'DomVAT', 'Remark'];

/** 라인 미공급(2) — probe §2.3 "❌ 미공급". null로 남긴다. */
const BILL_ITEM_MISSING_KEYS = ['BillPrtDate', 'KorPrice'];

/** [Phase 4 Task 4 Step 0] Sales 라인 보강(7) — `_TSLSalesItem` NOT NULL 25열 중 Task2 Bill 초안에
 *  없던 9종(invoice_to_bill_jump.md §7.1) 가운데 7종은 사실 m6 라인조회(`_SSLInvoiceItemJumpQuery`)가
 *  **이미 동일 키명으로 직접 방출**한다 — 그동안 `mapInvoiceToBillDraft`가 `_TSLBillItem` 계약(direct 7 +
 *  미공급 2)만 추려내며 나머지를 버렸을 뿐이다. 2026-07-26 라이브 재확인(InvoiceSeq=347307,
 *  `_SSLInvoiceItemJumpQuery` EXEC): 61컬럼 출력에 ItemSeq/UnitSeq/STDUnitSeq/STDQty/WHSeq/LotNo/
 *  SerialNo 전부 PRESENT(WHSeq=782, ItemSeq=128692 등 실값). 나머지 2종(MngSalesSerl/IsSetItem)은
 *  m6가 방출하지 않지만 `buildBillSaveStepRows`(ksXmlWrite.mjs)가 이미 `?? 0`/`?? '0'` 폴백을 갖고
 *  있고 §7.1이 "가드 불필요"로 판정했으므로 여기서 옮기지 않는다(추측 대신 기존 안전값 유지).
 *  `_TSLBillItem` 계약(BILL_ITEM_DIRECT/MISSING_KEYS)과는 별개 — `execBillSaveChain`이 동일 트랜잭션
 *  안에서 함께 저장하는 `_TSLSalesItem` 라인의 NOT NULL 공급원이다(§ 상단 정직성 명시 정정 대상). */
const BILL_ITEM_SALES_SUPPLEMENT_KEYS = [
  'ItemSeq', 'UnitSeq', 'STDUnitSeq', 'STDQty', 'WHSeq', 'LotNo', 'SerialNo',
];

/**
 * 세금계산서 점프 조회 결과(m6: `_SSLInvoiceJumpQuery` 헤더 1행 + `_SSLInvoiceItemJumpQuery`
 * 라인 N행) → 계산서 초안({header, items, sourceLinks}). 순수함수. 입력 행을 변형하지 않는다.
 *
 * [Phase 4 Task 4 Step 0] `sourceLinks`(신규) — `execBillSaveChain`의 ord17(`_SCOMSourceDailySave`)
 * 입력 계약(`Array<{invoiceSeq, invoiceSerl, qty, stdQty}>`, items와 1:1 인덱스)을 items와 같은 루프에서
 * 함께 만든다. From=18(`_TSLInvoiceItem`)/To=20(`_TSLSalesItem`)은 invoice_to_bill_jump.md §1.3
 * evidence③ 확정값이며 buildBillSaveStepRows가 이미 하드코딩하므로 여기서는 원천키(InvoiceSeq/
 * InvoiceSerl)와 수량(Qty/STDQty)만 점프 원문 그대로 옮긴다 — 추측 없음.
 *
 * @param {object} headerRow `_SSLInvoiceJumpQuery` 출력 1행(probe §2.2 실측 shape).
 * @param {object[]} itemRows `_SSLInvoiceItemJumpQuery` 출력 N행.
 * @returns {{header: object, items: object[], sourceLinks: Array<{invoiceSeq:number|null,
 *   invoiceSerl:number|null, qty:number|null, stdQty:number|null}>}} header는
 *   direct(8)+미공급(15, null)+합계echo(3), items 각 행은 direct(7)+미공급(2, null)+Sales보강(7).
 *   채번키·서버주입 컬럼은 어느 쪽에도 없다. sourceLinks는 items와 길이·인덱스가 항상 동일하다.
 */
export function mapInvoiceToBillDraft(headerRow, itemRows) {
  const src = headerRow ?? {};
  const header = {};
  for (const key of BILL_HEADER_DIRECT_KEYS) {
    const v = src[key];
    header[key] = v === undefined ? null : v;
  }
  for (const key of BILL_HEADER_MISSING_KEYS) {
    header[key] = null;
  }
  for (const key of BILL_HEADER_TOTAL_ECHO_KEYS) {
    const v = src[key];
    header[key] = v === undefined ? null : v;
  }

  const rows = Array.isArray(itemRows) ? itemRows : [];
  const items = rows.map((row) => {
    const rSrc = row ?? {};
    const item = {};
    for (const key of BILL_ITEM_DIRECT_KEYS) {
      const v = rSrc[key];
      item[key] = v === undefined ? null : v;
    }
    for (const key of BILL_ITEM_MISSING_KEYS) {
      item[key] = null;
    }
    for (const key of BILL_ITEM_SALES_SUPPLEMENT_KEYS) {
      const v = rSrc[key];
      item[key] = v === undefined ? null : v;
    }
    return item;
  });

  const sourceLinks = rows.map((row) => {
    const rSrc = row ?? {};
    const invoiceSeq = rSrc.InvoiceSeq;
    const invoiceSerl = rSrc.InvoiceSerl;
    const qty = rSrc.Qty;
    const stdQty = rSrc.STDQty;
    return {
      invoiceSeq: invoiceSeq === undefined ? null : invoiceSeq,
      invoiceSerl: invoiceSerl === undefined ? null : invoiceSerl,
      qty: qty === undefined ? null : qty,
      stdQty: stdQty === undefined ? null : stdQty,
    };
  });

  return { header, items, sourceLinks };
}

const BILL_HEADER_REQUIRED_KEYS = [...BILL_HEADER_DIRECT_KEYS, ...BILL_HEADER_MISSING_KEYS];
const BILL_ITEM_REQUIRED_KEYS = [...BILL_ITEM_DIRECT_KEYS, ...BILL_ITEM_MISSING_KEYS];

/** 금액 정합 비교 허용오차(원) — 부동소수 합산 잔차 흡수용. 이 파이프라인 정책상 반올림 규칙을
 * 새로 발명하지 않는다(recalcPartialAmounts와 동일 태도) — 정합 판정에만 쓰는 최소 허용치. */
const AMOUNT_EPSILON = 0.01;

/**
 * 계산서 초안 검증 — NOT NULL(default 없음) 필수값 존재 검사 + 금액 정합(라인 합=헤더 합) 검사.
 * 순수함수. 입력을 변형하지 않는다.
 *
 * ★ 업무값을 지어내지 않는다: 값이 없는 필수 항목(probe §2.3 미공급 헤더15+라인2)은 센티널로
 *   채우지 않고 정직하게 FAIL 사유로 보고한다. 이 population 782의 현재 m6 매핑만으로는 항상 이
 *   FAIL이 발화한다(mapInvoiceToBillDraft가 그 필드들을 null로 남기므로) — Task 3(UI 입력/저장체인)이
 *   나머지를 채워야 ok:true가 된다.
 *
 * @param {{header: object, items: object[]}} draft
 * @returns {{ok: boolean, reason: string|null}}
 */
export function validateBillDraft({ header, items } = {}) {
  if (!header || typeof header !== 'object') {
    return { ok: false, reason: '헤더가 없습니다' };
  }
  for (const key of BILL_HEADER_REQUIRED_KEYS) {
    if (header[key] === undefined || header[key] === null) {
      return { ok: false, reason: `헤더 필수 필드 누락: ${key}` };
    }
  }
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, reason: '라인이 없습니다' };
  }
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    for (const key of BILL_ITEM_REQUIRED_KEYS) {
      if (item?.[key] === undefined || item?.[key] === null) {
        return { ok: false, reason: `라인[${i}] 필수 필드 누락: ${key}` };
      }
    }
  }

  for (const key of BILL_HEADER_TOTAL_ECHO_KEYS) {
    if (header[key] === undefined || header[key] === null) {
      return { ok: false, reason: `헤더 합계 필드 누락(금액 정합 검사 불가): ${key}` };
    }
  }
  const sumCurAmt = items.reduce((acc, it) => acc + Number(it?.CurAmt ?? 0), 0);
  const sumCurVat = items.reduce((acc, it) => acc + Number(it?.CurVAT ?? 0), 0);
  if (Math.abs(sumCurAmt - Number(header.TotCurAmt)) > AMOUNT_EPSILON) {
    return {
      ok: false,
      reason: `금액 정합 위반: 라인 CurAmt 합(${sumCurAmt}) ≠ 헤더 TotCurAmt(${header.TotCurAmt})`,
    };
  }
  if (Math.abs(sumCurVat - Number(header.TotVat)) > AMOUNT_EPSILON) {
    return {
      ok: false,
      reason: `금액 정합 위반: 라인 CurVAT 합(${sumCurVat}) ≠ 헤더 TotVat(${header.TotVat})`,
    };
  }
  return { ok: true, reason: null };
}

// ─── [Phase 4 마지막 블로커 정정] OppAccSeq(상대계정) 자동 결정 순수 판정부 ────────────────
//
// ★ 권위(뒤집힌 판정): docs/erp-sl-parts-auto/probes/invoice_to_bill_jump.md §8은 통제변수를
//   CustSeq/DeptSeq로 놓고 "③확인불가"로 결론냈었다(§8.4 "거의 고객 단위로 정해지지만 완전한
//   함수는 아니다" — DeptSeq+CustSeq 99.4%, 100% 아님). 그러나 통제변수를 **BizUnit×UMBillKind**로
//   바꿔 재검증하면 완전 결정론이다(이번 정정 조사, 2026-07-26 `.206` 라이브 재확인 — 최근 3개월
//   내수 1,997건, BizUnit×UMBillKind 24그룹 전원 distinct(OppAccSeq)=1, 위반 0건. 대조군으로 CustSeq
//   단독 그룹핑을 같은 조건으로 재실행하면 772그룹 중 20그룹이 위반 — §8.4가 관찰한 "거의 맞지만
//   완전하지 않다"는 현상은 통제변수 선택 오류였다, 인과관계가 BizUnit/UMBillKind에 있었다).
//
// 규칙(§8.3 유상사급 100%결정론 + 위 재검증):
//   UMBillKind === 8027011(유상사급) → OppAccSeq = 1581("미수금(유상사급)") — 142/142(100%) 실측.
//   그 외                            → OppAccSeq = OPP_ACC_SEQ_BY_BIZ_UNIT[BizUnit] — 아래 실측 매핑.
//
// ★ 이 상수 맵은 정본이 아니다 — 정본은 코드도움 SP `_SCACodeHelpSlipAutoEnvRowAccSeq`
//   (CodeHelpSeq=40032, Param1=3569/Param2='1', §8.2 체인)가 라이브로 돌려주는 26종 후보
//   AccSeq 집합이다. 이 맵의 각 값이 여전히 그 살아있는 후보 집합의 원소인지는 서버부
//   `resolveOppAccSeq`(slPartsAutoRun.mjs)가 매 run마다 실제 EXEC로 재확인한다(계정 마스터가
//   바뀌어 후보에서 빠지면 이 맵이 stale해도 조용히 잘못된 계정을 쓰지 않고 throw한다) — 이 순수
//   함수 자신은 `validAccSeqSet`(Set|undefined)을 받아 그 확인만 대행할 뿐, SP를 직접 부르지 않는다
//   (DB 의존 0 원칙 유지, slPartsAutoRunCodes.mjs 파일 전체 관례).
export const OPP_ACC_SEQ_YUSANG_SAGUB_BILL_KIND = 8027011;
export const OPP_ACC_SEQ_YUSANG_SAGUB = 1581;

/** BizUnit → OppAccSeq(외상매출금 세분계정, "그 외" 일반매출 분기). §8.2 EXEC 재현 표(26종 후보)의
 * 부분집합이며, 2026-07-26 라이브 재검증(BizUnit×UMBillKind=8027001·8027004·8027010 그룹, 최근3개월
 * 내수)에서 그대로 재확인된 실측 다수값 — COMBO_FIRST 결과가 아니라 실제 발행 이력의 유일값이다. */
export const OPP_ACC_SEQ_BY_BIZ_UNIT = Object.freeze({
  1: 16, 2: 25, 5: 21, 6: 1594, 7: 29, 10: 1477, 11: 1506,
  17: 1596, 20: 19, 27: 1524, 31: 1600, 33: 25,
});

/**
 * OppAccSeq 순수 판정부 — 유상사급 분기 + BizUnit 맵 조회. DB 의존 0.
 *
 * ★ 폴백 금지: BizUnit이 맵에 없으면(관측되지 않은 BizUnit — 이 782 파이프라인 population 밖의
 *   사업부문) 지어낸 기본값을 반환하지 않고 throw한다(fail-loud). 호출자(attemptStep3)는 이 throw를
 *   그 수주의 Step3 'F'(사유 명시)로 남기고 배치는 계속 진행한다(브리프 요구사항 2).
 * ★ 드리프트 가드: `validAccSeqSet`이 주어지면(서버부가 코드도움 SP를 라이브 EXEC해 얻은 살아있는
 *   후보 집합) 해석된 값이 그 집합의 원소인지 재확인한다 — 계정 마스터 변경으로 이 하드코딩 맵이
 *   stale해져도 조용히 틀린 계정을 쓰지 않는다. 생략(undefined)하면 이 확인을 건너뛴다(순수 단위
 *   테스트가 SP 없이 규칙만 격리 검증할 수 있도록).
 *
 * @param {number|string} bizUnit
 * @param {number|string} umBillKind
 * @param {Set<number>} [validAccSeqSet] 코드도움 SP 라이브 후보 AccSeq 집합(드리프트 확인용, 선택).
 * @returns {number} OppAccSeq
 * @throws {Error} BizUnit이 맵에 없거나(미관측 사업부문), 해석값이 validAccSeqSet에 없을 때(드리프트)
 */
export function resolveOppAccSeqPure(bizUnit, umBillKind, validAccSeqSet) {
  let resolved;
  if (Number(umBillKind) === OPP_ACC_SEQ_YUSANG_SAGUB_BILL_KIND) {
    resolved = OPP_ACC_SEQ_YUSANG_SAGUB; // §8.3 — 142/142(100%) 결정론, BizUnit 무관.
  } else {
    const key = Number(bizUnit);
    if (!Number.isInteger(key) || !(key in OPP_ACC_SEQ_BY_BIZ_UNIT)) {
      throw new Error(
        `resolveOppAccSeqPure: BizUnit=${JSON.stringify(bizUnit)}에 대한 상대계정(OppAccSeq) 매핑이 없습니다`
        + ' — 이 782 파이프라인이 실측한 BizUnit×UMBillKind 24그룹 밖의 사업부문입니다(추측 대입 금지, fail-loud).',
      );
    }
    resolved = OPP_ACC_SEQ_BY_BIZ_UNIT[key];
  }
  if (validAccSeqSet && !validAccSeqSet.has(resolved)) {
    throw new Error(
      `resolveOppAccSeqPure: 해석된 OppAccSeq=${resolved}가 코드도움 SP(_SCACodeHelpSlipAutoEnvRowAccSeq)`
      + ' 현재 후보 목록에 없습니다 — 계정 마스터 변경 가능성(드리프트), 하드코딩 맵 재확인 필요(추측 사용 금지).',
    );
  }
  return resolved;
}
