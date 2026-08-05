// /scm/label-print — 라벨출력(2002696) 웹 전환. **거래명세서_SCM 브랜치 1종으로 범위 축소**.
//
// 근거: docs/scm-web/probes/label_print_contract.md (probe + 범위 재확정, 2026-08-05)
//   원화면은 12개 InOutType 브랜치를 갖는 **점프 전용** 화면이고, 조회 SP 출력에는
//   거래처 식별자가 하나도 없다(CustSeq 본문 0회) → enforceCustScope 를 쓸 수 없다.
//   웹에 점프 원천이 있는 브랜치는 **2000117012 거래명세서_SCM** 하나뿐이며,
//   그 원천 테이블 EVDM_TPUDealStatementFSCM 이 CustSeq 를 가지므로 **소유 선검증**으로 스코핑이 성립한다.
//
// 파이프라인: 소유 선검증 → …LabelPrintQuery(조회) → …LabelPrint(라벨 전개) → 브라우저 인쇄
import sql from 'mssql';
import { execQuerySp, execQuerySpRows } from '../ksXml.mjs';

export const LABEL_PGM_SEQ = 2002696;
/** 거래명세서_SCM. 이 값 외의 InOutType 은 지원하지 않는다(스코핑 불가 — 판정문 §3). */
export const INOUT_TYPE_DEAL_SCM = 2000117012;

/**
 * ★소유 선검증 — 이 화면의 **유일한** 스코핑 수단.
 *
 * 조회 SP 는 `Seq` 가 아니라 그 Seq 가 속한 **`DealNo` 전체 행**을 반환한다:
 *   `AND A.DealNo = (SELECT TOP 1 DealNo FROM … WHERE Seq = @InOutSeq)`
 * 따라서 검증도 **DealNo 단위**여야 한다. Seq 한 건의 CustSeq 만 보고 통과시키면
 * 그 명세서에 섞인 타사 행이 그대로 나간다.
 *
 * ⚠ 혼재는 가설이 아니라 실재한다 — `.206` 실측 **274,755개 DealNo 중 11개**가 복수 거래처를 갖는다
 *   (최대 3개 거래처/8행). 드물다고 무시하면 그 11건에서 정확히 유출이 난다.
 *   그래서 혼재 DealNo 는 **협력사에게 거부**한다(사내는 원화면과 동일하게 통과).
 */
export async function resolveDealOwnership(pool, seq, companySeq = 1) {
  const n = Number(seq);
  if (!Number.isInteger(n) || n <= 0) return null;
  const head = await pool.request()
    .input('c', sql.Int, companySeq).input('s', sql.Int, n)
    .query('SELECT TOP 1 DealNo FROM dbo.EVDM_TPUDealStatementFSCM WHERE CompanySeq=@c AND Seq=@s');
  const dealNo = head.recordset[0]?.DealNo;
  if (dealNo == null) return null;
  const owners = await pool.request()
    .input('c', sql.Int, companySeq).input('d', sql.NVarChar(50), dealNo)
    .query(`SELECT DISTINCT CustSeq FROM dbo.EVDM_TPUDealStatementFSCM
             WHERE CompanySeq=@c AND DealNo=@d`);
  return { seq: n, dealNo: String(dealNo).trim(), custSeqs: owners.recordset.map((r) => Number(r.CustSeq)) };
}

/** 통과면 null, 막으면 사유 문자열. 사내(custSeq=0)는 원화면과 동일하게 전량 허용. */
export function checkDealScope(ownership, scope) {
  if (!ownership) return '해당 거래명세서를 찾을 수 없습니다';
  if (!scope || !Number.isInteger(scope.custSeq)) return '세션이 유효하지 않습니다';
  if (scope.custSeq === 0) return null;
  const own = ownership.custSeqs;
  if (own.length !== 1) return '해당 거래명세서를 찾을 수 없습니다'; // 혼재 — 존재 사실도 흘리지 않는다
  if (own[0] !== scope.custSeq) return '해당 거래명세서를 찾을 수 없습니다';
  return null;
}

