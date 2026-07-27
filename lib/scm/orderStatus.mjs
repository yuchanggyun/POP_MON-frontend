// /scm/order-status — 수주진행현황(협력사)_evdm(2001358) 웹 전환.
// 조회 SP EVDM_SSLOrderRegQuery (svc 2000954.m4 직결SP형) — docs/scm-web/probes/rest6_screens_survey.md.
// 봉투는 /scm/orders(11필드)에서 PONo가 빠진 10필드. 스코핑은 A형(봉투 신뢰) —
// SP 필터가 런타임 유효해도 enforceCustScope 앱 필터를 일괄 적용한다(P1 T8 교훈).
import { execQuerySp } from '../ksXml.mjs';
import { enforceCustScope } from './scope.mjs';

const YMD = /^\d{8}$/;
const NUM = /^\d+$/;
const cleanText = (v, max = 100) => (typeof v === 'string' ? v.slice(0, max) : '');
const cleanYmd = (v) => (typeof v === 'string' && YMD.test(v) ? v : '');
const cleanNum = (v) => (typeof v === 'string' && NUM.test(v) ? v : '');

/** 봉투 10필드 (probe 실측 — orders와 달리 PONo 없음) */
export function buildOrderStatusFields(filters, scope) {
  const f = filters ?? {};
  return {
    FrDate: cleanYmd(f.dateFr),
    ToDate: cleanYmd(f.dateTo),
    ItemName: cleanText(f.itemName, 400),
    ItemNo: cleanText(f.itemNo, 200),
    Spec: cleanText(f.spec, 200),
    DeptName: cleanText(f.deptName, 200),
    WHName: cleanText(f.whName, 200),
    DelvStatus: cleanNum(f.delvStatus),
    CustSeq: scope.custSeq,        // 요청값 무시 — scope 산출값만
    OrderC: cleanNum(f.orderC),
  };
}

/** 날짜 미지정은 전기간 스캔(사내 1년만도 211,813행/25.7s) — 서버에서 필수화 */
export function validateOrderStatusFilters(filters) {
  const f = filters ?? {};
  if (!cleanYmd(f.dateFr) || !cleanYmd(f.dateTo)) return '납기일 시작/종료를 YYYYMMDD로 입력하세요.';
  if (cleanYmd(f.dateFr) > cleanYmd(f.dateTo)) return '납기일 시작이 종료보다 늦습니다.';
  return null;
}

// 행수 상한 없음(orders 설계결정 2와 동일 방침) — total은 항상 rows.length와 일치한다.
export async function queryOrderStatus(pool, session, filters, scope) {
  const fields = buildOrderStatusFields(filters, scope);
  const rows = await execQuerySp(pool, 'EVDM_SSLOrderRegQuery', fields, {
    companySeq: Number(session.companySeq) || 1,
    userSeq: Number(session.userSeq) || 0,
  });
  return enforceCustScope(rows, scope);
}
