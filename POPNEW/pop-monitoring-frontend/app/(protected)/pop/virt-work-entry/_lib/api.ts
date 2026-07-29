// app/(protected)/pop/virt-work-entry/_lib/api.ts
// 백엔드 /api/at/pop-virt-work-entry/* 호출 래퍼.
//
// ⚠ 브리프 §Step1 원안 대비 수정: 백엔드는 전역 ResponseInterceptor로 모든 응답을
// {success, data, meta} 봉투로 감싸고(pop-monitoring-backend/src/main.ts:36 +
// common/interceptors/response.interceptor.ts), 오류는 GlobalExceptionFilter로
// {success:false, error:{code,message}, meta} 봉투로 반환한다
// (common/filters/global-exception.filter.ts). 브리프 원안의 `res.json() as T`(성공)
// / `body?.message`(오류)는 이 봉투를 벗기지 않아 실제 백엔드와 맞지 않으므로,
// 기존 ../work-entry/_lib/api.ts·../_shared/procFlowApi.ts와 동일한 {data}/{error.message}
// 언랩 방식으로 교정했다. virtApi 표면(함수명·시그니처)은 브리프 원안과 동일.
import type {
  VirtOrderRow,
  VirtProcRow,
  VirtWorkerRow,
  MapCandidateRow,
  WorkerPairRow,
  FactUnitRow,
} from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3003';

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
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');
}

async function getJson<T>(
  base: string,
  path: string,
  params: Record<string, unknown>,
): Promise<T> {
  const qs = toQueryString(params);
  // NEXT_PUBLIC_API_URL이 절대 URL(http://172.18.100.155:3003)이라 교차 출처다.
  // fetch 기본값 credentials:'same-origin'이면 세션 쿠키가 실리지 않아 401이 난다.
  const res = await fetch(`${API_BASE}${base}${path}${qs ? `?${qs}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
  });
  return readEnvelope<T>(res);
}

async function postJson<T>(
  base: string,
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(`${API_BASE}${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'include', // 교차 출처 저장 요청 — 쿠키 미전송 시 401
  });
  return readEnvelope<T>(res);
}

const VIRT_BASE = '/api/at/pop-virt-work-entry';
const getVirt = <T,>(path: string, p: Record<string, unknown> = {}) =>
  getJson<T>(VIRT_BASE, path, p);
const postVirt = <T,>(path: string, b: Record<string, unknown>) =>
  postJson<T>(VIRT_BASE, path, b);

export const virtApi = {
  orders: (p: Record<string, unknown>) => getVirt<VirtOrderRow[]>('/virt-orders', p),
  procs: (virtOrderSeq: number) => getVirt<VirtProcRow[]>('/virt-procs', { virtOrderSeq }),
  workers: (virtWorkSeq: number) => getVirt<VirtWorkerRow[]>('/virt-workers', { virtWorkSeq }),
  models: (p: Record<string, unknown>) =>
    getVirt<{ ModelSeq: number; ModelName: string }[]>('/models', p),
  templates: (p: Record<string, unknown>) => getVirt<Record<string, unknown>[]>('/templates', p),
  templateProcs: (templateSeq: number) =>
    getVirt<Record<string, unknown>[]>('/template-procs', { templateSeq }),
  mapCandidates: (p: Record<string, unknown>) =>
    getVirt<{ candidates: MapCandidateRow[]; virtProcs: unknown[] }>('/map-candidates', p),
  issue: (b: Record<string, unknown>) =>
    postVirt<{ virtOrderSeq: number; virtOrderNo: string }>('/issue', b),
  cancel: (b: Record<string, unknown>) => postVirt<{ ok: boolean }>('/cancel', b),
  workSave: (b: Record<string, unknown>) => postVirt<{ virtWorkSeq?: number }>('/work-save', b),
  workerSave: (b: Record<string, unknown>) => postVirt<{ ok: boolean }>('/worker-save', b),
  map: (b: Record<string, unknown>) =>
    postVirt<{ ok: boolean; transferred: number }>('/map', b),
};

/* ---------- 기존 pop-work-entry 컨트롤러 재사용 (사업부 콤보 + 작업자 목록) ---------- */

const WORK_ENTRY_BASE = '/api/at/pop-work-entry';

export const fetchFactUnits = (): Promise<FactUnitRow[]> =>
  getJson<FactUnitRow[]>(WORK_ENTRY_BASE, '/fact-units', {});

export const fetchWorkerPairs = (factUnit: number): Promise<WorkerPairRow[]> =>
  getJson<WorkerPairRow[]>(WORK_ENTRY_BASE, '/workers', { factUnit });
