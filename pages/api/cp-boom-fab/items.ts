// GET /api/cp-boom-fab/items?boomCode= — 이미 등록된 붐 품목(CPPOP-{boomCode}-*) 조회.
// 새로고침 후 "품목 등록됨" 상태를 서버 기준으로 복원하기 위한 읽기 전용 GET(2026-09-05 canary 실사고).
// 로직은 lib/cpBoomFabApi.mjs handleItems — 라우트는 얇은 어댑터(sets.ts 와 동형).
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { handleItems } from '../../../lib/cpBoomFabApi.mjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  return handleItems(req, res);
}
