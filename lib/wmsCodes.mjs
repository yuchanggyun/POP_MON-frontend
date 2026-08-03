// WMS 코드 체계 — 스펙 §2.1(승계형) + 로케이션 방안 §2.2(변환 룰). 순수 모듈(DB 무관).
export const TRANS_TYPES = ['PUTAWAY', 'MOVE', 'PICK', 'COUNT_ADJ', 'EXCEPTION'];
export const LOCATION_TYPE = { STORAGE: 1, PICKING: 2, DEFECT: 3, STAGE: 4 };
export const LOC_STATUS = { DRAFT: 0, CONFIRMED: 1, RETIRED: 9 };

// 2022~23 일괄 부여 더미(운영 실측 1,599품목) — 이관 배제, 실사 재부여 대상
export const DUMMY_LOCATIONS = new Set(['P01P2-1', 'P00P00', 'P01P00', 'P00P01']);

const RE_HYPHEN = /^([A-Z])(\d{2})([A-Z]\d+)-(\d+)$/;  // A16A4-1, C02A03-1
const RE_PLAIN = /^([A-Z])(\d{2})([A-Z]\d+)$/;          // D02B01
const RE_B01M = /^([A-Z])(\d{1,2})-([A-Z]\d+)$/;        // B01-M1, B1-C2 (예외, 렉 1~2자리)

export function parseLegacyLocation(raw) {
  const v = String(raw ?? '').trim();
  if (DUMMY_LOCATIONS.has(v)) return { group: 'DUMMY' };
  let m = RE_HYPHEN.exec(v);
  if (m) return { group: 'HYPHEN', zone: m[1], rack: m[2], cell: m[3], levelNo: m[4] };
  m = RE_PLAIN.exec(v);
  if (m) return { group: 'PLAIN', zone: m[1], rack: m[2], cell: m[3], levelNo: '0' };
  m = RE_B01M.exec(v);
  if (m) return { group: 'B01M', zone: m[1], rack: m[2].padStart(2, '0'), cell: m[3], levelNo: '0' };
  return { group: 'UNPARSED' };
}

export function buildLocationCode(whSeq, { zone, rack, cell, levelNo }) {
  return `${whSeq}-${zone}-${rack}${cell || ''}-${levelNo}`;
}

// {WH}-{ZONE}-{RACK+CELL}-{LEVEL} — 대문자·숫자만. STAGE형(782-S-01-0)은 cell 없음 허용.
const RE_CODE = /^\d+-[A-Z]-\d{2}[A-Z0-9]*-\d+$/;
export function isValidLocationCode(code) {
  return RE_CODE.test(String(code ?? ''));
}

// I-2: 구성요소 개별 검증 — 조합 정규식(RE_CODE)만으로는 rack에 열이 붙은 입력이
// cell 자리로 흡수되어 통과할 수 있다(예: rack='16A' → LocationCode '782-A-16A4-1'는 RE_CODE 통과).
// 각 구성요소를 개별 정규식으로 먼저 검증해 이런 우회를 차단한다.
const RE_PART = { zone: /^[A-Z]$/, rack: /^\d{2}$/, cell: /^[A-Z0-9]*$/, levelNo: /^\d+$/ };
export function validateCodeParts({ zone, rack, cell, levelNo }) {
  if (!RE_PART.zone.test(String(zone ?? ''))) return { ok: false, part: 'zone' };
  if (!RE_PART.rack.test(String(rack ?? ''))) return { ok: false, part: 'rack' };
  if (!RE_PART.cell.test(String(cell ?? ''))) return { ok: false, part: 'cell' };
  if (!RE_PART.levelNo.test(String(levelNo ?? '0'))) return { ok: false, part: 'levelNo' };
  return { ok: true };
}
