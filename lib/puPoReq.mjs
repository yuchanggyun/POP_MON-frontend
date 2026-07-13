// frontend/lib/puPoReq.mjs
// 구매요청입력(FrmPUORDPOReq, PgmSeq=1125) 조회 도메인 쿼리 — 서버 전용 (mssql 의존).
// BOMHub(2003497) 점프 수신측 + 단건 조회(POReqSeq) 화면.
// 구조는 자매 화면 lib/bomHubBuyReq.mjs(서버 전용 도메인 모듈 관례)를 그대로 따른다. 클라이언트에서
// 필요한 상수/정규화는 puPoReqCodes.mjs를 직접 import할 것(본 모듈은 DB 접근 전용, import 금지).
// 근거: docs/erp-buyreq-web/probes/screen_1125_poreq.md §1(점프조회 계약)·§3(단건 조회 계약).
import { execQuerySp, execQuerySpRows } from './ksXml.mjs';
import { pickJumpColumns } from './puPoReqCodes.mjs';

/**
 * SP 내부 중복 SELECT로 mssql이 배열로 반환하는 셀 값을 마지막 스칼라로 접는다.
 * probe §1.1/§5③: evdm_SPDPBOMJumpQuery 출력의 PORemark가 최종 SELECT에 2회 등장(dup-column).
 * 값 자체는 항상 동일(둘 다 B.PORemark, probe §5 명시)이라 last-wins로 무해하게 수렴한다.
 * pages/bom-hub-buyreq/index.js의 collapseDup과 동일 패턴 — 이 모듈 안 단일 지점으로 한정한다.
 */
const collapseDup = (v) => (Array.isArray(v) ? v[v.length - 1] : v);
function collapseDupRow(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) out[k] = collapseDup(v);
  return out;
}

/**
 * 점프조회 — BOMHub(2003497)에서 선택된 BOM 행 키(BomOrderSeq/BomOrderSerl) → 구매요청 라인 payload.
 * probe §1.1: evdm_SPDPBOMJumpQuery, 다중행 DataBlock2(`_SCAOpenXmlToTemp`), 소비 키는
 * BomOrderSeq/BomOrderSerl뿐(FromPgmSeq/ToPgmSeq는 이 SP 시그니처에 없음 — 생략).
 * keys: {bomOrderSeq, bomOrderSerl}[] — 비어있거나 배열이 아니면 SP 호출 없이 빈 배열 반환
 * (불필요한 EXEC 방지, buyreq queryBomAggregate와 동일 원칙).
 */
export async function jumpQuery(pool, { keys }) {
  if (!Array.isArray(keys) || keys.length === 0) return [];
  const dataRows = keys.map((k) => ({
    BomOrderSeq: k.bomOrderSeq,
    BomOrderSerl: k.bomOrderSerl,
  }));
  const rows = await execQuerySpRows(pool, 'evdm_SPDPBOMJumpQuery', dataRows);
  return rows.map(collapseDupRow).map(pickJumpColumns);
}

/**
 * 단건 조회 — POReqSeq로 헤더+라인 2회 호출(probe §3: 1125 조회는 POReqSeq 단건 상세로딩이지
 * 목록검색이 아니다 — 표준 목록 SP 미발견, 부록#3). 단일 봉투(execQuerySp)로 각각 조회.
 * - `_SPUORDPOReqQuery`(헤더, DataBlock1 입력 POReqSeq) → 단건 헤더 1행.
 * - `_SPUORDPOReqItemQuery`(라인, DataBlock2 입력 POReqSeq) → 해당 구매요청 라인 전체.
 * @returns {Promise<{header: object|null, items: object[]}>}
 */
export async function queryPoReqDoc(pool, { poReqSeq }) {
  const headerRows = await execQuerySp(pool, '_SPUORDPOReqQuery', { POReqSeq: poReqSeq });
  const itemRows = await execQuerySp(pool, '_SPUORDPOReqItemQuery', { POReqSeq: poReqSeq });
  return {
    header: headerRows[0] ?? null,
    items: itemRows,
  };
}
