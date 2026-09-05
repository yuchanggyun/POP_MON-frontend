// GET /api/cp-boom-fab/std-map — 표준 공정유형 S01~S06 을 이름으로 서버가 해석해 {stdMap, names} 반환.
// 원장(jsonl) 붙여넣기를 대체한다(2026-09-05 사용자 지시). 로직은 lib/cpBoomFabApi.mjs handleStdMap.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { handleStdMap } from '../../../lib/cpBoomFabApi.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  return handleStdMap(req, res);
}
