// GET /api/sl-invoice/status — 쓰기 게이트 상태 신호(READ-ONLY).
import type { NextApiRequest, NextApiResponse } from 'next';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  // Task 8에서 isInvoiceWriteEnabled()로 교체 — 저장 체인(ord12/ord13/ord17) 도입 전까지 쓰기 게이트는 항상 OFF.
  return res.status(200).json({ ok: true, data: { writeEnabled: false } });
}
