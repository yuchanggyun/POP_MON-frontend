// GET /api/cp-boom-fab/models?model= — 붐 기종(대분류 2001, '-BOOM' 접미) + 선택적 승계원 템플릿(ItemSeq/ItemNo).
// 로직은 lib/cpBoomFabApi.mjs handleModels — 라우트는 얇은 어댑터(정본: cpw2-task-5-brief.md).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { handleModels } from '../../../lib/cpBoomFabApi.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  return handleModels(req, res);
}
