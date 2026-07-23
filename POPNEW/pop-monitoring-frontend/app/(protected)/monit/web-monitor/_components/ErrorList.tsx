"use client";
import { ErrorRow } from "../_lib/api";
export function ErrorList({ rows }: { rows: ErrorRow[] }) {
  if (rows.length === 0) return <div className="mb-3 text-[12px] text-[#666]">에러 없음</div>;
  return (
    <table className="mb-3 w-full border-collapse text-[12px]">
      <thead><tr className="bg-[#fde8e8]">
        {["시각", "경로", "상태", "코드", "메시지"].map((h) => <th key={h} className="border border-[#e5a3a3] px-2 py-1">{h}</th>)}
      </tr></thead>
      <tbody>{rows.map((r, i) => (
        <tr key={i}>
          <td className="border border-[#e5a3a3] px-2 py-0.5 whitespace-nowrap">{r.createdAt.replace("T", " ").slice(0, 19)}</td>
          <td className="border border-[#e5a3a3] px-2 py-0.5">{r.route}</td>
          <td className="border border-[#e5a3a3] px-2 py-0.5 text-right">{r.statusCode}</td>
          <td className="border border-[#e5a3a3] px-2 py-0.5">{r.errCode}</td>
          <td className="border border-[#e5a3a3] px-2 py-0.5">{r.errMessage}</td>
        </tr>))}
      </tbody>
    </table>
  );
}
