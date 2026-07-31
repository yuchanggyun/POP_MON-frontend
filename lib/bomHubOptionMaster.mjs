// 화면10 BOMHub_사양옵션마스터 입력_EVDM (2003488) — 서버 전용 데이터 레이어
//
// 🔴 이 화면은 **조회 경로가 깨끗하다** — 형제 화면(2003489·2003490)과 다르다.
//   2003489/2003490 은 SS2Query 가 캐시 테이블을 DELETE+INSERT 하지만 2003488 은 그 경로가 없다.
//   세 화면을 "마스터 CRUD" 로 묶어 판정하면 이 화면을 놓친다(INDEX 분류 정정 대상).
//
// 흐름: 사업부문 → 사양구조(m1) → 사양구조 상세(SS1) → 행 선택 → 옵션마스터(SS2)
// ⛔ 쓰기(OptionMasterSave·SpecStructureSave·SpecOrderInfoSave)는 화이트리스트 미등재.
//
// 근거: docs/bomhub-basic-web/probes/screen_2003488_2003489_2003490.md + 체인 재확인 2026-07-31

// @ts-nocheck
import { execQuerySp } from './ksXml.mjs';
import {
  SPEC_FIELDS, STRUCTURE_FIELDS, OPTION_FIELDS,
  STRUCTURE_COLUMNS, OPTION_COLUMNS, QUERY_TIMEOUT_MS,
} from './bomHubOptionMasterCodes.mjs';

const INT = /^\d+$/;

function bad(msg, code = 'BAD_PARAM') {
  const e = new Error(msg);
  e.code = code;
  return e;
}
function requirePosInt(v, name) {
  const s = String(v ?? '').trim();
  if (!INT.test(s)) throw bad(`${name} 은(는) 필수이며 정수여야 합니다`);
  const n = Number(s);
  if (!(n > 0)) throw bad(`${name} 은(는) 0보다 커야 합니다`);
  return n;
}
function pick(allowed, src) {
  const out = {};
  for (const k of allowed) if (src[k] !== undefined) out[k] = src[k];
  return out;
}

// ─── m1 사양구조 ──────────────────────────────────────────────────────────────
export function buildSpecFields(query = {}) {
  return pick(SPEC_FIELDS, { BizUnit: requirePosInt(query.BizUnit, 'BizUnit'), SpecSeq: 0 });
}
export async function querySpecs(pool, query = {}) {
  const rows = await execQuerySp(pool, 'Evdm_SPDSpecMQuery_WEB', buildSpecFields(query), { timeoutMs: QUERY_TIMEOUT_MS });
  return { rows, columns: rows.length ? Object.keys(rows[0]) : [] };
}

// ─── SS1 사양구조 상세 ────────────────────────────────────────────────────────
export function buildStructureFields(query = {}) {
  return pick(STRUCTURE_FIELDS, {
    BizUnit: requirePosInt(query.BizUnit, 'BizUnit'),
    SpecSeq: requirePosInt(query.SpecSeq, 'SpecSeq'),
  });
}
export async function queryStructure(pool, query = {}) {
  const rows = await execQuerySp(pool, 'EVDM_SPDSpecStructureQuery', buildStructureFields(query), { timeoutMs: QUERY_TIMEOUT_MS });
  return { rows, columns: STRUCTURE_COLUMNS.map((c) => c.field) };
}

// ─── SS2 옵션마스터 (사양 상세 행 드릴) ───────────────────────────────────────
export function buildOptionFields(query = {}) {
  // ⚠ 이 SP 봉투에는 **BizUnit 이 없다** — SpecSeq + SpecSerl 로만 건다.
  //   그리드(시트 973)는 DataBlock5 이지만 SP 는 DataBlock3 을 읽는다(화이트리스트가 보정).
  return pick(OPTION_FIELDS, {
    SpecSeq: requirePosInt(query.SpecSeq, 'SpecSeq'),
    SpecSerl: requirePosInt(query.SpecSerl, 'SpecSerl'),
  });
}
export async function queryOptions(pool, query = {}) {
  const rows = await execQuerySp(pool, 'EVDM_SPDSpecOrderInfoOptionMasterQuery', buildOptionFields(query), { timeoutMs: QUERY_TIMEOUT_MS });
  return { rows, columns: OPTION_COLUMNS.map((c) => c.field) };
}
