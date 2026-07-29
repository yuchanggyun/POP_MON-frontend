/**
 * 조회기간 검증 공용 유틸.
 *
 * K-System 원화면은 조회기간에 상한이 없지만, 웹은 SP 실행시간이 그대로 응답시간이
 * 되므로 기간 상한이 없으면 타임아웃이 상시화된다. 자재출고 조회 SP 실측 9.67초(1개월).
 * (근거: docs/superpowers/specs/2026-07-28-mm-out-web-design.md §4·§9 A4)
 */

/** 'YYYYMMDD' 문자열을 UTC Date로. 형식 불량·실존하지 않는 날짜면 null */
export function parseYmd(ymd: string | undefined | null): Date | null {
  if (!ymd || !/^\d{8}$/.test(ymd)) return null;
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(4, 6));
  const d = Number(ymd.slice(6, 8));
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  // 2026-02-29 같은 롤오버 입력 차단
  if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

export interface RangeCheckResult {
  ok: boolean;
  /** 사용자 노출용 한국어 메시지 (ok=false일 때만) */
  message?: string;
  /** 포함 일수 (ok=true일 때) */
  days?: number;
}

/** 조회기간 검증 — 형식 / 역전 / 상한 */
export function checkDateRange(
  from: string | undefined,
  to: string | undefined,
  maxDays: number,
): RangeCheckResult {
  const f = parseYmd(from);
  const t = parseYmd(to);
  if (!f || !t) {
    return {
      ok: false,
      message: '조회기간(시작일·종료일)을 YYYYMMDD 형식으로 모두 입력하세요.',
    };
  }
  if (f.getTime() > t.getTime()) {
    return { ok: false, message: '조회기간의 시작일이 종료일보다 늦습니다.' };
  }
  const days = Math.floor((t.getTime() - f.getTime()) / 86_400_000) + 1;
  if (days > maxDays) {
    return {
      ok: false,
      message: `조회기간은 최대 ${maxDays}일까지 가능합니다. (요청: ${days}일)`,
    };
  }
  return { ok: true, days };
}
