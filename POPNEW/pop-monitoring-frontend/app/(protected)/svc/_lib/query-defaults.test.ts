import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isQueryTimeout,
  monthAgoIso,
  monthAgoYmd,
  QUERY_TIMEOUT_MS,
  todayIso,
  todayYmd,
} from "./query-defaults";

describe("query-defaults (Phase 3 — 최근 1개월 롤링 통일)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("monthAgoIso/todayIso — 1개월 롤링(YYYY-MM-DD)", () => {
    vi.setSystemTime(new Date(2026, 7, 15)); // 2026-08-15 (월은 0-기반)
    expect(todayIso()).toBe("2026-08-15");
    expect(monthAgoIso()).toBe("2026-07-15");
  });

  it("연 경계 롤링(1월 → 전년 12월)", () => {
    vi.setSystemTime(new Date(2026, 0, 10));
    expect(monthAgoIso()).toBe("2025-12-10");
  });

  it("말일 보정 — JS Date 규칙(3/31 → 3/3, setMonth 오버플로)", () => {
    vi.setSystemTime(new Date(2026, 2, 31)); // 2026-03-31
    // 2월 31일은 없으므로 3월 3일로 넘어간다 — 정책상 허용(롤링 근사)
    expect(monthAgoIso()).toBe("2026-03-03");
  });

  it("YMD 변형(YYYYMMDD) — SP 계약 형식", () => {
    vi.setSystemTime(new Date(2026, 7, 15));
    expect(todayYmd()).toBe("20260815");
    expect(monthAgoYmd()).toBe("20260715");
  });

  it("isQueryTimeout — TimeoutError/AbortError 만 참", () => {
    expect(isQueryTimeout(new DOMException("t", "TimeoutError"))).toBe(true);
    expect(isQueryTimeout(new DOMException("a", "AbortError"))).toBe(true);
    expect(isQueryTimeout(new Error("boom"))).toBe(false);
    expect(isQueryTimeout(null)).toBe(false);
  });

  it("타임아웃 상한은 백엔드 공용 풀 30s 보다 길다(서버 응답 우선 수신)", () => {
    expect(QUERY_TIMEOUT_MS).toBeGreaterThan(30_000);
  });
});
