// app/(protected)/monit/waiting/_components/FossilSummaryBar.tsx
"use client";

import { useState } from "react";
import { z } from "zod";
import type { WaitingCarryover } from "../_lib/types";

const fossilPlanSchema = z.object({
  prodPlanSeq: z.number(),
  prodPlanNo: z.string(),
  planDate: z.string().nullable(),
  modelName: z.string(),
  serialNo: z.string(),
  plannedQty: z.number(),
  workStatusName: z.string(),
  lastActivityDate: z.string().nullable(),
  idleDays: z.number(),
  procLocSeqs: z.array(z.number()),
});
const fossilResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(fossilPlanSchema).nullable(),
});
type FossilPlan = z.infer<typeof fossilPlanSchema>;

const formatYmd = (value: string | null): string =>
  value && /^\d{8}$/.test(value)
    ? `${value.slice(2, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`
    : (value ?? "-");

/** 이월 제외분 요약 + 토글 목록 — 60일 무활동 컷으로 카드에서 빠진 플랜의 존재 표기 */
export default function FossilSummaryBar({
  carryover,
  factUnit,
}: {
  carryover: WaitingCarryover | null;
  factUnit: number;
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<FossilPlan[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!carryover || carryover.fossilPlanCount === 0) return null;

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && rows === null) {
      setError(null); // 재시도 시 이전 실패 문구 잔존 방지
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || "";
        const res = await fetch(
          `${apiUrl}/api/at/assembly/carryover-fossil?factUnit=${factUnit}`,
          { cache: "no-store" },
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const parsed = fossilResponseSchema.parse(await res.json());
        setRows(parsed.data ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    }
  };

  return (
    <div className="shrink-0 rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
      <button
        type="button"
        onClick={toggle}
        className="flex w-full items-center justify-between gap-3 px-4 py-2 text-left"
      >
        <span className="text-[13px] font-semibold text-slate-500">
          이월 제외{" "}
          <span className="font-extrabold text-slate-700 tabular-nums">
            {carryover.fossilPlanCount}
          </span>
          플랜 — {carryover.idleCutoffDays}일 무활동 컷(
          {formatYmd(carryover.cutoffYmd)} 이전) · 살아있는 이월{" "}
          {carryover.carryoverLivePlanCount}플랜은 카드 포함
        </span>
        <span className="text-[12px] font-bold text-slate-400">
          {open ? "접기 ▲" : "목록 ▼"}
        </span>
      </button>
      {open && (
        <div className="max-h-[200px] overflow-y-auto border-t border-slate-100 px-4 py-2">
          {error && (
            <div className="text-[12px] font-semibold text-red-600">
              목록 조회 실패: {error}
            </div>
          )}
          {!error && rows === null && (
            <div className="text-[12px] text-slate-400">불러오는 중…</div>
          )}
          {rows?.map((p) => (
            <div
              key={p.prodPlanSeq}
              className="flex items-center gap-3 border-b border-slate-50 py-1 text-[12px] text-slate-600 tabular-nums"
            >
              <span className="font-bold text-slate-800">
                {p.modelName} / {p.serialNo}
              </span>
              <span>{p.prodPlanNo}</span>
              <span>상태 {p.workStatusName}</span>
              <span>최종활동 {formatYmd(p.lastActivityDate)}</span>
              <span className="font-bold text-slate-700">
                무활동 {p.idleDays}일
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
