// app/(protected)/monit/at/_components/PlanProgressRow.tsx

import {
  STATUS_BADGE_CLASSES,
  STATUS_BADGE_FALLBACK,
} from "../_lib/constants";
import { darkenAccent } from "../_lib/parse";
import type { AtPlanCard, AtPlanStep } from "../_lib/plans";
import { formatYmd } from "../_lib/waiting";

/**
 * 공정 스텝 칩 팔레트 (설계 확정 2026-07-06):
 * 완료 teal / 작업중 emerald(glow) / 부분진행 blue / 미진행 slate / 이상 red.
 * 미진행이 다수(기저 상태)라 뱃지 팔레트(amber)와 달리 slate로 가라앉힌다.
 */
const STEP_CHIP_CLASSES: Record<string, { box: string; dot: string }> = {
  전체완료: {
    box: "bg-teal-50 border-teal-200 text-teal-700",
    dot: "bg-teal-500",
  },
  완료: {
    box: "bg-teal-50 border-teal-200 text-teal-700",
    dot: "bg-teal-500",
  },
  작업중: {
    box: "bg-emerald-50 border-emerald-300 text-emerald-700 shadow-[0_0_10px_rgba(16,185,129,0.35)]",
    dot: "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]",
  },
  부분진행: {
    box: "bg-blue-50 border-blue-200 text-blue-700",
    dot: "bg-blue-500",
  },
  공정이상: {
    box: "bg-red-50 border-red-200 text-red-700",
    dot: "bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.5)]",
  },
};
const STEP_CHIP_FALLBACK = {
  box: "bg-slate-100 border-slate-200 text-slate-500",
  dot: "bg-slate-400",
};

const stepChipStyle = (step: AtPlanStep) =>
  (step.procError
    ? STEP_CHIP_CLASSES.공정이상
    : STEP_CHIP_CLASSES[step.workStatusName]) ?? STEP_CHIP_FALLBACK;

/**
 * 납기리스크 뱃지 (규칙 v1 — 기준선 18일 × 스텝진행률, 백엔드 산출):
 * 위험 red / 주의 orange. 정상·제외는 무표시 (TV 뷰 소음 억제).
 */
const RISK_BADGE: Record<string, { cls: string; label: string }> = {
  risk: {
    cls: "bg-red-50 border-red-300 text-red-700",
    label: "지연위험",
  },
  warn: {
    cls: "bg-orange-50 border-orange-300 text-orange-700",
    label: "주의",
  },
};

/** 표준 대비 배수 표기 — 극단값(10배+)은 '×10+'로 상한 (표준공수 극소 로트 폭주 방지) */
function fmtStdRatio(ratio: number): string {
  if (ratio >= 10) return "표준 ×10+";
  return `표준 ×${ratio.toFixed(1)}`;
}

function DeliveryRiskBadge({ card }: { card: AtPlanCard }) {
  const risk = card.deliveryRisk;
  if (!risk?.level || !(risk.level in RISK_BADGE)) return null;
  const style = RISK_BADGE[risk.level];
  const ratio = risk.stdRatio;
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <span
        data-testid="plan-risk-badge"
        data-risk-level={risk.level}
        title={
          `계획일 기준 ${risk.elapsedDays}일 경과 · 완료공정 ${risk.doneSteps}/${risk.totalSteps} (기준선 18일)` +
          (risk.stdExpectedDays != null
            ? ` · 표준 기대 ${risk.stdExpectedDays.toFixed(1)}일`
            : "") +
          (risk.lotQty ? ` · 로트 ${risk.lotQty}대` : "")
        }
        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[13px] leading-none font-bold ${style.cls}`}
      >
        {style.label}
        <span className="tabular-nums">{risk.elapsedDays}일</span>
      </span>
      {ratio != null && ratio >= 1.5 && (
        <span
          data-testid="plan-std-ratio"
          className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-slate-500"
          title="계획일 경과 대비 표준공수 기대 소요일 배수"
        >
          {fmtStdRatio(ratio)}
        </span>
      )}
      {risk.lotQty != null && risk.lotQty > 1 && (
        <span
          className="inline-flex items-center rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-blue-600"
          title="로트 계획 대수"
        >
          {risk.lotQty}대
        </span>
      )}
    </span>
  );
}

/** 스텝 칩 — 병렬공정이므로 연결선 없이 나열 (procNo는 참고 순번) */
function StepChip({ step }: { step: AtPlanStep }) {
  const style = stepChipStyle(step);
  const statusText = step.procError ? "공정이상" : step.workStatusName;
  return (
    <span
      data-step-no={step.procNo ?? ""}
      title={`${step.procName} · 완성 ${step.completedQty}/계획 ${step.plannedQty} · ${statusText}`}
      className={`inline-flex min-w-0 shrink items-center gap-1.5 rounded-md border px-2 py-1 leading-none ${style.box}`}
    >
      <span
        className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`}
        aria-hidden="true"
      />
      {step.procNo && (
        <span className="shrink-0 text-[11px] font-bold tabular-nums opacity-70">
          #{step.procNo}
        </span>
      )}
      <span className="truncate text-[13px] font-bold">{step.procName}</span>
    </span>
  );
}

