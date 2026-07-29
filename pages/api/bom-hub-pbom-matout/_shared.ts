// BOMHub PBOM출고요청 API 공통 — GET 전용 가드 + 에러 분류
// ★ 이 라우트 그룹은 **전면 조회 전용**이다. 원본 화면에도 저장 메서드가 0건이다.
//   POST/PUT/DELETE 를 추가하지 마라 — 구조적으로 쓰기를 차단하는 것이 설계 의도다.
import type { NextApiRequest, NextApiResponse } from 'next';

export type Ok<T> = { ok: true; data: T; meta: Record<string, unknown> };
export type Err = { ok: false; error: string; code: string };

/** GET 아니면 405. 모든 라우트 첫 줄에서 호출한다. */
export function assertGet(req: NextApiRequest, res: NextApiResponse): boolean {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ ok: false, error: 'GET 만 허용합니다', code: 'METHOD' } as Err);
    return false;
  }
  return true;
}

/** 에러 → HTTP 분류. 500 은 원문을 절대 노출하지 않는다. */
export function sendError(res: NextApiResponse, e: any) {
  const code = e?.code;
  if (code === 'BAD_PARAM') {
    return res.status(400).json({ ok: false, error: String(e.message), code: 'BAD_PARAM' } as Err);
  }
  if (code === 'SP_TIMEOUT') {
    return res.status(504).json({
      ok: false,
      error: '조회가 제한 시간을 초과했습니다. 조회조건을 더 좁혀 주세요.',
      code: 'SP_TIMEOUT',
    } as Err);
  }
  // SP 화이트리스트 위반 등 내부 계약 오류
  if (typeof e?.message === 'string' && e.message.includes('whitelist')) {
    return res.status(500).json({ ok: false, error: '내부 계약 오류', code: 'DB_ERROR' } as Err);
  }
  console.error('[bom-hub-pbom-matout]', e);
  return res.status(500).json({ ok: false, error: '조회 중 오류가 발생했습니다', code: 'DB_ERROR' } as Err);
}

export function noStore(res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
}
