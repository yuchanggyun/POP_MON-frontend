"use client";
import { useEffect, useState, useCallback } from "react";
import { fetchSummary, fetchByRoute, fetchErrors, fetchTimeseries, Summary, RouteRow, ErrorRow, BucketRow } from "./_lib/api";
import { SummaryCards } from "./_components/SummaryCards";
import { RouteTable } from "./_components/RouteTable";
import { ErrorList } from "./_components/ErrorList";
import { TimeSeries } from "./_components/TimeSeries";

const HOURS = [24, 24 * 7];
export default function Client() {
  const [hours, setHours] = useState(24);
  const [s, setS] = useState<Summary | null>(null);
  const [routes, setRoutes] = useState<RouteRow[]>([]);
  const [errors, setErrors] = useState<ErrorRow[]>([]);
  const [series, setSeries] = useState<BucketRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setMsg(null);
    const to = new Date().toISOString();
    const from = new Date(Date.now() - hours * 3600 * 1000).toISOString();
    const bucket = hours > 48 ? "day" : "hour";
    try {
      const [a, b, c, d] = await Promise.all([
        fetchSummary(from, to), fetchByRoute(from, to), fetchErrors(from, to), fetchTimeseries(from, to, bucket),
      ]);
      setS(a); setRoutes(b); setErrors(c); setSeries(d);
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  }, [hours]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="p-3">
      <div className="mb-3 flex items-center gap-2 text-[12px]">
        <h1 className="text-[15px] font-bold">웹 사용/에러 모니터</h1>
        {HOURS.map((h) => (
          <button key={h} onClick={() => setHours(h)} className={`h-[26px] border border-[#9db6cf] px-3 ${hours === h ? "bg-[#1e6ad4] text-white" : "bg-white"}`}>
            {h === 24 ? "24시간" : "7일"}
          </button>
        ))}
        <button onClick={() => void load()} className="h-[26px] border border-[#9db6cf] bg-white px-3">새로고침</button>
      </div>
      {msg && <div className="mb-2 text-[12px] text-red-600">{msg}</div>}
      <SummaryCards s={s} />
      <TimeSeries rows={series} />
      <h2 className="mb-1 text-[13px] font-bold">경로별 사용량</h2>
      <RouteTable rows={routes} />
      <h2 className="mb-1 text-[13px] font-bold">최근 에러</h2>
      <ErrorList rows={errors} />
    </div>
  );
}
