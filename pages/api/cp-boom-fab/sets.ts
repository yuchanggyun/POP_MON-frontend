// GET /api/cp-boom-fab/sets?modelSeq= — 세트 헤더(Evdm_TPDProcItemAutoSetM) + 상세(⋈ _TDAItem ⋈ _TPDProcType).
// 로직은 lib/cpBoomFabApi.mjs handleSets — 라우트는 얇은 어댑터(정본: cpw2-task-5-brief.md).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { handleSets } from '../../../lib/cpBoomFabApi.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  return handleSets(req, res);
}
