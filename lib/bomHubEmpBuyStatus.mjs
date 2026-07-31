// 화면8 BOMHub-담당자별구매진행상황조회_EVDM (2003638) — 서버 전용 데이터 레이어
//
// 🔴 **원본은 쓰기 화면이다.** Event 19「구매중단」→ `evdm_SPDPBOMEmpBuyStatusSave`
//    (UPDATE evdm_TPDSpecBomOrderBuyReq 의 IsStop·IsStopRemark 2컬럼).
//    **1단계는 조회만 재현한다.** 쓰기 SP 는 화이트리스트에 없어 호출 경로 자체가 없다.
//    쓰기 착수 조건은 DESIGN-2003638.md §7 — 계정이 sysadmin 이라 예전의 _SCOMLog 권한벽
//    (fail-closed)이 사라졌다. 게이트를 여는 순간 294만 행 테이블에 실제로 쓰인다.
//
// ★ m2 `Save` 는 이벤트·Lua 어디서도 도달 불가 + ServiceSeq=0 이라 SP 도 없다 → 재현 대상 아님.
//
// 실측 근거: docs/bomhub-basic-web/probes/screen_2003638.md §11-bis

// @ts-nocheck
import { execQuerySp } from './ksXml.mjs';
import {
  QUERY_FIELDS, QUERY_DEFAULTS, COLUMNS, VISIBLE_COLUMNS,
  QUERY_TIMEOUT_MS, ROW_CAP, ROW_CAP_MAX, PO_STATUS,
} from './bomHubEmpBuyStatusCodes.mjs';

const INT = /^\d+$/;
const YMD = /^\d{8}$/;
const PO_STATUS_VALUES = new Set(PO_STATUS.map((s) => s.value));

function bad(msg, code = 'BAD_PARAM') {
  const e = new Error(msg);
  e.code = code;
  return e;
}

function requirePosInt(v, name, hint = '') {
  const s = String(v ?? '').trim();
  if (!INT.test(s)) throw bad(`${name} 은(는) 필수이며 정수여야 합니다${hint}`);
  const n = Number(s);
  if (!(n > 0)) throw bad(`${name} 은(는) 0보다 커야 합니다${hint}`);
  if (!Number.isSafeInteger(n) || n > 2147483647) throw bad(`${name} 이(가) INT 범위를 벗어났습니다`);
  return n;
}

function optInt(v) {
  const s = String(v ?? '').trim();
  if (s === '') return 0;
  if (!INT.test(s)) throw bad('숫자 조건은 정수여야 합니다');
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n > 2147483647) throw bad('숫자 조건이 INT 범위를 벗어났습니다');
  return n;
}

function optText(v, max) {
  return String(v ?? '').trim().slice(0, max);
}

/**
 * 🔴 플래그는 **항상 '0'/'1' 로 확정**해 보낸다.
 * 빈 문자를 그대로 보내면 SP 조건이 양쪽 다 거짓이 되어 **예외 없이 0행**이 된다(실측).
 * 원본 클라이언트도 미체크를 '0' 으로 직렬화한다 — 저장값이 아니라 **동작을 재현**하는 것이다.
 */
const TRUE_TOKENS = new Set(['1', 'true', 'y', 'yes', 'on', 't']);
const FALSE_TOKENS = new Set(['0', 'false', 'n', 'no', 'off', 'f']);
function toFlag(v, dflt) {
  if (v === undefined || v === null) return dflt;
  const s = String(v).trim().toLowerCase();
  if (s === '') return dflt;
  if (TRUE_TOKENS.has(s)) return '1';
  if (FALSE_TOKENS.has(s)) return '0';
  return dflt;
}

