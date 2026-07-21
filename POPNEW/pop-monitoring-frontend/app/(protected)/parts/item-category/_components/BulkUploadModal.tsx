"use client";
import { useState } from "react";
import { BulkReport, bulkAssign } from "../_lib/api";
import { BulkFileRow, downloadTemplate, parseBulkFile } from "../_lib/excel";
import { groupBulkErrors } from "../_lib/bulkReasons";

const BTN = "h-[26px] border border-[#9db6cf] bg-white px-3 text-[12px] font-bold disabled:opacity-40";

export function BulkUploadModal({ onClose, onApplied }: { onClose: () => void; onApplied: () => void }) {
  const [rows, setRows] = useState<BulkFileRow[]>([]);
  const [report, setReport] = useState<BulkReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true); setMsg(null); setReport(null);
    try {
      const parsed = await parseBulkFile(file);
      if (parsed.length === 0) throw new Error("데이터 행이 없습니다 (1행은 헤더)");
      if (parsed.length > 5000) throw new Error("최대 5,000행까지 지원합니다");
      setRows(parsed);
      setReport(await bulkAssign(true, parsed)); // dryRun 검증
    } catch (err) { setMsg(err instanceof Error ? err.message : String(err)); }
    finally { setBusy(false); }
  };
  const apply = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await bulkAssign(false, rows);
      setMsg(`반영 완료: ${r.applied}건`); setReport(r);
      setTimeout(onApplied, 800);
    } catch (err) { setMsg(err instanceof Error ? err.message : String(err)); }
    finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="max-h-[80vh] w-[640px] overflow-auto border border-[#9db6cf] bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[14px] font-bold">엑셀 일괄 등록 (품번 · 카테고리코드)</h2>
          <button className="text-[13px]" onClick={onClose}>✕ 닫기</button>
        </div>
        <div className="mb-3 flex items-center gap-2">
          <button className={BTN} onClick={downloadTemplate}>템플릿 다운로드</button>
          <input type="file" accept=".xlsx,.xls,.csv" className="text-[12px]" onChange={onFile} disabled={busy} />
        </div>
        {msg && <div className="mb-2 text-[12px] text-red-600">{msg}</div>}
        {report && (
          <div className="text-[12px]">
            <div className="mb-2 font-bold">
              반영 예정 {report.validCount.toLocaleString()}건 / 오류 {report.errors.length.toLocaleString()}건
              {report.applied > 0 && ` / 반영됨 ${report.applied.toLocaleString()}건`}
            </div>
            {report.errors.length > 0 && (
              <div className="mb-2 space-y-1">
                {groupBulkErrors(report.errors).map((g) => (
                  <div key={g.reason} className="border border-[#e5a3a3] bg-[#fdf3f3] px-2 py-1">
                    <div className="font-bold text-[#b02a2a]">
                      🔴 {g.title} · {g.count.toLocaleString()}건
                    </div>
                    {g.cause && <div className="text-[#555]">{g.cause}</div>}
                    {g.fix && <div className="text-[#1e6ad4]">→ {g.fix}</div>}
                  </div>
                ))}
              </div>
            )}
            {report.errors.length > 0 && (
              <table className="mb-2 w-full border-collapse">
                <thead><tr>
                  <th className="border bg-[#fde8e8] px-2 py-1">행</th>
                  <th className="border bg-[#fde8e8] px-2 py-1">품번</th>
                  <th className="border bg-[#fde8e8] px-2 py-1">코드</th>
                  <th className="border bg-[#fde8e8] px-2 py-1">사유</th>
                </tr></thead>
                <tbody>{report.errors.map((e, i) => (
                  <tr key={i}>
                    <td className="border px-2 py-0.5 text-right">{e.line}</td>
                    <td className="border px-2 py-0.5">{e.itemNo}</td>
                    <td className="border px-2 py-0.5">{e.categoryCode}</td>
                    <td className="border px-2 py-0.5">{e.reason}</td>
                  </tr>))}
                </tbody>
              </table>
            )}
            <button className={`${BTN} bg-[#1e6ad4] text-white`} onClick={apply}
              disabled={busy || report.validCount === 0 || report.applied > 0}>
              {report.validCount.toLocaleString()}건 반영
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
