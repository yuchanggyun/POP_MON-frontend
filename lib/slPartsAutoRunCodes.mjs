// frontend/lib/slPartsAutoRunCodes.mjs
// 부품판매 자동 파이프라인 Phase 2 Task 2 — 수주→거래명세서 초안 빌더 순수 매핑 (DB 의존 0).
//
// ★ 권위(유일 필드 계약 근거): docs/erp-sl-parts-auto/probes/order_to_invoice_jump.md
//   (Phase 2 Task 1 probe, `.206` 운영 실측) §4.1(헤더 매핑표) / §4.2(라인 매핑표) / §5(진행연결 원천키).
//   여기 없는 매핑은 만들지 않는다 — probe에 없는 필드는 추측 금지.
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
 * (CurAmt/CurVAT/DomAmt/DomVAT)은 여전히 점프 원본(전체 수주수량 기준)을 그대로 통과시킨다 —
 * 부분출고(remainQty < 점프 원본 Qty) 라인이면 수량은 줄었는데 금액은 전체분 그대로라 명세서·
 * 영업집계가 과대계상된다. **완전한 금액 재계산은 이번 수정 범위가 아니다** — VAT 공식
 * (`_SSLOrderJumpItemQuery`의 `*0.1` 하드코딩 여부·환율 적용)을 SP 소스로 실측해야 하고, 추측으로
 * 금액을 스케일하면 안 된다(Phase 3 선결 과제). 대신 이번엔 안전망만 건다 — 부분출고 라인은
 * PARTIAL_SHIPMENT 플래그로 validateDraft가 FAIL시켜 자동처리 대상에서 제외한다(QTY_RATIO_MISMATCH와
 * 동형의 fail-loud, 아래 정의 참조). */
const QTY_OVERRIDE_KEYS = new Set(['Qty', 'STDQty']);

/** 환산비(jump 원본 Qty/STDQty)≠1 감지 플래그 키. Symbol이라 `Object.keys`/`JSON.stringify`/OPENXML
 * 직렬화 어디에도 나타나지 않는다 — WRITE_ITEM_KEYS(25) 계약을 건드리지 않고 validateDraft에만
 * 보이는 사이드카. 모듈 내부 전용(export 안 함). */
const QTY_RATIO_MISMATCH = Symbol('qtyRatioMismatch');

/** 부분출고(점프 원본 Qty ≠ remainQty) 감지 플래그 키. [Phase 2 최종 리뷰 지적 Critical]
 * QTY_RATIO_MISMATCH와 동형 — Symbol이라 직렬화에 나타나지 않는 사이드카, 모듈 내부 전용.
 * 금액 재계산(Phase 3 선결)이 구현되기 전까지 부분출고 라인을 validateDraft가 FAIL시키기 위한
 * 안전망 플래그다. QTY_OVERRIDE_KEYS 주석 참조. */
const PARTIAL_SHIPMENT = Symbol('partialShipment');

/**
 * 수주 라인 점프 조회 결과(`_SSLOrderJumpItemQuery` 1행) + 부분출고 잔량 → 거래명세서 초안 라인
 * (WRITE_ITEM_KEYS 25키). 순수함수. jumpRow는 변형하지 않는다(새 객체 반환).
 *
 * remainQty는 표준단위(Sub1 queryBacklog). STDQty도 remainQty로 맞춰 부분출고 정합. 환산비≠1은
 * validateDraft에서 FAIL(probe 미다룸, Task2 설계) — 판정에 필요한 원본 Qty/STDQty는 반환 객체에
 * 비열거 Symbol(QTY_RATIO_MISMATCH) 플래그로만 실어 validateDraft에게 전달한다(WRITE_ITEM_KEYS
 * 25키 계약·다운스트림 직렬화엔 영향 없음).
 *
 * [Phase 2 최종 리뷰 지적 Critical] 금액열(CurAmt/CurVAT/DomAmt/DomVAT)은 remainQty로 스케일하지
 * 않고 점프 원본(전체 수주수량 기준)을 그대로 통과시킨다 — 금액 재계산 공식이 아직 실측되지 않았기
 * 때문(Phase 3 선결 과제, QTY_OVERRIDE_KEYS 주석 참조). 따라서 부분출고(점프 원본 Qty≠remainQty)
 * 라인은 수량-금액이 불일치한 채로 나가면 안 되므로, 비열거 Symbol(PARTIAL_SHIPMENT) 플래그를
 * 실어 validateDraft가 FAIL시키게 한다(QTY_RATIO_MISMATCH와 동일 사이드카 패턴).
 *
 * @param {object} jumpRow `_SSLOrderJumpItemQuery` 출력 1행(probe §3.2 실측 shape).
 * @param {number} remainQty 백로그 잔량(부분출고, 표준단위) — `Qty`/`STDQty` 둘 다 이 값으로
 *   덮어쓴다(환산비 1 모집단 가정, 리뷰 지적 Fix 1). 점프 원본 Qty와 다르면 부분출고로 간주되어
 *   validateDraft가 FAIL시킨다(금액 재계산 미구현 안전망, 리뷰 지적 Fix).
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
 * [Phase 2 최종 리뷰 지적 Critical] 부분출고(PARTIAL_SHIPMENT) 라인도 여기서 FAIL시킨다 — 금액열
 * 재계산이 미구현이라 수량-금액 불일치 상태로 자동 생성되지 않도록 하는 안전망(QTY_OVERRIDE_KEYS/
 * mapOrderLineToInvoiceItem 주석 참조). 금액 공식 실측 후 Phase 3에서 이 분기를 대체할 것.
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