function optYmd(v, name) {
  const s = String(v ?? '').trim();
  if (s === '') return '';
  if (!YMD.test(s)) throw bad(`${name} 은(는) yyyymmdd 8자리로 입력하세요(비우면 전체)`);
  return s;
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

/**
 * 봉투 조립 — 원본 컨트롤 `DefaultValue` 를 그대로 재현한다.
 *
 * ⚠ `SpecSeq` 를 필수로 둔 것은 실측 근거가 있다:
 *    사양구조를 비우면 BizUnit=2 에서 **108,411행 / 20,964ms**(운영 실측).
 *    0행 200 이 아니라 성능 문제라 400 으로 명확히 거절한다.
 * ⚠ 기간 필드명은 **`SrartDate`** — 원본 오타가 계약이다.
 */
export function buildQueryFields(query = {}) {
  const bizUnit = requirePosInt(query.BizUnit ?? query.bizUnit, '사업부문(BizUnit)');
  const specSeq = requirePosInt(
    query.SpecSeq ?? query.specSeq,
    '사양구조(SpecSeq)',
    ' — 사양구조를 비우면 10만 행을 넘어 조회가 20초 이상 걸립니다',
  );

  const from = optYmd(query.SrartDate ?? query.srartDate ?? query.fromDate, '구매계획일자(시작)');
  const to = optYmd(query.EndDate ?? query.endDate ?? query.toDate, '구매계획일자(종료)');
  if (from && to && from > to) throw bad(`구매계획일자 기간이 거꾸로입니다 (${from} ~ ${to})`);

  const serialFrom = optText(query.SerialNoFrom ?? query.serialNoFrom, 100);
  const serialTo = optText(query.SerialNoTo ?? query.serialNoTo, 100);

  // POStatus 는 0 이면 0행이 된다 — 알 수 없는 값은 기본(선택안함)으로 되돌린다.
  const rawStatus = optInt(query.POStatus ?? query.poStatus);
  const poStatus = PO_STATUS_VALUES.has(rawStatus) ? rawStatus : QUERY_DEFAULTS.POStatus;

  return pick(QUERY_FIELDS, {
    BizUnit: bizUnit,
    SpecSeq: specSeq,
    ModelSeq: optInt(query.ModelSeq ?? query.modelSeq),
    SerialNoFrom: serialFrom,
    SerialNoTo: serialTo,
    SrartDate: from,   // ← 오타가 계약
    EndDate: to,
    InOutCheckYN: toFlag(query.InOutCheckYN ?? query.inOutCheckYN, QUERY_DEFAULTS.InOutCheckYN),
    UserName: optText(query.UserName ?? query.userName, 20),
    POYn: toFlag(query.POYn ?? query.poYn, QUERY_DEFAULTS.POYn),
    IsStop: toFlag(query.IsStop ?? query.isStop, QUERY_DEFAULTS.IsStop),
    POStatus: poStatus,
    POchk: toFlag(query.POchk ?? query.poChk, QUERY_DEFAULTS.POchk),
    RealPOName: optText(query.RealPOName ?? query.realPOName, 20),
  });
}

/**
 * 조회 — 결과셋 1개 / SP 출력 42열.
 *
 * ★ **재정렬하지 않는다.** 원본 SP 의 행 순서가 결정적임을 실측했다(동일 입력 2회 동일).
 *   tie-breaker 를 부과하면 오히려 원본과 달라진다. (2003637·2003568 은 반대 사례였다)
 */
export async function queryRows(pool, query = {}, opts = {}) {
  const fields = buildQueryFields(query);
  const raw = await execQuerySp(pool, 'evdm_SPDPBOMEmpBuyStatusQuery', fields, {
    timeoutMs: QUERY_TIMEOUT_MS,
  });
  const cap = capOf(opts.limit);
  return {
    rows: raw.slice(0, cap),
    totalRowCount: raw.length,
    truncated: raw.length > cap,
    cap,
    // 화면에는 원본 그리드 36열만 낸다(SP 42열 중 6열은 원본에도 표시되지 않는다)
    columns: COLUMNS.map((c) => c.field),
    visibleColumns: VISIBLE_COLUMNS.map((c) => c.field),
    sentFields: fields,
  };
}

/**
 * 단계별 미진행 집계 — 화면 상단 요약.
 * 표시 계층이 아니라 여기서 계산해 클라 부하를 줄인다(다른 화면과 같은 방식).
 */
export function summarize(rows = []) {
  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const stage = { poReq: 0, appro: 0, po: 0, delv: 0, delvIn: 0 };
  let urgent = 0;
  for (const r of rows) {
    const order = num(r.OrderQty);
    if (num(r.POReqQty) < order) stage.poReq++;
    if (num(r.ApproReqQty) < order) stage.appro++;
    if (num(r.POQty) < order) stage.po++;
    if (num(r.DelvQty) < order) stage.delv++;
    if (num(r.DelvInQty) < order) stage.delvIn++;
    if (String(r.RequestYN ?? '').trim() === '1') urgent++;
  }
  return { itemCount: rows.length, stage, urgent };
}
