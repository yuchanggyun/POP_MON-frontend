// BOMHub MRP(/bom-hub-mrp) 컬럼 정의·코드 상수·순수함수.
// 컬럼/코드값은 전부 2026-07-07 실측 (docs/erp-mrp-web/probes/agent1·4·5).
import { normalizeYmd } from './bomHubCodes.mjs';

/** 확정 콤보 — _TDAUMinor MajorSeq=2000295 (agent5 §4). value를 SerchFlag로 그대로 전송 */
export const SERCH_FLAGS = [
  { value: 2000295001, label: '전체' },
  { value: 2000295002, label: '완료' },   // IsCfm='1'
  { value: 2000295003, label: '미완료' }, // IsCfm NULL·'0'
];

/** 화면 기본값 — 스크린샷 CPT/BOOM PUMP 실측 코드 (agent5 §6) */
export const DEFAULTS = { bizUnit: 1, specSeq: 2002055, serchFlag: 2000295001 };

/**
 * EVDM_SPDBomHubMRPItemQuery 출력 33컬럼 서수 매핑 (agent1 §2 실측).
 * 16·17번째가 동명 PoQty(원본/계산) — dict 매핑 불가, 서수 접근 전제.
 * 17번째는 PoQtyCalc로 개명해 노출.
 */
export const SS3_OUT_ORDINALS = [
  'OrderSeq', 'OrderSerl', 'ItemSeq', 'ItemNo', 'ItemName', 'Spec', 'UnitSeq', 'UnitName',
  'OrderQty', 'OrderPlanQty', 'FixQty', 'StkQty', 'InQty', 'OutQty', 'AtpQty',
  'PoQty', 'PoQtyCalc', 'PurPrice', 'PurAmt', 'PurCustName', 'LeadTime', 'RevQty',
  'UserName', 'PORemark', 'IsQty', 'SumQty', 'StopQty', 'WaitQty', 'InComQty',
  'LastUserName', 'LastDateTime', 'IsCfm', 'IsCfmUserName',
];

// kind: num=수량(콤마), flag=체크(●/○), ymd=일자, text=그대로
/** SS1 MRP생성내역 — MRPQuery 출력 12컬럼 (시트 11 + Qty) */
export const SS1_COLS = [
  { key: 'IsCon', label: '사급', kind: 'flag', width: 44 },
  { key: 'OrderSeq', label: 'MRP번호', kind: 'text', width: 70 },
  { key: 'Remark', label: '비고', kind: 'edit-text', width: 120 },
  { key: 'Monthly', label: 'MRP생성월', kind: 'text', width: 70 },
  { key: 'Rev', label: 'MRP생성차수', kind: 'text', width: 60 },
  { key: 'CreateUser', label: '생성자', kind: 'text', width: 64 },
  { key: 'CreateDate', label: '생성일', kind: 'ymd', width: 84 },
  { key: 'OrderInfo', label: '수주', kind: 'text', width: 140 },
  { key: 'IsCfm', label: 'MRP확정', kind: 'edit-flag', width: 60 },
  { key: 'BizUnit', label: '사업부문', kind: 'text', width: 60 },
  { key: 'SpecSeq', label: '사양구조', kind: 'text', width: 70 },
  { key: 'Qty', label: '구매요청잔량', kind: 'num', width: 90 },
];

