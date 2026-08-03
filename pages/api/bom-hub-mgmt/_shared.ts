// BOMHub 관리(2003430) 조회 API 공통 — GET 전용 가드 + 에러 분류
// 복제원: pages/api/bom-hub-emp-buy-status/_shared.ts
//
// 🔴 이 라우트 그룹(specs/order-info/structures/items/ebom)은 **조회 전용**이다. 쓰기 4계열
//    (수주정보 저장·사양BOM 저장·설계코멘트 저장·사양구조 삭제)은 별도 write.ts + BOMHUB_MGMT_WRITE_ENABLED
//    게이트(기본 OFF)로 다룬다 — 설계 §7. 이 파일에는 POST/PUT/DELETE 를 추가하지 마라.
import type { NextApiRequest, NextApiResponse } from 'next';

export type Err = { ok: false; error: string; code: string };

export function assertGet(req: NextApiRequest, res: NextApiResponse): boolean {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ ok: false, error: 'GET 만 허용합니다', code: 'METHOD' } as Err);
    return false;
  }
  return true;
}

export function noStore(res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
}

/** 에러 → HTTP 분류. 500 은 원문을 노출하지 않는다. */
export function sendError(res: NextApiResponse, e: any) {
  const code = e?.code;
  if (code === 'BAD_PARAM') {
    return res.status(400).json({ ok: false, error: String(e.message), code: 'BAD_PARAM' } as Err);
  }
  if (code === 'SP_TIMEOUT') {
    return res.status(504).json({
      ok: false,
      error: '조회가 제한 시간을 초과했습니다. 조건을 좁혀 다시 시도하세요.',
      code: 'SP_TIMEOUT',
    } as Err);
  }
  if (typeof e?.message === 'string' && e.message.includes('whitelist')) {
    return res.status(500).json({ ok: false, error: '내부 계약 오류', code: 'DB_ERROR' } as Err);
  }
  console.error('[bom-hub-mgmt]', e);
  return res.status(500).json({ ok: false, error: '조회 중 오류가 발생했습니다', code: 'DB_ERROR' } as Err);
}
