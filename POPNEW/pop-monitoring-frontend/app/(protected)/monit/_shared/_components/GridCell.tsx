// app/(protected)/monit/_shared/_components/GridCell.tsx

import type { ProcData, ProcStatus, ProcessDef } from "../_lib/types";

type GridCellVariant =
  | "normal"
  | "compact"
  | "minimal"
  | "minimal-stat"
  | "minimal-compact"
  | "waiting";

// 섹션 accent(monitoringLayout.ts 고정 팔레트)의 "텍스트 전용" 다크 변형.
// 틴트/상태 배경/화이트 위에서 WCAG AA(4.5:1)를 만족하도록 사전 계산됨 (worst-case 대비 >= 4.6).
// 뱃지 배경·도트·아이콘·세로바 등 비텍스트 요소는 원래 accent를 그대로 사용한다.
const ACCENT_TEXT: Record<string, string> = {
  "#805AD5": "#7150BC", // main (메인조립)
  "#2B6CB0": "#2866A5", // chassis (샤시탑재)
  "#D97706": "#9F5706", // chassis-mod (샤시개조)
  "#059669": "#057652", // accessory (액세서리)
  "#2F855A": "#297650", // core-pump (코어펌프)
  "#3A7CA5": "#346E92", // drive-unit (드라이브 유닛)
  "#4C6FFF": "#3F5CD4", // leg (레그조립)
  "#6B7280": "#5F6571", // etc (기타공정)
  "#B7791F": "#8F5F18", // test (시험)
  "#C53030": "#B92D2D", // final-check (완성검사)
  "#DC2626": "#C32222", // confirm-check (확인검사)
  "#94A3B8": "#5A6370", // status/waiting 화면 headerAccent 오버라이드
};

export function accentTextColor(accent: string): string {
  return ACCENT_TEXT[accent.toUpperCase()] ?? accent;
}

const STATUS_CLASSNAMES: Record<ProcStatus, string> = {
  in_progress: "bg-emerald-50 border-emerald-300/70",
  waiting: "bg-amber-50 border-amber-300/70",
  wip: "bg-blue-50 border-blue-300/70",
  error: "bg-red-50 border-red-300/70",
  completed: "bg-teal-50 border-teal-300/70",
};

const STATUS_BADGE: Record<
  ProcStatus,
  { label: string; className: string; dotClassName: string }
> = {
  in_progress: {
    label: "작업 중",
    className: "bg-emerald-100 text-emerald-700",
    dotClassName: "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.6)]",
  },
  waiting: {
    label: "대기",
    className: "bg-amber-100 text-amber-700",
    dotClassName: "bg-amber-500",
  },
  wip: {
    label: "재공",
    className: "bg-blue-100 text-blue-700",
    dotClassName: "bg-blue-500",
  },
  error: {
    label: "이상",
    className: "bg-red-100 text-red-700",
    dotClassName: "bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.6)]",
  },
  completed: {
    label: "완료",
    className: "bg-teal-100 text-teal-700",
    dotClassName: "bg-teal-500",
  },
};

