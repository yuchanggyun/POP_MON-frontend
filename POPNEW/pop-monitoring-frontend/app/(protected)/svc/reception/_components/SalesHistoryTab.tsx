"use client";
// app/(protected)/svc/reception/_components/SalesHistoryTab.tsx
// 서비스접수(2000040) 하단 "판매이력조회" 탭 — R4. **조회 전용 그리드**.
//
// 컬럼(설계 §1.2 탭3): 일자/입출고구분/종류/입출고번호/출고장소/입고장소/거래처.
//
// ⚠ 데이터 소스 미확정 — UI 만 구현하고 배선하지 않는다(concern).
//   백엔드 svc 모듈에 판매이력 조회 엔드포인트가 전무하다(실측: src/api/svc 전체 grep 0건).
//   원화면 '판매이력조회' 버튼이 EXEC 하는 운영 SP(예: _SSIASCustSaleListQuery 계열)를
//   운영 실측·DML-0 감사·화이트리스트 등재로 확정하기 전에는 조회 라우트를 만들지 않는다
//   (추측 배선 금지). 확정 후 F2 lookup 라우트 패턴(GET /api/svc/lookup/*)을 준용해 신규
//   조회 라우트를 붙이고, RecvSeq/품목 기준으로 이 그리드에 배선한다.
import { useState } from "react";

interface SalesHistoryRow {
  date: string; // 일자
  inOutType: string; // 입출고구분
  kind: string; // 종류
  inOutNo: string; // 입출고번호
  shipPlace: string; // 출고장소
  recvPlace: string; // 입고장소
  cust: string; // 거래처
}

const HEADERS: { key: keyof SalesHistoryRow; label: string; width?: number }[] = [
  { key: "date", label: "일자", width: 110 },
  { key: "inOutType", label: "입출고구분", width: 100 },
  { key: "kind", label: "종류", width: 100 },
  { key: "inOutNo", label: "입출고번호", width: 150 },
  { key: "shipPlace", label: "출고장소", width: 140 },
  { key: "recvPlace", label: "입고장소", width: 140 },
  { key: "cust", label: "거래처", width: 180 },
];

export default function SalesHistoryTab() {
  // 데이터 소스 확정 전까지 항상 빈 목록(조회 미배선). 확정 후 fetch 로 채운다.
  const [rows] = useState<SalesHistoryRow[]>([]);

  return (
    <div>
      <p className="mb-2 rounded-[3px] border border-[#e0d3a8] bg-[#fdf8e8] px-2.5 py-1.5 text-[11px] text-[#8a6d1f]">
        조회 데이터 소스 미확정 — 원화면 판매이력 조회 SP를 운영 실측·화이트리스트 확정 후
        조회 라우트를 배선합니다(현재 컬럼/레이아웃만).
      </p>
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
                  조회 결과가 없습니다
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
                      {row[h.key]}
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
