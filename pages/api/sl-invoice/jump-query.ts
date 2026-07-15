// POST /api/sl-invoice/jump-query — BOMHub(2003497)에서 선택된 BOM 행 키 → 거래명세서(2002821) 라인 payload. READ-ONLY.
// 원본: evdm_SPDPBOMInvoiceItemJumpQuery (화면 거래명세서입력_evdm, PgmSeq=2002821, BOMHub 점프 수신측).
// body: {keys: {bomOrderSeq, bomOrderSerl}[]} — 원소별 bomOrderSeq/bomOrderSerl 양의 정수 검증
// (buyreq Minor 교훈: 조용한 빈행 대신 명시 400). 빈 배열/비배열 → 400, 상한 500 초과 → 400.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { jumpQuery } from '../../../lib/slInvoice.mjs';

type Ok = { ok: true; data: { rows: any[] }; meta: { elapsedMs: number; rowCount: number } };
type Err = { ok: false; error: string; code: string };

const MAX_KEYS = 500;

function toInt(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'POST only', code: 'METHOD' });
  }
  const body = req.body ?? {};
  const rawKeys = body.keys;
  if (!Array.isArray(rawKeys) || rawKeys.length === 0) {
    return res.status(400).json({ ok: false, error: 'keys 필수(비어있지 않은 배열)', code: 'BAD_PARAM' });
  }
  if (rawKeys.length > MAX_KEYS) {
    return res.status(400).json({ ok: false, error: `keys는 최대 ${MAX_KEYS}건까지 가능합니다`, code: 'TOO_MANY' });
  }
  const keys: { bomOrderSeq: number; bomOrderSerl: number }[] = [];
  for (const k of rawKeys) {
    if (k === null || typeof k !== 'object' || Array.isArray(k)) {
      return res.status(400).json({ ok: false, error: 'keys 항목 형식 오류', code: 'BAD_PARAM' });
    }
    const bomOrderSeq = toInt((k as any).bomOrderSeq);
    const bomOrderSerl = toInt((k as any).bomOrderSerl);
    if (!bomOrderSeq || !bomOrderSerl) {
      return res.status(400).json({
        ok: false,
        error: 'keys 항목의 bomOrderSeq/bomOrderSerl 필수(양의 정수)',
        code: 'BAD_PARAM',
      });
    }
    keys.push({ bomOrderSeq, bomOrderSerl });
  }
  try {
    const t0 = Date.now();
    const pool = await getPool();
    const rows = await jumpQuery(pool, { keys });
    return res.status(200).json({
      ok: true,
      data: { rows },
      meta: { elapsedMs: Date.now() - t0, rowCount: rows.length },
    });
  } catch (e: any) {
    console.error('[sl-invoice/jump-query]', e);
    return res.status(500).json({ ok: false, error: '점프조회 실패', code: 'DB_ERROR' });
  }
}
