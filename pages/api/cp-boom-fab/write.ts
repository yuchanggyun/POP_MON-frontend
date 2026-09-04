// POST /api/cp-boom-fab/write — CP 붐 제관 웹 P2 쓰기 6액션 단일 엔드포인트
// (items/rollbackItems/setCreate/setDelete/serials/serialsDelete).
// 가드 순서·로직은 lib/cpBoomFabApi.mjs handleWrite — 라우트는 얇은 어댑터(정본: cpw2-task-5-brief.md).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { handleWrite } from '../../../lib/cpBoomFabApi.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  return handleWrite(req, res);
}
