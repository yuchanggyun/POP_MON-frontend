// GET /api/bom-hub-progress/list?tab=1|2 — BOMHub 진행현황_EVDM(2003568). READ-ONLY. 무캐시.
// 조사·구현: K개발1 — docs/bomhub-basic-web/probes/screen_2003568.md
//
// ★ 탭 2개 화면이라 SP 가 둘이고 **응답 형태가 서로 다르다.**
//     tab=1 진행현황  → 단일 결과셋 32열 (호기별 단계별 미처리 건수 8종)
//     tab=2 금액합계  → **희소행렬**(columns/rows/cells) — 2003268 과 같은 계약
//   원본이 탭 전환 시 각각 조회하므로 엔드포인트 하나에 `tab` 으로 분기한다.
//
// 🔴 이 화면의 핵심 가드는 **SpecSeq 필수**다.
//   SP WHERE 절이 `AND a.SpecSeq = @SpecSeq` 로 **0 을 "전체"로 허용하지 않는다.**
//   바로 윗줄 `@ModelSeq` 는 `(= 0 OR …)` 분기가 있는데 SpecSeq 에만 없다 — 원본의 비대칭이다.
//   그래서 SpecSeq=0 으로 조회하면 **항상 0행**이고, 이걸 200 으로 돌려주면
//   사용자는 "데이터가 없다"고 오해한다. 실제로는 조건을 덜 준 것이다.
//   (조사 중 내가 정확히 이 함정에 빠져 0행 원인을 한참 찾았다.)
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import {
  queryProgressTab1, queryProgressTab2, QUERY_TIMEOUT_MS,
} from '../../../lib/bomHubProgress.mjs';

type Tab1Ok = {
  ok: true; tab: 1;
  data: { rows: any[] };
  meta: { elapsedMs: number; rowCount: number; columns: string[] };
};
type Tab2Ok = {
  ok: true; tab: 2;
  data: {
    columns: { colIdx: number; title: string; titleSeq: string }[];
    rows: { rowIdx: number; modelSeq: any; modelName: string; serialNo: string }[];
    cells: [number, number, number][];
  };
  meta: { elapsedMs: number; colCount: number; rowCount: number; cellCount: number; density: number };
};
type Err = { ok: false; error: string; code: string };

function one(v: unknown): string {
  return String(Array.isArray(v) ? v[0] : v ?? '').trim();
}
const INT32_MAX = 2147483647;
function toInt(v: unknown): number {
  const s = one(v);
  if (s === '') return 0;
  if (!/^\d+$/.test(s)) return -1;
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n > INT32_MAX) return -1;
  return n;
}
/** `''` 는 SP 에서 0행을 만든다 — 반드시 '0'/'1' 로 확정해 보낸다. */
const TRUE_TOKENS = new Set(['1', 'true', 'y', 'yes', 'on', 't']);
const FALSE_TOKENS = new Set(['0', 'false', 'n', 'no', 'off', 'f']);
function toFlag(v: unknown, dflt: '0' | '1'): '0' | '1' {
  if (v === undefined) return dflt;
  const s = one(v).toLowerCase();
  if (TRUE_TOKENS.has(s)) return '1';
  if (FALSE_TOKENS.has(s)) return '0';
  return dflt;
}
const isYmdOrEmpty = (s: string) => s === '' || /^\d{8}$/.test(s);

export default async function handler(req: NextApiRequest, res: NextApiResponse<Tab1Ok | Tab2Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }

  const tabRaw = one(req.query.tab) || '1';
  if (tabRaw !== '1' && tabRaw !== '2') {
    return res.status(400).json({ ok: false, code: 'BAD_TAB', error: 'tab 은 1(진행현황) 또는 2(금액합계)입니다' });
  }
  const tab = Number(tabRaw) as 1 | 2;

  const BizUnit = toInt(req.query.bizUnit);
  const SpecSeq = toInt(req.query.specSeq);
  const ModelSeq = toInt(req.query.modelSeq);
  if (BizUnit < 0 || SpecSeq < 0 || ModelSeq < 0) {
    return res.status(400).json({
      ok: false, code: 'BAD_PARAM',
      error: 'bizUnit/specSeq/modelSeq 는 양의 정수여야 합니다(INT 범위 초과·비정수 불가)',
    });
  }
  if (!BizUnit) {
    return res.status(400).json({ ok: false, error: '사업부문(bizUnit)은 필수입니다', code: 'BAD_PARAM' });
  }
  // ★ SpecSeq 필수 — SP 가 0 을 전체로 취급하지 않는다(위 헤더 주석의 근거)
  if (!SpecSeq) {
    return res.status(400).json({
      ok: false,
      code: 'SPEC_REQUIRED',
      error:
        '사양명(specSeq)을 선택하세요. 원본 SP 가 사양구조를 "전체"로 조회하지 않아, ' +
        '선택하지 않으면 결과가 항상 비어 있습니다.',
    });
  }

  const FDate = one(req.query.fDate);
  const TDate = one(req.query.tDate);
  if (!isYmdOrEmpty(FDate) || !isYmdOrEmpty(TDate)) {
    return res.status(400).json({
      ok: false, code: 'BAD_DATE',
      error: '출하일은 yyyymmdd 8자리로 입력하세요 (비워두면 전체)',
    });
  }
  if (FDate && TDate && FDate > TDate) {
    return res.status(400).json({
      ok: false, code: 'BAD_RANGE',
      error: `출하일 기간이 거꾸로입니다 (${FDate} ~ ${TDate})`,
    });
  }

  const params = {
    BizUnit, SpecSeq, ModelSeq, FDate, TDate,
    // 원본 DefaultValue 는 '' 지만 클라이언트가 미체크를 '0' 으로 직렬화한다.
    // '' 를 그대로 보내면 SP 조건이 양쪽 다 거짓이 되어 0행이 된다.
    EndYN: toFlag(req.query.endYN, '0'),
  };

  try {
    const t0 = Date.now();
    const pool = await getPool();
    res.setHeader('Cache-Control', 'no-store');

    if (tab === 1) {
      const { columns, rows } = await queryProgressTab1(pool, params);
      return res.status(200).json({
        ok: true, tab: 1,
        data: { rows },
        meta: { elapsedMs: Date.now() - t0, rowCount: rows.length, columns },
      });
    }
    const { columns, rows, cells, stats } = await queryProgressTab2(pool, params);
    return res.status(200).json({
      ok: true, tab: 2,
      data: { columns, rows, cells },
      meta: { elapsedMs: Date.now() - t0, ...stats },
    });
  } catch (e: any) {
    console.error('[bom-hub-progress/list]', e);
    if (e?.code === 'SP_TIMEOUT') {
      return res.status(504).json({
        ok: false, code: 'SP_TIMEOUT',
        error:
          `조회가 ${QUERY_TIMEOUT_MS}ms 를 넘어 중단했습니다. ` +
          `사양구조에 따라 오래 걸리는 경우가 있습니다(실측 최대 12.6초) — 다시 시도하거나 담당자에게 알려주세요.`,
      });
    }
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
