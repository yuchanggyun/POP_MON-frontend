// app/(protected)/monit/at/_lib/merge.ts

import { LOCATION_SECTIONS } from "./constants";
import { collectCards, normalizeProcName } from "./parse";
import type {
  AtCard,
  AtGridRow,
  AtMergeResult,
  AtProcRow,
  AtProcStatus,
  AtWorkTimeRow,
} from "./types";

/** 진행상태 우선순위 (동일 모델+공정 다중 플랜 시 활성 행 선택) */
const STATUS_PRIORITY: Record<string, number> = {
  작업중: 0,
  부분진행: 1,
  공정이상: 2,
  중단: 3,
  전체완료: 4,
  완료: 5,
  자동종료: 6,
  미진행: 7,
};

const statusRank = (name: string): number => STATUS_PRIORITY[name] ?? 8;

const cardKey = (model: string, procName: string): string =>
  `${model}|${procName}`;

const workTimeKey = (prodPlanNo: string, procName: string): string =>
  `${prodPlanNo}|${normalizeProcName(procName)}`;

type TodayTimes = { start: string; end: string };

/**
 * 작업자 세션(work-times) → 카드(플랜×공정) 금일 시각 집계.
 * start = 금일 첫 세션 시작(MIN Fr), end = 전 세션 종료 시 MAX(To),
 * 진행중 세션(To='')이 하나라도 있으면 end='' (진행중 — 종료 전).
 * 'HH:mm' 고정 포맷이라 문자열 비교로 MIN/MAX가 성립한다 (실측 2026-07-06).
 */
function buildWorkTimeIndex(rows: AtWorkTimeRow[]): Map<string, TodayTimes> {
  const index = new Map<string, TodayTimes & { open: boolean }>();

  rows.forEach((row) => {
    if (!row.workingHourFr) return;
    const key = workTimeKey(row.prodPlanNo, row.procName);
    const prev = index.get(key);
    const isOpen = row.workingHourTo === "";

    if (!prev) {
      index.set(key, {
        start: row.workingHourFr,
        end: isOpen ? "" : row.workingHourTo,
        open: isOpen,
      });
      return;
    }

    index.set(key, {
      start:
        row.workingHourFr < prev.start ? row.workingHourFr : prev.start,
      open: prev.open || isOpen,
      end:
        prev.open || isOpen
          ? ""
          : row.workingHourTo > prev.end
            ? row.workingHourTo
            : prev.end,
    });
  });

  return new Map(
    Array.from(index.entries()).map(([key, { start, end }]) => [
      key,
      { start, end },
    ]),
  );
}

/** 카드에 맞는 공정 행 선택: 모델+정규화 공정명 (품번으로 플랜 우선 판별) */
function findProcRow(
  procs: AtProcRow[],
  planSeqsForItem: ReadonlySet<number>,
  model: string,
  procName: string,
): AtProcRow | null {
  const byModelProc = procs.filter(
    (proc) =>
      proc.modelName === model &&
      normalizeProcName(proc.procName) === procName,
  );
  if (byModelProc.length === 0) return null;

  const preferred =
    planSeqsForItem.size > 0
      ? byModelProc.filter((proc) => planSeqsForItem.has(proc.prodPlanSeq))
      : [];
  const pool = preferred.length > 0 ? preferred : byModelProc;

  return [...pool].sort(
    (a, b) => statusRank(a.workStatusName) - statusRank(b.workStatusName),
  )[0];
}

/**
 * 카드(daily+live) × 수량(proc-status) 병합.
 * - 카드 키: 모델|정규화 공정명. daily 먼저 적재 후 live로 덮어써
 *   현재 진행 카드(시작시간/현재 인원)를 우선한다.
 * - 위치 배치는 문자열 추측이 아닌 매칭된 공정 행의 ProcLocSeq 기준.
 * - 매칭 실패 카드는 버리지 않고 unmatched로 보존 (데이터 유실 방지).
 */
export function mergeAtData(
  dailyRows: AtGridRow[],
  liveRows: AtGridRow[],
  procStatus: AtProcStatus | null,
  workTimes: AtWorkTimeRow[] = [],
): AtMergeResult {
  const cardMap = new Map<string, AtCard>();

  collectCards(dailyRows).forEach(({ card, sourceKey }) => {
    cardMap.set(cardKey(card.model, card.procName), {
      ...card,
      isLive: false,
      sourceKey: `daily:${sourceKey}`,
      quantity: null,
      procLocSeq: null,
      todayStart: "",
      todayEnd: "",
      unitKey: null,
    });
  });

  let liveCount = 0;
  collectCards(liveRows).forEach(({ card, sourceKey }) => {
    liveCount += 1;
    cardMap.set(cardKey(card.model, card.procName), {
      ...card,
      isLive: true,
      sourceKey: `live:${sourceKey}`,
      quantity: null,
      procLocSeq: null,
      todayStart: "",
      todayEnd: "",
      unitKey: null,
    });
  });

  const plans = procStatus?.plans ?? [];
  const procs = procStatus?.procs ?? [];
  const workTimeIndex = buildWorkTimeIndex(workTimes);

  let matchedCount = 0;
  const mergedCards: AtCard[] = Array.from(cardMap.values()).map((card) => {
    const planSeqsForItem = new Set(
      plans
        .filter(
          (plan) =>
            plan.modelName === card.model &&
            (card.itemNo === "" || plan.itemNo === card.itemNo),
        )
        .map((plan) => plan.prodPlanSeq),
    );

    const procRow = findProcRow(
      procs,
      planSeqsForItem,
      card.model,
      card.procName,
    );
    if (!procRow) return card;

    matchedCount += 1;
    const plan =
      plans.find(
        (p) =>
          p.prodPlanSeq === procRow.prodPlanSeq &&
          p.procLocSeq === procRow.procLocSeq,
      ) ?? plans.find((p) => p.prodPlanSeq === procRow.prodPlanSeq);

    // 금일 시각: 매칭된 플랜(prodPlanNo)×공정의 세션 집계 — 미존재 시 '' 유지
    const todayTimes = workTimeIndex.get(
      workTimeKey(procRow.prodPlanNo, procRow.procName),
    );

    return {
      ...card,
      procLocSeq: procRow.procLocSeq,
      todayStart: todayTimes?.start ?? "",
      todayEnd: todayTimes?.end ?? "",
      quantity: {
        plannedQty: procRow.plannedQty,
        actualQty: plan ? plan.actualQty : null,
        completedQty: procRow.completedQty,
        statusName: procRow.workStatusName,
        procError: procRow.procError,
        prodPlanNo: procRow.prodPlanNo,
      },
      unitKey: {
        prodPlanSeq: procRow.prodPlanSeq,
        modelSeq: procRow.modelSeq,
        serialNo: procRow.serialNo,
      },
    };
  });

  const knownLocSeqs = new Set(LOCATION_SECTIONS.map((d) => d.procLocSeq));
  const sections = LOCATION_SECTIONS.map((def) => ({
    def,
    cards: mergedCards.filter((card) => card.procLocSeq === def.procLocSeq),
  }));
  const unmatched = mergedCards.filter(
    (card) => card.procLocSeq == null || !knownLocSeqs.has(card.procLocSeq),
  );

  return {
    sections,
    unmatched,
    counts: {
      cardCount: mergedCards.length,
      liveCount,
      procRowCount: procs.length,
      matchedCount,
      unmatchedCount: unmatched.length,
    },
  };
}
