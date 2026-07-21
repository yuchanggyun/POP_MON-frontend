// /scm/prod-results — 생산실적조회 (표준화면 1016 FrmPDSFCWorkReportList, SCM 외주발주 그룹) 웹 전환.
// 원화면 조회 SP _SPDSFCWorkReportQuery 직접 EXEC (docs/scm-web/probes/pilot_contracts.md).
// 봉투 29필드 중 노출 5필터+CustSeq만 전송 — OPENXML 누락 필드는 NULL(무필터), Task 7 게이트에서 검증.
import { execQuerySp } from '../ksXml.mjs';
import { enforceCustScope } from './scope.mjs';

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
