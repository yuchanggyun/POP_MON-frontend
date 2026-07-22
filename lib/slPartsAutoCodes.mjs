/**
 * 부품판매 반자동화 서브1 — 순수 판정 로직 (DB 의존 없음).
 *
 * 이 모듈은 서버 전용 모듈(slPartsAuto.mjs)과 반드시 분리한다.
 * 화면이 서버 모듈을 import하면 mssql이 클라이언트 번들에 끌려온다.
 *
 * 잔량 계산은 여기 없다 — SQL이 계산·필터링한다(slPartsAuto.mjs queryBacklog).
 * 실측 근거: docs/superpowers/specs/2026-07-15-sl-parts-auto-design.md §4·§5
 */

/** 목록 그리드 컬럼 정의 */
export const TARGET_COLS = [
  { key: 'orderNo', label: '수주번호' },
  { key: 'orderDate', label: '수주일', kind: 'ymd' },
  { key: 'custName', label: '거래처' },
  { key: 'itemNo', label: '품번' },
  { key: 'itemName', label: '품명' },
  { key: 'whName', label: '창고' },
  { key: 'stdQty', label: '수주수량', kind: 'num' },
  { key: 'remainQty', label: '미출고잔량', kind: 'num' },
  { key: 'availQty', label: '가용재고', kind: 'num' },
  { key: 'badgeLabel', label: '판정' },
];

/**
 * 행 배지 판정.
 * 우선순위: 창고미지정 > 재고판정 대상 외 > 재고부족 > 충족
 */
export function judgeBadge({ remainQty, availQty, whSeq, isQty }) {
  if (Number(whSeq) === 0) {
    return { badge: 'noWarehouse', selectable: false, label: '창고 미지정' };
  }
  if (String(isQty) === '1') {
    return { badge: 'notStockManaged', selectable: false, label: '재고판정 대상 외' };
  }
  if (Number(availQty) < Number(remainQty)) {
    return {
      badge: 'short',
      selectable: false,
      label: `부족(필요 ${remainQty}, 가용 ${availQty})`,
    };
  }
  return { badge: 'ok', selectable: true, label: '재고충족' };
}

/** 자동화 대상 출고창고 — 부품배관창고 (2026-07-21 스펙 §0 사용자 확정, _TDAWH 실측) */
export const PARTS_WH_SEQ = 782;

/**
 * 수주 단위 판정 (2026-07-21 파이프라인 스펙 §1, 2026-07-22 출하의뢰 제외 필터 추가).
 * 우선순위: otherWh > mixedWh > hasNonStockLine > short > hasDeliveryReq > target
 * - whSeq=0(창고미지정)은 비782이므로 otherWh/mixedWh로 흡수 (라인 배지가 상세 표시)
 * - 재고외 품목(isQty=1, 예: 운송비) 포함 수주는 보수적으로 선택불가 —
 *   출고 단계에서 비물리 품목 처리 방식이 미실측이므로 Phase 2 probe 후 재검토
 * - hasDeliveryReq(출하의뢰 보유)는 재고/창고 문제가 없어도 비대상 — 우리 프로세스는
 *   출하의뢰를 만들지 않는데(수주→명세서 From=19 직결) 이미 보유한 수주에 직결
 *   명세서를 또 만들면 기존 출하의뢰가 미소비로 매달린다(사용자 확정 2026-07-22).
 *   target 직전에 두어 재고부족보다는 후순위, 그 외 모든 통과 조건보다는 우선.
 */
export function judgeOrderBadge(lines) {
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new Error('judgeOrderBadge: 빈 수주 라인');
  }
  const has782 = lines.some((l) => Number(l.whSeq) === PARTS_WH_SEQ);
  const hasOther = lines.some((l) => Number(l.whSeq) !== PARTS_WH_SEQ);
  if (!has782) return { badge: 'otherWh', selectable: false, label: '대상외 창고' };
  if (hasOther) return { badge: 'mixedWh', selectable: false, label: '혼합창고' };
  if (lines.some((l) => String(l.isQty) === '1')) {
    return { badge: 'hasNonStockLine', selectable: false, label: '재고외 품목 포함' };
  }
  const short = lines.filter((l) => Number(l.availQty) < Number(l.remainQty)).length;
  if (short > 0) {
    return { badge: 'short', selectable: false, label: `재고부족 ${short}라인` };
  }
  if (lines.some((l) => l.hasDeliveryReq)) {
    return { badge: 'hasDeliveryReq', selectable: false, label: '출하의뢰 경유 필요' };
  }
  return { badge: 'target', selectable: true, label: '대상(재고충족)' };
}

/** queryTargets 라인 배열 → 수주 그룹 배열 (입력 비변이, 라인 순서 보존) */
export function groupOrders(rows) {
  const map = new Map();
  for (const r of rows) {
    let g = map.get(r.orderSeq);
    if (!g) {
      g = { orderSeq: r.orderSeq, orderNo: r.orderNo, orderDate: r.orderDate, custName: r.custName, lines: [] };
      map.set(r.orderSeq, g);
    }
    g.lines.push(r);
  }
  return [...map.values()].map((g) => ({ ...g, ...judgeOrderBadge(g.lines) }));
}
