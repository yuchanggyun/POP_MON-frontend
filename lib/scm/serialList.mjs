// /scm/serial-list — 거래명세서 SerialNo 조회(2003134) 웹 전환.
// 원본 EVDM_SPUDealStatementFSCMSerialList는 CustSeq를 출력하지 않아 앱 필터가 불가 →
// 출력 1컬럼만 추가한 웹 사본 SP를 EXEC한다 (docs/scm-web/probes/serial_list_contract.md §2·§5).
import { execQuerySp } from '../ksXml.mjs';
import { enforceCustScope } from './scope.mjs';

const YMD = /^\d{8}$/;
const cleanText = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const cleanYmd = (v) => (typeof v === 'string' && YMD.test(v) ? v : '');

/**
 * 봉투 7필드 (probe §1 OPENXML WITH 실측과 1:1).
 * ★원본 결함(§1): SP는 @ItemName을 파싱만 하고 WHERE에 쓰지 않으며, @ItemNo를 D.ItemName에
 * 비교한다. 즉 "품번" 입력이 실제로는 품명에 매칭된다. 원본 충실 원칙상 SP는 고치지 않고,
 * 사용자 입력 `itemName`을 봉투의 ItemNo 자리에 싣는다(= 화면 라벨과 실동작을 일치시킨다).
 * 봉투의 ItemName은 무효 필드라 항상 빈 값으로 보낸다.
 */
export function buildSerialFields(filters, scope) {
  const f = filters ?? {};
  return {
    ItemName: '',                              // SP가 쓰지 않는 죽은 필드 — 항상 공란
    DealNo: cleanText(f.dealNo, 12),
    SerialNo: cleanText(f.serialNo, 50),
    ItemNo: cleanText(f.itemName, 100),        // ★품명 검색이 여기로 간다(위 주석)
    DateFr: cleanYmd(f.dateFr),
    DateTo: cleanYmd(f.dateTo),
    CustSeq: scope.custSeq,                    // 요청값 무시 — scope 산출값만
  };
}

/** 날짜 미지정 시 SP가 1900~9999로 채워 전기간 스캔이 된다(probe §1) → 서버에서 필수화. */
export function validateSerialFilters(filters) {
  const f = filters ?? {};
  if (!cleanYmd(f.dateFr) || !cleanYmd(f.dateTo)) return '명세서일자 시작/종료를 YYYYMMDD로 입력하세요.';
  if (cleanYmd(f.dateFr) > cleanYmd(f.dateTo)) return '명세서일자 시작이 종료보다 늦습니다.';
  return null;
}

export async function querySerialList(pool, session, filters, scope) {
  const fields = buildSerialFields(filters, scope);
  const rows = await execQuerySp(pool, 'EVDM_SPUDealStatementFSCMSerialList_WEB', fields, {
    companySeq: Number(session.companySeq) || 1,
    userSeq: Number(session.userSeq) || 0,
  });
  return enforceCustScope(rows, scope);
}
