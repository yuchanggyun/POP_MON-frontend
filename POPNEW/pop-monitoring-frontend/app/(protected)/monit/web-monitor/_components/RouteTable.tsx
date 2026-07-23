"use client";
import { RouteRow } from "../_lib/api";
import { fmtErrRate, fmtMs } from "../_lib/format";
export function RouteTable({ rows }: { rows: RouteRow[] }) {
  return (
    <table className="mb-3 w-full border-collapse text-[12px]">
      <thead><tr className="bg-[#eaf0f7]">
        {["경로", "요청", "에러", "에러율", "평균지연", "최대지연"].map((h) => <th key={h} className="border border-[#9db6cf] px-2 py-1">{h}</th>)}
      </tr></thead>
      <tbody>{rows.map((r) => {
        const total = r.reqCount + r.errCount;
        return (
          <tr key={r.route}>
            <td className="border border-[#9db6cf] px-2 py-0.5">{r.route}</td>
            <td className="border border-[#9db6cf] px-2 py-0.5 text-right">{total.toLocaleString()}</td>
            <td className="border border-[#9db6cf] px-2 py-0.5 text-right text-[#b02a2a]">{r.errCount.toLocaleString()}</td>
            <td className="border border-[#9db6cf] px-2 py-0.5 text-right">{fmtErrRate(total, r.errCount)}</td>
            <td className="border border-[#9db6cf] px-2 py-0.5 text-right">{fmtMs(r.avgLatency)}</td>
            <td className="border border-[#9db6cf] px-2 py-0.5 text-right">{fmtMs(r.maxLatency)}</td>
          </tr>
        );
      })}
      </tbody>
    </table>
  );
}