/**
 * 플랜(×위치) 진행 행 (4K 24행 한 화면 기준 — 행 min-height 62px):
 * 좌 = 생산계획번호(tabular) + 위치칩 + 모델명(22px/900) + 플랜 상태뱃지
 * 중 = 공정 스텝 칩 나열 (procTypeProcNo 오름차순 — 순서 제약 아님)
 * 우 = 완료공정 n/m (20px/800 악센트) + 실적/계획 수량 + 계획시작일
 */
export default function PlanProgressRow({ card }: { card: AtPlanCard }) {
  const locAccentDark = darkenAccent(card.locAccent);
  const allDone = card.steps.length > 0 && card.doneSteps === card.steps.length;
  const badgeClass = card.workStatusName
    ? (STATUS_BADGE_CLASSES[card.workStatusName] ?? STATUS_BADGE_FALLBACK)
    : STATUS_BADGE_FALLBACK;

  return (
    <li
      data-plan-key={card.key}
      className="grid min-h-[62px] grid-cols-[minmax(330px,400px)_minmax(0,1fr)_auto] items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
    >
      {/* 좌: 식별부 */}
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex min-w-0 items-center gap-1.5 leading-none">
          <span
            data-testid="plan-no"
            className="shrink-0 font-mono text-[13px] font-semibold tabular-nums text-slate-500"
          >
            {card.prodPlanNo}
          </span>
          <span
            className="shrink-0 rounded px-1.5 py-0.5 text-[11px] leading-none font-bold"
            style={{ background: card.locTint, color: locAccentDark }}
          >
            {card.locName}
          </span>
        </div>
        <div className="flex min-w-0 items-center gap-2 leading-[1.15]">
          <span
            className="truncate text-[22px] font-black tracking-[-0.02em] text-slate-900"
            title={card.itemName ? `${card.itemNo} · ${card.itemName}` : undefined}
          >
            {card.modelName}
          </span>
          <span
            data-testid="plan-badge"
            className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[13px] leading-none font-bold ${badgeClass}`}
          >
            {card.workStatusName || "상태미상"}
          </span>
          <DeliveryRiskBadge card={card} />
        </div>
      </div>

      {/* 중: 공정 스텝 트랙 */}
      <div className="flex min-w-0 items-center gap-1.5">
        {card.steps.length === 0 ? (
          <span className="text-[13px] font-semibold text-slate-300">
            공정 정보 없음
          </span>
        ) : (
          card.steps.map((step) => <StepChip key={step.key} step={step} />)
        )}
      </div>

      {/* 우: 진행 요약 */}
      <div className="flex shrink-0 items-center gap-5">
        <div className="flex flex-col items-end leading-none">
          <span className="text-[11px] font-semibold text-slate-400">
            완료공정
          </span>
          <span
            data-testid="plan-done"
            className={`mt-0.5 text-[20px] font-extrabold tabular-nums ${
              allDone ? "text-teal-600" : "text-[#1E4E85]"
            }`}
          >
            {card.doneSteps}
            <span className="text-[13px] font-bold text-slate-400">
              /{card.steps.length}
            </span>
          </span>
        </div>
        <div className="flex w-[92px] flex-col items-end leading-none">
          <span className="text-[11px] font-semibold text-slate-400">
            실적/계획
          </span>
          <span
            data-testid="plan-qty"
            className="mt-0.5 text-[16px] font-extrabold tabular-nums text-slate-700"
          >
            {card.actualQty ?? "–"}
            <span className="font-bold text-slate-400">
              /{card.plannedQty}
            </span>
          </span>
        </div>
        <div className="flex w-[72px] flex-col items-end leading-none">
          <span className="text-[11px] font-semibold text-slate-400">
            계획시작
          </span>
          <span className="mt-0.5 text-[16px] font-bold tabular-nums text-slate-500">
            {card.startDate ? formatYmd(card.startDate) : "–"}
          </span>
        </div>
      </div>
    </li>
  );
}
