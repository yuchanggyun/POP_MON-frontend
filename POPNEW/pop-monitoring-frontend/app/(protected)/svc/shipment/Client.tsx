// app/(protected)/svc/shipment/Client.tsx
// 제품출하내역_evdm (PgmSeq 2002618) 웹 재현 — 조회 전용
// 원 SP EVDM_SSLInvoiceItemInfoQuery2 를 그대로 EXEC (실테이블 쓰기 없음, 백엔드 shipment.repository.ts 참조).

"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchShipment, type ShipmentQuery, type ShipmentRow } from "./_lib/api";

const LABEL_CLS = "shrink-0 text-[11px] font-semibold text-zinc-500";
const INPUT_CLS =
  "h-[30px] rounded-md border border-zinc-300 bg-white px-2 text-[13px] text-zinc-900 outline-none transition-colors focus:border-zinc-500 focus:ring-2 focus:ring-zinc-900/10";
const TH_CLS =
  "sticky top-0 z-10 whitespace-nowrap border-b border-zinc-200 bg-zinc-50 px-2 py-1.5 text-left text-[11.5px] font-semibold text-zinc-600";
const TD_CLS = "whitespace-nowrap border-b border-zinc-100 px-2 py-1 text-[12.5px] text-zinc-800";

/** 1개월 전(롤링, YYYY-MM-DD) — Phase 3 정책: 기본 조회기간 최근 1개월 통일 */
function monthAgo(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return d.toISOString().slice(0, 10);
}
function today(): string {
  return new Date().toISOString().slice(0, 10);
}
/** 'YYYY-MM-DD' → 'YYYYMMDD' (백엔드 SP 계약) */
function toCompact(v: string): string {
  return v.replace(/-/g, "");
}
/** 'YYYYMMDD' → 'YYYY-MM-DD' (그리드 표시) */
function fmtDate(v: string | null | undefined): string {
  const s = (v ?? "").trim();
  if (s.length !== 8 || !/^\d{8}$/.test(s)) return s;
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}
function fmtNum(v: unknown): string {
  if (v == null || v === "") return "";
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString("ko-KR") : String(v);
}

type FormState = {
  invoiceDateFr: string; // YYYY-MM-DD (input[type=date])
  invoiceDateTo: string;
  bizUnit: string;
  custNo: string;
  itemNo: string;
  invoiceNo: string;
  serialNo: string;
  lotNo: string;
  contractNo: string;
  excavatorHogi: string;
  isDelvCfm: string; // '0'=전체, '1'=미확정만
};

const EMPTY_FORM: FormState = {
  invoiceDateFr: monthAgo(),
  invoiceDateTo: today(),
  bizUnit: "",
  custNo: "",
  itemNo: "",
  invoiceNo: "",
  serialNo: "",
  lotNo: "",
  contractNo: "",
  excavatorHogi: "",
  isDelvCfm: "0",
};

function toQuery(f: FormState): ShipmentQuery {
  return {
    invoiceDateFr: toCompact(f.invoiceDateFr) || "19000101",
    invoiceDateTo: toCompact(f.invoiceDateTo) || "99991231",
    bizUnit: f.bizUnit || undefined,
    custNo: f.custNo || undefined,
    itemNo: f.itemNo || undefined,
    invoiceNo: f.invoiceNo || undefined,
    serialNo: f.serialNo || undefined,
    lotNo: f.lotNo || undefined,
    contractNo: f.contractNo || undefined,
    excavatorHogi: f.excavatorHogi || undefined,
    isDelvCfm: f.isDelvCfm || undefined,
  };
}

