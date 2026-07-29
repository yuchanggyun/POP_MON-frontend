// app/(protected)/pd/_shared/api.ts
// 백엔드 `/api/pd/*` 호출 + 응답 봉투 처리.
//
// 백엔드 전역 ResponseInterceptor가 {success,data,meta}로 감싸고, 오류는 GlobalExceptionFilter가
// {success:false,error:{code,message}}로 준다(pop/std-worktime/_lib/api.ts 와 동일 규약).
//
// ★ PD 조회는 화면마다 SP 출력 컬럼이 다르다(동적 컬럼 SP도 있다). 그래서 행 스키마를
//   zod 로 컬럼 단위 고정하지 않는다 — 고정하면 SP가 컬럼 하나만 늘려도 화면이 통째로 죽는다.
//   대신 **"객체 배열인가"** 만 경계에서 검증하고, 형태가 다르면 조용히 0건이 되지 않게 throw 한다.

export type QueryRow = Record<string, unknown>;

interface Envelope {
  success?: boolean;
  data?: unknown;
  error?: { code?: string; message?: string };
}

function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "";
}

function isRowArray(v: unknown): v is QueryRow[] {
  return (
    Array.isArray(v) &&
    v.every((r) => typeof r === "object" && r !== null && !Array.isArray(r))
  );
}

/**
 * 조회 실행. 실패는 전부 Error 로 올린다(화면이 배너로 표시).
 *
 * 백엔드 5xx 의 message 는 전역 필터가 마스킹하므로 상세가 오지 않을 수 있다.
 * 그 경우 HTTP 상태만이라도 남겨 사용자가 "조회가 됐는데 0건"인지 "실패"인지 구분하게 한다.
 */
export async function fetchPdRows(
  endpoint: string,
  params: URLSearchParams,
): Promise<QueryRow[]> {
  const qs = params.toString();
  const response = await fetch(
    `${apiUrl()}${endpoint}${qs ? `?${qs}` : ""}`,
    { cache: "no-store", credentials: "include" },
  );

  const body = (await response.json().catch(() => null)) as Envelope | null;
  if (!response.ok) {
    throw new Error(body?.error?.message ?? `조회 실패 (HTTP ${response.status})`);
  }
  const data = body?.data;
  if (!isRowArray(data)) {
    throw new Error("응답 형식 불일치: 행 배열이 아닙니다");
  }
  return data;
}
