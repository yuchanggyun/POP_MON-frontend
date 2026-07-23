"use client";
import { BucketRow } from "../_lib/api";
export function TimeSeries({ rows }: { rows: BucketRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.reqCount));
  return (
    <div className="mb-3 flex items-end gap-[2px] border border-[#9db6cf] bg-white p-2" style={{ height: 120 }}>
      {rows.map((r) => (
        <div key={r.bucket} title={`${r.bucket} 요청 ${r.reqCount} / 에러 ${r.errCount}`} className="flex-1" style={{ minWidth: 3 }}>
          <div className="w-full bg-[#b02a2a]" style={{ height: `${(r.errCount / max) * 100}%` }} />
          <div className="w-full bg-[#1e6ad4]" style={{ height: `${((r.reqCount - r.errCount) / max) * 100}%` }} />
        </div>
      ))}
    </div>
  );
}
