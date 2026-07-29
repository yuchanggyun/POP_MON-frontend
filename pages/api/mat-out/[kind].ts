// GET /api/mat-out/{kind}?... — 자재출고 조회 6화면 (READ-ONLY)
//   kind = req-list               → 5369 자재출고요청조회
//          req-item-list          → 1037 자재출고요청품목조회(생산)
//          proc-item-list         → 1039 자재출고조회(자재별)
//          proc-good-list         → 4013 자재출고조회(품목별)
//          osp-mat-delv-req-list  → 1036 자재출고요청품목조회(외주)
//          sfc-mat-progress-list  → 4544 작업지시별자재조회
// 조회조건은 lib/matOut.mjs FIELD_SPEC 화이트리스트를 통과한 키만 SP 봉투에 실린다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryMatOut } from '../../../lib/matOut.mjs';

const KIND_MAP: Record<string, string> = {
  'req-list': 'reqList',
  'req-item-list': 'reqItemList',
  'proc-item-list': 'procItemList',
  'proc-good-list': 'procGoodList',
  'osp-mat-delv-req-list': 'ospMatDelvReqList',
  'sfc-mat-progress-list': 'sfcMatProgressList',
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }
  const kind = KIND_MAP[String(req.query.kind ?? '')];
  if (!kind) {
    return res.status(404).json({ ok: false, error: '알 수 없는 조회 종류', code: 'KIND' });
  }

  // req.query에는 [kind] 동적 세그먼트가 섞여 있으므로 제거 후 전달한다.
  const { kind: _drop, ...conds } = req.query as Record<string, string>;

  try {
    const pool = await getPool();
    const data = await queryMatOut(pool, kind, conds);
    return res.status(200).json({ ok: true, data });
  } catch (e: any) {
    const msg = String(e?.message ?? '');
    // SP 실행 상한 초과 — 서버측 실행까지 취소된 상태다. 사용자에게 원인을 그대로 알린다.
    if (e?.code === 'SP_TIMEOUT') {
      console.warn('[mat-out] timeout', kind, msg);
      return res.status(504).json({
        ok: false,
        error: '조회가 제한 시간을 초과해 중단했습니다. 기간을 좁히거나 조건을 추가해 주세요.',
        code: 'TIMEOUT',
      });
    }
    // buildFields의 입력 검증 실패는 400, 그 외는 500.
    if (/YYYYMMDD|정수|늦습니다|unknown kind|조회기간은 최대/.test(msg)) {
      return res.status(400).json({ ok: false, error: msg, code: 'PARAM' });
    }
    console.error('[mat-out]', kind, e);
    return res.status(500).json({ ok: false, error: '자재출고 조회 실패', code: 'DB' });
  }
}
