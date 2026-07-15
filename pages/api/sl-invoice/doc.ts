// GET /api/sl-invoice/doc?invoiceSeq= — 거래명세서(2002821) 단건 조회(헤더+라인). READ-ONLY.
// 원본: _SSLInvoiceQuery(헤더, DataBlock1) + _SSLInvoiceItemQuery(라인, DataBlock2) — 둘 다 @2328.
// T1 §9: 2002821 조회는 InvoiceSeq 단건 상세로딩 — 표준 목록 SP 없음, list 대신 doc(단건)로 계약.
// 미존재 InvoiceSeq는 에러가 아니다 → 200 + {header:null, items:[]} (pu-poreq/doc 선례).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryInvoiceDoc } from '../../../lib/slInvoice.mjs';

type Ok = { ok: true; data: { header: any; items: any[] } };
type Err = { ok: false; error: string; code: string };

function toInt(v: unknown): number | null {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }
  const invoiceSeq = toInt(req.query.invoiceSeq);
  if (!invoiceSeq) {
    return res.status(400).json({ ok: false, error: 'invoiceSeq 필수(양의 정수)', code: 'BAD_PARAM' });
  }
  try {
    const pool = await getPool();
    const doc = await queryInvoiceDoc(pool, { invoiceSeq });
    return res.status(200).json({ ok: true, data: doc });
  } catch (e: any) {
    console.error('[sl-invoice/doc]', e);
    return res.status(500).json({ ok: false, error: '거래명세서 조회 실패', code: 'DB_ERROR' });
  }
}
