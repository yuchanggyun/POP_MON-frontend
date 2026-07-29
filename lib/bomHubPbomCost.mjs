// 화면6 BOMHub조회-자재생산BOM 원가조회_EVDM (2003496) — 서버 전용 데이터 레이어
//
// 🔴 **원본은 쓰기 화면이다.** 웹은 조회 3메서드만 재현한다:
//     m1  Query      → Evdm_SPDSpecMQuery_WEB          (사양구조 목록,  sheet 161)
//     m2a SS1Query   → EVDM_SPDSpecOrderInfoQuery_WEB  (수주정보,      sheet 168)
//     m3  PBOMQuery  → evdm_SPDPBOMALLGroupPBOMQuery   (원가 본체 16열, sheet 1019) ← 본체
//   저장·삭제 6메서드는 SP 를 화이트리스트에 넣지 않아 호출 경로 자체가 없다.
//   ⛔ 특히 `EVDM_SPDSpecOrderInfoItemQuery` 는 **이름이 Query 인데 실테이블 DELETE+INSERT** 다.
//      절대 부르지 마라. (probe §5)
//
// 실측 근거: docs/bomhub-basic-web/probes/screen_2003496.md

// @ts-nocheck
import { execQuerySp } from './ksXml.mjs';
import {
  SPEC_FIELDS, ORDERINFO_FIELDS, COST_FIELDS, ORDERINFO_DEFAULTS,
  COST_COLUMNS, ORDERINFO_COLUMNS, ROW_CAP, ROW_CAP_MAX, QUERY_TIMEOUT_MS, stockState,
} from './bomHubPbomCostCodes.mjs';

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

function optInt(v) {
  const s = String(v ?? '').trim();
  return INT.test(s) ? Number(s) : 0;
}

function optText(v, max = 250) {
  return String(v ?? '').trim().slice(0, max);
}

/** 화이트리스트 밖 키를 봉투에 싣지 않는다 — raw spread 금지. */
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

// ─── m1 사양구조 목록 ─────────────────────────────────────────────────────────
export function buildSpecFields(query = {}) {
  const bizUnit = requirePosInt(query.BizUnit ?? query.bizUnit, 'BizUnit');
  // SpecSeq 는 목록 조회에서 0(전체)이다. 원본도 마스터 그리드를 전부 띄운다.
  return pick(SPEC_FIELDS, { BizUnit: bizUnit, SpecSeq: 0 });
}

export async function querySpecs(pool, query = {}) {
  const fields = buildSpecFields(query);
  const rows = await execQuerySp(pool, 'Evdm_SPDSpecMQuery_WEB', fields, {
    timeoutMs: QUERY_TIMEOUT_MS,
  });
  return { rows, columns: rows.length ? Object.keys(rows[0]) : [] };
}

// ─── m2a 수주정보 ─────────────────────────────────────────────────────────────
export function buildOrderInfoFields(query = {}) {
  const bizUnit = requirePosInt(query.BizUnit ?? query.bizUnit, 'BizUnit');
  const specSeq = requirePosInt(query.SpecSeq ?? query.specSeq, 'SpecSeq');
  // 화면6 은 이 조건 위젯이 없다(컨트롤 DefaultValue 0건) → 기본 '전체'.
  const raw = String(query.InOutCheckYN ?? '').trim();
  const inOut = raw === '1' || raw === '0' ? raw : ORDERINFO_DEFAULTS.InOutCheckYN;
  return pick(ORDERINFO_FIELDS, {
    BizUnit: bizUnit,
    SpecSeq: specSeq,
    InOutCheckYN: inOut,
    DVStatus: ORDERINFO_DEFAULTS.DVStatus,
  });
}

export async function queryOrderInfos(pool, query = {}) {
  const fields = buildOrderInfoFields(query);
  const rows = await execQuerySp(pool, 'EVDM_SPDSpecOrderInfoQuery_WEB', fields, {
    timeoutMs: QUERY_TIMEOUT_MS,
  });
  return { rows, columns: ORDERINFO_COLUMNS.map((c) => c.field) };
}

// ─── m3 원가 본체 (이 화면의 목적) ────────────────────────────────────────────
export function buildCostFields(query = {}) {
  // ⚠ 필수 등치조건 3키 — BizUnit·SpecSeq·OrderInfoSeq.
  //   OrderInfoSeq 를 빠뜨리면 SP 가 예외 없이 0행을 준다(조용한 무동작). 400 으로 명확히 거부한다.
  const bizUnit = requirePosInt(query.BizUnit ?? query.bizUnit, 'BizUnit');
  const specSeq = requirePosInt(query.SpecSeq ?? query.specSeq, 'SpecSeq');
  const orderInfoSeq = requirePosInt(query.OrderInfoSeq ?? query.orderInfoSeq, 'OrderInfoSeq');
  return pick(COST_FIELDS, {
    BizUnit: bizUnit,
    SpecSeq: specSeq,
    // WHERE 에 쓰이지 않지만 원본 봉투를 그대로 유지한다(계약 보존).
    ModelSeq: optInt(query.ModelSeq),
    SerialNo: optText(query.SerialNo),
    OrderInfoSeq: orderInfoSeq,
  });
}

export async function queryCost(pool, query = {}, opts = {}) {
  const fields = buildCostFields(query);
  const rows = await execQuerySp(pool, 'evdm_SPDPBOMALLGroupPBOMQuery', fields, {
    timeoutMs: QUERY_TIMEOUT_MS,
  });
  // 원본 SP 의 정렬이 결정적임을 실측했다 → **재정렬하지 않는다**(원본 순서 보존).
  const cap = capOf(opts.limit);
  const total = rows.length;
  return {
    rows: rows.slice(0, cap),
    totalRowCount: total,
    truncated: total > cap,
    cap,
    columns: COST_COLUMNS.map((c) => c.field),
  };
}

/** 원가 합계 — 화면 상단 요약용. 표시 계층이 아니라 여기서 계산해 클라 부하를 줄인다.
 *  ⚠ 재고 부족은 `stockState()` 규약을 따른다 — **null 을 0 으로 세지 않는다**(그러면 3.1배 부풀려진다). */
export function summarize(rows = []) {
  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  let shortage = 0, stockUnknown = 0;
  for (const r of rows) {
    const st = stockState(r);
    if (st === 'short') shortage++;
    else if (st === 'unknown') stockUnknown++;
  }
  return {
    itemCount: rows.length,
    purAmt: rows.reduce((a, r) => a + num(r.PurAmt), 0),
    inOutPrice: rows.reduce((a, r) => a + num(r.InOutPrice), 0),
    shortage,
    stockUnknown,
  };
}
