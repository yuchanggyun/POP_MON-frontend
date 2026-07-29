// BOMHub PBOM출고요청 2화면 — 서버 전용 데이터 레이어
//   2003664 (std) / 2003699 (cp)  — **조회 전용**. 저장 메서드는 원본에도 0건이다.
//
// 실측 근거: vault `15_W7-probe-PBOM출고요청2화면.md`
// 계약 요약:
//   SS1 사양구조   Evdm_SPDSpecMQuery_WEB            svc 2002727 / DataBlock1
//   SS2 수주정보   EVDM_SPDSpecOrderInfoQuery_WEB    svc 2002728 / DataBlock2
//   메인 PBOM      evdm_SPDGroupStructurePBOMMatOut_Query(_CP)  svc 2003169 / DataBlock2  ← 결과셋 2개
//   이력           ...MatOutTracking_Query           svc 2003169 / DataBlock3            ← 결과셋 2개

// @ts-nocheck
import { execQuerySp, execQuerySpAllRecordsets } from './ksXml.mjs';
import {
  resolveVariant,
  SPEC_FIELDS, ORDERINFO_FIELDS, PBOM_FIELDS, TRACKING_FIELDS,
  ORDERINFO_DEFAULTS, SORT_KEYS, pbomColumnsFor,
  ROW_CAP, ROW_CAP_MAX, QUERY_TIMEOUT_MS, trimFlag,
} from './bomHubPbomMatOutCodes.mjs';

const INT = /^\d+$/;

function bad(msg, code = 'BAD_PARAM') {
  const e = new Error(msg);
  e.code = code;
  return e;
}

/** 양의 정수 필수 검증. 0·빈값·비정수를 전부 거부한다. */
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

/** 화이트리스트 밖 키를 절대 봉투에 싣지 않는다 — raw spread 금지 원칙. */
function pick(allowed, src) {
  const out = {};
  for (const k of allowed) if (src[k] !== undefined) out[k] = src[k];
  return out;
}

// ─── SS1 사양구조 ─────────────────────────────────────────────────────────────
export function buildSpecFields(query = {}) {
  const bizUnit = requirePosInt(query.BizUnit ?? query.bizUnit, 'BizUnit');
  // ⚠ SpecSeq 는 SP 본문에서 필터가 주석 처리돼 무시된다. 계약 유지를 위해 자리만 채운다.
  return pick(SPEC_FIELDS, { BizUnit: bizUnit, SpecSeq: 0 });
}

export async function querySpecs(pool, query = {}) {
  const fields = buildSpecFields(query);
  const rows = await execQuerySp(pool, 'Evdm_SPDSpecMQuery_WEB', fields, {
    timeoutMs: QUERY_TIMEOUT_MS,
  });
  return { rows: rows ?? [], columns: ['BizUnit', 'BizUnitName', 'SpecSeq', 'SpecName'] };
}

// ─── SS2 수주정보 ─────────────────────────────────────────────────────────────
export function buildOrderInfoFields(query = {}) {
  const bizUnit = requirePosInt(query.BizUnit ?? query.bizUnit, 'BizUnit');
  // 🔴 SpecSeq 필수 — SP 가 `(@SpecSeq = 0 OR ...)` 패턴이라 0이면 전량 스캔이 된다.
  //    LEFT JOIN 10개 + 상관 서브쿼리 3개가 붙어 있어 방치하면 웹이 버티지 못한다.
  const specSeq = requirePosInt(query.SpecSeq ?? query.specSeq, 'SpecSeq');

  // 🔴 원본 DefaultValue 재현 — 미지정이면 서버가 '1'(출하완료제외)을 강제한다.
  //    빠뜨리면 출하 완료분까지 전량 조회된다(2003774 와 동일 함정).
  const raw = query.InOutCheckYN ?? query.inOutCheckYN;
  const inOut = raw === undefined || raw === null || raw === ''
    ? ORDERINFO_DEFAULTS.InOutCheckYN
    : (trimFlag(raw) === '0' ? '0' : '1');

  return pick(ORDERINFO_FIELDS, {
    BizUnit: bizUnit,
    SpecSeq: specSeq,
    InOutCheckYN: inOut,
    // 우리 PgmSeq 는 ELSE 경로라 DVStatus 분기를 타지 않는다. 0 고정.
    DVStatus: ORDERINFO_DEFAULTS.DVStatus,
  });
}

export async function queryOrderInfos(pool, query = {}) {
  const fields = buildOrderInfoFields(query);
  const rows = await execQuerySp(pool, 'EVDM_SPDSpecOrderInfoQuery_WEB', fields, {
    timeoutMs: QUERY_TIMEOUT_MS,
  });
  const list = rows ?? [];
  return {
    rows: list,
    columns: list.length ? Object.keys(list[0]) : [],
    appliedInOutCheckYN: fields.InOutCheckYN,
  };
}

