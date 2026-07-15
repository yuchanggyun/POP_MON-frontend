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

/**
 * 관리그룹 1행의 준비 상태 판정.
 *
 * ⚠️ ItemNo 텍스트를 보면 안 된다 — ItemNo는 품번 필드가 아니라 자유텍스트 필드로 쓰인다
 * ('-' 전역 33,514건, '설계중', '하부: 25.09.24 ← 25.09.05.' 등). spec §2.5.
 * "제공됨" 판정은 SQL이 _TDAItem 실존으로 내리고 IsRealItem(0/1)로 넘겨준다.
 */
export function classifyPrepState(row) {
  if (Number(row?.IsRealItem) !== 1) return PREP_STATE.NO_ITEM;
  return trimFlag(row?.PuCheck) === '1' ? PREP_STATE.DONE : PREP_STATE.PU_PENDING;
}

/**
 * 품번 칸에 들어있는 비-품번 텍스트 = 미확정 사유 (spec §2.5 부수 효과).
 * 센티널 '-'와 빈값은 사유가 아니다.
 */
export function pendingReasonFromItemNo(row) {
  if (Number(row?.IsRealItem) === 1) return '';
  const t = trimFlag(row?.ItemNo);
  return t === '-' ? '' : t;
}

/** 회의록 표기 "0201_제조" = ControlNo + '_' + 관리코드명 */
export function buildManageGroupName(controlNo, manageCodeName) {
  const c = trimFlag(controlNo);
  const m = trimFlag(manageCodeName);
  if (c && m) return `${c}_${m}`;
  return c || m;
}
