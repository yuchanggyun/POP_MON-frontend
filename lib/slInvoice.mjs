// frontend/lib/slInvoice.mjs
// 거래명세서입력_evdm(PgmSeq=2002821) 조회/사전통제 도메인 쿼리 — 서버 전용 (mssql 의존).
// BOMHub(2003497) 점프 수신측 + 단건 조회(InvoiceSeq) 화면.
// 구조는 자매 화면 lib/puPoReq.mjs(서버 전용 도메인 모듈 관례)를 그대로 따른다. 클라이언트에서
// 필요한 상수/정규화는 slInvoiceCodes.mjs를 직접 import할 것(본 모듈은 DB 접근 전용).
//
// ★ 권위: docs/erp-buyreq-web/probes/invoice_206_contract.md (T1/T2b) — **운영 `.206` 실측**.
//   §1.2/§6(점프조회 계약) · §9(단건조회 계약) · §5.2/§5.3(사전통제 계약).
//
// ★ 본 모듈은 **읽기전용 전용**이다. 여기서 호출하는 SP 5종은 전부 T1이 실테이블 DML 0건으로
//   전수검사했다(§5.2/§5.3/§6/§9.4 — 전이 호출 `_SCOMProgressTracking`/`_SCAOpenXmlToTemp`까지
//   완주, 동적SQL 리터럴도 `#temp` 대상만). 저장 체인(ord12/ord13/ord17)은 본 모듈 범위 밖이다.
//
// ★ @ServiceSeq는 SP마다 다르다(§7.1 — 8종: 4960/2639/**2328**/935/4784/2609/**3181**/39/5640).
//   flat 2327로 부르면 전 스텝 `Invalid column name` 폭발([E1]). 다행히 화이트리스트
//   (ksXml.mjs `SP_WHITELIST`)가 SP별 serviceSeq/block/pgmSeq를 이미 보유하므로
//   `execQuerySp`/`execQuerySpRows`가 per-step @ServiceSeq를 자동 바인딩한다 —
//   **도메인은 SP명 + 필드만 넘긴다.**
import { execQuerySp, execQuerySpRows } from './ksXml.mjs';
import { pickJumpColumns } from './slInvoiceCodes.mjs';

/**
 * 사전통제 `ProcType` 상수 (T1 §5.2/§5.3).
 * 두 체크 SP 모두 `ProcType = CASE WHEN PgmType='O' THEN @ProcOrder ELSE @ProcInv END`으로,
 * 원천은 `_SCOMEnvR` 환경설정(여신 8019~8023 / 최저단가 8033~8037)이다.
 * 데스크톱 2002821 해석: 1086001=통과 / 1086002=경고 / 1086003=차단(§5.2).
 *
 * ★★ **`procType`은 "판정"이 아니라 "위반 시 취할 조치(정책)"다 — 혼동 시 전 건 오차단.**
 *   `.206` 스모크 실측(2026-07-16): 여신 체크가 **`IsOverCredit='0'`(위반 아님)인데도
 *   `ProcType=1086003`(BLOCK)** 을 방출했다. CASE식이 `PgmType`만 보고 환경설정값을 그대로
 *   내려주기 때문이며, 위반 여부와 **무관하게 행 불변 스칼라**다.
 *   → **차단 판정 = `isOverCredit`/`isMinPrice`가 true인 경우에 한해 `procType`으로 강도를 결정.**
 *     `procType`만 보고 차단하면 정상 건까지 전부 막힌다.
 * ⚠ 값은 환경설정에서 오므로 사이트/회사별로 달라질 수 있다. 비교는 반드시 이 상수로.
 */
export const PROC_TYPE = Object.freeze({
  PASS: 1086001,
  WARN: 1086002,
  BLOCK: 1086003,
});

