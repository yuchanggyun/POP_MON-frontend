"use client";
// app/(protected)/svc/shipment-tc/Client.tsx
// 제품출하내역TC (PgmSeq 2003324) 조회 전용 웹 재현.
// SP EVDM_SSLInvoiceItemInfoQuery2 는 shipment(2002618) 화면과 완전 동일 — TC는 표시 변형으로 추정.

import { useCallback, useEffect, useState } from "react";
import { fetchShipmentTc, type ShipmentTcRow } from "./_lib/api";

const LABEL_CLS =
  "shrink-0 text-[11px] font-bold uppercase tracking-[0.06em] text-[#5b6b7c]";
const INPUT_CLS =
  "h-[30px] rounded-[3px] border border-[#c3cedb] bg-white px-2 text-[13px] text-[#1c2b3a] outline-none transition-colors focus:border-[#1e5fb4] focus:ring-2 focus:ring-[#1e5fb4]/15";
const TH_CLS =
  "sticky top-0 z-10 whitespace-nowrap border border-[#c9d4e0] bg-[#eef3f8] px-2 py-1.5 text-[11.5px] font-bold text-[#33445a]";
const TD_CLS = "whitespace-nowrap border border-[#e1e7ee] px-2 py-1 text-[12px]";

/** yyyy-mm-dd (date input) → yyyymmdd (SP 계약) */
function toYyyymmdd(v: string): string {
  return v.replaceAll("-", "");
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function defaultDateFr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return toIsoDate(d);
}

const COLUMNS: { key: keyof ShipmentTcRow; label: string; align?: "right" }[] = [
  { key: "InvoiceDate", label: "거래명세서일" },
  { key: "InvoiceNo", label: "거래명세서번호" },
  { key: "BizUnitName", label: "사업부문" },
  { key: "UMOutKindName", label: "출고구분" },
  { key: "CustNo", label: "거래처번호" },
  { key: "CustName", label: "거래처" },
  { key: "ItemNo", label: "품번" },
  { key: "ItemName", label: "품명" },
  { key: "Spec", label: "규격" },
  { key: "SerialNo", label: "호기(SerialNo)" },
  { key: "LotNo", label: "LotNo" },
  { key: "UnitName", label: "판매단위" },
  { key: "Qty", label: "수량", align: "right" },
  { key: "Price", label: "판매단가", align: "right" },
  { key: "CurAmt", label: "판매금액", align: "right" },
  { key: "CurVAT", label: "부가세액", align: "right" },
  { key: "TotCurAmt", label: "합계금액", align: "right" },
  { key: "CurrName", label: "통화" },
  { key: "WHName", label: "창고" },
  { key: "DVPlaceName", label: "납품처" },
  { key: "DeptName", label: "부서" },
  { key: "EmpName", label: "담당자" },
  { key: "RemarkI", label: "비고" },
];

function cellText(v: ShipmentTcRow[keyof ShipmentTcRow]): string {
  if (v === null || v === undefined) return "";
  return String(v);
}

