import { z } from "zod";

const summary = z.object({
  totalReq: z.number(),
  totalErr: z.number(),
  distinctRoutes: z.number(),
  firstAt: z.string().nullable(),
  lastAt: z.string().nullable(),
});

const routeRow = z.object({
  route: z.string(),
  reqCount: z.number(),
  errCount: z.number(),
  avgLatency: z.number(),
  maxLatency: z.number(),
  lastAt: z.string(),
});

const errorRow = z.object({
  createdAt: z.string(),
  route: z.string(),
  statusCode: z.number(),
  errCode: z.string(),
  errMessage: z.string(),
  requestId: z.string(),
});

const bucketRow = z.object({
  bucket: z.string(),
  reqCount: z.number(),
  errCount: z.number(),
});

export type Summary = z.infer<typeof summary>;
export type RouteRow = z.infer<typeof routeRow>;
export type ErrorRow = z.infer<typeof errorRow>;
export type BucketRow = z.infer<typeof bucketRow>;

function apiUrl() {
  return process.env.NEXT_PUBLIC_API_URL || "";
}

async function call<T>(
  path: string,
  schema: z.ZodType<T>
): Promise<T> {
  const res = await fetch(`${apiUrl()}${path}`, { cache: "no-store" });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return z
    .object({ success: z.boolean(), data: schema })
    .parse(body).data;
}

const qs = (from: string, to: string, extra = "") =>
  `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${extra}`;

export const fetchSummary = (from: string, to: string) =>
  call(`/api/monitor/summary${qs(from, to)}`, summary);

export const fetchByRoute = (from: string, to: string) =>
  call(
    `/api/monitor/by-route${qs(from, to, "&limit=100")}`,
    z.array(routeRow)
  );

export const fetchErrors = (from: string, to: string) =>
  call(
    `/api/monitor/errors${qs(from, to, "&limit=100")}`,
    z.array(errorRow)
  );

export const fetchTimeseries = (
  from: string,
  to: string,
  bucket: "hour" | "day"
) =>
  call(
    `/api/monitor/timeseries${qs(from, to, `&bucket=${bucket}`)}`,
    z.array(bucketRow)
  );