/** SS3 자재집계내역 — 원본 시트 30컬럼 순서 + SP 추가 출력 3(LastUserName/LastDateTime/PoQtyCalc) */
export const SS3_COLS = [
  { key: 'OrderSerl', label: '자재순번', kind: 'text', width: 60 },
  { key: 'ItemNo', label: '자재번호', kind: 'text', width: 110 },
  { key: 'ItemName', label: '자재명', kind: 'text', width: 140 },
  { key: 'Spec', label: '규격', kind: 'text', width: 110 },
  { key: 'UnitName', label: '단위', kind: 'text', width: 44 },
  { key: 'OrderQty', label: '총 소요수량', kind: 'num', width: 80 },
  { key: 'OrderPlanQty', label: '구매계획수량', kind: 'num', width: 84 },
  { key: 'FixQty', label: '구매확정수량', kind: 'edit-num', width: 84 },
  { key: 'IsCfm', label: '발주권고량 확정', kind: 'edit-flag', width: 70 },
  { key: 'IsCfmUserName', label: '발주권고량 확정자', kind: 'text', width: 80 },
  { key: 'PoQty', label: '발주권고량', kind: 'num', width: 80 },
  { key: 'AtpQty', label: '가용재고', kind: 'num', width: 80 },
  { key: 'StkQty', label: '현재고', kind: 'num', width: 80 },
  { key: 'RevQty', label: '리비전재고', kind: 'num', width: 80 },
  { key: 'InQty', label: '입고예정수량', kind: 'num', width: 84 },
  { key: 'OutQty', label: '출고예정수량', kind: 'num', width: 84 },
  { key: 'SumQty', label: '합산소요수량', kind: 'num', width: 84 },
  { key: 'StopQty', label: '구매중단수량', kind: 'num', width: 84 },
  { key: 'WaitQty', label: '미진행 수량', kind: 'num', width: 80 },
  { key: 'InComQty', label: '입고수량', kind: 'num', width: 80 },
  { key: 'PurCustName', label: '거래처', kind: 'text', width: 100 },
  { key: 'LeadTime', label: '구매리드타임', kind: 'num', width: 80 },
  { key: 'PurPrice', label: '구매단가', kind: 'num', width: 84 },
  { key: 'PurAmt', label: '구매금액', kind: 'num', width: 90 },
  { key: 'UserName', label: '구매담당자', kind: 'text', width: 74 },
  { key: 'PORemark', label: '구매비고', kind: 'text', width: 110 },
  { key: 'IsQty', label: '계산여부', kind: 'flag', width: 56 },
  { key: 'ItemSeq', label: '자재코드', kind: 'text', width: 70 },
  { key: 'UnitSeq', label: '단위코드', kind: 'text', width: 60 },
  { key: 'OrderSeq', label: 'MRP번호', kind: 'text', width: 66 },
  { key: 'PoQtyCalc', label: '발주권고량(계산)', kind: 'num', width: 90 },
  { key: 'LastUserName', label: '최종수정자', kind: 'text', width: 70 },
  { key: 'LastDateTime', label: '최종수정일시', kind: 'text', width: 130 },
];

/** SS4 구매계획일자별 집계 상세 — PODateQuery 출력 7컬럼 (agent1 §3) */
export const SS4_COLS = [
  { key: 'ItemNo', label: '자재번호', kind: 'text', width: 110 },
  { key: 'PODate', label: '구매계획일자', kind: 'ymd', width: 90 },
  { key: 'OrderQty', label: '구매계획수량', kind: 'num', width: 84 },
  { key: 'FixQty', label: '구매확정수량', kind: 'num', width: 84 },
  { key: 'OrderSeq', label: 'MRP번호', kind: 'text', width: 64 },
  { key: 'OrderSerl', label: '자재순번', kind: 'text', width: 60 },
  { key: 'OrderSubSerl', label: '순번', kind: 'text', width: 48 },
];

/** SS5 자재집계 상세내역 — DetailQuery 출력 15컬럼 (agent1 §4) */
export const SS5_COLS = [
  { key: 'ModelName', label: '제품명', kind: 'text', width: 90 },
  { key: 'SerialNo', label: '제작호기', kind: 'text', width: 74 },
  { key: 'TopItemNo', label: '사양품번', kind: 'text', width: 100 },
  { key: 'AssyItemNo', label: '모품번', kind: 'text', width: 100 },
  { key: 'ItemNo', label: '자재번호', kind: 'text', width: 110 },
  { key: 'PODate', label: '구매계획일자', kind: 'ymd', width: 90 },
  { key: 'OrderQty', label: '총 소요수량', kind: 'num', width: 80 },
  { key: 'SalesQty', label: '영업예량', kind: 'num', width: 70 },
  { key: 'Qty', label: '생산계획수량', kind: 'num', width: 84 },
  { key: 'BomOrderSeq', label: 'PBOMSeq', kind: 'text', width: 70 },
  { key: 'BomOrderSerl', label: 'PBOMSerl', kind: 'text', width: 70 },
  { key: 'OrderInfoSeq', label: '수주Seq', kind: 'text', width: 64 },
  { key: 'ModelSeq', label: '제품코드', kind: 'text', width: 76 },
  { key: 'OrderSeq', label: 'MRP번호', kind: 'text', width: 64 },
  { key: 'OrderSerl', label: '자재순번', kind: 'text', width: 60 },
];

/** nchar 플래그 정규화 — '1 '→'1', NULL/''→'0' (agent1: IsCon nchar(2) 트레일링 스페이스 실측) */
export function trimFlag(v) {
  const s = String(v ?? '').trim();
  return s === '' ? '0' : s;
}

/** decimal 문자열/숫자 → number, NULL/''→null */
export function toNum(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** 수량 표시 — 콤마 + 최대 소수 5자리(불필요 0 제거) */
export function fmtQty(v) {
  const n = toNum(v);
  return n === null ? '' : n.toLocaleString('ko-KR', { maximumFractionDigits: 5 });
}

/** YYYYMMDD → YYYY-MM-DD. 그 외 형식(이미 하이픈, datetime 문자열)은 원문 유지 */
export function ymdDash(v) {
  const s = String(v ?? '');
  return normalizeYmd(s) ?? s;
}
