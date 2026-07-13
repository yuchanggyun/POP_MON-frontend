// app/(protected)/pop/proc-error/_lib/api.ts
// 공정이상 대시보드 API — GET /api/pop/proc-error/dashboard (조회 전용).
// 스펙: docs/superpowers/specs/2026-07-13-pop-proc-error-dashboard-design.md §2

import { z } from "zod";

const num = z.number();
const numN = z.number().nullable();
const strN = z.string().nullable();

export function apiUrl(apiBaseOverride: string | null): string {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
}

const deptStatusSchema = z.object({
  deptSeq: num,
  deptName: z.string(),
  procErrorYN: z.string(),
  receivedDate: strN,
  completionDueDate: strN,
  closedDate: strN,
});

const rowSchema = z.object({
  procStopSeq: num,
  stopDate: strN,
  stopTime: z.string(),
  agingDays: numN,
  isClosed: z.boolean(),
  closedDate: strN,
  stopType: num,
  stopTypeName: z.string(),
  stopRemark: z.string(),
  factUnit: num,
  factUnitName: z.string(),
  procTypeName: z.string(),
  procName: z.string(),
  prodPlanNo: z.string(),
  modelName: z.string(),
  serialNo: z.string(),
  empName: z.string(),
  depts: z.array(deptStatusSchema),
});
export type DashboardRow = z.infer<typeof rowSchema>;
export type DeptStatus = z.infer<typeof deptStatusSchema>;

const dashboardSchema = z.object({
  generatedAt: z.string(),
  summary: z.object({
    total: num,
    open: num,
    closed: num,
    processRate: num,
    receivedCnt: num,
    maxAgingDays: numN,
    lastStopDate: strN,
  }),
  factUnits: z.array(
    z.object({ factUnit: num, factUnitName: z.string(), cnt: num }),
  ),
  byStopType: z.array(
    z.object({ stopType: num, name: z.string(), cnt: num, openCnt: num }),
  ),
  monthly: z.array(z.object({ ym: z.string(), cnt: num })),
  aging: z.array(z.object({ bucket: z.string(), cnt: num })),
  byDept: z.array(
    z.object({ deptSeq: num, deptName: z.string(), cnt: num, openCnt: num }),
  ),
  rows: z.array(rowSchema),
});
export type Dashboard = z.infer<typeof dashboardSchema>;

export async function fetchProcErrorDashboard(
  params: { factUnit: number; from?: string; to?: string },
  apiBase: string | null,
): Promise<Dashboard> {
  const qs = new URLSearchParams();
  if (params.factUnit) qs.set("factUnit", String(params.factUnit));
  if (params.from) qs.set("from", params.from);
  if (params.to) qs.set("to", params.to);
  const query = qs.toString();
  const response = await fetch(
    `${apiUrl(apiBase)}/api/pop/proc-error/dashboard${query ? `?${query}` : ""}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body: unknown = await response.json();
  const parsed = z
    .object({ success: z.boolean(), data: dashboardSchema })
    .parse(body);
  return parsed.data;
}
