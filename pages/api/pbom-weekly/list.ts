// GET /api/pbom-weekly/list — BOMHub 자재정보주간조회_EVDM(2003637). READ-ONLY. 무캐시.
// SP: evdm_SPDPBOMWeeklyQuery (svc 2002876, 131003 Data 직결) — 원본 그대로 호출
// 조사: K개발3 / 운영 실측·구현: K개발1 — docs/bomhub-basic-web/probes/screen_2003637.md
//
// ★ 이 화면의 방어는 앞선 네 화면과 다르다. 실측이 그렇게 시켰다.
//
//   화면            최악          정렬            지배 조건      → 방어
//   ─────────────────────────────────────────────────────────────────────────
//   2003774         59초/46.7만행  ORDER BY 1키    호기 선택도    사본SP + 선택도가드
//   2003268         0.7초          결정적          SpecSeq 필수   필수조건 거절
//   2003393/2003548 1.5~3.9초      결정적          제품번호 필수  타임아웃만
//   **2003637**     **9.6초/23만행** **ORDER BY 없음** **기간**    **기간상한 + 앱정렬 + 행상한**
//
//   ⚠ `TOP N` 은 여기서 성능 방어가 못 된다 — **0행 요청도 5.5초**가 걸린다.
//     결과 크기와 무관하게 무거운 전개를 먼저 하기 때문이다(2003774 §4.3과 같은 구조).
//     따라서 **기간 범위 상한**이 유일한 실효 방어다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import {
  queryPbomWeekly, isYmd, rangeDays, todayYmd,
  MAX_RANGE_DAYS, ROW_CAP, QUERY_TIMEOUT_MS,
} from '../../../lib/pbomWeekly.mjs';

type Ok = {
  ok: true;
  data: { rows: any[] };
  meta: {
    elapsedMs: number; rowCount: number; totalRowCount: number; truncated: boolean;
    columns: string[]; capN: number; from: string; to: string; rangeDays: number;
  };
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
/**
 * 체크박스 → SP 계약상 '0'/'1'.
 * ⚠ 이 SP 는 `AND (@X = '0' OR <조건>)` 이라 **`'0'` 만이 "필터 미적용"**이다.
 *   `''` 나 예상 못한 값을 그대로 보내면 필터가 **원본과 정반대로 켜진다.**
 *   그래서 참/거짓을 양쪽 다 명시하고, 모르는 값은 **원본 기본값**으로 되돌린다.
 */
const TRUE_TOKENS = new Set(['1', 'true', 'y', 'yes', 'on', 't']);
const FALSE_TOKENS = new Set(['0', 'false', 'n', 'no', 'off', 'f']);
function toFlag(v: unknown, dflt: '0' | '1'): '0' | '1' {
  if (v === undefined) return dflt;
  const s = one(v).toLowerCase();
  if (TRUE_TOKENS.has(s)) return '1';
  if (FALSE_TOKENS.has(s)) return '0';
  return dflt;
}
/** 호기 입력 유효성 — 2003774 와 동일 규칙(전각 우회 대응 화이트리스트) */
const normalizeSerial = (s: string): string =>
  String(s ?? '').normalize('NFKC').replace(/[^0-9A-Za-z가-힣_-]/g, '').trim();

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }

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

  // ── 기간 — 이 화면의 성능 지배 조건 ──────────────────────────────────────────
  // 원본 기본값은 `YMD ~ YMD`(오늘 하루). 파라미터가 없으면 그 기본값을 적용한다.
  // ⚠ 화면명이 '주간'인데 기본값은 하루다(원본 실측). 초기화 Lua 에도 덮어쓰기가 없다 —
  //   의도인지 설정 누락인지는 **확인 불가**이므로 원본 기본값을 그대로 따른다.
  const from = one(req.query.from) || todayYmd();
  const to = one(req.query.to) || todayYmd();
  if (!isYmd(from) || !isYmd(to)) {
    return res.status(400).json({
      ok: false, code: 'BAD_DATE',
      error: '공정시작일자는 yyyymmdd 8자리로 입력하세요 (예: 20260729)',
    });
  }
  const days = rangeDays(from, to);
  if (days === null || days < 0) {
    return res.status(400).json({
      ok: false, code: 'BAD_RANGE',
      error: `기간이 거꾸로입니다 (${from} ~ ${to}). 시작일이 종료일보다 앞서야 합니다.`,
    });
  }
  if (days + 1 > MAX_RANGE_DAYS) {
    return res.status(400).json({
      ok: false,
      code: 'RANGE_TOO_WIDE',
      error:
        `조회 기간이 너무 깁니다(${days + 1}일). 최대 ${MAX_RANGE_DAYS}일까지 조회할 수 있습니다. ` +
        `이 화면은 기간이 성능을 좌우합니다 — 한 달치가 23만행/약 10초입니다.`,
    });
  }

  const SerialNoFrom = one(req.query.serialNoFrom);
  const SerialNoTo = one(req.query.serialNoTo);
  // 호기는 선택 조건이다(기간이 이미 지배 조건이므로 강제하지 않는다).
  // 다만 입력했다면 유효 문자여야 한다 — 특수문자만 넣어 조건을 무력화하는 것을 막는다.
  if ((SerialNoFrom && !normalizeSerial(SerialNoFrom)) || (SerialNoTo && !normalizeSerial(SerialNoTo))) {
    return res.status(400).json({
      ok: false, code: 'SERIAL_INVALID',
      error: '제작호기에 유효한 문자(영숫자·한글·하이픈·언더스코어)를 입력하세요.',
    });
  }

  const params = {
    BizUnit, SpecSeq, ModelSeq, SerialNoFrom, SerialNoTo,
    SrartDate: from, // ★ 원본 SP 오타가 곧 계약 — StartDate 로 고치면 기간조건이 무시된다
    EndDate: to,
    // 원본 `_TCAPgmControls.DefaultValue` 실측치를 기본으로 (개발/운영 메타 동일 확인)
    InOutCheckYN: toFlag(req.query.inOutCheckYN, '1'), // 출하완료제외
    POYn: toFlag(req.query.poYn, '1'),                 // 구매대상
    PDYn: toFlag(req.query.pdYn, '1'),                 // 사급제외
    IsStop: toFlag(req.query.isStop, '0'),             // 구매중단제외
    PartYN: toFlag(req.query.partYN, '0'),             // 구매입고완료
  };

  try {
    const t0 = Date.now();
    const pool = await getPool();
    const { columns, rows, totalRowCount, truncated } = await queryPbomWeekly(pool, params);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      ok: true,
      data: { rows },
      meta: {
        elapsedMs: Date.now() - t0,
        rowCount: rows.length,
        totalRowCount,
        truncated,
        columns,
        capN: ROW_CAP,
        from, to, rangeDays: days + 1,
      },
    });
  } catch (e: any) {
    console.error('[pbom-weekly/list]', e);
    if (e?.code === 'SP_TIMEOUT') {
      return res.status(504).json({
        ok: false, code: 'SP_TIMEOUT',
        error: `조회가 ${QUERY_TIMEOUT_MS}ms 를 넘어 중단했습니다. 기간을 더 짧게 잡아 다시 시도하세요.`,
      });
    }
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
