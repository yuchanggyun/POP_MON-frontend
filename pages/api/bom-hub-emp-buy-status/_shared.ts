// 화면8 담당자별구매진행상황 API 공통 — GET 전용 가드 + 에러 분류
//
// 🔴 이 라우트 그룹은 **조회 전용**이다. 원본은 Event 19「구매중단」으로 실테이블을 쓰지만
//    1단계 웹은 조회만 재현한다. **POST/PUT/DELETE 를 추가하지 마라** —
//    구조적으로 쓰기를 차단하는 것이 설계 의도다(DESIGN-2003638.md §2·§7).
//    ⚠ 웹 DB 계정이 sysadmin 이라 DB 는 막아 주지 않는다. 이 가드가 실제 방어선이다.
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
      // 실측 최악 21초(사양구조 미지정, 108,411행) — 조건을 좁히면 1초 안쪽이다
      error: '조회가 제한 시간을 초과했습니다. 사양구조·기종·기간으로 조건을 좁혀 다시 시도하세요.',
      code: 'SP_TIMEOUT',
    } as Err);
  }
  if (typeof e?.message === 'string' && e.message.includes('whitelist')) {
    return res.status(500).json({ ok: false, error: '내부 계약 오류', code: 'DB_ERROR' } as Err);
  }
  console.error('[bom-hub-emp-buy-status]', e);
  return res.status(500).json({ ok: false, error: '조회 중 오류가 발생했습니다', code: 'DB_ERROR' } as Err);
}
