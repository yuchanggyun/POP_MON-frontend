// GET /api/ebom-summary-plm3/list — Summarized 설계BOM조회PLM3th_evdm(2003548). READ-ONLY. 무캐시.
// SP: evdm_SPDSummarizedEBOM3thQuery (svc 2002876, 131003 Data 직결) — 원본 그대로 호출
// 계약·실측 근거: docs/bomhub-basic-web/probes/screen_2003548.md
//
// 1세대(/api/ebom-summary/list, 2003393)와 **입력 계약·출력 30컬럼이 동일**하다(운영 실행 확인).
// 다른 것은 SP 이름 · PgmSeq · **BizUnit 매핑** · 소스 인터페이스 넷뿐이라 lib 을 공용으로 쓴다.
//
// ★ 1세대와 결정적으로 다른 점 — BizUnit 매핑이 10개다(1세대 12개)
//   3세대 전개엔진 `EVDM_SPDEBOM3thSpread` 의 CASE 문에 **`17`(트럭)·`33`(특장 별칭)이 없다.**
//   즉 그 두 사업부문을 고르면 SP 가 BIZ_GROUP 변환에 실패해 **항상 0행**이다.
//   "같은 기능의 1세대/3세대니까 매핑도 같겠지"라고 가정하면 조용히 빈 화면이 된다.
//   → 미지원 사업부문은 200/0행이 아니라 **400 으로 명확히 거절**한다.
//
// 성능: 운영 실측 최악 1,504ms / 272행. 1세대(3.9초/2,470행)보다 가볍다.
//   → 사본 SP·좁힘 가드 불필요. 타임아웃(10초)만 둔다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import {
  queryEbomSummary, isSupportedBizUnit, EBOM_GEN3, QUERY_TIMEOUT_MS_3TH,
} from '../../../lib/ebomSummary.mjs';

type Ok = {
  ok: true;
  data: { rows: any[] };
  meta: { elapsedMs: number; rowCount: number; columns: string[]; bizGroup: string; generation: string };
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

// 제품번호는 자유 입력이지만 SP 가 **동등 비교**만 하고 LIKE 를 쓰지 않는다(1세대에서 실측).
// 그래서 "유효 문자만 남긴다"가 아니라 유효하지 않으면 거절하는 단순 화이트리스트로 충분하다.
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
  if (!isSupportedBizUnit(BizUnit, EBOM_GEN3)) {
    return res.status(400).json({
      ok: false,
      code: 'BIZUNIT_UNSUPPORTED',
      error:
        `PLM 3세대 설계BOM 이 지원하지 않는 사업부문입니다(bizUnit=${BizUnit}). ` +
        `지원 사업부문: ${Object.keys(EBOM_GEN3.bizMap).join(', ')}. ` +
        `이 사업부문은 1세대 화면(/ebom-summary)에서 조회하세요.`,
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
    const { columns, rows } = await queryEbomSummary(pool, { ItemNo, BizUnit }, {}, EBOM_GEN3);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      ok: true,
      data: { rows },
      meta: {
        elapsedMs: Date.now() - t0,
        rowCount: rows.length,
        columns,
        bizGroup: EBOM_GEN3.bizMap[BizUnit],
        generation: 'PLM3th',
      },
    });
  } catch (e: any) {
    console.error('[ebom-summary-plm3/list]', e);
    if (e?.code === 'SP_TIMEOUT') {
      return res.status(504).json({
        ok: false,
        code: 'SP_TIMEOUT',
        error: `조회가 ${QUERY_TIMEOUT_MS_3TH}ms 를 넘어 중단했습니다. 운영 실측 최악이 1.5초라 이례적입니다 — 담당자에게 알려주세요.`,
      });
    }
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
