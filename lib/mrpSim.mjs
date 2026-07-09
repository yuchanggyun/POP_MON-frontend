// frontend/lib/mrpSim.mjs
// BOMHub MRP 시뮬레이션 조회 함수 + 컬럼 정의. READ-ONLY.
// SP EVDM_SPDBomHubMRPSimulate_WEB (조회전용, 원본3종 합본) — docs/erp-mrp-web/sim-probes, docs/erp-mrp-web/sim-sp.
import { execQuerySpRows } from './ksXml.mjs';

/** 시뮬 결과 그리드 컬럼 (SP 출력 14, kind: num=수량/text=문자) */
export const SIM_COLS = [
  { key: 'ItemNo', label: '자재번호', kind: 'text' },
  { key: 'ItemName', label: '자재명', kind: 'text' },
  { key: 'Spec', label: '규격', kind: 'text' },
  { key: 'UnitName', label: '단위', kind: 'text' },
  { key: 'OrderQty', label: '총 소요수량', kind: 'num' },
  { key: 'OrderPlanQty', label: '순 소요수량', kind: 'num' },
  { key: 'StkQty', label: '현재고', kind: 'num' },
  { key: 'InQty', label: '입고예정', kind: 'num' },
  { key: 'OutQty', label: '출고예정', kind: 'num' },
  { key: 'AtpQty', label: '가용재고', kind: 'num' },
  { key: 'PoQty', label: '발주권고량', kind: 'num' },
  { key: 'OrderSerl', label: '순번', kind: 'text' },
  { key: 'ItemSeq', label: '자재코드', kind: 'text' },
  { key: 'UnitSeq', label: '단위코드', kind: 'text' },
];

/** 선택 호기 → SP 다중행 입력 (BizUnit는 화면 컨텍스트 공통, specSeq/orderInfoSeq는 호기별) */
export function toSimRows(bizUnit, orders) {
  if (!orders || orders.length === 0) return [];
  return orders.map((o) => ({ BizUnit: bizUnit, SpecSeq: o.specSeq, OrderInfoSeq: o.orderInfoSeq }));
}

/** 시뮬 실행 — 선택 호기 목록으로 자재 집계 그리드 반환 */
export async function querySimulate(pool, bizUnit, orders) {
  const rows = toSimRows(bizUnit, orders);
  if (rows.length === 0) return [];
  return execQuerySpRows(pool, 'EVDM_SPDBomHubMRPSimulate_WEB', rows);
}
