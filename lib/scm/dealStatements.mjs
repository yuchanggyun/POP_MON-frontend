// /scm/deal-statements — 거래명세서현황(협력사) (2000955 FrmPUDealStatement_evdm) 웹 전환.
// 원화면 조회 SP EVDM_SPUDealStatementQuery 직접 EXEC (docs/scm-web/probes/pilot_contracts.md).
// CustSeq는 반드시 resolveCustScope 산출값만 — 클라이언트 값 직접 주입 금지(스펙 §4).
import { execQuerySp } from '../ksXml.mjs';
import { enforceCustScope } from './scope.mjs';

const YMD = /^\d{8}$/;

function cleanText(v, max = 100) {
  return typeof v === 'string' ? v.slice(0, max) : '';
}
function cleanYmd(v) {
  return typeof v === 'string' && YMD.test(v) ? v : ''; // '' → SP 기본값(19000101/99991231)
}

export function buildDealStatementFields(filters, scope) {
  const f = filters ?? {};
  return {
    ItemName: cleanText(f.itemName, 50),
    DealNo: cleanText(f.dealNo, 12),
    PONo: cleanText(f.poNo, 12),
    ItemNo: cleanText(f.itemNo, 100),
    DateFr: cleanYmd(f.dateFr),
    DateTo: cleanYmd(f.dateTo),
    CustSeq: scope.custSeq, // 스코핑 단일 지점 산출값
  };
}

export async function queryDealStatements(pool, session, filters, scope) {
  const fields = buildDealStatementFields(filters, scope);
  return enforceCustScope(
    await execQuerySp(pool, 'EVDM_SPUDealStatementQuery', fields, {
      companySeq: Number(session.companySeq) || 1, // IF @CompanySeq=5 분기 — 세션값 필수
      userSeq: Number(session.userSeq) || 0,
    }),
    scope,
  );
}
