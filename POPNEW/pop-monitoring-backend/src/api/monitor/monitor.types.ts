export interface MonitorEvent {
  type: 'REQ' | 'ERR';
  method: string;
  path: string;        // 원문 URL(쿼리 포함 가능) — 저장 시 쿼리 절단
  route: string;       // 정규화 라우트
  statusCode: number;
  latencyMs: number;   // ERR은 0
  errCode?: string;
  errMessage?: string;
  requestId?: string;
}

export interface SummaryRow {
  totalReq: number;
  totalErr: number;
  distinctRoutes: number;
  firstAt: string | null;
  lastAt: string | null;
}

export interface RouteRow {
  route: string;
  reqCount: number;
  errCount: number;
  avgLatency: number;
  maxLatency: number;
  lastAt: string;
}

export interface ErrorRow {
  createdAt: string;
  route: string;
  statusCode: number;
  errCode: string;
  errMessage: string;
  requestId: string;
}

export interface BucketRow {
  bucket: string;
  reqCount: number;
  errCount: number;
}
