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
