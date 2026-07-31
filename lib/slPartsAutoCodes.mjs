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

/**
 * 자동화 대상 출고창고 — 부품배관창고 (2026-07-21 스펙 §0 사용자 확정, _TDAWH 실측).
 * 2026-07-31: judgeOrderBadge의 대상 판정 축은 사업부(PARTS_BIZ_UNITS)로 전환됐다 —
 * 이 창고 조건은 더 이상 판정 로직에 쓰이지 않는다(부품배관창고 백로그 0라인 실측이 전환 사유).
 * 다른 소비처(예: slPartsAutoOrders.smoke.mjs — 창고 축 동등성 게이트, 사업부 축으로 교체 예정)가
 * 아직 참조 중이라 상수 자체는 제거하지 않는다.
 */
export const PARTS_WH_SEQ = 782;

/**
 * 자동화 대상 사업부 화이트리스트 (2026-07-31 사용자 확정).
 * 실측 근거: 부품배관창고(782) 한정 축은 백로그 0라인이었으나, 실제 대기 물량은 사업부 기준
 * CP 106 · RD 46 · 특장 10라인이 존재해 판정 축을 창고→사업부로 전환.
 * 값은 _TSLOrder.BizUnit 코드값(_TDABizUnit 실측: 1=CP, 2=특장, 5=AT, 7=RD).
 * 확장 절차: 신규 사업부를 대상에 추가할 때는 이 맵에 항목을 추가하고
 * slPartsAutoCodes.test.mjs의 화이트리스트 케이스를 함께 갱신한다.
 */
export const PARTS_BIZ_UNITS = Object.freeze({ 1: 'CP', 2: '특장', 5: 'AT', 7: 'RD' });

/**
 * 수주 단위 판정 (2026-07-21 파이프라인 스펙 §1, 2026-07-22 출하의뢰 제외 필터 추가,
 * 2026-07-31 판정 축 창고→사업부 전환).
 * 우선순위: otherBizUnit > hasNonStockLine > short > hasDeliveryReq > target
 * - BizUnit은 수주 헤더(_TSLOrder.BizUnit) 필드다 — WHSeq(라인 필드라 라인마다 값이 달라
 *   mixedWh/otherWh 둘로 나눠 판정해야 했다)와 달리 한 수주 안의 라인끼리 값이 섞일 수 없다
 *   (구조상 불가). 그래서 대표값(lines[0].bizUnit) 하나만 화이트리스트에 대조하면 충분하고,
 *   "혼합 사업부" 배지는 존재하지 않는다 — mixedWh에 대응하는 개념이 사업부 축엔 없다.
 * - 라인에 bizUnit 필드가 실려 있지 않으면 조용히 통과시키지 않고 즉시 throw(fail-loud) —
 *   상위 SELECT의 컬럼 누락을 은폐하면 안전 판정 자체가 무너진다.
 * - 재고외 품목(isQty=1, 예: 운송비) 포함 수주는 보수적으로 선택불가 —
 *   출고 단계에서 비물리 품목 처리 방식이 미실측이므로 Phase 2 probe 후 재검토
 * - hasDeliveryReq(출하의뢰 보유)는 재고/사업부 문제가 없어도 비대상 — 우리 프로세스는
 *   출하의뢰를 만들지 않는데(수주→명세서 From=19 직결) 이미 보유한 수주에 직결
 *   명세서를 또 만들면 기존 출하의뢰가 미소비로 매달린다(사용자 확정 2026-07-22).
 *   target 직전에 두어 재고부족보다는 후순위, 그 외 모든 통과 조건보다는 우선.
 */
export function judgeOrderBadge(lines) {
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new Error('judgeOrderBadge: 빈 수주 라인');
  }
  if (lines.some((l) => l.bizUnit === undefined || l.bizUnit === null)) {
    throw new Error('judgeOrderBadge: bizUnit 누락 — 라인 SELECT에 BizUnit이 실렸는지 확인');
  }
  // BizUnit은 수주 헤더 필드라 라인 간 값이 섞일 수 없다(위 주석 참고) — 대표값만 대조한다.
  const bizUnit = Number(lines[0].bizUnit);
  if (!Object.prototype.hasOwnProperty.call(PARTS_BIZ_UNITS, bizUnit)) {
    return { badge: 'otherBizUnit', selectable: false, label: '대상외 사업부' };
  }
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
