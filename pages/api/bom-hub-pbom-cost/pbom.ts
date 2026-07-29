// GET /api/bom-hub-pbom-cost/pbom — ★m3 원가 본체 (svc 2002876 m13), 이 화면의 목적
//
// 🔴 좁힘 강제 — BizUnit / SpecSeq / **OrderInfoSeq** 3키 전부 필수(>0).
//    SP 최종 WHERE 가 `A.BizUnit=@BizUnit AND A.SpecSeq=@SpecSeq AND A.OrderInfoSeq=@OrderInfoSeq`
//    라 하나라도 빠지면 **예외 없이 0행**이 된다. 빈 화면을 주느니 400 으로 명확히 거부한다.
//    (ModelSeq·SerialNo 는 봉투에는 있으나 WHERE 에 쓰이지 않는다 — 좁힘 수단이 아니다.)
//
// ⚠ 성능 — 운영 실측 **1,972행 / 8.3초**. TOP N 으로 줄지 않는다(SP 내부에서 이미 다 계산한다).
//    분포에 의존하지 않는 방어선은 타임아웃(90초)이고, 행 상한은 전송량 보호일 뿐이다.
//
// ⚠ 정렬 — 원본 SP 정렬이 결정적임을 실측(2회 실행 행 순서 동일)했으므로 **재정렬하지 않는다**.
//    2003774·2003637 처럼 tie-breaker 를 부과하면 오히려 원본과 달라진다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryCost, summarize } from '../../../lib/bomHubPbomCost.mjs';
import { assertGet, sendError, noStore } from './_shared';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const t0 = Date.now();
  const { limit, ...query } = req.query as Record<string, any>;
  try {
    const pool = await getPool();
    const out = await queryCost(pool, query, { limit });
    return res.status(200).json({
      ok: true,
      data: { rows: out.rows, summary: summarize(out.rows) },
      meta: {
        elapsedMs: Date.now() - t0,
        rowCount: out.rows.length,
        totalRowCount: out.totalRowCount,
        truncated: out.truncated,
        cap: out.cap,
        columns: out.columns,
      },
    });
  } catch (e) { return sendError(res, e); }
}