export default function ShipmentTcClient() {
  const [bizUnit, setBizUnit] = useState("");
  const [invoiceDateFr, setInvoiceDateFr] = useState(defaultDateFr());
  const [invoiceDateTo, setInvoiceDateTo] = useState(toIsoDate(new Date()));
  const [invoiceNo, setInvoiceNo] = useState("");
  const [custNo, setCustNo] = useState("");
  const [itemNo, setItemNo] = useState("");
  const [serialNo, setSerialNo] = useState("");
  const [isDelvCfm, setIsDelvCfm] = useState("0"); // SP 기본 예시값(주석 EXEC)과 동일

  const [rows, setRows] = useState<ShipmentTcRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const search = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchShipmentTc({
        bizUnit: bizUnit || undefined,
        invoiceDateFr: invoiceDateFr ? toYyyymmdd(invoiceDateFr) : undefined,
        invoiceDateTo: invoiceDateTo ? toYyyymmdd(invoiceDateTo) : undefined,
        invoiceNo: invoiceNo.trim() || undefined,
        custNo: custNo.trim() || undefined,
        itemNo: itemNo.trim() || undefined,
        serialNo: serialNo.trim() || undefined,
        isDelvCfm: isDelvCfm || undefined,
      });
      setRows(result.rows);
      setTotal(result.total);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
      setSearched(true);
    }
  }, [bizUnit, invoiceDateFr, invoiceDateTo, invoiceNo, custNo, itemNo, serialNo, isDelvCfm]);

  // 최초 진입 시 기본 조건(최근 30일)으로 1회 자동 조회
  useEffect(() => {
    void search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-[#f4f6fa] p-4">
      <div className="mx-auto max-w-[1600px] space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-[17px] font-extrabold text-[#26324a]">
            제품출하내역TC
          </h1>
          <span className="text-[12px] text-[#7c8b9c]">
            {loading ? "조회중…" : `${total} 행`}
          </span>
        </div>

        <div
          className="flex flex-wrap items-end gap-x-4 gap-y-2 rounded-[4px] border bg-white px-3 py-2.5"
          style={{ borderColor: "#d8e0e9" }}
        >
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>사업부문</span>
            <input
              className={`${INPUT_CLS} w-[100px]`}
              value={bizUnit}
              placeholder="전체"
              onChange={(e) => setBizUnit(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>거래명세서일 From</span>
            <input
              type="date"
              className={`${INPUT_CLS} w-[150px]`}
              value={invoiceDateFr}
              max="9999-12-31"
              onChange={(e) => setInvoiceDateFr(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>거래명세서일 To</span>
            <input
              type="date"
              className={`${INPUT_CLS} w-[150px]`}
              value={invoiceDateTo}
              max="9999-12-31"
              onChange={(e) => setInvoiceDateTo(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>거래명세서번호</span>
            <input
              className={`${INPUT_CLS} w-[140px]`}
              value={invoiceNo}
              placeholder="앞부분 일치"
              onChange={(e) => setInvoiceNo(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>거래처번호</span>
            <input
              className={`${INPUT_CLS} w-[130px]`}
              value={custNo}
              placeholder="앞부분 일치"
              onChange={(e) => setCustNo(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>품번</span>
            <input
              className={`${INPUT_CLS} w-[140px]`}
              value={itemNo}
              placeholder="포함 검색"
              onChange={(e) => setItemNo(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>호기(SerialNo)</span>
            <input
              className={`${INPUT_CLS} w-[130px]`}
              value={serialNo}
              placeholder="앞부분 일치"
              onChange={(e) => setSerialNo(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>납품확정</span>
            <select
              className={`${INPUT_CLS} w-[110px]`}
              value={isDelvCfm}
              onChange={(e) => setIsDelvCfm(e.target.value)}
            >
              <option value="0">미확정</option>
              <option value="1">확정</option>
              <option value="">전체(원본기본)</option>
            </select>
          </label>
          <button
            type="button"
            className="h-[30px] rounded-[3px] px-5 text-[13px] font-bold text-white shadow-sm transition-colors"
            style={{ backgroundColor: "#1d2f44" }}
            onClick={() => void search()}
            disabled={loading}
          >
            조회
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-[#f3c1c1] bg-[#fdeaea] px-3 py-2 text-[12px] font-bold text-[#c22525]">
            {error}
          </div>
        )}

        <div
          className="max-h-[70vh] overflow-auto rounded-[4px] border bg-white shadow-[0_1px_3px_rgba(22,34,47,.08)]"
          style={{ borderColor: "#c2cdd9" }}
        >
          <table className="w-max min-w-full border-collapse">
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <th
                    key={String(c.key)}
                    className={TH_CLS}
                    style={{ textAlign: c.align === "right" ? "right" : "left" }}
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="hover:bg-[#f3f7fb]">
                  {COLUMNS.map((c) => (
                    <td
                      key={String(c.key)}
                      className={TD_CLS}
                      style={{ textAlign: c.align === "right" ? "right" : "left" }}
                    >
                      {cellText(r[c.key])}
                    </td>
                  ))}
                </tr>
              ))}
              {!loading && searched && rows.length === 0 && (
                <tr>
                  <td
                    colSpan={COLUMNS.length}
                    className="px-3 py-8 text-center text-[13px] text-[#7c8b9c]"
                  >
                    {error ? "조회 오류 — 재시도해 주세요" : "조회 결과 없음"}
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
