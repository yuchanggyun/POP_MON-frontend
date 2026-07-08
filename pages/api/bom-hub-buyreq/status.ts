// GET /api/bom-hub-buyreq/status — 쓰기 게이트 상태 신호(READ-ONLY).
// Task 5의 조회 라우트를 건드리지 않고 클라이언트가 writeEnabled를 받도록 분리한 경량 엔드포인트.
// (MRP는 codes 응답에 writeEnabled를 실어 나르지만, buyreq 조회 라우트는 이미 리뷰 완료라 별도 status로 노출.)
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { isBuyReqWriteEnabled } from '../../../lib/ksXmlWrite.mjs';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  return res.status(200).json({ ok: true, data: { writeEnabled: isBuyReqWriteEnabled() } });
}
