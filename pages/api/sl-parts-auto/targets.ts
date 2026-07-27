import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — .mjs 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore — .mjs 모듈
import { queryTargets } from '../../../lib/slPartsAuto.mjs';
// @ts-ignore — .mjs 모듈. Task 5(Phase 3)가 이미 만든 게이트 판독 헬퍼 2종을 재사용하고,
//   [Phase 4 Task 5] 세금계산서 게이트 헬퍼(isPartsAutoBillWriteEnabled)를 추가 재사용 —
//   run.ts와 같은 진실 공급원(SL_PARTS_AUTO_WRITE_INVOICE/SL_PARTS_AUTO_WRITE_DELV/
//   SL_PARTS_AUTO_WRITE_BILL)에서 읽어 드리프트를 막는다. 여기서 읽는 값은 표시/버튼활성
//   판단용일 뿐 — 실집행 차단은 run.ts의 게이트(및 runInvoiceStep 내부 스텝별 재확인)가
//   재차 수행한다.
import {
  isPartsAutoInvoiceWriteEnabled, isPartsAutoDelvWriteEnabled, isPartsAutoBillWriteEnabled,
} from '../../../lib/slPartsAutoRun.mjs';

type Ok = {
  ok: true;
  data: { rows: any[] };
  meta: { elapsedMs: number; rowCount: number; gates: { invoice: boolean; delv: boolean; bill: boolean } };
};
type Err = { ok: false; error: string; code: string };

const MAX_MONTHS = 36;

function toInt(v: unknown, dflt: number): number | null {
  if (v === undefined || v === '') return dflt;
  const n = Number(v);
  return Number.isInteger(n) ? n : null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET만 허용합니다', code: 'METHOD' });
  }

  const months = toInt(req.query.months, 12);
  if (months === null || months < 1 || months > MAX_MONTHS) {
    return res.status(400).json({
      ok: false, error: `months는 1~${MAX_MONTHS} 정수여야 합니다`, code: 'BAD_PARAM',
    });
  }

  const t0 = Date.now();
  try {
    const pool = await getPool();
    const rows = await queryTargets(pool, { months });
    return res.status(200).json({
      ok: true, data: { rows },
      meta: {
        elapsedMs: Date.now() - t0,
        rowCount: rows.length,
        gates: {
          invoice: isPartsAutoInvoiceWriteEnabled(),
          delv: isPartsAutoDelvWriteEnabled(),
          bill: isPartsAutoBillWriteEnabled(),
        },
      },
    });
  } catch (e: any) {
    console.error('[sl-parts-auto/targets]', e);
    return res.status(500).json({ ok: false, error: '조회 중 오류가 발생했습니다', code: 'DB_ERROR' });
  }
}
