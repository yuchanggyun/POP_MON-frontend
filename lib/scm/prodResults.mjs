// /scm/prod-results — 생산실적조회 (표준화면 1016 FrmPDSFCWorkReportList, SCM 외주발주 그룹) 웹 전환.
// 원화면 조회 SP _SPDSFCWorkReportQuery 직접 EXEC (docs/scm-web/probes/pilot_contracts.md).
// 봉투 29필드 중 노출 5필터+CustSeq만 전송 — OPENXML 누락 필드는 NULL(무필터), Task 7 게이트에서 검증.
import { execQuerySp } from '../ksXml.mjs';

const YMD = /^\d{8}$/;
const cleanText = (v, max = 100) => (typeof v === 'string' ? v.slice(0, max) : '');
const cleanYmd = (v) => (typeof v === 'string' && YMD.test(v) ? v : '');

export function buildProdResultFields(filters, scope) {
  const f = filters ?? {};
  return {
    WorkDate: cleanYmd(f.dateFr),
    WorkDateTo: cleanYmd(f.dateTo),
    GoodItemNo: cleanText(f.goodItemNo),
    GoodItemName: cleanText(f.goodItemName, 200),
    WorkOrderNo: cleanText(f.workOrderNo, 20),
    CustSeq: scope.custSeq,
  };
}

// SP CustSeq 필터 무효 실측(docs/scm-web/probes/pilot_prod_equiv.md) — 앱 레이어에서 강제.
// forced 여부와 무관하게 custSeq≠0이면 해당 거래처 행만 통과 (사내가 특정 거래처 필터를 걸어도 동일 적용).
export function enforceCustScope(rows, scope) {
  if (!scope || !Number.isInteger(scope.custSeq)) throw new Error('scope.custSeq 필요');
  if (scope.custSeq === 0) return rows;
  return rows.filter((r) => Number(r?.CustSeq) === scope.custSeq);
}

export async function queryProdResults(pool, session, filters, scope) {
  const fields = buildProdResultFields(filters, scope);
  return enforceCustScope(
    await execQuerySp(pool, '_SPDSFCWorkReportQuery', fields, {
      companySeq: Number(session.companySeq) || 1,
      userSeq: Number(session.userSeq) || 0,
    }),
    scope,
  );
}
