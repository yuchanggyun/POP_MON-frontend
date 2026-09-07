// CP 붐제관 외주 페이지 — 서버 통신 래퍼
//
// ★ 이 파일이 외주 화면의 **유일한 서버 통신 지점**이다. 경로는 `/api/outsrc/` 하나뿐이며
//   다른 API 경로 리터럴을 두지 않는다 — 하나라도 새면 그 화면이 사내 권한 경로에 닿는다.
//   (원본 `virt-work-entry/_lib/api.ts` 는 `/api/at/pop-work-entry` 를 함께 갖고 있어
//    재사용하지 않고 신설했다.)
//
// ★ 구역·업체·사업부·작업자·사용자·시각을 **보내지 않는다.** 서버가 세션과 상수에서 정하며,
//   보내면 400 이다(백엔드 컨트롤러가 forbidNonWhitelisted).
import type {
  VirtOrderRow,
  VirtProcRow,
  VirtWorkerRow,
  StatusRow,
  ModelStepRow,
} from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3003';
const OUTSRC_BASE = '/api/outsrc';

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

async function getJson<T>(path: string, params: Record<string, unknown> = {}): Promise<T> {
  const qs = toQueryString(params);
  // NEXT_PUBLIC_API_URL 이 절대 URL(교차 출처)이라 credentials:'include' 가 없으면
  // 세션 쿠키가 실리지 않아 전부 401 이 된다.
  const res = await fetch(`${API_BASE}${OUTSRC_BASE}${path}${qs ? `?${qs}` : ''}`, {
    cache: 'no-store',
    credentials: 'include',
  });
  return readEnvelope<T>(res);
}

async function postJson<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${API_BASE}${OUTSRC_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  return readEnvelope<T>(res);
}

/**
 * 모든 호출에 화면 `slug` 를 싣는다.
 *
 * 외주 단말 세션에서는 서버가 **무시한다**(세션이 정본). 사내 로그인 사용자가 같은 화면을
 * 열었을 때 「어느 외주 화면인지」를 서버가 알 수 있게 하는 값이다 — 미들웨어가
 * 로그인 사용자에게는 외주 세션을 발급하지 않기 때문이다.
 */
export function outsrcApiFor(slug: string) {
  return {
    /** 작업지시 목록. 사업부는 서버가 CP 로 고정한다. */
    virtOrders: (p: { status?: number; fromDate?: string; toDate?: string } = {}) =>
      getJson<VirtOrderRow[]>('/virt-orders', { ...p, slug }),

    /** 지시의 공정 전개행 — 서버가 구역 범위로 걸러 돌려준다. */
    virtProcs: (virtOrderSeq: number) =>
      getJson<VirtProcRow[]>('/virt-procs', { virtOrderSeq, slug }),

    /** 붐제관 7구역 진행현황 — 구역 집합은 서버 상수다. */
    statusProcs: (status?: number) =>
      getJson<StatusRow[]>('/status-procs', { status, slug }),

    /** 실적행 투입 작업자 — 접근 가능 구역이 아니면 403. */
    virtWorkers: (virtWorkSeq: number) =>
      getJson<VirtWorkerRow[]>('/virt-workers', { virtWorkSeq, slug }),

    /** 시작 — 작업자를 보내지 않는다. 서버가 업체 슬롯을 배정한다. */
    start: (p: { virtOrderSeq: number; procTypeSeq: number; procSeq: number }) =>
      postJson<{ virtWorkSeq?: number }>('/work-save', {
        action: 'start',
        ...p,
        slug,
      }),

    /** 종료 */
    end: (p: { virtOrderSeq: number; virtWorkSeq: number; actualQty?: number }) =>
      postJson<{ virtWorkSeq?: number }>('/work-save', { action: 'end', ...p, slug }),

    /** 중단 */
    stop: (p: { virtOrderSeq: number; virtWorkSeq: number; stopType?: number }) =>
      postJson<{ virtWorkSeq?: number }>('/work-save', { action: 'stop', ...p, slug }),

    /** 실적 삭제(물리) — 서버가 구역을 대조한다. */
    remove: (p: { virtOrderSeq: number; virtWorkSeq: number }) =>
      postJson<{ virtWorkSeq?: number }>('/work-save', {
        action: 'delete',
        ...p,
        slug,
      }),

    /** 기종별 단수 마스터 (읽기 전용 · 근거 포함) */
    modelSteps: () => getJson<ModelStepRow[]>('/model-steps', { slug }),

    /**
     * 구역 단위 완료 — 「이 호기의 제관공정이 끝났다」.
     * 구역은 서버가 세션·화면에서 정하므로 보내지 않는다.
     */
    setComplete: (p: {
      virtOrderSeq: number;
      done: boolean;
      /** 구역을 둘 이상 다루는 화면에서는 필수 */
      procLocSeq?: number;
    }) =>
      postJson<{ done: boolean; updated: number; total: number; withWork: number }>(
        '/complete',
        { ...p, slug },
      ),

    /** 작업자행 수량 수정. 시간 수정 경로는 없다. */
    saveQty: (p: {
      virtWorkSeq: number;
      workSerl: number;
      empSeq: number;
      empSerl: number;
      actualQty?: number;
    }) => postJson<unknown>('/worker-save', { action: 'qty', ...p, slug }),
  };
}
