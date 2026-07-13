// app/(protected)/monit/at/_components/CarryoverFossilBar.tsx
"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchAtCarryoverFossil } from "../_lib/atApi";
import {
  LOCATION_SECTIONS,
  STATUS_BADGE_CLASSES,
  STATUS_BADGE_FALLBACK,
} from "../_lib/constants";
import type { AtCarryoverSummary } from "../_lib/types";

const LOC_NAMES = new Map(
  LOCATION_SECTIONS.map((def) => [def.procLocSeq, def.name]),
);

/** yyyymmdd → "YY-MM-DD" (이월분은 연도 구분이 필요 — 형식 불일치 시 원문) */
const formatYmdLong = (value: string | null): string =>
  value && /^\d{8}$/.test(value)
    ? `${value.slice(2, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`
    : (value ?? "-");

/**
 * 이월 fossil 카운트 뱃지 + 토글 목록 (사용자 결정 2026-07-13):
 * 60일 무활동 컷으로 대기 뷰에서 제외된 이월분은 존재를 숨기지 않고
 * 하단 뱃지로 카운트를 상시 표기, 클릭 시 목록 펼침 (분리이지 삭제 아님 —
 * breaker-inventory fossil 관용구). 목록은 열 때만 조회 (proc-status
 * 리빌드 부산물이라 서버 추가 부하 없음).
 */
export default function CarryoverFossilBar({
  carryover,
}: {
  carryover: AtCarryoverSummary | null;
}) {
  const [open, setOpen] = useState(false);

  const fossilQuery = useQuery({
    queryKey: ["atCarryoverFossil"],
    queryFn: fetchAtCarryoverFossil,
    enabled: open,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  if (!carryover || carryover.fossilPlanCount === 0) return null;

  const rows = fossilQuery.data ?? [];

  return (
    <div className="shrink-0 rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
      <div className="flex items-center justify-between gap-3 px-4 py-2">
        <div className="flex min-w-0 items-center gap-2 text-[14px] font-semibold text-slate-500">
          <span
            className="h-4 w-1 shrink-0 rounded-full bg-slate-300"
            aria-hidden="true"
          />
          <span className="truncate">
            이월 제외{" "}
            <span className="font-extrabold text-slate-700 tabular-nums">
              {carryover.fossilPlanCount}
            </span>
            플랜 — {carryover.idleCutoffDays}일 무활동(마지막 작업활동일 기준)
            {carryover.carryoverLivePlanCount > 0 && (
              <span className="text-slate-400">
                {" "}
                · 살아있는 이월 {carryover.carryoverLivePlanCount}플랜은 대기에
                포함됨
              </span>
            )}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-[13px] font-bold text-slate-600 hover:bg-slate-100"
        >
          {open ? "닫기 ▴" : "목록 보기 ▾"}
        </button>
      </div>

      {open && (
        <div className="max-h-[260px] overflow-y-auto border-t border-slate-100 px-4 py-2">
          {fossilQuery.isLoading && (
            <div className="py-4 text-center text-[13px] font-semibold text-slate-400">
              목록 불러오는 중…
            </div>
          )}
          {fossilQuery.isError && (
            <div className="py-4 text-center text-[13px] font-semibold text-red-400">
              목록 로딩 실패
            </div>
          )}
          {!fossilQuery.isLoading && !fossilQuery.isError && (
            <table className="w-full text-[13px] tabular-nums">
              <thead className="sticky top-0 bg-white text-left text-slate-400">
                <tr>
                  <th className="py-1 pr-3 font-semibold">플랜번호</th>
                  <th className="py-1 pr-3 font-semibold">기종</th>
                  <th className="py-1 pr-3 font-semibold">상태</th>
                  <th className="py-1 pr-3 font-semibold">계획일</th>
                  <th className="py-1 pr-3 font-semibold">최종활동</th>
                  <th className="py-1 pr-3 font-semibold text-right">무활동</th>
                  <th className="py-1 font-semibold">구역</th>
                </tr>
              </thead>
              <tbody className="text-slate-600">
                {rows.map((plan) => (
                  <tr
                    key={plan.prodPlanSeq}
                    className="border-t border-slate-100"
                  >
                    <td className="py-1 pr-3 font-mono">{plan.prodPlanNo}</td>
                    <td className="py-1 pr-3 font-semibold">
                      {plan.modelName}
                    </td>
                    <td className="py-1 pr-3">
                      <span
                        className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-bold ${
                          STATUS_BADGE_CLASSES[plan.workStatusName] ??
                          STATUS_BADGE_FALLBACK
                        }`}
                      >
                        {plan.workStatusName}
                      </span>
                    </td>
                    <td className="py-1 pr-3">{formatYmdLong(plan.planDate)}</td>
                    <td className="py-1 pr-3">
                      {formatYmdLong(plan.lastActivityDate)}
                    </td>
                    <td className="py-1 pr-3 text-right font-bold text-slate-500">
                      D-{plan.idleDays}
                    </td>
                    <td className="py-1 text-slate-500">
                      {plan.procLocSeqs
                        .map((seq) => LOC_NAMES.get(seq) ?? `#${seq}`)
                        .join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
