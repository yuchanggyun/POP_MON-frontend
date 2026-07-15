// POST /api/sl-invoice/precheck — 거래명세서(2002821) 저장 전 사전통제 2종. READ-ONLY.
// 원본: _SSLCustCreditLimitCheck(여신한도, §5.2) / _SSLItemMinPriceCheck(최저판매가, §5.3).
// 두 SP 모두 T1이 실테이블 DML 0건으로 전수검사(전부 #temp 대상) — **조회 성격이므로 쓰기 게이트와 무관**.
//
// ★★ **판정을 내리지 않는다 — 원시 필드를 그대로 전달한다.**
//   `procType`은 "판정"이 아니라 "위반 시 취할 조치(정책)"다. `.206` 실측(2026-07-16): 여신 체크가
//   `IsOverCredit='0'`(위반 아님)인데도 `ProcType=1086003`(BLOCK)을 방출 — CASE식이 `PgmType`만 보고
//   환경설정값을 그대로 내려주기 때문이며 위반 여부와 무관한 행 불변 스칼라다(lib/slInvoice.mjs PROC_TYPE 주석).
//   → `procType`으로 차단하면 정상 건까지 100% 오차단. **차단 판정 = `isOverCredit`/`isMinPrice`가 true인
//     경우에 한해 `procType`으로 강도 결정** — 그 결정은 T9(UI) 몫이고 본 라우트는 운반만 한다.
// ⚠ 최저판매가 통제는 현재 전 회사 OFF → `procType`이 `null`로 올 수 있다. **null은 정상 응답이다**
//   (SP가 해당 행을 UPDATE하지 않은 것 — 에러 아님). 그대로 200으로 통과시킨다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { precheckCredit, precheckMinPrice } from '../../../lib/slInvoice.mjs';

type Ok = {
  ok: true;
  data: { procType: number | null; isOverCredit?: boolean; isMinPrice?: boolean; rows: any[] };
};
type Err = { ok: false; error: string; code: string };

const MAX_ITEMS = 500;
const KINDS = ['credit', 'minprice'] as const;

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  }
  const body = req.body ?? {};
  const kind = body.kind;
  if (!KINDS.includes(kind)) {
    return res.status(400).json({ ok: false, error: "kind 필수('credit' | 'minprice')", code: 'BAD_PARAM' });
  }
  try {
    const pool = await getPool();
    if (kind === 'credit') {
      const header = body.header;
      if (header === null || typeof header !== 'object' || Array.isArray(header)) {
        return res.status(400).json({ ok: false, error: 'header 필수(객체)', code: 'BAD_PARAM' });
      }
      const r = await precheckCredit(pool, { header, totalAmt: body.totalAmt });
      // 원시 필드 그대로 — 판정 계산 금지(상단 ★★ 참조)
      return res.status(200).json({
        ok: true,
        data: { procType: r.procType, isOverCredit: r.isOverCredit, rows: r.rows },
      });
    }
    const items = body.items;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, error: 'items 필수(비어있지 않은 배열)', code: 'BAD_PARAM' });
    }
    if (items.length > MAX_ITEMS) {
      return res.status(400).json({ ok: false, error: `items는 최대 ${MAX_ITEMS}건까지 가능합니다`, code: 'TOO_MANY' });
    }
    const r = await precheckMinPrice(pool, { items, currSeq: body.currSeq, sourceSeq: body.sourceSeq });
    // 원시 필드 그대로 — procType이 null이어도 정상(통제 OFF)
    return res.status(200).json({
      ok: true,
      data: { procType: r.procType, isMinPrice: r.isMinPrice, rows: r.rows },
    });
  } catch (e: any) {
    console.error('[sl-invoice/precheck]', e);
    return res.status(500).json({ ok: false, error: '사전통제 조회 실패', code: 'DB_ERROR' });
  }
}
