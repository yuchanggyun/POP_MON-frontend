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
//   · InvoiceDate → null — probe: "UI 기본값(오늘자) 필요, **확인불가**"(기본값 로직 미조사). 이 순수
//     함수가 `Date.now()`로 오늘자를 지어내면 비결정적이 되고, 무엇보다 그 기본값 로직 자체가
//     probe에서 미확정이다 — UI/호출자가 채울 몫으로 남긴다.
//   · SMSalesCrtKind → null — probe: "명세서 전용 매출발생구분 분류. UI 선택 필요"(기본값 없음).
//   · IsPJT → null — probe §4.1: SP측 미출력 + "세션상태(`_base.LinkCreateID`)로 결정 — 이 화면
//     저장 로직(Task 2/3)이 동일하게 처리하면 됨". 세션상태는 이 순수 함수의 책임이 아니다(Task 3).
const HEADER_UNSUPPLIED_DEFAULTS = Object.freeze({
  InvoiceDate: null,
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
 * @returns {object} WRITE_HEADER_KEYS와 정확히 동일한 키 집합을 가진 헤더 초안.
 */
export function buildDraftHeader(jumpHeaderRow, userSeq) {
  void userSeq; // 위 JSDoc 참조 — 현재 어떤 헤더 필드도 이 값을 소싱하지 않는다.
  const src = jumpHeaderRow ?? {};
  const out = {};
  for (const key of WRITE_HEADER_KEYS) {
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
 * validateDraft가 FAIL시킨다(probe 미다룸, Task2 설계) — QTY_RATIO_MISMATCH 참조. */
const QTY_OVERRIDE_KEYS = new Set(['Qty', 'STDQty']);

/** 환산비(jump 원본 Qty/STDQty)≠1 감지 플래그 키. Symbol이라 `Object.keys`/`JSON.stringify`/OPENXML
 * 직렬화 어디에도 나타나지 않는다 — WRITE_ITEM_KEYS(25) 계약을 건드리지 않고 validateDraft에만
 * 보이는 사이드카. 모듈 내부 전용(export 안 함). */
const QTY_RATIO_MISMATCH = Symbol('qtyRatioMismatch');

/**
 * 수주 라인 점프 조회 결과(`_SSLOrderJumpItemQuery` 1행) + 부분출고 잔량 → 거래명세서 초안 라인
 * (WRITE_ITEM_KEYS 25키). 순수함수. jumpRow는 변형하지 않는다(새 객체 반환).
 *
 * remainQty는 표준단위(Sub1 queryBacklog). STDQty도 remainQty로 맞춰 부분출고 정합. 환산비≠1은
 * validateDraft에서 FAIL(probe 미다룸, Task2 설계) — 판정에 필요한 원본 Qty/STDQty는 반환 객체에
 * 비열거 Symbol(QTY_RATIO_MISMATCH) 플래그로만 실어 validateDraft에게 전달한다(WRITE_ITEM_KEYS
 * 25키 계약·다운스트림 직렬화엔 영향 없음).
 *
 * @param {object} jumpRow `_SSLOrderJumpItemQuery` 출력 1행(probe §3.2 실측 shape).
 * @param {number} remainQty 백로그 잔량(부분출고, 표준단위) — `Qty`/`STDQty` 둘 다 이 값으로
 *   덮어쓴다(환산비 1 모집단 가정, 리뷰 지적 Fix 1).
 * @returns {object} WRITE_ITEM_KEYS와 정확히 동일한 키 집합을 가진 라인 초안
 *   (+ 비열거 QTY_RATIO_MISMATCH 플래그, Object.keys/직렬화엔 나타나지 않음).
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
    if (isEtcOutKindGuardViolated(item)) {
      return { ok: false, reason: `라인[${i}] 기타출고구분 가드 위반(CurAmt=0 && UMEtcOutKind=0)` };
    }
  }
  return { ok: true, reason: null };
}
