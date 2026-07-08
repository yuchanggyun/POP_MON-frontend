// frontend/lib/__smoke__/buyreq.smoke.mjs
// BOMHub 일괄품의(2003497) 조회 도메인 실DB 스모크 — 읽기전용, .206 EVDM 대상.
// Run: node lib/__smoke__/buyreq.smoke.mjs (cwd=frontend)
import { getPool } from '../db.mjs';
import { querySpecStructures, queryOrderInfo, queryBomAggregate } from '../bomHubBuyReq.mjs';

const pool = await getPool();

const specs = await querySpecStructures(pool);
console.log('사양구조', specs.length);

const orders = await queryOrderInfo(pool, {
  bizUnit: 1,
  specSeq: specs[0]?.SpecSeq ?? 0,
  inOutCheckYN: true,
});
console.log('제품', orders.length, orders[0] ?? '(none)');

// 다중 행 봉투(evdm_SPDPBOMChkQuery) 실검증 — 첫 1~2건으로 집계 조회
const selected = orders.slice(0, 2).map((o) => ({
  specSeq: o.SpecSeq,
  modelSeq: o.ModelSeq,
  serialNo: o.SerialNo,
  orderInfoSeq: o.OrderInfoSeq,
  prodPlanSeq: o.ProdPlanSeq,
}));
const bomRows = await queryBomAggregate(pool, {
  bizUnit: 1,
  orders: selected,
  poYn: false,
  poStatus: 2000279001,
  isStop: false,
  poChk: false,
});
console.log('BOM 집계', bomRows.length, selected.length === 0 ? '(선택 호기 없음 — SP 호출 생략)' : '');

process.exit(0);
