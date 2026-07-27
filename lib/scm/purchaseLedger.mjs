// /scm/purchase-ledger — 매입장(협력사)_evdm(2001278) 웹 전환.
// 조회 SP EVDM_SSLInvoiceItemInfoQuery (svc 2001710.m1 직결SP형, 거래명세서정보(협력사)).
//
// ★스코핑 B형 — 원화면에 결함이 있는 화면이다(docs/scm-web/probes/purchase_ledger_contract.md §3):
// SP는 `IF _TCAUser.CustSeq <> 0` 일 때만 세션값으로 덮어쓰는데, 실사용 협력사 803계정은
// 외주계약형이라 `_TCAUser.CustSeq = 0` → 덮어쓰기가 발동하지 않고 봉투값이 그대로 쓰인다.
// 웹은 resolveCustScope(외주계약형까지 해석)가 산출한 값을 서버측에서 강제 주입하므로 안전하다.
import { execQuerySp } from '../ksXml.mjs';
import { enforceCustScope } from './scope.mjs';

const YMD = /^\d{8}$/;
const NUM = /^\d+$/;
const cleanText = (v, max = 100) => (typeof v === 'string' ? v.slice(0, max) : '');
const cleanYmd = (v) => (typeof v === 'string' && YMD.test(v) ? v : '');
const cleanNum = (v) => (typeof v === 'string' && NUM.test(v) ? v : '');

/**
 * 봉투 21필드 (OPENXML WITH 괄호균형 육안 판독 확정).
 * ★IsDelvCfm은 '0' 고정 — 빈값이면 SP가 조용히 0행을 반환한다(probe §2 실측:
 *   '' → 0행 / '0' → 16,402행). L535가 `X AND Y OR Z` 우선순위라 빈값은 사실상 전건 탈락.
 */
export function buildPurchaseLedgerFields(filters, scope) {
  const f = filters ?? {};
  return {
    BizUnit: cleanNum(f.bizUnit),
    InvoiceDateFr: cleanYmd(f.dateFr),
    InvoiceDateTo: cleanYmd(f.dateTo),
    UMOutKind: cleanNum(f.outKind),
    InvoiceNo: cleanText(f.invoiceNo, 20),
    DeptSeq: cleanNum(f.deptSeq),
    EmpSeq: cleanNum(f.empSeq),
    CustSeq: scope.custSeq,          // 요청값 무시 — scope 산출값만
    CustNo: cleanText(f.custNo, 20),
    ItemSeq: cleanNum(f.itemSeq),
    ItemNo: cleanText(f.itemNo, 30),
    PJTName: cleanText(f.pjtName),
    PJTNo: cleanText(f.pjtNo),
    WBSName: cleanText(f.wbsName),
    SMProgressType: cleanNum(f.progressType),
    SourceTableSeq: cleanNum(f.sourceTableSeq),
    SourceNo: cleanText(f.sourceNo, 30),
    SourceRefNo: cleanText(f.sourceRefNo, 30),
    SMExpKind: cleanNum(f.expKind),
    IsDelvCfm: '0',                  // ★고정 (위 주석)
    WHSeq: cleanNum(f.whSeq),
  };
}

/** 날짜 필수 — 다른 SCM 화면과 동일 방침 */
export function validatePurchaseLedgerFilters(filters) {
  const f = filters ?? {};
  if (!cleanYmd(f.dateFr) || !cleanYmd(f.dateTo)) return '전표일자 시작/종료를 YYYYMMDD로 입력하세요.';
  if (cleanYmd(f.dateFr) > cleanYmd(f.dateTo)) return '전표일자 시작이 종료보다 늦습니다.';
  return null;
}

export async function queryPurchaseLedger(pool, session, filters, scope) {
  const fields = buildPurchaseLedgerFields(filters, scope);
  const rows = await execQuerySp(pool, 'EVDM_SSLInvoiceItemInfoQuery', fields, {
    companySeq: Number(session.companySeq) || 1,
    userSeq: Number(session.userSeq) || 0,
  });
  return enforceCustScope(rows, scope);
}
