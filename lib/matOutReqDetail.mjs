// frontend/lib/matOutReqDetail.mjs
// 자재출고요청입력(추가)_evdm (2002642) — 조회(m2) 데이터 레이어. READ-ONLY.
//
// 원화면 m2.4 (mi_svc 2000181/2) 의 ord1·2·3 을 그대로 재현한다:
//   ord1 `_SPDMMOutReqQuery`         (svc 2988    · DataBlock1) → 헤더
//   ord2 `_SPDMMOutReqGoodQuery`     (svc 2988    · DataBlock2) → 공정품
//   ord3 `evdm_SPDMMOutReqItemQuery` (svc 2000182 · DataBlock3) → 자재(EVDM 확장 포함)
//
// ⚠ 계층마다 **서비스와 블록이 다르다.** 하나로 뭉치면 OPENXML 이 0행을 파싱해 빈 화면이 된다.
// 계약: docs/erp-matout-web/probes/matout_write_contract.md
import { execQuerySp } from './ksXml.mjs';

// 표시 정의는 클라이언트 번들에 들어가야 하므로 별도 파일에 둔다(여기서 재수출만 한다).
// 화면이 이 파일을 import 하면 mssql→tls 가 딸려와 500 이 난다 — matOutReqView 를 쓸 것.
export { HEADER_FIELDS, DETAIL_COLUMNS } from './matOutReqView.mjs';

/** 조회 대상 3계층 — 실행 순서 그대로. */
export const DETAIL_STEPS = [
  { key: 'header', sp: '_SPDMMOutReqQuery' },
  { key: 'goods', sp: '_SPDMMOutReqGoodQuery' },
  { key: 'items', sp: 'evdm_SPDMMOutReqItemQuery' },
];

/** nchar 꼬리 공백 제거 — 원본 SP 가 고정폭으로 패딩해 내보낸다. */
export function trimValue(v) {
  return typeof v === 'string' ? v.replace(/\s+$/, '') : v;
}

/**
 * 조회 키 검증 — **`OutReqSeq` 만 받는다.**
 *
 * ⚠ 원문 실측: `_SPDMMOutReqQuery` 의 `OPENXML … WITH (OutReqSeq INT)` 에 **`OutReqNo` 가 없다.**
 *   요청번호를 실어 보내면 **조용히 무시**되고 `@OutReqSeq=0` 이 되어 `WHERE A.OutReqSeq = 0`
 *   → 예외 없이 0행이 돌아온다(실제로 이 함정에 걸렸다).
 *   따라서 요청번호로 찾으려면 목록 조회(`req-list`, 5369)에서 `OutReqSeq` 를 받아 와야 한다 —
 *   원화면도 «조회 → 선택» 흐름이다.
 */
export function buildDetailFields(query = {}) {
  const seq = String(query.OutReqSeq ?? '').trim();
  if (!seq) {
    throw new Error(
      'OutReqSeq 는 필수입니다 (요청번호로는 조회되지 않습니다 — 목록에서 건을 선택하세요)',
    );
  }
  const n = Number(seq);
  if (!Number.isInteger(n) || n <= 0) throw new Error('OutReqSeq 는 양의 정수여야 합니다');
  return { OutReqSeq: String(n) };
}

/** SP 결과행 정규화 — 값 트림만 한다(컬럼 선별은 화면이 COLUMNS 로 한다). */
export function normalizeRows(rows) {
  return (rows ?? []).map((r) => {
    const o = {};
    for (const [k, v] of Object.entries(r)) o[k] = trimValue(v);
    return o;
  });
}

/**
 * 3계층 조회. 각 스텝은 **자기 서비스·블록**으로 호출된다(SP_WHITELIST 등록값).
 * @returns {Promise<{header: object|null, goods: object[], items: object[], found: boolean}>}
 */
export async function queryMatOutReqDetail(pool, query = {}) {
  const fields = buildDetailFields(query);
  const out = {};
  for (const step of DETAIL_STEPS) {
    out[step.key] = normalizeRows(await execQuerySp(pool, step.sp, fields, { timeoutMs: 30_000 }));
  }
  const header = out.header[0] ?? null;
  return {
    header,
    goods: out.goods,
    items: out.items,
    found: Boolean(header),
    counts: { goods: out.goods.length, items: out.items.length },
  };
}
