// app/(protected)/pop/work-entry/_components/popups.tsx
// 팝업 모달: 부품목록(PgmSeq 2003734) + 공정흐름별 완료확인(PgmSeq 2003812)
// 스펙: popup_2003734.md / popup_2003812.md (원화면 Lua 색상 실측)

"use client";

import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchPbom, fetchProcTypeStatus } from "../_lib/api";
import type { ProcRow } from "../_lib/types";
import { formatQty } from "../_lib/constants";
import { useT } from "../_lib/terms";

const HEADER_CLS =
  "sticky top-0 z-10 border border-[#aab4c0] bg-[#dce7f3] px-1.5 py-1 text-center text-[12px] font-bold text-[#1b2430]";

function ModalFrame({
  title,
  children,
  onClose,
  widthClass = "w-[92vw] max-w-[1400px]",
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  widthClass?: string;
}) {
  const t = useT();
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
      <div
        className={`${widthClass} flex h-[84vh] flex-col border border-[#8d949e] bg-[#f5f5f7] shadow-2xl`}
      >
        <div className="flex shrink-0 items-center border-b border-[#c9ced5] bg-[#2e4a6b] px-3 py-1.5">
          <h3 className="text-[14px] font-bold text-white">{t(title)}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="ml-auto h-[24px] w-[30px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] text-[12px] font-bold hover:to-[#cfd6de]"
          >
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden p-2">{children}</div>
      </div>
    </div>
  );
}

/** 부품목록 (POP부품목록조회_evdm) — 사양항목 그룹 줄무늬 #FFF1CB/#FEFFE3 */
export function PbomModal({
  proc,
  apiBase,
  onClose,
}: {
  proc: ProcRow;
  apiBase: string | null;
  onClose: () => void;
}) {
  const query = useQuery({
    queryKey: ["popPbom", proc.ProdPlanSeq, proc.ProcTypeSeq, apiBase],
    queryFn: () =>
      fetchPbom(
        { prodPlanSeq: proc.ProdPlanSeq, procTypeSeq: proc.ProcTypeSeq },
        apiBase,
      ),
    refetchOnWindowFocus: false,
  });
  const rows = query.data ?? [];
  const label = [proc.ModelName, proc.SerialNo, proc.ProcTypeName, proc.ProcName]
    .map((v) => v ?? "")
    .join(" / ");

  return (
    <ModalFrame title="부품목록" onClose={onClose}>
      <div className="flex h-full flex-col gap-2">
        <div className="shrink-0 truncate text-[20px] font-bold text-[#12325e]">
          {label}
        </div>
        <div className="min-h-0 flex-1 overflow-auto border border-[#b6bcc4] bg-white">
          {query.isLoading ? (
            <p className="p-4 text-[13px] text-[#8a93a0]">조회 중…</p>
          ) : query.isError ? (
            <p className="p-4 text-[13px] text-[#c22]">부품목록 로딩 실패</p>
          ) : (
            <table className="w-full border-collapse whitespace-nowrap">
              <thead>
                <tr>
                  <th className={HEADER_CLS} style={{ width: 34 }} />
                  <th className={HEADER_CLS} style={{ minWidth: 260 }}>사양항목</th>
                  <th className={HEADER_CLS} style={{ minWidth: 140 }}>모품번</th>
                  <th className={HEADER_CLS} style={{ minWidth: 140 }}>자재번호</th>
                  <th className={HEADER_CLS} style={{ minWidth: 200 }}>자재명</th>
                  <th className={HEADER_CLS} style={{ minWidth: 90 }}>재질</th>
                  <th className={HEADER_CLS} style={{ minWidth: 150 }}>규격</th>
                  <th className={HEADER_CLS} style={{ minWidth: 50 }}>수량</th>
                  <th className={HEADER_CLS} style={{ minWidth: 70 }}>소요수량</th>
                  <th className={HEADER_CLS} style={{ minWidth: 80 }}>총 소요수량</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  // 원화면 Lua: Color==0 → #FFF1CB, else #FEFFE3 (사양그룹 줄무늬)
                  const bg = r.Color === 0 ? "#FFF1CB" : "#FEFFE3";
                  const td = "border border-[#c3c9d1] px-1.5 py-1 text-[11px]";
                  return (
                    <tr key={i} style={{ backgroundColor: bg }}>
                      <td className="border border-[#c3c9d1] bg-[#eef0f3] px-1 text-center text-[11px] text-[#5b6470]">
                        {i + 1}
                      </td>
                      <td className={td}>{r.SpecDetailNameK ?? ""}</td>
                      <td className={td}>{r.AssyItemNo ?? ""}</td>
                      <td className={td}>{r.ItemNo ?? ""}</td>
                      <td className={td}>{r.ItemName ?? ""}</td>
                      <td className={td}>{r.Material ?? ""}</td>
                      <td className={td}>{r.Spec ?? ""}</td>
                      <td className={`${td} text-right`}>{formatQty(r.Qty)}</td>
                      <td className={`${td} text-right`}>{formatQty(r.BomQty)}</td>
                      <td className={`${td} text-right`}>{formatQty(r.OrderQty)}</td>
                    </tr>
                  );
                })}
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-4 text-center text-[12px] text-[#8a93a0]">
                      부품 없음
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </ModalFrame>
  );
}

