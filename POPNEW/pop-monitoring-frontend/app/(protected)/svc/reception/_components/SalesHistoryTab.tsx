"use client";
// app/(protected)/svc/reception/_components/SalesHistoryTab.tsx
// 서비스접수(2000040) 하단 "판매이력조회" 탭 — R4 UI → R5 배선 완료. **조회 전용 그리드**.
//
// 데이터 소스(R5 확정, 운영 실측 2026-08-05 READ-ONLY): 화면 스텝 Svc=2000060/M=6 →
// `evdm_SSIASCustRecvItemSalesQuery`(DataBlock3 {CustSeq,SerialNo,LotNo,BizUnit}, DML-0).
// 컬럼은 원 SP 출력 실측과 1:1 — 설계 §1.2 의 출고장소/입고장소는 원 SP 가 출력하지 않아
// 표시 대상이 아니다(그리드 정의(DataBlock3)에는 있으나 SP SELECT 에 없음 → 원화면도 빈 컬럼).
//
// ⚠ 원 SP 는 SerialNo/LotNo 를 **원문 LIKE**(와일드카드 미주입)·BizUnit **등치**로 필터한다.
//   마스터 폼의 실값(기종/Lot·호기·사업부문)이 채워져야 의미 있는 조회가 된다 — 미충족 시
//   버튼을 비활성해 죽은 조회를 막는다.
import { useState } from "react";
import { fetchSalesHistory, type SalesHistoryRow } from "../_lib/api";

const HEADERS: { key: keyof SalesHistoryRow; label: string; width?: number }[] = [
  { key: "InOutDate", label: "일자", width: 110 },
  { key: "SMInOutTypeName", label: "입출고구분", width: 100 },
  { key: "UMOutKindName", label: "종류(출고구분)", width: 120 },
  { key: "InOutNo", label: "입출고번호", width: 150 },
  { key: "Spec", label: "기종/Lot", width: 130 },
  { key: "SerialNo", label: "호기", width: 100 },
  { key: "CustName", label: "거래처", width: 180 },
];

function text(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v);
}

export default function SalesHistoryTab({
  custSeq,
  serialNo,
  lotNo,
  bizUnit,
}: {
  custSeq: number;
  serialNo: string;
  lotNo: string;
  bizUnit: number;
}) {
  const [rows, setRows] = useState<SalesHistoryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const canSearch = bizUnit > 0 && (serialNo.trim() !== "" || lotNo.trim() !== "");

  const search = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchSalesHistory({ custSeq, serialNo, lotNo, bizUnit });
      setRows(result);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
      setRows([]);
    } finally {
      setLoading(false);
      setSearched(true);
    }
  };

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => void search()}
          disabled={!canSearch || loading}
          className="h-[28px] rounded-[3px] px-4 text-[12px] font-bold text-white disabled:opacity-50"
          style={{ backgroundColor: "#1d2f44" }}
        >
          {loading ? "조회중…" : "판매이력 조회"}
        </button>
        <span className="text-[11px] text-[#7c8b9c]">
          {canSearch
            ? "마스터의 기종/Lot·호기·사업부문 값으로 조회합니다"
            : "사업부문 + (기종/Lot 또는 호기)를 먼저 입력해 주세요 (원 SP 필터 계약)"}
        </span>
      </div>
      {error && (
        <p className="mb-2 rounded-[3px] border border-[#f3c1c1] bg-[#fdeaea] px-2.5 py-1.5 text-[11px] font-bold text-[#c22525]">
          {error}
        </p>
      )}
      <div className="overflow-x-auto rounded-[3px] border border-[#d8e0e9]">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-[#f5f7fa]">
              {HEADERS.map((h) => (
                <th
                  key={h.key}
                  className="border-b border-[#e1e7ee] px-2 py-1.5 text-left text-[11px] font-bold text-[#5b6b7c]"
                  style={h.width ? { width: h.width } : undefined}
                >
                  {h.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={HEADERS.length}
                  className="px-2 py-6 text-center text-[12px] text-[#9aa6b2]"
                >
                  {searched ? "조회 결과가 없습니다" : "조회 버튼을 눌러 판매이력을 불러옵니다"}
                </td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr key={i} className="odd:bg-white even:bg-[#fafbfc]">
                  {HEADERS.map((h) => (
                    <td
                      key={h.key}
                      className="whitespace-nowrap px-2 py-1 text-[12px] text-[#1c2b3a]"
                    >
                      {text(row[h.key])}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
