// frontend/lib/mrpSim.mjs
// BOMHub MRP 시뮬레이션 조회 함수 — 서버 전용 (mssql 의존). READ-ONLY.
// SP EVDM_SPDBomHubMRPSimulateV2_WEB (v2, @CalcMode 1=총소요/2=진행반영) — docs/erp-mrp-web/sim-probes, docs/erp-mrp-web/sim-sp.
// 순수 상수/함수(SIM_COLS, toSimRows)는 mrpSimCodes.mjs로 분리 — 클라이언트는 그쪽을 직접 import할 것
// (레포 관례: bomHub/bomHubCodes, mrp/mrpCodes). 기존 소비자 호환을 위해 여기서 재수출.
import { execQuerySpRows } from './ksXml.mjs';
import { sql } from './db.mjs';
import { toSimRows } from './mrpSimCodes.mjs';

export { SIM_COLS, toSimRows, dedupeSimOrders } from './mrpSimCodes.mjs';

const V2_SP = 'EVDM_SPDBomHubMRPSimulateV2_WEB';

/** 시뮬 실행 — 선택 호기 목록으로 자재 집계 그리드 반환. calcMode 1=총소요 / 2=진행반영 */
export async function querySimulate(pool, bizUnit, orders, calcMode = 1) {
  const rows = toSimRows(bizUnit, orders);
  if (rows.length === 0) return [];
  const mode = Number(calcMode) === 2 ? 2 : 1;
  return execQuerySpRows(pool, V2_SP, rows, { CalcMode: { type: sql.Int, value: mode } });
}