/** 조회 봉투 4필드 (.206 원문 OPENXML WITH 절). InOutType 은 서버가 고정한다. */
export function buildLabelQueryFields(seq) {
  return {
    InOutType: INOUT_TYPE_DEAL_SCM,
    InOutSeq: Number(seq) || 0,
    BizUnit: 0,
    LocationNo: '',
  };
}

export async function queryLabelRows(pool, session, seq) {
  return execQuerySp(pool, 'EVDM_SPDLabelPrintQuery', buildLabelQueryFields(seq), {
    companySeq: Number(session.companySeq) || 1,
    userSeq: Number(session.userSeq) || 0,
  });
}

/** 원화면 체크박스 8종 — `_TCAPgmControls` 실측 결과 **전부 기본 해제**(DefaultValue=''). */
export const LABEL_FLAG_KEYS = ['isOtherItemNo', 'isOldItemNo', 'isUseEA', 'isOrigin',
  'isLocation', 'isLocationNo', 'isClass', 'isPrintDate'];

export function normalizeFlags(input) {
  const f = input ?? {};
  const out = {};
  for (const k of LABEL_FLAG_KEYS) out[k] = f[k] === true || f[k] === '1' || f[k] === 'true';
  return out;
}

/**
 * 출력 SP 봉투 구성 — **클라이언트가 행을 만들지 않는다.**
 * 서버가 조회 결과에서 만들고, 클라이언트는 행 인덱스별 라벨 장수(qty)와 플래그만 준다.
 * (임의 행을 출력 SP 에 주입할 수 없게 하기 위한 설계다.)
 *
 * ★출력 SP 가 참조하는 컬럼은 **전부 채워야 한다.** 봉투에 없는 필드는 `_SCAOpenXmlToTemp` 가
 *   임시테이블 컬럼으로 만들지 않아 SP 가 `Invalid column name` 으로 죽는다.
 * ★거래명세서_SCM 브랜치는 창고/원산지/구품번을 출력하지 않는다(WHSeq=0, WHName='').
 *   해당 플래그를 켜도 빈 값이 나오는 것이 **원본 동작**이다 — 웹이 임의로 채우지 않는다.
 */
export function buildPrintRows(rows, flags, qtyByIndex) {
  const f = normalizeFlags(flags);
  const b = (v) => (v ? '1' : '0');
  const q = qtyByIndex ?? {};
  return rows.map((r, i) => {
    const raw = Number(q[i]);
    const qty = Number.isInteger(raw) && raw > 0 ? Math.min(raw, 999) : 1;
    return {
      DataSeq: i + 1,
      Qty: qty,                       // 라벨 장수 — 출력 SP 가 이 수만큼 CURSOR 로 행을 복제한다
      ItemSeq: r.ItemSeq ?? 0,
      ItemNo: r.ItemNo ?? '',
      ItemName: r.ItemName ?? '',
      OldItemNo: '',                  // 이 브랜치는 미출력
      UnitName: r.UnitName ?? '',
      InQty: r.InQty ?? 0,
      PrintQty: 0,                    // 0 이면 출력 SP 가 InQty 를 쓴다(원본 L74)
      OriginName: '',                 // 이 브랜치는 미출력
      WHName: r.WHName ?? '',
      LocationNo: '',                 // 이 브랜치는 미출력
      ItemClassName: r.ItemClassName ?? '',
      IsOtherItemNo: b(f.isOtherItemNo),
      IsOldItemNo: b(f.isOldItemNo),
      IsUseEA: b(f.isUseEA),
      IsOrigin: b(f.isOrigin),
      IsLocation: b(f.isLocation),
      IsLocationNo: b(f.isLocationNo),
      IsClass: b(f.isClass),
      IsPrintDate: b(f.isPrintDate),
    };
  });
}

/** 라벨 전개 — 원본 SP 를 그대로 호출한다(타이포스 하드코딩 조인을 보존하기 위해). */
export async function expandLabels(pool, printRows) {
  if (!printRows.length) return [];
  return execQuerySpRows(pool, 'EVDM_SPDLabelPrint', printRows);
}
