// GET /api/sl-invoice/status — 쓰기 게이트 상태 신호(READ-ONLY).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { isInvoiceWriteEnabled } from '../../../lib/ksXmlWrite.mjs';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  return res.status(200).json({ ok: true, data: { writeEnabled: isInvoiceWriteEnabled() } });
}
