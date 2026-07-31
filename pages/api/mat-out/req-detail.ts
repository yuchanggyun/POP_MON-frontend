// GET /api/mat-out/req-detail?OutReqNo=... — 자재출고요청 3계층 조회 (READ-ONLY)
// 원화면 2002642 의 m2 체인(헤더/공정품/자재)을 그대로 재현한다.
// 저장은 별도 라우트(`req-save.ts`, POST, 게이트 OFF)다 — 파일을 섞지 않는다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryMatOutReqDetail } from '../../../lib/matOutReqDetail.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }
  try {
    const pool = await getPool();
    const data = await queryMatOutReqDetail(pool, req.query as Record<string, string>);
    return res.status(200).json({ ok: true, data });
  } catch (e: any) {
    const msg = String(e?.message ?? '');
    if (/필수|여야 합니다/.test(msg)) {
      return res.status(400).json({ ok: false, error: msg, code: 'PARAM' });
    }
    if (e?.code === 'SP_TIMEOUT') {
      return res.status(504).json({ ok: false, error: '조회가 제한 시간을 초과했습니다', code: 'TIMEOUT' });
    }
    console.error('[mat-out/req-detail]', e);
    return res.status(500).json({ ok: false, error: '자재출고요청 조회 실패', code: 'DB' });
  }
}
