// app/(protected)/monit/_shared/_components/UnitDetailModal.tsx
"use client";

import { useEffect } from "react";
import {
  useUnitDetail,
  type UnitDetailCell,
  type UnitKey,
  type UnitStep,
} from "../_hooks/useUnitDetail";
import { StatusBadge, accentTextColor } from "./GridCell";

function StepStatusIcon({ status }: { status: UnitStep["status"] }) {
  if (status === "COMPLETED") {
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-600">
        <svg
          viewBox="0 0 24 24"
          className="h-3 w-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
    );
  }
  if (status === "IN_PROGRESS") {
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center">
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]" />
      </span>
    );
  }
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center">
      <span className="h-2.5 w-2.5 rounded-full border-2 border-slate-300 bg-white" />
    </span>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] font-semibold tracking-[0.08em] text-slate-500">
        {label}
      </div>
      <div className="text-[16px] font-extrabold tabular-nums text-slate-900">
        {value}
      </div>
    </div>
  );
}

export default function UnitDetailModal({
  cell,
  accent,
  factUnit,
  unitKey,
  subtitle,
  onClose,
}: {
  cell: UnitDetailCell;
  accent?: string;
  /** CP=2(기본) / FE=3 / AT=4 */
  factUnit?: number;
  /** 카드가 이미 아는 상세조회 키 (AT). 있으면 목록·역해석을 건너뛴다. */
  unitKey?: UnitKey | null;
  /** 호기가 없는 라인(AT)에서 시리얼 자리에 대신 보여줄 텍스트 (품번/품명 등) */
  subtitle?: string;
  onClose: () => void;
}) {
  const { steps, isLoading, isError, notFound } = useUnitDetail(cell, {
    factUnit,
    unitKey,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-[520px] max-h-[85vh] overflow-auto rounded-2xl bg-white shadow-[0_24px_48px_rgba(15,23,42,0.25)] border border-slate-200"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${cell.model} ${subtitle ?? cell.serialNo} 상세 정보`}
      >
        {/* 헤더 */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-5">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="truncate text-[24px] leading-tight font-black tracking-tight text-slate-900">
                {cell.model}
              </span>
              <span
                className={`min-w-0 truncate text-[16px] font-extrabold text-slate-600 ${
                  subtitle ? "" : "shrink-0 tabular-nums"
                }`}
              >
                {subtitle ?? cell.serialNo}
              </span>
            </div>
            <div
              className="mt-1 text-[16px] font-bold"
              style={{ color: accentTextColor(accent ?? "#475569") }}
            >
              {cell.processName}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {cell.status && <StatusBadge status={cell.status} />}
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
              title="닫기"
            >
              <span className="sr-only">닫기</span>
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* 현재 공정 정보 */}
        <div className="px-6 py-5">
          <div className="grid grid-cols-3 gap-3">
            <InfoItem label="투입시각" value={cell.startTime || "-"} />
            <InfoItem label="작업시간" value={`${cell.inputHours.toFixed(1)} h`} />
            <InfoItem label="작업인원" value={`${cell.workerCount} 명`} />
          </div>

          {/* 작업자 칩 */}
          {cell.workers.length > 0 && (
            <div className="mt-4">
              <div className="text-[11px] font-semibold tracking-[0.08em] text-slate-500">
                작업자
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {cell.workers.map((name) => (
                  <span
                    key={name}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-[13px] font-bold text-slate-700"
                  >
                    {name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 공정 이력 타임라인 */}
        <div className="border-t border-slate-100 px-6 py-5">
          <div className="mb-3 text-[13px] font-extrabold text-slate-900">
            공정 이력
          </div>

          {isLoading && (
            <div className="flex flex-col gap-3" aria-label="이력 불러오는 중">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex animate-pulse items-center gap-3">
                  <span className="h-5 w-5 shrink-0 rounded-full bg-slate-100" />
                  <span className="h-4 flex-1 rounded bg-slate-100" />
                  <span className="h-4 w-16 shrink-0 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          )}

          {!isLoading && (isError || notFound) && (
            <div className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-[13px] font-semibold text-slate-500">
              공정 이력을 찾을 수 없습니다
            </div>
          )}

          {!isLoading && !isError && !notFound && steps.length > 0 && (
            <ol className="flex flex-col">
              {steps.map((step, idx) => (
                <li key={`${step.name}_${idx}`} className="flex gap-3">
                  {/* 타임라인 축 */}
                  <div className="flex flex-col items-center">
                    <StepStatusIcon status={step.status} />
                    {idx < steps.length - 1 && (
                      <span className="w-px flex-1 bg-slate-200" aria-hidden="true" />
                    )}
                  </div>
                  {/* 내용 */}
                  <div className="flex flex-1 items-baseline justify-between gap-2 pb-4 min-w-0">
                    <span
                      className={`truncate text-[13px] font-bold ${
                        step.status === "NOT_STARTED"
                          ? "text-slate-500"
                          : "text-slate-800"
                      }`}
                    >
                      {step.name}
                    </span>
                    <span className="shrink-0 text-[13px] font-semibold tabular-nums text-slate-500">
                      {step.completedAt ?? ""}
                      {step.durationText
                        ? ` · ${step.durationText}`
                        : step.durationMinutes != null
                        ? ` · ${step.durationMinutes}분`
                        : ""}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}

          {!isLoading && !isError && !notFound && steps.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-[13px] font-semibold text-slate-500">
              기록된 공정 이력이 없습니다
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
