// app/(protected)/monit/at/_components/AtWorkCard.tsx

import type { AtCard } from "../_lib/types";
import {
  STATUS_BADGE_CLASSES,
  STATUS_BADGE_FALLBACK,
} from "../_lib/constants";
import { formatStartTime } from "../_lib/utils";

/** 수량 스탯 (수량이 주인공 — 값 20px/800 악센트 다크변형, 레이블 11px) */
function QtyStat({
  label,
  value,
  accentDark,
}: {
  label: string;
  value: string;
  accentDark: string;
}) {
  return (
    <div className="min-w-0 text-center">
      <span className="block text-[11px] font-semibold tracking-[0.08em] text-slate-600">
        {label}
      </span>
      <span
        className="text-[20px] font-extrabold tabular-nums"
        style={{ color: accentDark }}
      >
        {value}
      </span>
    </div>
  );
}

function StatusBadge({ name }: { name: string }) {
  const classes = STATUS_BADGE_CLASSES[name] ?? STATUS_BADGE_FALLBACK;
  return (
    <span
      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold ${classes}`}
    >
      {name}
    </span>
  );
}

export default function AtWorkCard({
  card,
  tint,
  accentDark,
  highlightStart,
  onClick,
}: {
  card: AtCard;
  tint: string;
  accentDark: string;
  /** 실시간 뷰: 시작시간 강조 뱃지 렌더링 */
  highlightStart?: boolean;
  onClick?: () => void;
}) {
  const quantity = card.quantity;
  const startTime = card.startTime ? formatStartTime(card.startTime) : "";

  const interactive = !!onClick;

  return (
    <div
      className={`flex min-w-0 flex-col gap-1.5 rounded-xl px-3.5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_18px_rgba(15,23,42,0.10)] ${
        interactive
          ? "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 focus-visible:ring-offset-1"
          : ""
      }`}
      style={{ background: tint, border: "1px solid rgba(15,23,42,0.12)" }}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        interactive ? `${card.model} ${card.itemNo} 상세 보기` : undefined
      }
      onClick={onClick}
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
      {/* 모델 (대형) + 품번 */}
      <div className="flex min-w-0 items-baseline gap-2 leading-[1.15]">
        <span className="overflow-hidden text-[24px] font-black tracking-[-0.02em] whitespace-nowrap text-ellipsis text-slate-900">
          {card.model}
        </span>
        {card.itemNo && (
          <span className="shrink-0 text-[13px] font-extrabold tabular-nums text-slate-600">
            {card.itemNo}
          </span>
        )}
      </div>

      {/* 품명 */}
      {card.itemName && (
        <div className="truncate text-[13px] font-semibold text-slate-500">
          {card.itemName}
        </div>
      )}

      {/* 세부공정명 + 진행상태 뱃지 + 시작시간 */}
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate text-[16px] font-bold text-slate-700">
          {card.procName || "(공정명 미표기)"}
        </span>
        {quantity && <StatusBadge name={quantity.statusName} />}
        {highlightStart
          ? startTime && (
              <span
                className="ml-auto shrink-0 rounded-lg px-2 py-0.5 font-mono text-[15px] font-extrabold tabular-nums text-white"
                style={{ background: accentDark }}
                title="작업 시작시간"
              >
                {startTime}
              </span>
            )
          : (card.todayStart || startTime) && (
              /* 금일 뷰: 시작 ~ 종료 표기 (work-times 실측 2026-07-06) —
                 금일 첫 세션 시작 ~ 마지막 세션 종료. 진행중 세션이 남아있으면
                 종료측 공란. work-times 미매칭 카드는 live 시작시각 폴백. */
              <span
                className="ml-auto shrink-0 font-mono text-[13px] font-semibold tabular-nums text-slate-500"
                title="금일 시작시간 ~ 종료시간 (종료측 공란 = 진행중)"
              >
                {card.todayStart
                  ? `${card.todayStart} ~${card.todayEnd ? ` ${card.todayEnd}` : ""}`
                  : `${startTime} ~`}
              </span>
            )}
      </div>

      {/* 수량 3컬럼 스탯 블록 (계획/실적/완성) */}
      <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-lg bg-white/70 px-1 py-1.5">
        <QtyStat
          label="계획수량"
          value={quantity ? String(quantity.plannedQty) : "-"}
          accentDark={accentDark}
        />
        <QtyStat
          label="실적수량"
          value={
            quantity && quantity.actualQty != null
              ? String(quantity.actualQty)
              : "-"
          }
          accentDark={accentDark}
        />
        <QtyStat
          label="완성수량"
          value={quantity ? String(quantity.completedQty) : "-"}
          accentDark={accentDark}
        />
      </div>

      {/* 작업인원 / 투입공수 */}
      <div className="flex justify-between gap-3 text-[13px] font-semibold text-slate-600">
        <span>
          작업인원{" "}
          <span
            className="text-[16px] font-extrabold tabular-nums"
            style={{ color: accentDark }}
          >
            {card.workers}
          </span>{" "}
          명
        </span>
        <span className="text-right">
          투입공수{" "}
          <span
            className="text-[16px] font-extrabold tabular-nums"
            style={{ color: accentDark }}
          >
            {card.hours}
          </span>{" "}
          h
        </span>
      </div>

      {/* 작업자 칩 */}
      {card.workerNames.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {card.workerNames.map((name) => (
            <span
              key={name}
              className="rounded-full border border-slate-200 bg-white/80 px-2 py-0.5 text-[12px] font-semibold text-slate-600"
            >
              {name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
