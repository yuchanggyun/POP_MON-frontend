// GET /api/spec-bom-list/detail — 사양BOM조회_EVDM(2003268) 디테일 매트릭스. READ-ONLY. 무캐시.
// SP: EVDM_SPDSpecOrderInfoItemListAll (svc 2002737/1, 131003 Data 직결) — 원본 그대로 호출
// 계약·실측 근거: docs/bomhub-basic-web/probes/screen_2003268.md
//
// ★ 이 화면이 2003774와 다른 점 — 방어 장치를 복사하지 않은 이유
//   2003774(구매입고현황)에서 만든 좁힘 가드·_WEB 사본 SP·25초 타임아웃을 여기 그대로 옮기면
//   **과잉 설계**다. 근거는 운영 전수 실측이다(사양구조 61건 전건 실행):
//
//     최대 규모   BU1/SpecSeq=2002055 → 276열 × 254행 / 셀 34,405 / **713ms** / **1.86MB**
//     2003774     최대 46.7만행 / 59초 / 9.9MB
//
//   ① TOP N 절단 불필요 — 최대 0.7초. 자를 만큼 크지 않다.
//   ② 좁힘 가드 불필요 — SP가 SpecSeq 없으면 **0행**을 준다(실측). 구조적으로 이미 좁혀져 있다.
//   ③ 정렬 사본 불필요 — 셀은 (rowIdx,colIdx) **좌표**로 배치되므로 반환 순서가 화면에 영향이 없다.
//      (2003774는 행 순서가 곧 표시 순서라 사본에 ORDER BY 5키가 필요했다. 여기는 정반대다.)
//
//   대신 이 화면 고유의 방어가 필요하다: **SpecSeq 누락을 400으로 거절**하는 것.
//   0행을 그냥 200으로 주면 사용자는 "데이터가 없다"고 오해한다 — 실제로는 조건을 덜 준 것이다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { querySpecBomDetail, QUERY_TIMEOUT_MS } from '../../../lib/specBomList.mjs';

type Ok = {
  ok: true;
  data: {
    /** 제작호기 (열) */
    columns: { colIdx: number; title: string; titleSeq: string }[];
    /** 사양 상세 (행) */
    rows: {
      rowIdx: number; specSeq: any; specSerl: any;
      specGroupName: string; manageCodeName: string;
      specDetailName: string; specDetailNameK: string;
    }[];
    /** 희소 셀 [rowIdx, colIdx, value] — 값이 있는 칸만. 배열이라 객체보다 약 40% 작다 */
    cells: [number, number, string][];
  };
  meta: {
    elapsedMs: number;
    colCount: number;
    rowCount: number;
    cellCount: number;
    /** 채움률(%) — cellCount / (colCount*rowCount) */
    density: number;
  };
};
type Err = { ok: false; error: string; code: string };

function one(v: unknown): string {
  return String(Array.isArray(v) ? v[0] : v ?? '').trim();
}
/**
 * 양의 정수만 통과. **INT32 범위를 벗어나면 -1**(무효)로 구분한다.
 *
 * ⚠ 2003774 R04 QA 가 찾은 Critical 과 같은 함정이다: `2147483648` 은 JS 에선 멀쩡한 양의 정수라
 *   앱이 "지정됨"으로 보지만, SP 의 OPENXML 은 INT 변환에 실패해 NULL→ISNULL(,0)→**조건 해제**가 된다.
 *   앱 판정과 DB 판정이 갈리는 순간 필터가 조용히 사라진다. 그래서 경계에서 명시적으로 거절한다.
 */
const INT32_MAX = 2147483647;
function toInt(v: unknown): number {
  const s = one(v);
  if (s === '') return 0;
  if (!/^\d+$/.test(s)) return -1;          // 음수·소수·지수표기·문자 전부 무효
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n > INT32_MAX) return -1;
  return n;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }

  const BizUnit = toInt(req.query.bizUnit);
  const SpecSeq = toInt(req.query.specSeq);
  const ModelSeq = toInt(req.query.modelSeq);

  if (BizUnit < 0 || SpecSeq < 0 || ModelSeq < 0) {
    return res.status(400).json({
      ok: false,
      code: 'BAD_PARAM',
      error: 'bizUnit/specSeq/modelSeq 는 양의 정수여야 합니다(INT 범위 초과·비정수 불가)',
    });
  }
  if (!BizUnit) {
    return res.status(400).json({ ok: false, error: '사업부문(bizUnit)은 필수입니다', code: 'BAD_PARAM' });
  }
  // ★ SpecSeq 필수 — SP 가 이것 없이는 0행을 준다(운영 실측). 0행 200 은 오해를 부른다.
  if (!SpecSeq) {
    return res.status(400).json({
      ok: false,
      code: 'SPEC_REQUIRED',
      error:
        '사양구조(specSeq)를 선택하세요. 원본 화면과 동일하게, 사양구조를 고른 뒤에야 상세가 조회됩니다.',
    });
  }

  try {
    const t0 = Date.now();
    const pool = await getPool();
    const { columns, rows, cells, stats } = await querySpecBomDetail(pool, { BizUnit, SpecSeq, ModelSeq });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      ok: true,
      data: { columns, rows, cells },
      meta: { elapsedMs: Date.now() - t0, ...stats },
    });
  } catch (e: any) {
    console.error('[spec-bom-list/detail]', e);
    if (e?.code === 'SP_TIMEOUT') {
      return res.status(504).json({
        ok: false,
        code: 'SP_TIMEOUT',
        error: `조회가 ${QUERY_TIMEOUT_MS}ms 를 넘어 중단했습니다. 이 화면은 실측 최대가 0.7초라 이례적입니다 — 담당자에게 알려주세요.`,
      });
    }
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