/**
 * 사전통제 결과 recordset → 판정 스칼라 추출.
 *
 * ⚠ **출력 위치는 문서에 없었다** — T1 §5.2/§5.3은 판정 필드명(`IsOverCredit`/`IsMinPrice`/`ProcType`)만
 *   확정할 뿐 "몇 행/어느 recordset에 실려 오는가"는 열거하지 않는다.
 * ★ **`.206` 스모크로 실측 확정(2026-07-16)** — 두 SP 모두 입력 `#temp`를 `UPDATE`한 뒤 그 `#temp`를
 *   그대로 SELECT한다(§5.2 DML 19건 / §5.3 DML 4건 전부 `#temp` 대상):
 *     · **단일 recordset**(`result.recordset`)에 **입력 행마다 1행씩 에코**.
 *       실측: 여신 = 헤더 1행 입력 → **1행** / 최저단가 = 라인 2행 입력 → **2행**.
 *     · 각 행 = `[CommonHeader]` 열(WorkingTag/IDX_NO/Status/…, 전부 null) + **입력 필드 에코**
 *       + 판정 필드(`IsOverCredit`/`IsMinPrice`, `ProcType`)가 **같은 행에** 실린다.
 *       별도 헤더행/추가 recordset은 **없다**.
 *     · ⚠ 판정 필드가 **`null`로 올 수 있다**: 최저단가 실측에서 `Price=0`·`MinPrice` 미지정 표본은
 *       `IsMinPrice=null`/`ProcType=null`(SP가 해당 행을 UPDATE하지 않음) — "'0' 기본"이 항상
 *       채워진다는 뜻이 아니다. `isFlagged`가 null을 false로, `strictestProcType`이 null을 건너뛴다.
 * → 판정은 **행 단위로 스캔해 가장 보수적인(엄격한) 값을 취한다**: 한 행이라도 위반이면 위반.
 *   행 수/위치 가정을 하지 않으므로 1행/N행 어느 쪽이든 안전하다. 원시 행은 `rows`로 그대로 반환해
 *   호출자가 행별 사유를 표시할 수 있게 한다.
 */
const FLAG_HIT = '1'; // §5.2/§5.3: 위반 시 '1'. ⚠ 미판정 행은 null 실측(위 주석) — '0'만 오지 않는다.
const isFlagged = (v) => String(v ?? '').trim() === FLAG_HIT;

/** 여러 행의 ProcType 중 가장 엄격한 값(BLOCK > WARN > PASS)을 고른다. 값이 없으면 null. */
const PROC_TYPE_SEVERITY = { [PROC_TYPE.PASS]: 0, [PROC_TYPE.WARN]: 1, [PROC_TYPE.BLOCK]: 2 };
function strictestProcType(rows) {
  let picked = null;
  let pickedRank = -1;
  for (const r of rows) {
    const raw = r?.ProcType;
    if (raw === undefined || raw === null || raw === '') continue;
    const n = Number(raw);
    if (!Number.isFinite(n)) continue;
    // 미지 코드(환경설정 드리프트)는 severity 사전에 없다 — 조용히 버리지 않고 최소 순위로 채택해
    // 값 자체는 호출자에게 전달한다(정직 우선: 모르는 코드를 PASS로 위장하지 않는다).
    const rank = PROC_TYPE_SEVERITY[n] ?? 0;
    if (rank > pickedRank) {
      picked = n;
      pickedRank = rank;
    }
  }
  return picked;
}

/**
 * 점프조회 — BOMHub(2003497)에서 선택된 BOM 행 키(BomOrderSeq/BomOrderSerl) → 거래명세서 라인 payload.
 * T1 §6: `evdm_SPDPBOMInvoiceItemJumpQuery`, 다중행 `DataBlock2`(`_SCAOpenXmlToTemp`) @2002876,
 * **실사용 키는 `BomOrderSeq`/`BomOrderSerl` 2개뿐**(WITH 스키마는 246열이지만 SP가 소비하는 건 2개
 * — 불필요 필드를 주입하지 않는다). 읽기전용 ✅(§6: DML 2건 모두 `INSERT INTO #ItemPrice`).
 *
 * `pickJumpColumns`가 §6.1 실방출 27열 선별 + dup-column 접기를 담당한다
 * (§6.1: 최종 SELECT 28항목 중 `Mat.Spec`이 2회 등장 → mssql이 `Spec`을 배열로 반환).
 *
 * keys: {bomOrderSeq, bomOrderSerl}[] — 비어있거나 배열이 아니면 SP 호출 없이 빈 배열 반환
 * (불필요한 EXEC 방지, puPoReq.jumpQuery와 동일 원칙).
 */
