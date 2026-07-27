// /scm/sales-ledger — 매출장(협력사)_evdm(2001277) 웹 전환.
// 조회 SP EVDM_SPUDelvInItemListQuery (svc 2001711.m1 직결SP형, 구매입고 조회).
// 스코핑 A형(봉투 신뢰, `@CustSeq=0 OR M.CustSeq=@CustSeq`) + CustSeq 출력 있음
// → enforceCustScope 그대로 적용. SP 필터가 유효해도 앱 필터는 일괄 적용(P1 T8 교훈).
import { execQuerySp } from '../ksXml.mjs';
import { enforceCustScope } from './scope.mjs';

const YMD = /^\d{8}$/;
const NUM = /^\d+$/;
const cleanText = (v, max = 100) => (typeof v === 'string' ? v.slice(0, max) : '');
const cleanYmd = (v) => (typeof v === 'string' && YMD.test(v) ? v : '');
const cleanNum = (v) => (typeof v === 'string' && NUM.test(v) ? v : '');

/** 봉투 20필드 (OPENXML WITH 괄호균형 육안 판독 확정 — 자동 파서 결과는 신뢰 불가) */
export function buildSalesLedgerFields(filters, scope) {
  const f = filters ?? {};
  return {
    DelvInDateFr: cleanYmd(f.dateFr),
    DelvInDateTo: cleanYmd(f.dateTo),
    CustSeq: scope.custSeq,            // 요청값 무시 — scope 산출값만
    ItemNo: cleanText(f.itemNo),
    PONo: cleanText(f.poNo, 12),
    SMAssetKind: cleanNum(f.assetKind),
    SMImpType: cleanNum(f.impType),
    DelvInNo: cleanText(f.delvInNo, 12),
    ItemName: cleanText(f.itemName, 200),
    WHSeq: cleanNum(f.whSeq),
    PJTName: cleanText(f.pjtName, 60),
    PJTNo: cleanText(f.pjtNo, 40),
    BizUnit: cleanNum(f.bizUnit),
    DeptSeq: cleanNum(f.deptSeq),
    EmpSeq: cleanNum(f.empSeq),
    SMDelvInType: cleanNum(f.delvInType),
    DelvNo: cleanText(f.delvNo, 12),
    TopUnitName: cleanText(f.topUnitName, 200),
    TopUnitNo: cleanText(f.topUnitNo, 200),
    Spec: cleanText(f.spec, 200),
  };
}

/** 날짜 필수 — 사내 1년만도 170,689행/41.8s (다른 SCM 화면과 동일 방침) */
export function validateSalesLedgerFilters(filters) {
  const f = filters ?? {};
  if (!cleanYmd(f.dateFr) || !cleanYmd(f.dateTo)) return '입고일자 시작/종료를 YYYYMMDD로 입력하세요.';
  if (cleanYmd(f.dateFr) > cleanYmd(f.dateTo)) return '입고일자 시작이 종료보다 늦습니다.';
  return null;
}

export async function querySalesLedger(pool, session, filters, scope) {
  const fields = buildSalesLedgerFields(filters, scope);
  const rows = await execQuerySp(pool, 'EVDM_SPUDelvInItemListQuery', fields, {
    companySeq: Number(session.companySeq) || 1,
    userSeq: Number(session.userSeq) || 0,
  });
  return enforceCustScope(rows, scope);
}
