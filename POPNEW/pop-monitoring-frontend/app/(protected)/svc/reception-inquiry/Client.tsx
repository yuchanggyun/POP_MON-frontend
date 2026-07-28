// app/(protected)/svc/reception-inquiry/Client.tsx
// 서비스접수조회_evdm (PgmSeq 2002624) 웹 재현 — 조회 전용
// 원 SP evdm_SSIASCustRecvListQuery는 EVDM_TSIASCustRecv 실테이블에 결재상태 UPDATE 부작용이 있어
// EXEC 대신 포트-SELECT로 이식(백엔드 reception-inquiry.repository.ts 참조).

"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  fetchReceptionInquiry,
  type ReceptionInquiryQuery,
  type ReceptionInquiryRow,
} from "./_lib/api";

const LABEL_CLS = "shrink-0 text-[11px] font-semibold text-zinc-500";
const INPUT_CLS =
  "h-[30px] rounded-md border border-zinc-300 bg-white px-2 text-[13px] text-zinc-900 outline-none transition-colors focus:border-zinc-500 focus:ring-2 focus:ring-zinc-900/10";
const TH_CLS =
  "sticky top-0 z-10 whitespace-nowrap border-b border-zinc-200 bg-zinc-50 px-2 py-1.5 text-left text-[11.5px] font-semibold text-zinc-600";
const TD_CLS = "whitespace-nowrap border-b border-zinc-100 px-2 py-1 text-[12.5px] text-zinc-800";

/** 오늘 -N일 (YYYY-MM-DD) */
function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** 'YYYYMMDD' → 'YYYY-MM-DD' (빈값/공백은 그대로) */
function fmtDate(v: string): string {
  const s = v.trim();
  if (s.length !== 8 || !/^\d{8}$/.test(s)) return s;
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}
/** 'YYYY-MM-DD HH:MM:SS...' → 'YYYY-MM-DD' (finishExpDate). 1900-01-01(미지정 센티널)은 공란 처리 */
function fmtDateOnly(v: string): string {
  const d = v.slice(0, 10);
  return d === "1900-01-01" ? "" : d;
}

const EMPTY_QUERY: ReceptionInquiryQuery = {
  recvDateFr: daysAgo(30),
  recvDateTo: today(),
  recvNo: "",
  reqName: "",
  serialNo: "",
  itemNo: "",
  custSeq: "",
};

