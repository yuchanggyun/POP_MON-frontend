// app/(protected)/svc/_lib/query-defaults.ts
// Phase 3 — svc 조회화면 공통 정책: ① 기본 조회기간 = **최근 1개월(롤링)** 통일
// ② 조회 fetch 타임아웃 가드(백엔드 공용 풀 30s ETIMEOUT→500 이 원인 불명의 실패로
//    보이는 문제를, 클라이언트에서 35s 상한 + 명확한 안내 문구로 감싼다).
//
// 배경: 화면마다 기본 기간이 제각각(30/90일/없음)이라 기간 미지정·장기 조회가 30s 풀
// 타임아웃(MSSQL_REQUEST_TIMEOUT, repair-order-inquiry 실사고)으로 500 을 유발했다.
// 기본 1개월 + 타임아웃 안내로 예방한다. 사용자는 기간을 자유로 넓힐 수 있다(정책은 기본값만).

/** 오늘 — <input type="date"> 형식(YYYY-MM-DD) */
export function todayIso(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** 1개월 전(롤링, setMonth-1 — 말일 보정은 JS Date 규칙) — YYYY-MM-DD */
export function monthAgoIso(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** 오늘 — SP 계약 형식(YYYYMMDD) */
export function todayYmd(): string {
  return todayIso().replaceAll("-", "");
}

/** 1개월 전(롤링) — YYYYMMDD */
export function monthAgoYmd(): string {
  return monthAgoIso().replaceAll("-", "");
}

/** 조회 fetch 상한 — 백엔드 공용 풀 30s 보다 약간 길게(서버 응답을 우선 받되 무한 대기 차단) */
export const QUERY_TIMEOUT_MS = 35_000;

/** 조회 fetch 용 AbortSignal — fetch(..., { signal: querySignal() }) */
export function querySignal(): AbortSignal {
  return AbortSignal.timeout(QUERY_TIMEOUT_MS);
}

/** 타임아웃 안내 문구(사용자 행동 지시 포함) */
export const QUERY_TIMEOUT_MESSAGE =
  "조회 시간이 초과되었습니다 — 조회기간을 줄이거나 조건을 좁혀 다시 시도해 주세요";

/** AbortSignal.timeout 발생 에러 판별(TimeoutError/AbortError 모두 커버) */
export function isQueryTimeout(e: unknown): boolean {
  return (
    e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError")
  );
}
