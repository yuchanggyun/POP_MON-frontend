// app/(protected)/pop/virt-plan-link/_lib/api.ts
// 백엔드 /api/at/pop-virt-work-entry/* 호출 래퍼 (가상지시 계획연결 화면 전용).
//
// 봉투 unwrap 패턴은 ../virt-work-entry/_lib/api.ts의 readEnvelope을 그대로 복제한다(백엔드
// 전역 ResponseInterceptor가 {success,data,meta} 봉투로 응답을 감싸고, 오류는
// GlobalExceptionFilter가 {success:false,error:{code,message},meta}로 반환 — main.ts:36 +
// common/interceptors/response.interceptor.ts + common/filters/global-exception.filter.ts).
// 브리프 지시대로 ../virt-work-entry/_lib/*는 import하지 않고 이 라우트 전용 소형 api 파일을
// 별도로 둔다.
//
// 타입/필드는 pop-monitoring-backend/src/api/at/pop-virt-work-entry/
//   dto/request/plan-link.dto.ts (PlanLinkPreviewQueryDto/ItemSearchQueryDto/PlanLinkExecuteDto)
//   pop-virt-plan-link.repository.ts (PlanLinkPreviewResult/PlanLinkPreviewDefaults/PlanLinkResult)
// 실측을 그대로 따른다.

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3003";

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: { code?: string; message?: string };
}

async function readEnvelope<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok) {
    throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
  }
  return body?.data as T;
}

function toQueryString(params: Record<string, unknown>): string {
  return Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
}

async function getJson<T>(
  base: string,
  path: string,
  params: Record<string, unknown> = {},
): Promise<T> {
  const qs = toQueryString(params);
  const res = await fetch(`${API_BASE}${base}${path}${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
  });
  return readEnvelope<T>(res);
}

async function postJson<T>(
  base: string,
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(`${API_BASE}${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include", // pop_sess 쿠키 전송 → 백엔드 PopSessionGuard가 userSeq 유도
    body: JSON.stringify(body),
  });
  return readEnvelope<T>(res);
}

const VIRT_BASE = "/api/at/pop-virt-work-entry";
const getVirt = <T,>(path: string, p: Record<string, unknown> = {}) =>
  getJson<T>(VIRT_BASE, path, p);
const postVirt = <T,>(path: string, b: Record<string, unknown>) =>
  postJson<T>(VIRT_BASE, path, b);

/* ---------- 타입 (백엔드 실측 그대로) ---------- */

/** GET /virt-orders 응답 행 — ../virt-work-entry/_lib/types.ts VirtOrderRow와 동일(그 파일은 재사용하지 않고 여기 로컬 정의) */
export interface VirtOrderRow {
  VirtOrderSeq: number;
  VirtOrderNo: string;
  FactUnit: number;
  ModelSeq: number;
  ModelName: string;
  SerialNo: string | null;
  TemplateSeq: number;
  PlannedQty: number | null;
  SrtDate: string | null;
  EndDate: string | null;
  Status: number;
  Remark: string | null;
  WorkCnt: number;
  LastWorkDate: string | null;
  MappedProdPlanSeq: number | null;
  MappedDateTime: string | null;
}

/** GET /item-search 응답 행 (TOP 50) */
export interface ItemSearchRow {
  ItemSeq: number;
  ItemNo: string;
  ItemName: string;
  UnitSeq: number;
}

/** GET /link-preview defaults — 담당자 확인용 유도값 포함(DeptSeq/BOMRev/ProcRev/UnitSeq) */
export interface PlanLinkPreviewDefaults {
  itemSeq: number | null;
  itemNo: string | null;
  itemName: string | null;
  prodQty: number | null;
  srtDate: string;
  endDate: string;
  deptSeq: number | null;
  bomRev: string | null;
  procRev: string | null;
  unitSeq: number | null;
  /** false면 해당 품목의 기존 MPS 계획이 없어 실행 시 반려됨(백엔드 deriveMpsDefaults 미유도) */
  derivable: boolean;
}

/** GET /link-preview 응답 */
export interface PlanLinkPreviewResult {
  order: Record<string, unknown>;
  procCount: number;
  workCount: number;
  defaults: PlanLinkPreviewDefaults;
}

/** POST /link-execute 응답 */
export interface PlanLinkResult {
  ok: boolean;
  prodPlanNo: string;
  prodPlanSeq: number;
  popProcSeq: number;
  transferred: number;
}

export const planLinkApi = {
  /** status=1(OPEN) 고정 — 계획연결 대상은 매핑 전 가상지시만 */
  orders: (factUnit: number) =>
    getVirt<VirtOrderRow[]>("/virt-orders", { factUnit, status: 1 }),
  /** itemSeq 지정 시(품목 재선택) 그 품목 기준으로 유도값을 재산출한다 */
  preview: (virtOrderSeq: number, itemSeq?: number) =>
    getVirt<PlanLinkPreviewResult>("/link-preview", { virtOrderSeq, itemSeq }),
  itemSearch: (keyword: string) =>
    getVirt<ItemSearchRow[]>("/item-search", { keyword }),
  execute: (body: {
    virtOrderSeq: number;
    itemSeq: number;
    prodQty: number;
    srtDate: string;
    endDate: string;
    remark?: string;
  }) => postVirt<PlanLinkResult>("/link-execute", body),
};

/* ---------- 사업부 콤보 (기존 pop-work-entry 컨트롤러 재사용) ---------- */

const WORK_ENTRY_BASE = "/api/at/pop-work-entry";

export interface FactUnitRow {
  FactUnit: number;
  FactUnitName: string;
}

export const fetchFactUnits = (): Promise<FactUnitRow[]> =>
  getJson<FactUnitRow[]>(WORK_ENTRY_BASE, "/fact-units", {});
