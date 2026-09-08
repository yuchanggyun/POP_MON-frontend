// app/(protected)/monit/_shared/_lib/monitGridApi.ts

import type { ProcData, ProcRow } from "./types";

export type CpGridSource = "legacy" | "monitoring";
export type CpGridWindow = "realtime" | "daily";
export type CpGridShape = "monitoring" | "daily-grid";
export type CpGridEndpoint =
  | "realtime"
  | "daily"
  | "processes"
  | "processes-waiting"
  | "units";

export type CpGridFetchOptions = {
  source: CpGridSource;
  window?: CpGridWindow;
  date?: string | Date;
  shape?: CpGridShape;
  endpoint?: CpGridEndpoint;
};

type MonitoringPayload = {
  success: boolean;
  data?: Record<string, ProcData[]>;
};

const DAILY_GRID_PROCESS_MAP: Record<string, string> = {
  PROC_1: "driveUnitAssembly",
  PROC_2: "corePumpAssembly",
  PROC_3: "legAssembly",
  PROC_4: "mainAssembly",
  PROC_5: "test",
  PROC_6: "finalInspection",
  PROC_7: "boomAssembly",
};

const extractLegacyRows = (payload: unknown): ProcRow[] => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray((payload as { data?: ProcRow[] })?.data)) {
    return (payload as { data?: ProcRow[] }).data ?? [];
  }
  return [];
};

const extractMonitoringRows = (payload: MonitoringPayload): ProcRow[] => {
  if (!payload?.success || !payload.data) return [];
  const rows: ProcRow[] = [];
  Object.entries(payload.data).forEach(([key, list]) => {
    if (!Array.isArray(list)) return;
    list.forEach((item) => {
      if (!item || typeof item !== "object") return;
      rows.push({ [key]: item });
    });
  });
  return rows;
};

const buildDailyGridRows = (payload: MonitoringPayload): ProcRow[] => {
  if (!payload?.success || !payload.data) return [];
  const mappedEntries = Object.entries(DAILY_GRID_PROCESS_MAP).map(
    ([legacyKey, monitoringKey]) => {
      const list = Array.isArray(payload.data?.[monitoringKey])
        ? payload.data?.[monitoringKey]
        : [];
      return [legacyKey, list] as const;
    },
  );
  const maxRows = Math.max(0, ...mappedEntries.map(([, list]) => list.length));
  const rows: ProcRow[] = [];

  for (let index = 0; index < maxRows; index += 1) {
    const row: ProcRow = {};
    mappedEntries.forEach(([legacyKey, list]) => {
      row[legacyKey] = list[index] ?? null;
    });
    rows.push(row);
  }

  return rows;
};

export const formatDateParam = (value?: string | Date): string => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed) return trimmed;
  }
  const date = value instanceof Date ? value : new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const fetchCpGrid = async (
  factUnit: number,
  options: CpGridFetchOptions,
): Promise<ProcRow[]> => {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "";
  let endpoint = "";
  if (options.source === "monitoring") {
    const monitoringWindow = options.window ?? "realtime";
    const monitoringEndpoint =
      options.endpoint ?? (monitoringWindow === "daily" ? "daily" : "realtime");
    const params = new URLSearchParams({
      factUnit: String(factUnit),
    });

    if (monitoringEndpoint === "daily") {
      params.set("date", formatDateParam(options.date));
    }

    switch (monitoringEndpoint) {
      case "daily":
        endpoint = `${apiUrl}/api/cp/assembly/monitoring/daily?${params.toString()}`;
        break;
      case "processes":
        endpoint = `${apiUrl}/api/cp/assembly/monitoring/processes?${params.toString()}`;
        break;
      case "processes-waiting":
        endpoint = `${apiUrl}/api/cp/assembly/monitoring/processes/waiting?${params.toString()}`;
        break;
      case "units":
        endpoint = `${apiUrl}/api/cp/assembly/monitoring/units?${params.toString()}`;
        break;
      case "realtime":
      default:
        endpoint = `${apiUrl}/api/cp/assembly/monitoring/realtime?${params.toString()}`;
        break;
    }
  } else {
    endpoint = `${apiUrl}/today/grid?factUnit=${factUnit}`;
  }
  const response = await fetch(endpoint, { cache: "no-store" });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const payload = await response.json();
  if (options.source === "monitoring") {
    const monitoringPayload = payload as MonitoringPayload;
    return options.shape === "daily-grid"
      ? buildDailyGridRows(monitoringPayload)
      : extractMonitoringRows(monitoringPayload);
  }
  return extractLegacyRows(payload);
};
