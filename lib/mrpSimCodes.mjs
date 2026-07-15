// BOMHub MRP 시뮬(/bom-hub-mrp-sim) 컬럼 정의·순수함수 — 클라이언트 안전(DB import 0).
// 서버 전용 조회(querySimulate, mssql 의존)는 mrpSim.mjs. 클라이언트 컴포넌트는 반드시 이 파일을 import할 것
// (mrpSim.mjs를 import하면 ksXml→db→mssql/tedious가 번들에 끌려와 'tls' 미해결로 컴파일 실패 — 실측).
// 컬럼은 SP EVDM_SPDBomHubMRPSimulateV2_WEB 출력 14 실측(v1과 컬럼 동일) — docs/erp-mrp-web/sim-probes, docs/erp-mrp-web/sim-sp.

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

/** 호기 목록 중복 제거 — (specSeq, orderInfoSeq) 키 기준 첫 등장만 유지, 새 배열 반환(원본 불변).
 * UI(Set 기반)는 중복 발생 불가하나, API 직접 호출 경로에서 동일 호기 2회 전달 시 SP #Sel도 dedup이
 * 없어 OrderQty/OrderPlanQty/PoQty가 배로 부풀어 구매 의사결정 수치가 왜곡되는 것을 방지한다. */
export function dedupeSimOrders(orders) {
  if (!orders || orders.length === 0) return [];
  const seen = new Set();
  const result = [];
  for (const o of orders) {
    const key = `${o.specSeq}:${o.orderInfoSeq}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(o);
  }
  return result;
}
