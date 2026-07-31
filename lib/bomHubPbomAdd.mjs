// 화면5 BOMHub-생산BOM추가_EVDM (2003503) — 서버 전용 데이터 레이어
//
// 조회 전용 재현. 사업부문 → 사양구조(m1) → 수주정보(m2a) → **생산BOM 63열(m3)** → 행 드릴(m16).
// ⛔ 쓰기 `evdm_SPDPBOMAddSave`(INSERT+UPDATE evdm_TPDSpecBomOrderBuyReq)는 화이트리스트 미등재.
//
// ★ 주 SP 는 `_WEB` 사본을 쓴다 — 원본과 **출력이 완전히 동일**함을 전셀 대조로 확인했고
//   (113컬럼·순서·6,703행·757,439셀 불일치 0) 사본이 **약 19% 빠르다**(8.6s vs 10.6s).
//   probe §4 가 "조인이 빠져 행수가 다를 수 있다" 고 남긴 우려는 실측으로 해소됐다.
//   ⚠ 그 대조는 회귀로 상시 유지한다(`lib/__smoke__/bomHubPbomAdd.probe.mjs`).
//
// 근거: docs/bomhub-basic-web/probes/screen_W6_bom_structure_5.md §4·§4-1

// @ts-nocheck
import { execQuerySp } from './ksXml.mjs';
import {
  SPEC_FIELDS, ORDERINFO_FIELDS, PBOM_FIELDS, ADD_FIELDS,
  PBOM_DEFAULTS, ORDERINFO_DEFAULTS, PO_STATUS,
  PBOM_COLUMNS, ORDERINFO_COLUMNS, ROW_CAP, ROW_CAP_MAX, QUERY_TIMEOUT_MS,
} from './bomHubPbomAddCodes.mjs';

/** 주 조회 SP. 원본은 `evdm_SPDPBOMALLQuery` — 둘 다 등재돼 있어 대조 가능하다. */
export const PBOM_SP_WEB = 'evdm_SPDPBOMALLQuery_WEB';
export const PBOM_SP_ORIGIN = 'evdm_SPDPBOMALLQuery';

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
const optInt = (v) => (INT.test(String(v ?? '').trim()) ? Number(String(v).trim()) : 0);
const optText = (v, max = 250) => String(v ?? '').trim().slice(0, max);
const flag = (v, dflt) => {
  const s = String(v ?? '').trim();
  return s === '0' || s === '1' ? s : dflt;
};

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

// ─── m1 / m2a (화면6·2 와 동일 SP) ────────────────────────────────────────────
export function buildSpecFields(query = {}) {
  return pick(SPEC_FIELDS, { BizUnit: requirePosInt(query.BizUnit, 'BizUnit'), SpecSeq: 0 });
}
export async function querySpecs(pool, query = {}) {
  const rows = await execQuerySp(pool, 'Evdm_SPDSpecMQuery_WEB', buildSpecFields(query), { timeoutMs: QUERY_TIMEOUT_MS });
  return { rows, columns: rows.length ? Object.keys(rows[0]) : [] };
}

export function buildOrderInfoFields(query = {}) {
  return pick(ORDERINFO_FIELDS, {
    BizUnit: requirePosInt(query.BizUnit, 'BizUnit'),
    SpecSeq: requirePosInt(query.SpecSeq, 'SpecSeq'),
    InOutCheckYN: flag(query.InOutCheckYN, ORDERINFO_DEFAULTS.InOutCheckYN),
    DVStatus: ORDERINFO_DEFAULTS.DVStatus,
  });
}
export async function queryOrderInfos(pool, query = {}) {
  const rows = await execQuerySp(pool, 'EVDM_SPDSpecOrderInfoQuery_WEB', buildOrderInfoFields(query), { timeoutMs: QUERY_TIMEOUT_MS });
  return { rows, columns: ORDERINFO_COLUMNS.map((c) => c.field) };
}

// ─── m3 생산BOM 본체 ──────────────────────────────────────────────────────────
export function buildPbomFields(query = {}) {
  // 🔴 POStatus 를 빼거나 0 으로 두면 **예외 없이 0행**이 된다(SP 분기에 0 이 없다).
  //    허용값만 통과시키고 나머지는 '선택안함'(전체)으로 수렴시킨다.
  const rawStatus = Number(query.POStatus);
  const allowed = Object.values(PO_STATUS);
  const poStatus = allowed.includes(rawStatus) ? rawStatus : PBOM_DEFAULTS.POStatus;
  return pick(PBOM_FIELDS, {
    BizUnit: requirePosInt(query.BizUnit, 'BizUnit'),
    SpecSeq: requirePosInt(query.SpecSeq, 'SpecSeq'),
    ModelSeq: optInt(query.ModelSeq),
    SerialNo: optText(query.SerialNo),
    OrderInfoSeq: requirePosInt(query.OrderInfoSeq, 'OrderInfoSeq'),
    POYn: flag(query.POYn, PBOM_DEFAULTS.POYn),
    POStatus: poStatus,
    IsStop: flag(query.IsStop, PBOM_DEFAULTS.IsStop),
    POchk: flag(query.POchk, PBOM_DEFAULTS.POchk),
    ProdPlanSeq: optInt(query.ProdPlanSeq),
  });
}

export async function queryPbom(pool, query = {}, opts = {}) {
  const rows = await execQuerySp(pool, opts.sp || PBOM_SP_WEB, buildPbomFields(query), { timeoutMs: QUERY_TIMEOUT_MS });
  // 원본 정렬이 결정적임을 실측 → 재정렬하지 않는다.
  const cap = capOf(opts.limit);
  return {
    rows: rows.slice(0, cap),
    totalRowCount: rows.length,
    truncated: rows.length > cap,
    cap,
    columns: PBOM_COLUMNS.map((c) => c.field),
  };
}

// ─── m16 Copy — 행 드릴 ───────────────────────────────────────────────────────
export function buildAddFields(query = {}) {
  return pick(ADD_FIELDS, {
    BizUnit: requirePosInt(query.BizUnit, 'BizUnit'),
    SpecSeq: requirePosInt(query.SpecSeq, 'SpecSeq'),
    ModelSeq: optInt(query.ModelSeq),
    SerialNo: optText(query.SerialNo),
    OrderInfoSeq: requirePosInt(query.OrderInfoSeq, 'OrderInfoSeq'),
    BomOrderSeq: requirePosInt(query.BomOrderSeq, 'BomOrderSeq'),
    BomOrderSerl: optInt(query.BomOrderSerl),
  });
}

export async function queryAddCandidates(pool, query = {}) {
  const rows = await execQuerySp(pool, 'evdm_SPDPBOMAddQuery', buildAddFields(query), { timeoutMs: QUERY_TIMEOUT_MS });
  return { rows, columns: rows.length ? Object.keys(rows[0]) : [] };
}

/** 상단 요약 — 구매/생산/중단 구성 비율. 원본에 없는 보조 표시이므로 규약을 명확히 둔다. */
export function summarize(rows = []) {
  const on = (v) => String(v ?? '').trim() === '1';
  return {
    itemCount: rows.length,
    purchase: rows.filter((r) => on(r.POYn)).length,
    produce: rows.filter((r) => on(r.PDYn)).length,
    stopped: rows.filter((r) => on(r.IsStop)).length,
  };
}
