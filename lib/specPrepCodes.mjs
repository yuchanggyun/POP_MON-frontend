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

/** 관리그룹 준비 상태코드 (spec §3.3) */
export const PREP_STATUS = [
  { value: 10, label: '미착수' },
  { value: 20, label: '협의중' },
  { value: 30, label: '검토중' },
  { value: 40, label: '확정' },
  { value: 50, label: '배포완료' },
  { value: 90, label: '보류' },
];

const _PREP_STATUS_MAP = new Map(PREP_STATUS.map((s) => [s.value, s.label]));

/** 상태코드 → 라벨. 미지정/미정의 → '' */
export function prepStatusLabel(v) {
  const n = Number(v);
  return _PREP_STATUS_MAP.get(n) || '';
}

/** 입력 대상 5필드 (이력 기록 대상) */
const _PREP_FIELDS = ['PrepStatus', 'PendingReason', 'ReplyNote', 'OwnerUserSeq', 'DueDate'];

function _asStr(v) {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

/**
 * 두 행의 5필드를 비교해 바뀐 필드만 반환.
 * oldRow=null(신규)이면 비어있지 않은 값만 기록.
 */
export function diffPrepFields(oldRow, newRow) {
  const out = [];
  for (const f of _PREP_FIELDS) {
    const oldValue = _asStr(oldRow ? oldRow[f] : '');
    const newValue = _asStr(newRow ? newRow[f] : '');
    if (oldValue !== newValue) out.push({ field: f, oldValue, newValue });
  }
  return out;
}

function _yymmdd(dt) {
  const d = dt instanceof Date ? dt : new Date(dt);
  const yy = String(d.getUTCFullYear()).slice(2);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yy}.${mm}.${dd}.`;
}

/**
 * PendingReason 이력 로그행 → `26.06.17. 탑재 검토中 ← 26.05.27. 확인中`.
 * 입력은 최신순 정렬 가정(호출부 ORDER BY ChangeDateTime DESC). 빈 NewValue 제외, 동일 내용 연속 dedup.
 */
export function assemblePendingChain(logRows) {
  const parts = [];
  let prev = null;
  for (const r of Array.isArray(logRows) ? logRows : []) {
    const v = _asStr(r.NewValue);
    if (!v || v === prev) continue;
    parts.push(`${_yymmdd(r.ChangeDateTime)} ${v}`);
    prev = v;
  }
  return parts.join(' ← ');
}
