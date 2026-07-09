// GET /api/process-inventory/matrix?companySeq=1&factUnit=0&fromDate=&includeFossil=0|1  (재emit: .next stale-emit 복구)
// 브레이커 기종×부품×공정 보유분·가공중 매트릭스. READ-ONLY.
// 응답: { ok:true, data:{ cells, summary }, meta:{ cachedAt, fresh, ageMs } } / { ok:false, error, code }
// 각 cell / summary 는 두 금액을 노출한다:
//   amount    = 단독(이 공정 외주단가 × 수량)
//   cumAmount = 누적(가공…이 공정 per-unit 외주단가 합 × 수량)
// [2026-07-03 R2/R3] includeFossil=1 이면 기록잔재(전량취소마감/≤2013 방치) lot 포함 집계.
//   기본 0 = 잔재 제외(분리) — 잔재 총량은 항상 data.fossilReport 로 노출.
//
// [2026-07-02 PERF] 매트릭스 결과 캐시 (module-scope, per Node process):
//   key = `${companySeq}|${factUnit}|F{0|1}` (includeFossil 포함 — 토글별 별도 캐시),
//   TTL_MS = 25초 (화면 30초 폴링보다 짧게 — 폴링마다 갱신 유도).
//   stale-while-revalidate: TTL 경과 시 스테일 응답을 즉시 반환(fresh:false)하고 백그라운드로 재계산.
//   → 최초 1회 이후 사용자는 대기 없음. meta.cachedAt / meta.fresh 로 데이터 시각 노출.
//   원천 소스 캐시(마스터 10분 / 라이브 20초)는 lib/breakerInventory.mjs cachedFetch 담당.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈(런타임 webpack이 해석; 타입은 런타임 계약으로 충분)
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import { queryMatrix } from '../../../lib/breakerInventory.mjs';

type Ok = {
  ok: true;
  data: { cells: any[]; summary: any[]; completed?: any[]; completedSummary?: any; allWan?: any[]; rowCounts?: any; fossilReport?: any; warehouseActual?: any; negativeReport?: any; reconciliation?: any; revisionSeparation?: any; kijongCoverage?: any; amountCoverage?: any; powerCellCoverage?: any };
  meta: { cachedAt: string; fresh: boolean; ageMs: number };
};
type Err = { ok: false; error: string; code: string };

const TTL_MS = 25_000;
type CacheEntry = { data: any; cachedAt: number };
const matrixCache = new Map<string, CacheEntry>();          // key → 최신 결과
const refreshing = new Map<string, Promise<CacheEntry>>();  // key → in-flight 재계산 (dedup)

/** 실 계산 1회 수행 후 캐시에 저장. 동시 호출은 같은 Promise 를 공유한다. */
function computeAndStore(key: string, companySeq: number, factUnit: number, fromDate: string, includeFossil: boolean): Promise<CacheEntry> {
  const inflight = refreshing.get(key);
  if (inflight) return inflight;
  const p = (async () => {
    const pool = await getPool();
    const data = await queryMatrix(pool, { companySeq, factUnit, fromDate, includeFossil });
    const entry: CacheEntry = { data, cachedAt: Date.now() };
    matrixCache.set(key, entry);
    return entry;
  })();
  refreshing.set(key, p);
  p.finally(() => {
    if (refreshing.get(key) === p) refreshing.delete(key);
  }).catch(() => { /* 백그라운드 재계산 실패는 다음 요청에서 재시도 — 스테일 캐시 유지 */ });
  return p;
}

function toInt(v: unknown, dflt: number): number {
  if (v == null || v === '') return dflt;
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isFinite(n) ? n : dflt;
}

function toStr(v: unknown, dflt: string): string {
  if (v == null) return dflt;
  return String(Array.isArray(v) ? v[0] : v);
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<Ok | Err>
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ ok: false, error: 'Method Not Allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  const companySeq = toInt(req.query.companySeq, 1);
  const factUnit = toInt(req.query.factUnit, 0);
  // fromDate: YYYYMMDD 진행중 스코프 하한. 기본 ''(전체, 하한 없음) — 사용자 결정(LOCKED).
  const fromDate = toStr(req.query.fromDate, '');
  // [R2/R3] 기록잔재 포함 토글 — 기본 0(제외/분리). '1' 또는 'true' 만 포함으로 인정.
  const rawFossil = toStr(req.query.includeFossil, '0');
  const includeFossil = rawFossil === '1' || rawFossil.toLowerCase() === 'true';

  // 입력 검증(시스템 경계): fromDate는 공백 또는 8자리 숫자만 허용.
  if (fromDate !== '' && !/^\d{8}$/.test(fromDate)) {
    return res.status(400).json({ ok: false, error: 'fromDate must be empty or YYYYMMDD', code: 'BAD_REQUEST' });
  }

  // includeFossil 은 캐시 키에 반드시 포함 — 토글 상태별 결과가 다르다(잔재 포함/제외 집계).
  const key = `${companySeq}|${factUnit}|F${includeFossil ? 1 : 0}`;

  try {
    const cached = matrixCache.get(key);
    const now = Date.now();

    if (cached && now - cached.cachedAt <= TTL_MS) {
      // 신선한 캐시 — 즉시 응답.
      return res.status(200).json({
        ok: true,
        data: cached.data,
        meta: { cachedAt: new Date(cached.cachedAt).toISOString(), fresh: true, ageMs: now - cached.cachedAt },
      });
    }

    if (cached) {
      // 스테일 — 즉시 응답 + 백그라운드 재계산 (stale-while-revalidate).
      computeAndStore(key, companySeq, factUnit, fromDate, includeFossil);
      return res.status(200).json({
        ok: true,
        data: cached.data,
        meta: { cachedAt: new Date(cached.cachedAt).toISOString(), fresh: false, ageMs: now - cached.cachedAt },
      });
    }

    // 콜드 미스 — 계산 완료까지 대기 (프로세스 기동 후 첫 요청만).
    const entry = await computeAndStore(key, companySeq, factUnit, fromDate, includeFossil);
    return res.status(200).json({
      ok: true,
      data: entry.data,
      meta: { cachedAt: new Date(entry.cachedAt).toISOString(), fresh: true, ageMs: Date.now() - entry.cachedAt },
    });
  } catch (error: any) {
    const msg = error?.message || 'Unknown error';
    // 접속/풀 오류는 503, 그 외 서버오류 500.
    const isConn = /ECONN|ETIMEOUT|login|connect|pool/i.test(msg);
    return res.status(isConn ? 503 : 500).json({
      ok: false,
      error: msg,
      code: isConn ? 'DB_UNAVAILABLE' : 'INTERNAL_ERROR',
    });
  }
}