export async function jumpQuery(pool, { keys }) {
  if (!Array.isArray(keys) || keys.length === 0) return [];
  const dataRows = keys.map((k) => ({
    BomOrderSeq: k.bomOrderSeq,
    BomOrderSerl: k.bomOrderSerl,
  }));
  const rows = await execQuerySpRows(pool, 'evdm_SPDPBOMInvoiceItemJumpQuery', dataRows);
  return rows.map(pickJumpColumns);
}

/**
 * 단건 조회 — InvoiceSeq로 헤더+라인 2회 호출(T1 §9: 2002821 조회는 **InvoiceSeq 단건 로딩**이지
 * 목록검색이 아니다 — 표준 목록 SP 미발견). 두 SP 모두 `.206` DML-0 확정(§9.4).
 *
 * ★ **ord2 Lua `CopyDataBlock(DataBlock1→DataBlock2)` 재현**: 데스크톱 조회 체인은
 *   ord1 `_SSLInvoiceQuery`(입력 `DataBlock1`) → ord2 Lua가 `DataBlock1`을 `DataBlock2`로 **복사**
 *   → ord3 `_SSLInvoiceItemQuery`(입력 `DataBlock2`)로 흐른다. 즉 **라인 SP도 같은 `InvoiceSeq`
 *   하나를 받되 블록 이름만 다르다.** 웹은 화이트리스트가 SP별 block을 보유하므로
 *   (`_SSLInvoiceQuery`→`DataBlock1` / `_SSLInvoiceItemQuery`→`DataBlock2`, 둘 다 @2328)
 *   **양쪽에 `{InvoiceSeq}`를 그대로 넘기면 각각 올바른 블록으로 실린다** — Lua 복사가 자동 재현된다.
 *
 * ⚠ ord5 `_SCOMSourceDailyQuery`(@3181)는 **호출하지 않는다**: 이는 **진행연결(From/To 원천 추적)
 *   표시 전용**이며 본 함수의 계약(헤더+라인)에 불필요하다. 화이트리스트에는 등록돼 있으므로
 *   (T2b §9.4) 진행연결 UI가 실제로 필요해질 때 별도 함수로 추가할 것 — YAGNI.
 *
 * @returns {Promise<{header: object|null, items: object[]}>}
 */
export async function queryInvoiceDoc(pool, { invoiceSeq }) {
  const headerRows = await execQuerySp(pool, '_SSLInvoiceQuery', { InvoiceSeq: invoiceSeq });
  const itemRows = await execQuerySp(pool, '_SSLInvoiceItemQuery', { InvoiceSeq: invoiceSeq });
  return {
    header: headerRows[0] ?? null,
    items: itemRows,
  };
}

/**
 * 사전통제 ① 여신한도 — `_SSLCustCreditLimitCheck`(§5.2, `DataBlock1` @39, 10열).
 * 읽기전용 ✅(§5.2: DML 19건 전부 `#temp`, 전이 호출 `_SCOMEnvR`/`_SCOMProgressTracking`까지 완주).
 *
 * ★ **화면 m3 ex3의 리네임을 재현한다 — 단 사본에만**(원본 `header` 객체는 절대 변형하지 않는다):
 *   · `StdDate`   ← `header.InvoiceDate`   (§5.2 "InvoiceDate→StdDate")
 *   · `SourceSeq` ← `header.InvoiceSeq`    (§5.2 "InvoiceSeq→SourceSeq"). 신규(미채번) 건은
 *                                           `InvoiceSeq`가 아직 없으므로 `0`으로 — SP는 이 값을
 *                                           "자기 자신 제외" 용도로만 쓴다(§5.2 L178 주석 참조).
 *   · `PgmType`   := `'I'`                 (§5.2 — 'O'면 수주(@ProcOrder), 'I'면 명세서(@ProcInv))
 *   · `Amt`       ← `totalAmt`             (§5.2 "Amt=fltTotAmt" = 화면 합계)
 *   그 외 `BizUnit`/`CustSeq`/`CurrSeq`는 header 원문 케이싱 그대로.
 * ⚠ §5.2 입력 필드 목록(`BizUnit, StdDate, CustSeq, CurrSeq, Amt, PgmType, SourceSeq`) **외의 키는
 *   싣지 않는다** — 블록이 10열뿐이라 스키마 밖 필드는 OPENXML이 무시하지만, 계약을 좁게 유지한다.
 *
 * @returns {Promise<{procType: number|null, isOverCredit: boolean, rows: object[]}>}
 *   `isOverCredit` = §5.2 출력 `IsOverCredit`('0' 기본 → 초과 시 '1'). 판정 추출 규칙은 상단 주석 참조.
 */
