"use client";
import { Summary } from "../_lib/api";
import { fmtErrRate } from "../_lib/format";
export function SummaryCards({ s }: { s: Summary | null }) {
  const cell = "border border-[#9db6cf] bg-white px-3 py-2 text-center";
  return (
    <div className="mb-3 grid grid-cols-4 gap-2 text-[12px]">
      <div className={cell}><div className="text-[#666]">총 요청</div><div className="text-[18px] font-bold">{(s?.totalReq ?? 0).toLocaleString()}</div></div>
      <div className={cell}><div className="text-[#666]">에러</div><div className="text-[18px] font-bold text-[#b02a2a]">{(s?.totalErr ?? 0).toLocaleString()}</div></div>
      <div className={cell}><div className="text-[#666]">에러율</div><div className="text-[18px] font-bold">{fmtErrRate(s?.totalReq ?? 0, s?.totalErr ?? 0)}</div></div>
      <div className={cell}><div className="text-[#666]">경로 수</div><div className="text-[18px] font-bold">{(s?.distinctRoutes ?? 0).toLocaleString()}</div></div>
    </div>
  );
}
