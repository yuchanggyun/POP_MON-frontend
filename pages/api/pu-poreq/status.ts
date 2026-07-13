// GET /api/pu-poreq/status — 쓰기 게이트 상태 신호(READ-ONLY).
// Task 11에서 isPoReqWriteEnabled()로 교체
import type { NextApiRequest, NextApiResponse } from 'next';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  return res.status(200).json({ ok: true, data: { writeEnabled: false } });
}