export async function precheckCredit(pool, { header, totalAmt }) {
  const h = header ?? {};
  const fields = {
    BizUnit: h.BizUnit,
    StdDate: h.InvoiceDate, // ★ 리네임(사본) — 원본 header 불변
    CustSeq: h.CustSeq,
    CurrSeq: h.CurrSeq,
    Amt: totalAmt,
    PgmType: 'I', // ★ 명세서 고정(§5.2)
    SourceSeq: h.InvoiceSeq ?? 0, // ★ 리네임(사본) — 미채번 신규는 0
  };
  const rows = await execQuerySp(pool, '_SSLCustCreditLimitCheck', fields);
  return {
    procType: strictestProcType(rows),
    isOverCredit: rows.some((r) => isFlagged(r?.IsOverCredit)),
    rows,
  };
}

/**
 * 사전통제 ② 최저판매가 — `_SSLItemMinPriceCheck`(§5.3, `DataBlock2` @5640, 13열, 다중행).
 * 읽기전용 ✅(§5.3: DML 4건 전부 `UPDATE #TSLItemMinPrice`, 호출 SP는 `_SCAOpenXmlToTemp`/`_SCOMEnvR`뿐).
 *
 * 화면 m3 ex9가 `CurrSeq`/`PgmType='I'`를 공급한다(§5.3) — 라인에는 통화가 없으므로 헤더 통화를
 * 인자로 받아 전 행에 브로드캐스트한다. `sourceSeq`(=`InvoiceSeq`)도 동일(미채번 신규는 0).
 * ⚠ §5.3 입력 필드(`ItemSeq, UnitSeq, CurrSeq, Price, MinPrice, OptionSeq, UMEtcOutKind, IsGift,
 *   PgmType, SourceSeq`) 외의 키는 싣지 않는다. 라인 원본은 변형하지 않는다(사본 구성).
 * ⚠ `MinPrice`/`OptionSeq`/`IsGift`는 점프SP 미방출이며 UI 공급원도 아직 없다 — 값이 있으면 싣고
 *   없으면 키 자체를 생략해 SP의 `#temp` 디폴트/`ISNULL` 처리에 위임한다(근거 없는 상수 주입 금지).
 *
 * @returns {Promise<{procType: number|null, isMinPrice: boolean, rows: object[]}>}
 *   `isMinPrice` = §5.3 출력 `IsMinPrice`('0' 기본 → 미달 시 '1'). 한 행이라도 미달이면 true.
 */
export async function precheckMinPrice(pool, { items, currSeq, sourceSeq }) {
  if (!Array.isArray(items) || items.length === 0) {
    return { procType: null, isMinPrice: false, rows: [] };
  }
  const dataRows = items.map((it) => {
    const row = {
      ItemSeq: it?.ItemSeq,
      UnitSeq: it?.UnitSeq,
      CurrSeq: currSeq, // ★ m3 ex9 공급(§5.3) — 라인엔 없는 헤더 통화
      Price: it?.Price,
      UMEtcOutKind: it?.UMEtcOutKind,
      PgmType: 'I', // ★ 명세서 고정(§5.3)
      SourceSeq: sourceSeq ?? 0,
    };
    // 공급원이 확정되지 않은 선택 필드는 값이 있을 때만 싣는다(§5.3 입력 목록 내에서만).
    for (const k of ['MinPrice', 'OptionSeq', 'IsGift']) {
      const v = it?.[k];
      if (v !== undefined && v !== null && v !== '') row[k] = v;
    }
    return row;
  });
  const rows = await execQuerySpRows(pool, '_SSLItemMinPriceCheck', dataRows);
  return {
    procType: strictestProcType(rows),
    isMinPrice: rows.some((r) => isFlagged(r?.IsMinPrice)),
    rows,
  };
}
