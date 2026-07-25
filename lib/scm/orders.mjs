// /scm/orders — 수주조회(협력사)_evdm(2000937) 웹 전환 (조회부).
// 원화면 조회 SP EVDM_SPUORDPOListDQuery 직접 EXEC (docs/scm-web/probes/orders_contract.md).
// CustSeq는 scope 산출값만 + enforceCustScope 앱 필터 일괄 (SP 필터가 실측상 유효해도 적용 — P1 T8 교훈).
import { execQuerySp } from '../ksXml.mjs';
import { enforceCustScope } from './scope.mjs';

const YMD = /^\d{8}$/;
const NUM = /^\d+$/;
const cleanText = (v, max = 100) => (typeof v === 'string' ? v.slice(0, max) : '');
const cleanYmd = (v) => (typeof v === 'string' && YMD.test(v) ? v : '');
const cleanNum = (v) => (typeof v === 'string' && NUM.test(v) ? v : '');

/** 봉투 11필드 (probe §2 OPENXML WITH 실측과 1:1). 요소명 대소문자는 WITH 선언 그대로여야 한다. */
export function buildOrderFields(filters, scope) {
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
    // 클라이언트 요청값은 쓰지 않는다 — scope 산출값만 (스펙 §4, probe §4-3).
    CustSeq: scope.custSeq,
    OrderC: cleanNum(f.orderC),
    PONo: cleanText(f.poNo, 100),
  };
}

/**
 * 날짜 필수 — 미지정은 전기간 스캔(probe §5: 66,053행/228.9s)이라 서버에서 거부한다.
 * 원화면은 빈 날짜를 허용하나 웹은 의도적으로 다르다(계획 설계결정 1, 사용자 확정 2026-07-26).
 * @returns {string|null} 오류 메시지 또는 null(정상)
 */
export function validateOrderFilters(filters) {
  const f = filters ?? {};
  if (!cleanYmd(f.dateFr) || !cleanYmd(f.dateTo)) return '납기일 시작/종료를 YYYYMMDD로 입력하세요.';
  if (cleanYmd(f.dateFr) > cleanYmd(f.dateTo)) return '납기일 시작이 종료보다 늦습니다.';
  return null;
}

// 행수 상한 없음(설계결정 2, 사용자 확정) — 반환 건수는 절단하지 않으므로 total은 항상 rows.length와 일치한다.
export async function queryOrders(pool, session, filters, scope) {
  const fields = buildOrderFields(filters, scope);
  const rows = await execQuerySp(pool, 'EVDM_SPUORDPOListDQuery', fields, {
    companySeq: Number(session.companySeq) || 1,
    userSeq: Number(session.userSeq) || 0,
  });
  return enforceCustScope(rows, scope);
}
