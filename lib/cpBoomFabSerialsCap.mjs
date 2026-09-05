// lib/cpBoomFabSerialsCap.mjs — 호기 생성 상한을 삭제 상한에서 역산하는 순수 함수.
//
// NI-1(cpw3 Task2 재리뷰) — 호기 생성 상한(cpBoomFabWrite.mjs:334, 500행)과 삭제 상한
// (cpBoomFabApi.mjs:249 validateSerialsDeletePayload, 64건)이 비대칭이었다. 호기 1건당 실제
// 생성 행수는 8행(부모1+자식7 — cpBoomFabApi.mjs:227 "8행(item_no 포함)" 주석 근거)이므로,
// 9호기(72행) 이상을 만들면 화면 안에서 삭제할 방법이 사라진다(SerialsPanel 의 "나눠서
// 삭제하세요" 안내를 실행할 부분 선택 수단이 없다 — 재리뷰 지적).
//
// 조치: 서버 쓰기 상한(500)은 그대로 두고(리허설·API 계약이 그 값을 쓴다), 생성 측 UI에서
// 삭제 상한(64)으로 수렴하도록 "1회 등록 최대 8호기"를 계산한다. 상한이 한 곳(64)으로
// 수렴하면 "삭제는 막히는데 나눌 수 없다"는 상태 자체가 생기지 않는다.
//
// SerialsPanel.js(pages/cp-boom-fab)가 이 모듈을 그대로 가져다 canPreview/canRegister 판정과
// 안내 문구에 쓴다 — React 컴포넌트에는 테스트 하네스가 없어 이 계산만 순수 함수로 분리해
// node --test 로 덮는다.

import { SET_ORDER } from './cpBoomRules.mjs';

const SERIAL_RE = /^\d{4}$/;

/** SerialsPanel의 삭제 상한과 동기 — validateSerialsDeletePayload(cpBoomFabApi.mjs:249)의 1~64건. */
export const SERIALS_DELETE_MAX = 64;

/** 호기 1건당 실제 생성 행수 = 세트 행수(기종 품번 1 + 공정품목 8 = 9, 2026-09-05 9행 모델). SET_ORDER 에서
 *  파생시켜 세트 정본이 바뀌면 상한도 함께 움직이게 한다(독립 리터럴 8 은 조용히 드리프트했다). */
export const ROWS_PER_UNIT = SET_ORDER.length;

/** 1회 등록 가능한 최대 호기 수 = 삭제 상한을 행수로 나눈 값(내림). 9행이면 floor(64/9) = 7. */
export const SERIALS_MAX_UNITS = Math.floor(SERIALS_DELETE_MAX / ROWS_PER_UNIT);

/**
 * 4자리 호기 문자열 두 개(From/To)로부터 요청 호기 수를 계산한다.
 * - 형식이 4자리 숫자가 아니면 0을 반환한다(호출자가 별도로 형식 오류를 표시).
 * - From > To(역전 범위)는 0 이하를 반환한다 — 범위 순서 자체를 막는 검증은 별개 사안(N-2,
 *   재리뷰 보류)이라 여기서는 음수/이상값이 상한 판정을 오작동시키지 않게만 한다.
 * @param {string} serialFrom
 * @param {string} serialTo
 * @returns {number}
 */
export function serialsUnitCount(serialFrom, serialTo) {
  if (!SERIAL_RE.test(serialFrom ?? '') || !SERIAL_RE.test(serialTo ?? '')) return 0;
  return Number(serialTo) - Number(serialFrom) + 1;
}

/**
 * 요청 호기 수가 1회 등록 상한(SERIALS_MAX_UNITS)을 넘는지.
 * @param {string} serialFrom
 * @param {string} serialTo
 * @returns {boolean}
 */
export function isOverSerialsCreateCap(serialFrom, serialTo) {
  return serialsUnitCount(serialFrom, serialTo) > SERIALS_MAX_UNITS;
}
