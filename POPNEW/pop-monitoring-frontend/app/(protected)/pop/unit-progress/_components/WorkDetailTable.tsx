"use client";
import { useState } from "react";
import { CARD_CLS, CARD_HD_CLS, CARD_TITLE_CLS, fmtAt, fmtMin, STATUS_META } from "../_lib/ui";
import type { WorkDetail } from "../_lib/api";

const TH_CLS =
  "whitespace-nowrap border-b border-[#e9edf3] bg-[#f0f6ff] px-2.5 py-1.5 text-[11px] font-extrabold text-[#26324a]";
const TD_CLS = "whitespace-nowrap border-b border-[#f0f3f7] px-2.5 py-1.5 text-[11.5px] text-[#44546b]";

export default function WorkDetailTable({ rows }: { rows: WorkDetail[] }) {
  // 초기 접힘 — 헤더(제목·건수)만 표시, 클릭 시 펼침 (LocationSection과 동일 관례)
  const [open, setOpen] = useState(false);
  return (
    <div className={CARD_CLS}>
      <button onClick={() => setOpen((v) => !v)} className={`${CARD_HD_CLS} w-full text-left`}>
        <span className={CARD_TITLE_CLS}>작업 상세 내역</span>
        <span className="ml-auto rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-bold text-[#2456c7]">
          {rows.length}
        </span>
        <span className="text-[11px] text-[#98a3b3]">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {["NO", "차종", "호기", "수순공정", "실적공정", "Input시간", "Output시간", "작업시간", "작업인원", "작업상태"].map(
                (h) => (
                  <th key={h} className={TH_CLS}>
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={10} className={`${TD_CLS} py-6 text-center text-[#98a3b3]`}>
                  작업 실적이 없습니다.
                </td>
              </tr>
            )}
            {rows.map((r, i) => {
              const meta = STATUS_META[r.status];
              return (
                <tr key={r.workSeq} className="hover:bg-[#f7f9fc]">
                  <td className={TD_CLS}>{String(i + 1).padStart(2, "0")}</td>
                  <td className={`${TD_CLS} font-bold`}>{r.modelName}</td>
                  <td className={TD_CLS}>#{r.serialNo}</td>
                  <td className={TD_CLS}>{r.procTypeName}</td>
                  <td className={TD_CLS}>{r.procName || "–"}</td>
                  <td className={TD_CLS}>{fmtAt(r.inputAt)}</td>
                  <td className={TD_CLS}>{fmtAt(r.outputAt)}</td>
                  <td className={TD_CLS}>{fmtMin(r.workMin)}</td>
                  <td className={TD_CLS}>{r.workerCnt}명</td>
                  <td className={TD_CLS}>
                    <span
                      className="rounded px-1.5 py-0.5 text-[10.5px] font-extrabold"
                      style={{ backgroundColor: meta.bg, color: meta.fg }}
                    >
                      {meta.label}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
}