/** 공정흐름별 완료확인 (크로스탭) — 짝수행 #DBEEF3, 완료셀 #66FF99/#0000FF */
export function ProcStatusModal({
  factUnit,
  apiBase,
  onClose,
}: {
  factUnit: number;
  apiBase: string | null;
  onClose: () => void;
}) {
  const [serialInput, setSerialInput] = useState("");
  const [serialNo, setSerialNo] = useState("");
  const query = useQuery({
    queryKey: ["popProcTypeStatus", factUnit, serialNo, apiBase],
    queryFn: () => fetchProcTypeStatus({ factUnit, serialNo }, apiBase),
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  });
  const data = query.data ?? { columns: [], rows: [], cells: [] };
  const cellMap = new Map<string, string>();
  for (const c of data.cells)
    cellMap.set(`${c.RowIDX}-${c.ColIDX}`, c.StatusValue ?? "");

  // 기종 컬럼 세로 병합 (연속 동일 ModelName rowspan — 원화면 MergeColumns)
  const rowsSorted = [...data.rows].sort((a, b) => a.RowIDX - b.RowIDX);
  const rowSpan = new Map<number, number>();
  for (let i = 0; i < rowsSorted.length; ) {
    let j = i + 1;
    while (
      j < rowsSorted.length &&
      rowsSorted[j].ModelName === rowsSorted[i].ModelName
    )
      j++;
    rowSpan.set(rowsSorted[i].RowIDX, j - i);
    i = j;
  }

  return (
    <ModalFrame title="공정진행현황 — 공정흐름별 완료확인" onClose={onClose}>
      <div className="flex h-full flex-col gap-2">
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-[13px] font-bold text-[#333c48]">호기</span>
          <input
            className="h-[26px] w-[140px] border border-[#9aa3ae] bg-white px-1.5 text-[13px] outline-none"
            value={serialInput}
            onChange={(e) => setSerialInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && setSerialNo(serialInput.trim())}
          />
          <button
            type="button"
            onClick={() => setSerialNo(serialInput.trim())}
            className="h-[26px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-3 text-[12px] font-bold hover:to-[#cfd6de]"
          >
            조회
          </button>
          {query.isFetching ? (
            <span className="text-[12px] text-[#8a93a0]">조회 중… (최근 1년 실적 집계)</span>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-auto border border-[#b6bcc4] bg-white">
          {query.isError ? (
            <p className="p-4 text-[13px] text-[#c22]">조회 실패</p>
          ) : (
            <table className="w-full border-collapse whitespace-nowrap">
              <thead>
                <tr>
                  <th className={HEADER_CLS} style={{ minWidth: 70 }}>기종</th>
                  <th className={HEADER_CLS} style={{ minWidth: 100 }}>제작호기</th>
                  <th className={HEADER_CLS} style={{ minWidth: 300 }}>
                    생산완료여부 및 생산옵션
                  </th>
                  <th className={HEADER_CLS} style={{ minWidth: 90, color: "#FF0000" }}>
                    총공수
                  </th>
                  {data.columns.map((c) => (
                    <th key={c.ColIDX} className={HEADER_CLS} style={{ minWidth: 140 }}>
                      {c.Title ?? ""}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rowsSorted.map((r, idx) => {
                  const stripe = idx % 2 === 0 ? "#DBEEF3" : "#FFFFFF";
                  const td = "border border-[#c3c9d1] px-1.5 py-1 align-middle";
                  const span = rowSpan.get(r.RowIDX);
                  return (
                    <tr key={r.RowIDX} style={{ height: 60 }}>
                      {span ? (
                        <td
                          rowSpan={span}
                          className={`${td} text-center text-[13px] font-bold`}
                          style={{ backgroundColor: "#FFFFFF" }}
                        >
                          {r.ModelName ?? ""}
                        </td>
                      ) : null}
                      <td
                        className={`${td} text-center text-[13px] font-bold`}
                        style={{ backgroundColor: stripe }}
                      >
                        {r.SerialNo ?? ""}
                      </td>
                      <td
                        className={`${td} whitespace-pre-line text-left text-[11px] font-bold`}
                        style={{ backgroundColor: stripe }}
                      >
                        {r.ProdPlanNo ?? ""}
                      </td>
                      <td
                        className={`${td} text-right text-[12px] font-bold`}
                        style={{ backgroundColor: stripe, color: "#FF0000" }}
                      >
                        {r.TotWorkTime ?? ""}
                      </td>
                      {data.columns.map((c) => {
                        const v = cellMap.get(`${r.RowIDX}-${c.ColIDX}`) ?? "";
                        const done = v.startsWith("완료");
                        return (
                          <td
                            key={c.ColIDX}
                            className={`${td} whitespace-pre-line text-center text-[11px] ${done ? "font-bold" : ""}`}
                            style={{
                              backgroundColor: done ? "#66FF99" : stripe,
                              color: done ? "#0000FF" : "#000000",
                            }}
                          >
                            {v}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
                {!query.isLoading && rowsSorted.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4 + data.columns.length}
                      className="p-4 text-center text-[12px] text-[#8a93a0]"
                    >
                      데이터 없음
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </ModalFrame>
  );
}
