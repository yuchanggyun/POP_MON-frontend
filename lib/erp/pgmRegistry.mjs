// PgmId(대소문자 무시) → 이미 구현된 웹 라우트. 없으면 null(미구현 플레이스홀더).
const MAP = new Map([
  ['frmpdgroupstructurebuyreq_evdm', '/bom-hub-buyreq'],
  // 확장 예시(실제 PgmId 확인 후 추가): ['<pgmid소문자>', '/bom-hub'], ['<pgmid>', '/pop/work-entry'],
]);
export function resolvePgmRoute(pgmId) {
  if (!pgmId) return null;
  return MAP.get(pgmId.trim().toLowerCase()) || null;
}
