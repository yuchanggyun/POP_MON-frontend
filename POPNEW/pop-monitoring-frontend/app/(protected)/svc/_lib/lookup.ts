// app/(protected)/svc/_lib/lookup.ts
// 서비스(AS) 입력화면 공통 CODEHELP lookup 클라이언트.
// 백엔드 F2: GET /api/svc/lookup/:code · /combo · /siasclass (모두 조회 전용, 화이트리스트).
//
// 백엔드 전역 ResponseInterceptor 가 { success, data } 봉투로 감싸고, 컨트롤러 반환은
// { items:[...] } 이므로 실제 응답은 { success, data:{ items:[...] } } 다.
// zod 경계검증: seq 는 number|string 을 모두 받아 숫자로 복원하고(NCHAR/문자코드 대비),
// name 은 null 허용, 파싱 실패 행은 조용히 버리되 배열 자체는 catch([]) 로 복원력 확보.
import { z } from "zod";

export interface LookupItem {
  seq: number;
  name: string | null;
  extra?: Record<string, unknown>;
}

/** 코드도움 code — 백엔드 화이트리스트와 1:1 */
export type LookupCode =
  | "cust"
  | "item"
  | "emp"
  | "dept"
  | "project"
  | "tool"
  | "model"
  | "lot"
  | "curr"
  | "unit"
  | "wh"
  | "cctr"
  | "dvplace"
  | "bizunit"
  | "workitem"
  | "costtype"
  | "qccust";

/** :code 로 넘길 수 있는 추가 파라미터 (lot 은 param1=ItemSeq 필수) */
export interface LookupParams {
  param1?: string | number;
  param2?: string | number;
  param3?: string | number;
  param4?: string | number;
}

const itemSchema = z.object({
  // 백엔드 seq 는 number|string|null — 숫자로 복원, 비수치/누락은 NaN 으로 표시 후 아래에서 제거
  seq: z
    .union([z.number(), z.string()])
    .transform((v) => (typeof v === "number" ? v : Number(v)))
    .catch(Number.NaN),
  name: z.string().nullable().catch(null),
  extra: z.record(z.string(), z.unknown()).optional(),
});

// 개별 행 파싱 실패가 목록 전체를 무너뜨리지 않도록 catch([]) 로 감싼다.
const resultSchema = z.object({
  items: z.array(itemSchema).catch([]),
});

function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "";
}

interface Envelope {
  success?: boolean;
  data?: unknown;
  error?: { code?: string; message?: string };
}

async function fetchItems(path: string, label: string): Promise<LookupItem[]> {
  let res: Response;
  try {
    res = await fetch(`${apiUrl()}${path}`, { cache: "no-store" });
  } catch (e) {
    throw new Error(
      `${label} 조회 실패: ${e instanceof Error ? e.message : "네트워크 오류"}`,
    );
  }
  const body = (await res.json().catch(() => null)) as Envelope | null;
  if (!res.ok) {
    throw new Error(body?.error?.message ?? `${label} 조회 실패 (HTTP ${res.status})`);
  }
  // 봉투 유무 양쪽 허용: { data:{items} } 우선, 없으면 최상위 { items }.
  const payload = body?.data ?? body;
  const parsed = resultSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error(`${label} 응답 형식 불일치`);
  }
  // seq 복원 실패(NaN) 행 제거 — 선택 불가한 항목은 목록에서 뺀다.
  return parsed.data.items.filter((i) => Number.isFinite(i.seq));
}

/**
 * 코드도움 조회 — code 별 SP 매핑.
 * @param keyword 부분일치 검색어(빈값=전체 상한). lot 은 params.param1=ItemSeq 필수.
 */
export function fetchLookup(
  code: LookupCode,
  keyword = "",
  params?: LookupParams,
): Promise<LookupItem[]> {
  const qs = new URLSearchParams();
  if (keyword.trim().length > 0) qs.set("keyword", keyword.trim());
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || v === "") continue;
      qs.set(k, String(v));
    }
  }
  const q = qs.toString();
  return fetchItems(`/api/svc/lookup/${code}${q ? `?${q}` : ""}`, `코드도움(${code})`);
}

/** 고정콤보 (기타코드) — table=U|S / MajorSeq */
export function fetchCombo(table: "U" | "S", major: number): Promise<LookupItem[]> {
  const qs = new URLSearchParams({ table, major: String(major) });
  return fetchItems(`/api/svc/lookup/combo?${qs.toString()}`, "고정콤보");
}

/** AS 분류 종속조회 (대1/중2/소3). level>1 이면 parent(상위 seq) 필요. */
export function fetchSiasClass(
  level: 1 | 2 | 3,
  parent?: string | number,
): Promise<LookupItem[]> {
  const qs = new URLSearchParams({ level: String(level) });
  if (parent !== undefined && parent !== null && String(parent) !== "")
    qs.set("parent", String(parent));
  return fetchItems(`/api/svc/lookup/siasclass?${qs.toString()}`, "AS분류");
}
