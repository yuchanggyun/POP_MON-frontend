// lib/cpBoomFabPreview.mjs — dry-run 미리보기를 "그 입력값"에 바인딩한다.
// 리뷰 근거(cpw3-task-2-review.md C-1): 지금까지는 preview.ok===true 가 "한 번은 미리보기를
// 통과했다"만 보장했고, 그 뒤 사용자가 호기 From/To·세트 Seq·기종을 바꿔도 canRegister 가 계속
// true 로 남아 검증되지 않은 대상·범위로 실쓰기가 나갈 수 있었다. 이 모듈은 각 dry-run 응답에
// 그 응답을 만든 입력값의 안정적 서명(previewKey)을 붙이고, 등록 버튼 활성 조건에
// "지금 입력의 서명 === 미리보기가 검증한 서명" 을 추가로 요구하기 위한 순수 함수만 제공한다.
// DB 미접촉·부수효과 없음(순수 함수) — pages/cp-boom-fab/index.js·SetPanel/ItemsPanel/SerialsPanel 이 소비.

/**
 * 값을 재귀적으로 키 정렬한 순수 JSON 구조로 정규화한다.
 * 객체 키 순서가 달라도(예: stdMap 을 다시 붙여넣어 프로퍼티 나열 순서가 바뀐 경우) 같은 내용이면
 * 같은 서명이 나오게 하기 위함이다. 배열은 순서를 보존한다(순서 자체가 의미인 값이 있을 수 있어서).
 * @param {*} value
 * @returns {*}
 */
function normalize(value) {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') {
    return Object.keys(value)
      .sort()
      .reduce((acc, k) => {
        acc[k] = normalize(value[k]);
        return acc;
      }, {});
  }
  return value; // 원시값(문자열/숫자/불리언/null/undefined) — 타입까지 그대로 서명에 반영(숫자 1 !== 문자열 "1")
}

/**
 * action + payload → 안정적인 입력 서명 문자열.
 * @param {string} action 'items' | 'setCreate' | 'serials' 등 — /api/cp-boom-fab/write 의 action 과 동일값.
 * @param {object} payload 그 action 에 실제로 보낸(보낼) payload 객체.
 * @returns {string}
 */
export function previewKeyOf(action, payload) {
  return JSON.stringify({ action, payload: normalize(payload) });
}

/**
 * dry-run 성공 응답(body)에 지금 보낸 payload 의 서명을 붙여 반환한다.
 * ok:false 이거나 dryRun:true 가 아니면(=실제 커밋 응답 등) 원본을 그대로 반환한다 —
 * 실패/커밋 응답에 낡은 서명을 붙여 오판정을 만들지 않기 위함.
 * @param {object} body doWrite() 가 돌려준 응답 본문.
 * @param {string} action
 * @param {object} payload
 * @returns {object}
 */
export function withPreviewKey(body, action, payload) {
  if (!body || body.ok !== true || body.dryRun !== true) return body;
  return { ...body, previewKey: previewKeyOf(action, payload) };
}

/**
 * preview 가 "지금의" action/payload 에 대해서도 여전히 유효한지 판정한다.
 * 아래 중 하나라도 아니면 무효: preview 없음 · ok!==true · dryRun!==true · previewKey 없음 ·
 * previewKey 가 지금 payload 의 서명과 다름(=입력이 바뀌었거나 다른 대상의 미리보기가 살아남음).
 * @param {object|null|undefined} preview
 * @param {string} action
 * @param {object} payload
 * @returns {boolean}
 */
export function isPreviewValid(preview, action, payload) {
  if (!preview || typeof preview !== 'object') return false;
  if (preview.ok !== true || preview.dryRun !== true) return false;
  if (typeof preview.previewKey !== 'string') return false;
  return preview.previewKey === previewKeyOf(action, payload);
}
