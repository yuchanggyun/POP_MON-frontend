// PgmId(대소문자 무시) → 이미 구현된 웹 라우트. 없으면 null(미구현 플레이스홀더).
// 매핑값은 실측(_TCAPgm.PgmId + _TCAMenu 등장 확인, 2026-07-13)으로 확정.
const MAP = new Map([
  ['frmpdgroupstructurebuyreq_evdm', '/bom-hub-buyreq'],   // 2003497 BOMHub조회_일괄품의_EVDM
  ['frmpdgroupstructureqmergeone_evdm', '/bom-hub'],       // 2003435 BOMHub조회-호기별_EVDM
  ['frmpdbomhubmrpbuyreqitem_evdm', '/bom-hub-mrp'],       // 2003695 BOMHub MRP_EVDM
]);
export function resolvePgmRoute(pgmId) {
  if (!pgmId) return null;
  return MAP.get(pgmId.trim().toLowerCase()) || null;
}
