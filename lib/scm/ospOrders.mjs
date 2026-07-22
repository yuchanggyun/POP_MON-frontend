// /scm/osp-orders — 외주발주조회_evdm(2000080, 구 SCM 작업지시조회) 웹 전환 (조회부).
// 원화면 조회 SP evdm_SSCMSFCWorkOrderQuery 직접 EXEC (docs/scm-web/probes/osp_orders_contract.md).
// CustSeq는 scope 산출값만 + enforceCustScope 앱 필터 일괄 (SP 필터 신뢰 안 함 — P1 T8 교훈).
import { execQuerySp } from '../ksXml.mjs';
import { enforceCustScope } from './scope.mjs';

const YMD = /^\d{8}$/;
const NUM = /^\d+$/;
const cleanText = (v, max = 100) => (typeof v === 'string' ? v.slice(0, max) : '');
const cleanYmd = (v) => (typeof v === 'string' && YMD.test(v) ? v : '');
const cleanNum = (v) => (typeof v === 'string' && NUM.test(v) ? v : '');

export function buildOspOrderFields(filters, scope) {
  const f = filters ?? {};
  return {
    WorkOrderDate: cleanYmd(f.dateFr),
    WorkOrderDateTo: cleanYmd(f.dateTo),
    ProgStatus: cleanNum(f.progStatus),
    FactUnit: cleanNum(f.factUnit),
    GoodItemNo: cleanText(f.goodItemNo),
    GoodItemName: cleanText(f.goodItemName, 200),
    WorkOrderNo: cleanText(f.workOrderNo, 20),
    CustSeq: scope.custSeq,
  };
}

// 동명 중복 컬럼(배열 병합) 표시 정규화 — 전 요소 동일하면 스칼라로, 불일치면 원본 유지(정보 보존).
export function normalizeDupColumns(rows) {
  return rows.map((r) => {
    const out = {};
    for (const [k, v] of Object.entries(r)) {
      out[k] = (Array.isArray(v) && v.length > 0 && v.every((x) => String(x) === String(v[0]))) ? v[0] : v;
    }
    return out;
  });
}

export async function queryOspOrders(pool, session, filters, scope) {
  const fields = buildOspOrderFields(filters, scope);
  const rows = await execQuerySp(pool, 'evdm_SSCMSFCWorkOrderQuery', fields, {
    companySeq: Number(session.companySeq) || 1,
    userSeq: Number(session.userSeq) || 0,
  });
  return normalizeDupColumns(enforceCustScope(rows, scope));
}
