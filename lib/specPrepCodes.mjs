// frontend/lib/specPrepCodes.mjs
// BOMHub 투입준비 트래커 — 순수함수. DB 의존 없음 (클라이언트에서도 import 가능).
// 근거: docs/superpowers/specs/2026-07-15-bomhub-prep-tracker-design.md §2.1 (2026-07-16 .206 실측)

/** 관리그룹 1행의 준비 상태 */
export const PREP_STATE = {
  DONE: 'DONE',             // 사양품번 있고 구매 체크됨
  PU_PENDING: 'PU_PENDING', // 사양품번 있으나 구매 미체크 = 구매 미조치
  NO_ITEM: 'NO_ITEM',       // 사양품번 미제공 = 개발 단계
};

/** nchar 패딩("1 ") 제거. null/undefined → '' */
export function trimFlag(v) {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

/** 사양품번 채움 여부 (공백만 있으면 미채움) */
export function hasItemNo(row) {
  return trimFlag(row?.ItemNo) !== '';
}

/**
 * 관리그룹 1행의 준비 상태 판정.
 * 실측 불변식: PuCheck='1' ⟹ ItemNo 있음 (161,056행 전수 교차표, 예외 0건).
 * 따라서 ItemNo 유무를 먼저 본다.
 */
export function classifyPrepState(row) {
  if (!hasItemNo(row)) return PREP_STATE.NO_ITEM;
  return trimFlag(row?.PuCheck) === '1' ? PREP_STATE.DONE : PREP_STATE.PU_PENDING;
}

/** 회의록 표기 "0201_제조" = ControlNo + '_' + 관리코드명 */
export function buildManageGroupName(controlNo, manageCodeName) {
  const c = trimFlag(controlNo);
  const m = trimFlag(manageCodeName);
  if (c && m) return `${c}_${m}`;
  return c || m;
}