export default function Client() {
  const [apiBase] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("apiBase")
      : null,
  );

  const [form, setForm] = useState<ReceptionInquiryQuery>(EMPTY_QUERY);
  const [applied, setApplied] = useState<ReceptionInquiryQuery>(EMPTY_QUERY);

  const dataQ = useQuery({
    queryKey: ["svcReceptionInquiry", applied, apiBase],
    queryFn: () => fetchReceptionInquiry(applied, apiBase),
    refetchOnWindowFocus: false,
    retry: 2,
  });

  const rows: ReceptionInquiryRow[] = useMemo(() => dataQ.data?.rows ?? [], [dataQ.data]);

  const onSearch = () => {
    const unchanged = JSON.stringify(form) === JSON.stringify(applied);
    setApplied(form);
    if (unchanged) void dataQ.refetch();
  };
  const onReset = () => setForm(EMPTY_QUERY);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") onSearch();
  };

  return (
    <div className="flex h-full flex-col bg-zinc-100">
      {/* ── 타이틀 ── */}
      <div className="flex items-center gap-3 border-b border-zinc-200 bg-white px-5 py-3">
        <h1 className="text-[16px] font-bold text-zinc-900">서비스접수조회</h1>
        <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600">
          {dataQ.isFetching ? "조회중…" : dataQ.isError ? "조회 오류" : `${dataQ.data?.total ?? 0}건`}
        </span>
      </div>

      {/* ── 검색조건 ── */}
      <div className="flex flex-wrap items-end gap-x-5 gap-y-2 border-b border-zinc-200 bg-white px-5 py-3">
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>접수일자</span>
          <input
            type="date"
            className={`${INPUT_CLS} w-[140px]`}
            value={form.recvDateFr}
            max="9999-12-31"
            onChange={(e) => setForm((f) => ({ ...f, recvDateFr: e.target.value }))}
            onKeyDown={onKeyDown}
          />
          <span className="text-zinc-400">~</span>
          <input
            type="date"
            className={`${INPUT_CLS} w-[140px]`}
            value={form.recvDateTo}
            max="9999-12-31"
            onChange={(e) => setForm((f) => ({ ...f, recvDateTo: e.target.value }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>접수번호</span>
          <input
            className={`${INPUT_CLS} w-[150px]`}
            placeholder="앞자리 일치"
            value={form.recvNo}
            onChange={(e) => setForm((f) => ({ ...f, recvNo: e.target.value }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>요청자명</span>
          <input
            className={`${INPUT_CLS} w-[110px]`}
            value={form.reqName}
            onChange={(e) => setForm((f) => ({ ...f, reqName: e.target.value }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>호기</span>
          <input
            className={`${INPUT_CLS} w-[110px]`}
            placeholder="앞자리 일치"
            value={form.serialNo}
            onChange={(e) => setForm((f) => ({ ...f, serialNo: e.target.value }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>품번</span>
          <input
            className={`${INPUT_CLS} w-[130px]`}
            placeholder="앞자리 일치"
            value={form.itemNo}
            onChange={(e) => setForm((f) => ({ ...f, itemNo: e.target.value }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS} title="거래처 CustSeq (정확 일치)">
            거래처No
          </span>
          <input
            className={`${INPUT_CLS} w-[90px]`}
            inputMode="numeric"
            value={form.custSeq}
            onChange={(e) => setForm((f) => ({ ...f, custSeq: e.target.value.replace(/[^0-9]/g, "") }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <div className="flex gap-1.5">
          <button
            type="button"
            className="h-[30px] rounded-md bg-zinc-900 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-700"
            onClick={onSearch}
          >
            조회
          </button>
          <button
            type="button"
            className="h-[30px] rounded-md border border-zinc-300 px-3 text-[13px] text-zinc-600 transition-colors hover:bg-zinc-50"
            onClick={onReset}
          >
            초기화
          </button>
        </div>
      </div>

      {/* ── 결과 그리드 ── */}
      <div className="min-h-0 flex-1 overflow-auto px-5 py-3">
        <div className="overflow-auto rounded-md border border-zinc-200 bg-white shadow-sm">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={TH_CLS}>접수번호</th>
                <th className={TH_CLS}>접수일자</th>
                <th className={TH_CLS}>사업장</th>
                <th className={TH_CLS}>거래처</th>
                <th className={TH_CLS}>요청자</th>
                <th className={TH_CLS}>연락처</th>
                <th className={TH_CLS}>품번</th>
                <th className={TH_CLS}>품명</th>
                <th className={TH_CLS}>호기</th>
                <th className={TH_CLS}>LOT</th>
                <th className={TH_CLS}>접수부서</th>
                <th className={TH_CLS}>접수담당</th>
                <th className={TH_CLS}>처리번호</th>
                <th className={TH_CLS}>완료예정일</th>
                <th className={TH_CLS}>사용일수</th>
                <th className={TH_CLS}>결재상태</th>
                <th className={`${TH_CLS} min-w-[240px]`}>AS현상</th>
                <th className={`${TH_CLS} min-w-[220px]`}>비고</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.recvSeq} className={i % 2 === 1 ? "bg-zinc-50/60" : undefined}>
                  <td className={TD_CLS}>{r.recvNo}</td>
                  <td className={TD_CLS}>{fmtDate(r.recvDate ?? "")}</td>
                  <td className={TD_CLS}>{r.bizUnitName}</td>
                  <td className={TD_CLS} title={r.custName ?? ""}>
                    {r.custName}
                  </td>
                  <td className={TD_CLS}>{r.reqName}</td>
                  <td className={TD_CLS}>{r.reqCall}</td>
                  <td className={TD_CLS}>{r.itemNo}</td>
                  <td className={TD_CLS} title={r.itemName ?? ""}>
                    {r.itemName}
                  </td>
                  <td className={TD_CLS}>{r.serialNo}</td>
                  <td className={TD_CLS}>{r.lotNo}</td>
                  <td className={TD_CLS}>{r.recvDeptName}</td>
                  <td className={TD_CLS}>{r.recvEmpName}</td>
                  <td className={TD_CLS}>{r.procNo}</td>
                  <td className={TD_CLS}>{fmtDateOnly(r.finishExpDate ?? "")}</td>
                  <td className={`${TD_CLS} text-right`}>{r.useDay ?? ""}</td>
                  <td className={TD_CLS}>{r.approvalStatus}</td>
                  <td className={`${TD_CLS} max-w-[320px] overflow-hidden text-ellipsis`} title={r.asState ?? ""}>
                    {r.asState}
                  </td>
                  <td className={`${TD_CLS} max-w-[280px] overflow-hidden text-ellipsis`} title={r.remark ?? ""}>
                    {r.remark}
                  </td>
                </tr>
              ))}
              {!dataQ.isFetching && rows.length === 0 && (
                <tr>
                  <td colSpan={18} className="border-b border-zinc-100 px-3 py-10 text-center text-[13px] text-zinc-400">
                    {dataQ.isError ? "조회 오류 — 재시도해 주세요" : "조회 결과가 없습니다"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
