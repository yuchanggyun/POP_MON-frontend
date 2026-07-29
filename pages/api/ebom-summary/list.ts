// GET /api/ebom-summary/list — Summarized 설계BOM조회_evdm(2003393). READ-ONLY. 무캐시.
// SP: evdm_SPDSummarizedEBOMQuery (svc 2002876/1, 131003 Data 직결) — 원본 그대로 호출
// 계약·실측 근거: docs/bomhub-basic-web/probes/screen_2003393.md
//
// ★ 방어 수준을 화면마다 다르게 잡은 이유 (세 화면 비교)
//
//   화면            최악 응답   정렬      조건 비웠을 때   → 필요한 방어
//   ─────────────────────────────────────────────────────────────────────
//   2003774         59초        비결정적   46.7만행        사본 SP + 선택도 가드 + 타임아웃
//   2003268         0.7초       결정적     0행(SP가 차단)   SpecSeq 필수 거절만
//   **2003393**     **3.9초**   결정적     **최대 7행**     **타임아웃 + 입력 형식 검증만**
//
//   같은 BOMHub 조회 화면이라도 실측 결과가 다르면 방어도 달라야 한다.
//   2003774의 장치를 여기 복사하면 근거 없는 과잉 설계다.
//
// ⚠ 개발 DB 에서는 같은 SP 가 10분을 넘겼다. 운영이 진실이다(사장 지시: 데이터 검증은 운영 기준).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryEbomSummary, isSupportedBizUnit, BIZUNIT_TO_BIZGROUP, QUERY_TIMEOUT_MS } from '../../../lib/ebomSummary.mjs';

type Ok = {
  ok: true;
  data: { rows: any[] };
  meta: { elapsedMs: number; rowCount: number; columns: string[]; bizGroup: string };
};
type Err = { ok: false; error: string; code: string };

function one(v: unknown): string {
  return String(Array.isArray(v) ? v[0] : v ?? '').trim();
}

const INT32_MAX = 2147483647;
/** 양의 정수만. INT32 초과는 -1(무효) — SP의 OPENXML INT 변환 실패로 조건이 조용히 사라지는 것을 막는다. */
function toInt(v: unknown): number {
  const s = one(v);
  if (s === '') return 0;
  if (!/^\d+$/.test(s)) return -1;
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n > INT32_MAX) return -1;
  return n;
}

// ─── 제품번호 입력 검증 ───────────────────────────────────────────────────────
// 이 화면은 좁힘 가드가 없다(조건을 비워도 최대 7행이라 필요 없다). 대신 제품번호가
// **자유 입력**이므로 형식 검증은 있어야 한다.
//
// ⚠ 2003774에서 배운 것: **SQL 의 문자 규칙을 앱에서 흉내내지 않는다.**
//   거기서는 SP 의 REPLACE 를 JS 로 재현하려다 전각 '＃' 로 뚫렸다.
//   여기서는 애초에 흉내낼 대상이 없다 — SP 는 `@PartNo` 를 **동등 비교**로만 쓰고 LIKE 를 쓰지 않는다
//   (실측: ItemNo='%' → 0행. 와일드카드가 통하지 않는다).
//   그래서 "유효 문자만 남긴다"가 아니라 **유효하지 않으면 거절**하는 단순 화이트리스트로 충분하다.
const ITEM_NO_RE = /^[0-9A-Za-z가-힣_\-.\/]{1,200}$/;

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }

  const ItemNo = one(req.query.itemNo);
  const BizUnit = toInt(req.query.bizUnit);

  if (BizUnit < 0) {
    return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: 'bizUnit 은 양의 정수여야 합니다' });
  }
  if (!BizUnit) {
    return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: '사업부문(bizUnit)은 필수입니다' });
  }
  // SP 내부 CASE 문에 없는 사업부문은 BIZ_GROUP 변환이 안 되어 **항상 0행**이다.
  // 그대로 200/0행을 주면 "데이터가 없다"로 오해하므로 여기서 명확히 거절한다.
  if (!isSupportedBizUnit(BizUnit)) {
    return res.status(400).json({
      ok: false,
      code: 'BIZUNIT_UNSUPPORTED',
      error:
        `이 화면이 지원하지 않는 사업부문입니다(bizUnit=${BizUnit}). ` +
        `설계BOM 전개가 가능한 사업부문: ${Object.keys(BIZUNIT_TO_BIZGROUP).join(', ')}`,
    });
  }
  if (!ItemNo) {
    return res.status(400).json({
      ok: false,
      code: 'ITEMNO_REQUIRED',
      error: '제품번호를 입력하세요. 원본 화면과 동일하게, 제품번호 없이는 BOM 을 전개하지 않습니다.',
    });
  }
  if (!ITEM_NO_RE.test(ItemNo)) {
    return res.status(400).json({
      ok: false,
      code: 'ITEMNO_INVALID',
      error:
        '제품번호 형식이 올바르지 않습니다(영숫자·한글·하이픈·언더스코어·마침표·슬래시만, 200자 이내). ' +
        '이 화면은 부분검색을 지원하지 않습니다 — 정확한 제품번호를 입력하세요.',
    });
  }

  try {
    const t0 = Date.now();
    const pool = await getPool();
    const { columns, rows } = await queryEbomSummary(pool, { ItemNo, BizUnit });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      ok: true,
      data: { rows },
      meta: {
        elapsedMs: Date.now() - t0,
        rowCount: rows.length,
        columns,
        bizGroup: BIZUNIT_TO_BIZGROUP[BizUnit],
      },
    });
  } catch (e: any) {
    console.error('[ebom-summary/list]', e);
    if (e?.code === 'SP_TIMEOUT') {
      return res.status(504).json({
        ok: false,
        code: 'SP_TIMEOUT',
        error: `조회가 ${QUERY_TIMEOUT_MS}ms 를 넘어 중단했습니다. 이 화면은 운영 실측 최악이 3.9초라 이례적입니다 — 담당자에게 알려주세요.`,
      });
    }
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