export default function Client() {
  const [apiBase] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("apiBase")
      : null,
  );

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [applied, setApplied] = useState<FormState>(EMPTY_FORM);

  const query = useMemo(() => toQuery(applied), [applied]);

  const dataQ = useQuery({
    queryKey: ["svcShipment", query, apiBase],
    queryFn: () => fetchShipment(query, apiBase),
    refetchOnWindowFocus: false,
    retry: 2,
  });

  const rows: ShipmentRow[] = useMemo(() => dataQ.data?.rows ?? [], [dataQ.data]);

  const onSearch = () => {
    const unchanged = JSON.stringify(form) === JSON.stringify(applied);
    setApplied(form);
    if (unchanged) void dataQ.refetch();
  };
  const onReset = () => setForm(EMPTY_FORM);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") onSearch();
  };

  return (
    <div className="flex h-full flex-col bg-zinc-100">
      {/* ── 타이틀 ── */}
      <div className="flex items-center gap-3 border-b border-zinc-200 bg-white px-5 py-3">
        <h1 className="text-[16px] font-bold text-zinc-900">제품출하내역</h1>
        <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600">
          {dataQ.isFetching ? "조회중…" : dataQ.isError ? "조회 오류" : `${dataQ.data?.total ?? 0}건`}
        </span>
      </div>

      {/* ── 검색조건 ── */}
      <div className="flex flex-wrap items-end gap-x-5 gap-y-2 border-b border-zinc-200 bg-white px-5 py-3">
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>거래명세서일</span>
          <input
            type="date"
            className={`${INPUT_CLS} w-[140px]`}
            value={form.invoiceDateFr}
            max="9999-12-31"
            onChange={(e) => setForm((f) => ({ ...f, invoiceDateFr: e.target.value }))}
            onKeyDown={onKeyDown}
          />
          <span className="text-zinc-400">~</span>
          <input
            type="date"
            className={`${INPUT_CLS} w-[140px]`}
            value={form.invoiceDateTo}
            max="9999-12-31"
            onChange={(e) => setForm((f) => ({ ...f, invoiceDateTo: e.target.value }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>사업부문</span>
          <input
            className={`${INPUT_CLS} w-[80px]`}
            inputMode="numeric"
            value={form.bizUnit}
            onChange={(e) => setForm((f) => ({ ...f, bizUnit: e.target.value.replace(/[^0-9]/g, "") }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>거래처번호</span>
          <input
            className={`${INPUT_CLS} w-[110px]`}
            placeholder="앞자리 일치"
            value={form.custNo}
            onChange={(e) => setForm((f) => ({ ...f, custNo: e.target.value }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>품번</span>
          <input
            className={`${INPUT_CLS} w-[120px]`}
            placeholder="부분 일치"
            value={form.itemNo}
            onChange={(e) => setForm((f) => ({ ...f, itemNo: e.target.value }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>명세서번호</span>
          <input
            className={`${INPUT_CLS} w-[130px]`}
            placeholder="앞자리 일치"
            value={form.invoiceNo}
            onChange={(e) => setForm((f) => ({ ...f, invoiceNo: e.target.value }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>호기</span>
          <input
            className={`${INPUT_CLS} w-[100px]`}
            placeholder="앞자리 일치"
            value={form.serialNo}
            onChange={(e) => setForm((f) => ({ ...f, serialNo: e.target.value }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>LOT</span>
          <input
            className={`${INPUT_CLS} w-[100px]`}
            placeholder="앞자리 일치"
            value={form.lotNo}
            onChange={(e) => setForm((f) => ({ ...f, lotNo: e.target.value }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS} title="계약번호(PJT No)">
            계약번호
          </span>
          <input
            className={`${INPUT_CLS} w-[120px]`}
            placeholder="앞자리 일치"
            value={form.contractNo}
            onChange={(e) => setForm((f) => ({ ...f, contractNo: e.target.value }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>굴삭기호기</span>
          <input
            className={`${INPUT_CLS} w-[100px]`}
            placeholder="앞자리 일치"
            value={form.excavatorHogi}
            onChange={(e) => setForm((f) => ({ ...f, excavatorHogi: e.target.value }))}
            onKeyDown={onKeyDown}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>납품확정</span>
          <select
            className={`${INPUT_CLS} w-[110px]`}
            value={form.isDelvCfm}
            onChange={(e) => setForm((f) => ({ ...f, isDelvCfm: e.target.value }))}
          >
            <option value="0">전체</option>
            <option value="1">미확정만</option>
          </select>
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
                <th className={TH_CLS}>거래명세서일</th>
                <th className={TH_CLS}>명세서번호</th>
                <th className={TH_CLS}>순번</th>
                <th className={TH_CLS}>사업부문</th>
                <th className={TH_CLS}>거래처</th>
                <th className={TH_CLS}>품번</th>
                <th className={`${TH_CLS} min-w-[180px]`}>품명</th>
                <th className={TH_CLS}>규격</th>
                <th className={`${TH_CLS} text-right`}>수량</th>
                <th className={TH_CLS}>단위</th>
                <th className={`${TH_CLS} text-right`}>단가</th>
                <th className={`${TH_CLS} text-right`}>판매금액</th>
                <th className={`${TH_CLS} text-right`}>부가세</th>
                <th className={`${TH_CLS} text-right`}>합계</th>
                <th className={TH_CLS}>통화</th>
                <th className={TH_CLS}>출고구분</th>
                <th className={TH_CLS}>창고</th>
                <th className={TH_CLS}>담당자</th>
                <th className={TH_CLS}>부서</th>
                <th className={TH_CLS}>호기</th>
                <th className={TH_CLS}>LOT</th>
                <th className={TH_CLS}>납품확정</th>
                <th className={`${TH_CLS} min-w-[200px]`}>비고</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.invoiceSeq ?? i}-${r.invoiceSerl ?? 0}`} className={i % 2 === 1 ? "bg-zinc-50/60" : undefined}>
                  <td className={TD_CLS}>{fmtDate(r.invoiceDate)}</td>
                  <td className={TD_CLS}>{r.invoiceNo ?? ""}</td>
                  <td className={`${TD_CLS} text-right`}>{r.invoiceSerl ?? ""}</td>
                  <td className={TD_CLS}>{r.bizUnitName ?? ""}</td>
                  <td className={TD_CLS} title={r.custName ?? undefined}>
                    {r.custName ?? ""}
                  </td>
                  <td className={TD_CLS}>{r.itemNo ?? ""}</td>
                  <td className={TD_CLS} title={r.itemName ?? undefined}>
                    {r.itemName ?? ""}
                  </td>
                  <td className={TD_CLS}>{r.spec ?? ""}</td>
                  <td className={`${TD_CLS} text-right`}>{fmtNum(r.qty)}</td>
                  <td className={TD_CLS}>{r.unitName ?? ""}</td>
                  <td className={`${TD_CLS} text-right`}>{fmtNum(r.price)}</td>
                  <td className={`${TD_CLS} text-right`}>{fmtNum(r.curAmt)}</td>
                  <td className={`${TD_CLS} text-right`}>{fmtNum(r.curVAT)}</td>
                  <td className={`${TD_CLS} text-right font-semibold`}>{fmtNum(r.totCurAmt)}</td>
                  <td className={TD_CLS}>{r.currName ?? ""}</td>
                  <td className={TD_CLS}>{r.umOutKindName ?? ""}</td>
                  <td className={TD_CLS}>{r.whName ?? ""}</td>
                  <td className={TD_CLS}>{r.empName ?? ""}</td>
                  <td className={TD_CLS}>{r.deptName ?? ""}</td>
                  <td className={TD_CLS}>{r.serialNo ?? ""}</td>
                  <td className={TD_CLS}>{r.lotNo ?? ""}</td>
                  <td className={TD_CLS}>{r.isDelvCfm === "1" ? "확정" : "미확정"}</td>
                  <td className={`${TD_CLS} max-w-[280px] overflow-hidden text-ellipsis`} title={r.remarkI ?? undefined}>
                    {r.remarkI ?? ""}
                  </td>
                </tr>
              ))}
              {!dataQ.isFetching && rows.length === 0 && (
                <tr>
                  <td colSpan={22} className="border-b border-zinc-100 px-3 py-10 text-center text-[13px] text-zinc-400">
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
