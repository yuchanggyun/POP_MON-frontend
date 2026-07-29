// 화면2 BOMHub-파트북관리_EVDM (2003520) — 서버 전용 데이터 레이어
//
// 조회 전용 재현. 4단 계층:
//   사양구조(m1) → 수주정보(m2a) → 파트북(m3a)+첨부파일(m3b) → 파트북 Sub(m4, 행 드릴)
// ⛔ 쓰기 3종은 화이트리스트에 없어 호출 경로 자체가 없다
//    (`Evdm_SPDSpecBomPartBookSave` UPDATE / `EVDM_TPDSpecBomPartBook_FileSave` MERGE / KWF Save).
//
// 근거: docs/bomhub-basic-web/probes/screen_2003520.md

// @ts-nocheck
import { execQuerySp } from './ksXml.mjs';
import {
  SPEC_FIELDS, ORDERINFO_FIELDS, PARTBOOK_FIELDS, FILE_FIELDS, SUB_FIELDS,
  ORDERINFO_DEFAULTS, PARTBOOK_COLUMNS, PARTBOOK_SUB_COLUMNS, ORDERINFO_COLUMNS,
  ROW_CAP, ROW_CAP_MAX, QUERY_TIMEOUT_MS,
} from './bomHubPartBookCodes.mjs';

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

function requireText(v, name, max = 200) {
  const s = String(v ?? '').trim();
  if (!s) throw bad(`${name} 은(는) 필수입니다`);
  return s.slice(0, max);
}

const optInt = (v) => (INT.test(String(v ?? '').trim()) ? Number(String(v).trim()) : 0);
const optText = (v, max = 200) => String(v ?? '').trim().slice(0, max);

function pick(allowed, src) {
  const out = {};
  for (const k of allowed) if (src[k] !== undefined) out[k] = src[k];
  return out;
}

function capOf(limit) {
  const n = Number(limit);
  if (!Number.isFinite(n) || n <= 0) return ROW_CAP;
  return Math.min(Math.floor(n), ROW_CAP_MAX);
}

// ─── m1 사양구조 ──────────────────────────────────────────────────────────────
export function buildSpecFields(query = {}) {
  return pick(SPEC_FIELDS, { BizUnit: requirePosInt(query.BizUnit, 'BizUnit'), SpecSeq: 0 });
}

export async function querySpecs(pool, query = {}) {
  const rows = await execQuerySp(pool, 'Evdm_SPDSpecMQuery_WEB', buildSpecFields(query), {
    timeoutMs: QUERY_TIMEOUT_MS,
  });
  return { rows, columns: rows.length ? Object.keys(rows[0]) : [] };
}

// ─── m2a 수주정보 ─────────────────────────────────────────────────────────────
export function buildOrderInfoFields(query = {}) {
  const raw = String(query.InOutCheckYN ?? '').trim();
  return pick(ORDERINFO_FIELDS, {
    BizUnit: requirePosInt(query.BizUnit, 'BizUnit'),
    SpecSeq: requirePosInt(query.SpecSeq, 'SpecSeq'),
    InOutCheckYN: raw === '1' || raw === '0' ? raw : ORDERINFO_DEFAULTS.InOutCheckYN,
    DVStatus: ORDERINFO_DEFAULTS.DVStatus,
  });
}

export async function queryOrderInfos(pool, query = {}) {
  const rows = await execQuerySp(pool, 'EVDM_SPDSpecOrderInfoQuery_WEB', buildOrderInfoFields(query), {
    timeoutMs: QUERY_TIMEOUT_MS,
  });
  return { rows, columns: ORDERINFO_COLUMNS.map((c) => c.field) };
}

// ─── m3a 파트북 ───────────────────────────────────────────────────────────────
export function buildPartBookFields(query = {}) {
  // 필수 등치조건은 BizUnit·OrderInfoSeq 다. ModelSeq/SerialNo 는 봉투에만 있다.
  return pick(PARTBOOK_FIELDS, {
    BizUnit: requirePosInt(query.BizUnit, 'BizUnit'),
    ModelSeq: optInt(query.ModelSeq),
    SerialNo: optText(query.SerialNo),
    OrderInfoSeq: requirePosInt(query.OrderInfoSeq, 'OrderInfoSeq'),
  });
}

export async function queryPartBook(pool, query = {}, opts = {}) {
  const rows = await execQuerySp(pool, 'Evdm_SPDSpecBomPartBookQuery', buildPartBookFields(query), {
    timeoutMs: QUERY_TIMEOUT_MS,
  });
  const cap = capOf(opts.limit);
  return {
    rows: rows.slice(0, cap),
    totalRowCount: rows.length,
    truncated: rows.length > cap,
    cap,
    columns: PARTBOOK_COLUMNS.map((c) => c.field),
  };
}

// ─── m3b 첨부파일 ─────────────────────────────────────────────────────────────
export function buildFileFields(query = {}) {
  return pick(FILE_FIELDS, {
    BizUnit: requirePosInt(query.BizUnit, 'BizUnit'),
    OrderInfoSeq: requirePosInt(query.OrderInfoSeq, 'OrderInfoSeq'),
    SpecSeq: requirePosInt(query.SpecSeq, 'SpecSeq'),
  });
}

export async function queryFiles(pool, query = {}) {
  const rows = await execQuerySp(pool, 'EVDM_TPDSpecBomPartBook_FileQuery', buildFileFields(query), {
    timeoutMs: QUERY_TIMEOUT_MS,
  });
  return { rows, columns: rows.length ? Object.keys(rows[0]) : [] };
}

// ─── m4 파트북 Sub (파트북 행 드릴) ───────────────────────────────────────────
export function buildSubFields(query = {}) {
  // ⚠ `ItemNo` 는 SP 안에서 `PARENT_PART_NO` 에 매칭된다 — 파트북 행의 품번을 그대로 넘긴다.
  return pick(SUB_FIELDS, {
    BizUnit: requirePosInt(query.BizUnit, 'BizUnit'),
    ItemNo: requireText(query.ItemNo, 'ItemNo'),
    FigNo: requireText(query.FigNo, 'FigNo'),
  });
}

export async function queryPartBookSub(pool, query = {}) {
  const rows = await execQuerySp(pool, 'Evdm_SPDSpecBomPartBookSubQuery', buildSubFields(query), {
    timeoutMs: QUERY_TIMEOUT_MS,
  });
  return { rows, columns: PARTBOOK_SUB_COLUMNS.map((c) => c.field) };
}