// ─── 메인 PBOM (결과셋 2개: SSNew1 작업지시 + SSNew2 자재) ──────────────────────
export function buildPbomFields(query = {}) {
  // 🔴 3개 필수 — SP 의 #TMPPBOM 좁힘이 `A.BizUnit=@BizUnit AND A.SpecSeq=@SpecSeq
  //    AND A.OrderInfoSeq=@OrderInfoSeq` 로 전부 `= @param`(0 허용 없음)이다.
  //    하나라도 0이면 결과가 0행이 되므로, 사용자에게 빈 화면을 주느니 400 으로 명확히 거부한다.
  const BizUnit = requirePosInt(query.BizUnit ?? query.bizUnit, 'BizUnit');
  const SpecSeq = requirePosInt(query.SpecSeq ?? query.specSeq, 'SpecSeq');
  const OrderInfoSeq = requirePosInt(query.OrderInfoSeq ?? query.orderInfoSeq, 'OrderInfoSeq');

  return pick(PBOM_FIELDS, {
    BizUnit,
    SpecSeq,
    OrderInfoSeq,
    ModelSeq: optInt(query.ModelSeq ?? query.modelSeq),
    SerialNo: optText(query.SerialNo ?? query.serialNo, 250),
    // 0 = 전체(SP 가 `@WorkOrderSeq = 0 OR WorkOrderSeq = @WorkOrderSeq` 로 처리)
    WorkOrderSeq: optInt(query.WorkOrderSeq ?? query.workOrderSeq),
  });
}

/** 🔴 결정적 정렬 — 원본 ORDER BY 에 실 PK(BomOrderSeq)가 빠져 있어 동률이 생긴다.
 *  절단(top-N)보다 **먼저** 적용해야 매번 같은 행이 잘린다. */
export function stableSort(rows) {
  const keyOf = (r) => SORT_KEYS.map((k) => {
    const v = r?.[k];
    return typeof v === 'number' ? v : String(v ?? '');
  });
  return [...rows].sort((a, b) => {
    const ka = keyOf(a); const kb = keyOf(b);
    for (let i = 0; i < ka.length; i++) {
      const x = ka[i]; const y = kb[i];
      if (x === y) continue;
      if (typeof x === 'number' && typeof y === 'number') return x - y;
      // DB 콜레이션(Korean_Wansung_CI_AS)과 JS 정렬은 27.1% 어긋난다는 실측이 있다.
      // 여기서는 '원본 순서 재현'이 아니라 '웹 자기재현성'이 목적이므로 단순 비교로 충분하다.
      return String(x) < String(y) ? -1 : 1;
    }
    return 0;
  });
}

export async function queryPbom(pool, variantKey, query = {}, opts = {}) {
  const variant = resolveVariant(variantKey);
  const fields = buildPbomFields(query);

  const cap = Math.min(
    Math.max(Number(opts.limit) > 0 ? Number(opts.limit) : ROW_CAP, 1),
    ROW_CAP_MAX,
  );

  const sets = await execQuerySpAllRecordsets(pool, variant.pbomSp, fields, {
    timeoutMs: QUERY_TIMEOUT_MS,
  });

  // 결과셋 계약: [0]=SSNew1(작업지시번호, 첫 행 '전체' 고정), [1]=SSNew2(자재생산 PBOM)
  const workOrders = sets?.[0] ?? [];
  const rawRows = sets?.[1] ?? [];

  const sorted = stableSort(rawRows);
  const rows = sorted.slice(0, cap);

  return {
    variant: variant.key,
    workOrders,
    rows,
    columns: pbomColumnsFor(variant.key).map((c) => c.field),
    totalRowCount: rawRows.length,
    truncated: rawRows.length > rows.length,
    cap,
  };
}

// ─── 출고요청/출고 이력 (결과셋 2개) ───────────────────────────────────────────
export function buildTrackingFields(query = {}) {
  return pick(TRACKING_FIELDS, {
    BomOrderSeq: requirePosInt(query.BomOrderSeq ?? query.bomOrderSeq, 'BomOrderSeq'),
    BomOrderSerl: requirePosInt(query.BomOrderSerl ?? query.bomOrderSerl, 'BomOrderSerl'),
  });
}

export async function queryOutHistory(pool, query = {}) {
  const fields = buildTrackingFields(query);
  const sets = await execQuerySpAllRecordsets(
    pool, 'evdm_SPDGroupStructurePBOMMatOutTracking_Query', fields,
    { timeoutMs: QUERY_TIMEOUT_MS },
  );
  return {
    outReqHistory: sets?.[0] ?? [],   // Sheet1 — OutReqNo, ReqDate, DeptName, EmpName
    matOutHistory: sets?.[1] ?? [],   // Sheet2 — MatOutNo, MatOutDate, MatOutEmpName
  };
}