export function StatusBadge({
  status,
  size = "sm",
}: {
  status: ProcStatus;
  size?: "sm" | "xs";
}) {
  const badge = STATUS_BADGE[status];
  if (!badge) return null;
  const sizeClass =
    size === "xs"
      ? "px-2 py-1 text-[11px] gap-1"
      : "px-2 py-1 text-[13px] gap-1";
  return (
    <span
      className={`inline-flex items-center rounded-md font-bold ${sizeClass} ${badge.className}`}
    >
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${badge.dotClassName}`}
        aria-hidden="true"
      />
      {badge.label}
    </span>
  );
}

function StatBlock({
  label,
  value,
  unit,
  accent,
  align = "left",
  valueSize = "text-[15px]",
}: {
  label: string;
  value: string;
  unit: string;
  accent: string;
  align?: "left" | "right";
  valueSize?: string;
}) {
  return (
    <div className={align === "right" ? "text-right" : ""}>
      <span className="block text-[11px] font-semibold tracking-[0.08em] text-slate-600">
        {label}
      </span>
      <span
        className={`${valueSize} font-extrabold tabular-nums`}
        style={{ color: accentTextColor(accent) }}
      >
        {value}
      </span>
      <span className="ml-1 text-[13px] font-semibold text-slate-600">{unit}</span>
    </div>
  );
}

export default function GridCell({
  cell,
  proc,
  variant = "normal",
  showProcessName = false,
  onClick,
}: {
  cell: ProcData | null;
  proc: ProcessDef;
  variant?: GridCellVariant;
  // 여러 공정을 한 섹션에 묶는 '기타공정' 등에서 셀마다 어느 공정인지 밝힌다.
  showProcessName?: boolean;
  onClick?: () => void;
}) {
  const hasData = !!cell;
  const variantStyle =
    variant === "normal"
      ? "px-4 py-3 min-h-[124px]"
      : variant === "compact"
      ? "px-4 py-2 min-h-[84px]"
      : variant === "waiting"
      ? "px-4 py-3 min-h-[140px] min-w-[120px]"
      : variant === "minimal-compact"
      ? "px-3 py-1 min-h-[60px]"
      : "px-3 py-3 min-h-[120px]";
  const alignClass =
    variant === "minimal-compact" || variant === "minimal" ? "items-center" : "items-start";
  const statusClassName =
    hasData && cell?.status ? STATUS_CLASSNAMES[cell.status] ?? "" : "";
  const interactive = hasData && !!onClick;

  // 공정명 라인 — 잘라내지 않고 최대 2줄로 접어 전체를 보여준다.
  const ProcessNameLine = ({ fontSize }: { fontSize: string }) =>
    showProcessName && cell?.processName ? (
      <div
        className="font-semibold text-slate-600 break-all line-clamp-2 leading-tight"
        style={{ fontSize }}
        title={cell.processName}
      >
        {cell.processName}
      </div>
    ) : null;

  const renderContent = () => {
    if (!hasData) {
      return (
        <span
          className="m-auto text-[13px] font-semibold text-slate-300"
          aria-hidden="true"
        >
          —
        </span>
      );
    }

    switch (variant) {
      case "waiting": {
        const waitingDaysNum = cell.waitingDays ? parseInt(cell.waitingDays, 10) : 0;

        // 정체품 뱃지 배경색 결정 (등급 의미 보존)
        const waitingBadgeColor =
          waitingDaysNum >= 15
            ? "bg-red-100 text-red-700"
            : waitingDaysNum >= 10
            ? "bg-orange-100 text-orange-700"
            : waitingDaysNum >= 5
            ? "bg-slate-200 text-slate-700"
            : "bg-slate-100 text-slate-600";

        return (
          <div className="w-full flex flex-col gap-2 min-w-0">
            {/* Model & SerialNo */}
            <div className="flex flex-col gap-1 min-w-0">
              <div className="text-[20px] font-black text-slate-900 tracking-tight truncate">
                {cell.model}
              </div>
              <div className="text-[13px] font-extrabold text-slate-600 tabular-nums truncate">
                {cell.serialNo}
              </div>
            </div>

            {/* Process Name */}
            <div className="text-[13px] font-semibold text-slate-600 truncate">
              {cell.processName || proc.title}
            </div>

            {/* Waiting Days - 항상 표시 */}
            <div className="text-[13px] font-bold text-slate-900 tabular-nums">
              대기일수: {waitingDaysNum}일
            </div>

            {/* 상태 뱃지 & 정체품 뱃지 - 항상 표시 */}
            <div className="flex items-center gap-2">
              {cell.status && <StatusBadge status={cell.status} size="xs" />}
              <span
                className={`px-2 py-1 rounded-md text-[11px] font-bold ${waitingBadgeColor}`}
              >
                정체품
              </span>
            </div>
          </div>
        );
      }
      case "minimal": {
        const showWaitingDays =
          (cell.status === "waiting" || cell.status === "wip") &&
          cell.waitingDays !== undefined &&
          cell.waitingDays !== null;
        const waitingDaysNum = cell.waitingDays ? parseInt(cell.waitingDays, 10) : 0;
        const waitingDaysColor =
          waitingDaysNum >= 15
            ? "text-red-700 font-bold"
            : waitingDaysNum >= 10
            ? "text-orange-700 font-bold"
            : waitingDaysNum >= 5
            ? "text-slate-900 font-bold"
            : "text-slate-600 font-semibold";
        return (
          <div className="w-full flex flex-col gap-1 min-w-0">
            <div
              className="leading-tight font-black text-slate-900 tracking-tight truncate"
              style={{ fontSize: "clamp(13px, 17cqi, 23px)" }}
            >
              {cell.model}
            </div>
            <div
              className="font-extrabold text-slate-600 tabular-nums truncate"
              style={{ fontSize: "clamp(11px, 10cqi, 15px)" }}
            >
              {cell.serialNo}
            </div>
            <ProcessNameLine fontSize="clamp(10px, 8cqi, 13px)" />
            {cell.status && (
              <div className="flex items-center gap-2">
                <StatusBadge status={cell.status} />
                {showWaitingDays && (
                  <span className={`text-[13px] tabular-nums ${waitingDaysColor}`}>
                    {cell.waitingDays}일
                  </span>
                )}
              </div>
            )}
          </div>
        );
      }
      case "minimal-stat": {
        // minimal 과 동일한 카드폭 비례(cqi) 모델/시리얼 + 작업인원/작업시간 컴팩트 라인.
        // 메인 그리드(금일 생산) 전용 — status/waiting 은 기존 minimal 유지.
        return (
          <div className="w-full flex flex-col gap-1 min-w-0">
            {/* 긴 모델명은 폰트를 줄이는 대신 좁은 카드에서 최대 2줄로 줄바꿈(전체 표시) */}
            <div
              className="leading-tight font-black text-slate-900 tracking-tight break-all line-clamp-2"
              style={{ fontSize: "clamp(13px, 17cqi, 23px)" }}
            >
              {cell.model}
            </div>
            <div
              className="font-extrabold text-slate-600 tabular-nums truncate"
              style={{ fontSize: "clamp(11px, 10cqi, 15px)" }}
            >
              {cell.serialNo}
            </div>
            <ProcessNameLine fontSize="clamp(10px, 8cqi, 13px)" />
            {/* 좁은 카드에서도 값이 잘리지 않도록 라벨 없이 숫자+단위만 컴팩트 표시(인원 명 · 시간 h) */}
            <div
              className="mt-0.5 flex items-center gap-1 min-w-0 whitespace-nowrap font-semibold tabular-nums text-slate-600"
              style={{ fontSize: "clamp(10px, 8cqi, 13px)" }}
            >
              <span>
                <span
                  className="font-extrabold"
                  style={{ color: accentTextColor(proc.accent) }}
                >
                  {cell.workerCount}
                </span>
                명
              </span>
              <span className="text-slate-300">·</span>
              <span>
                <span
                  className="font-extrabold"
                  style={{ color: accentTextColor(proc.accent) }}
                >
                  {cell.inputHours.toFixed(1)}
                </span>
                h
              </span>
            </div>
          </div>
        );
      }
      case "minimal-compact": {
        const showWaitingDays =
          (cell.status === "waiting" || cell.status === "wip") &&
          cell.waitingDays !== undefined &&
          cell.waitingDays !== null;
        const waitingDaysNum = cell.waitingDays ? parseInt(cell.waitingDays, 10) : 0;
        const waitingDaysColor =
          waitingDaysNum >= 15
            ? "text-red-700 font-bold"
            : waitingDaysNum >= 10
            ? "text-orange-700 font-bold"
            : waitingDaysNum >= 5
            ? "text-slate-900 font-bold"
            : "text-slate-600 font-semibold";
        return (
          <div className="w-full flex flex-col gap-1 min-w-0 leading-tight">
            <div className="flex items-baseline gap-1 min-w-0">
              <span
                className="font-black text-slate-900 tracking-tight truncate min-w-0"
                style={{ fontSize: "clamp(10px, 12cqi, 15px)" }}
              >
                {cell.model}
              </span>
              <span
                className="font-extrabold text-slate-600 tabular-nums truncate"
                style={{ fontSize: "clamp(9px, 7cqi, 12px)" }}
              >
                {cell.serialNo}
              </span>
            </div>
            <ProcessNameLine fontSize="clamp(9px, 7cqi, 12px)" />
            {cell.status && (
              <div className="flex items-center gap-1">
                <StatusBadge status={cell.status} size="xs" />
                {showWaitingDays && (
                  <span className={`text-[11px] tabular-nums ${waitingDaysColor}`}>
                    {cell.waitingDays}일
                  </span>
                )}
              </div>
            )}
          </div>
        );
      }
      case "compact":
        return (
          <div className="w-full flex flex-col gap-2 min-w-0">
            <div className="flex items-start gap-2 min-w-0">
              <div className="flex-1 min-w-0">
                <div className="text-[19px] leading-tight font-black text-slate-900 tracking-tight flex items-baseline gap-2 min-w-0">
                  <span className="truncate">{cell.model}</span>
                  <span className="text-[13px] font-extrabold text-slate-600 tabular-nums truncate">
                    {cell.serialNo}
                  </span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <StatBlock
                label="작업인원"
                value={String(cell.workerCount)}
                unit="명"
                accent={proc.accent}
                valueSize="text-[13px]"
              />
              <StatBlock
                label="작업시간"
                value={cell.inputHours.toFixed(1)}
                unit="h"
                accent={proc.accent}
                align="right"
                valueSize="text-[13px]"
              />
            </div>
          </div>
        );
      default:
        return (
          <div className="w-full flex flex-col gap-2 min-w-0">
            <div className="text-[22px] leading-tight font-black text-slate-900 tracking-tight flex items-baseline gap-2 min-w-0">
              <span className="truncate">{cell.model}</span>
              <span className="shrink-0 text-[15px] font-extrabold text-slate-600 tabular-nums">
                {cell.serialNo}
              </span>
            </div>
            <div className="text-[13px] text-slate-600 font-semibold truncate">
              {cell.processName || proc.title}
            </div>
            <div className="flex justify-between gap-3">
              <StatBlock
                label="작업인원"
                value={String(cell.workerCount)}
                unit="명"
                accent={proc.accent}
              />
              <StatBlock
                label="작업시간"
                value={cell.inputHours.toFixed(1)}
                unit="h"
                accent={proc.accent}
              />
            </div>
          </div>
        );
    }
  };

  return (
    <div
      className={`rounded-xl border flex ${alignClass} justify-start text-left leading-snug min-w-0 transition-all duration-200 ${
        variantStyle
      } ${
        hasData
          ? "shadow-[0_1px_2px_rgba(15,23,42,0.06)] hover:-translate-y-0.5 hover:shadow-[0_10px_18px_rgba(15,23,42,0.10)]"
          : "bg-slate-100/60 border-dashed border-slate-300"
      } ${statusClassName} ${
        interactive
          ? "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 focus-visible:ring-offset-1"
          : ""
      }`}
      style={{
        // 카드 폭 기준 컨테이너 쿼리 컨텍스트: minimal 계열 폰트가 cqi로 자동 축소된다.
        containerType: "inline-size",
        ...(hasData && !statusClassName
          ? {
              backgroundColor: proc.tint,
              borderColor: "rgba(15, 23, 42, 0.12)",
            }
          : {}),
      }}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        interactive && cell ? `${cell.model} ${cell.serialNo} 상세 보기` : undefined
      }
      onClick={interactive ? onClick : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
    >
      {renderContent()}
    </div>
  );
}
