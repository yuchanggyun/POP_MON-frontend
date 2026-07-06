// app/(protected)/track/_components/LotHeader.tsx
"use client";

import type { LotDetail } from "./types";

type Props = {
  detail: LotDetail;
  // ✅ 오른쪽 박스(3번째)를 커스터마이징 가능하게
  rightBox?: {
    label: string; // 예: "생산 기간", "총 공수"
    value: string; // 예: "2025-11-28 ~ 2025-12-10", "1185.0h"
  };
};

export default function LotHeader({ detail, rightBox }: Props) {
  // 기본값: 생산 기간
  const defaultRight = {
    label: "생산 기간",
    value: `${detail.startDate} ~ ${detail.endDate}`,
  };

  const rb = rightBox ?? defaultRight;

  return (
    <div className="p-4">
      <div className="grid grid-cols-12 gap-3">
        {/* 1) 코드 / 시퀀스 */}
        <div className="col-span-4 rounded-xl bg-white px-4 py-3 border border-emerald-300 shadow-sm">
          <div className="text-3xl font-extrabold tracking-tight text-slate-900">
            {detail.machineCode}{" "}
            <span className="text-slate-500 font-bold">/</span>{" "}
            {detail.sequence}
          </div>
        </div>

        {/* 2) 진행률 */}
        <div className="col-span-3 rounded-xl bg-white px-4 py-3 border border-emerald-300 shadow-sm">
          <div className="text-3xl font-extrabold tracking-tight text-emerald-700">
            진행률 {detail.progressPct}%
          </div>
        </div>

        {/* 3) 오른쪽 커스텀 박스 */}
        <div className="col-span-5 rounded-xl bg-white px-4 py-3 border border-emerald-300 shadow-sm">
          <div className="text-2xl font-extrabold tracking-tight text-slate-800">
            {rb.label} : {rb.value}
          </div>
        </div>
      </div>
    </div>
  );
}
