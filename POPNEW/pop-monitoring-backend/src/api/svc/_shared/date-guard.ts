function ymdCompact(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

/**
 * 무필터 전체스캔 방지 공통 가드: 최근 90일(오늘 기준) YYYYMMDD 범위.
 *
 * P1 [DRY] — svc 조회 화면 6곳(process-inquiry, process-inquiry-tc, reception-inquiry,
 * repair-order-inquiry, repair-result-inquiry, shipment-tc)에 동일하게 복붙되어 있던
 * `recentDays90()`/`ymdCompact()` 구현을 공유 util로 추출한 것. 각 파일의 기존 구현과
 * 100% 동일한 로직(동작 변경 없음) — 호출부는 로컬 정의를 제거하고 이 함수를 import한다.
 */
export function recentDays90(): { fr: string; to: string } {
  const to = new Date();
  const fr = new Date(to.getTime() - 90 * 86400000);
  return { fr: ymdCompact(fr), to: ymdCompact(to) };
}
