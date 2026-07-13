// app/(protected)/monit/at/_lib/waiting.ts

import { LOCATION_SECTIONS, type AtLocationDef } from "./constants";
import { normalizeProcName } from "./parse";
import type { AtCarryoverSummary, AtProcRow, AtProcStatus } from "./types";

/**
 * 공정 대기 정의 (2026-07-06 proc-status 108행 실측 근거):
 * - 대기 = workStatusName '미진행' 전부 + '부분진행'(잔여 수량이 대기 중인
 *   상태 — 사용자 명시 요구 2026-07-06, 뱃지로 구분 표기).
 * - 선행공정(procTypeProcNo 순서상 이전) 완료 기반 정의(b)는 기각 —
 *   procNo 순서가 실행 제약이 아님을 반례 7건으로 실증
 *   (예: procNo=15 POWERCELL_조립 작업중인데 procNo 1~14 대부분 미진행,
 *    procNo=3 PISTON_사상 전체완료인데 procNo 1,2 미진행 = 부품별 병렬공정).
 * - 대기 경과는 플랜 계획시작일(startDate, 108/108 존재) 대비 경과일.
 *   workingStDate/EndDate는 미진행 행에서 전부 null이라 사용 불가.
 * - 이월분(신선윈도우 밖 미완료)은 서버가 60일 무활동 컷으로 live/fossil
 *   분류 (사용자 결정 2026-07-13) — live는 카드로 합류, fossil은
 *   carryover 요약(하단 뱃지+토글 목록)으로만 노출.
 */
export const WAITING_STATUSES: readonly string[] = ["미진행", "부분진행"];

export type AtWaitingCard = {
  key: string;
  /** 호기(생산계획) 식별자 — 섹션 헤더의 호기 대수 집계용 */
  prodPlanSeq: number;
  model: string;
  serialNo: string;
  /** AT_ 접두 제거 정규화 공정명 */
  procName: string;
  prodPlanNo: string;
  plannedQty: number;
  /** 완성 수량 — 부분진행 카드의 진행도(완성/계획) 표기용 */
  completedQty: number;
  /** 공정 순번 (표시용 참고 정보 — 실행 순서 제약 아님) */
  procTypeProcNo: string | null;
  /** 원본 진행상태명 (필터 정의상 '미진행' — 상태뱃지 표기용 원문 보존) */
  workStatusName: string;
  /** 공정이상 플래그 — true면 상태뱃지를 공정이상으로 표기 */
  procError: boolean;
  procLocSeq: number;
  /** 플랜 계획시작일 yyyymmdd — 없으면 null */
  startDate: string | null;
  /** 계획시작일 대비 경과일 (금일-시작일) — startDate 없으면 null */
  waitingDays: number | null;
};

export type AtWaitingSectionVM = {
  def: AtLocationDef;
  cards: AtWaitingCard[];
};

export type AtWaitingView = {
  sections: AtWaitingSectionVM[];
  unmatched: AtWaitingCard[];
  totalCount: number;
  /** 이월 처리 요약 (fossil 카운트 뱃지 원천) — 구백엔드 응답이면 null */
  carryover: AtCarryoverSummary | null;
};

/** yyyymmdd → 로컬 자정 Date (형식 불일치 시 null) */
const parseYmd = (value: string | null): Date | null => {
  if (!value || !/^\d{8}$/.test(value)) return null;
  return new Date(
    Number(value.slice(0, 4)),
    Number(value.slice(4, 6)) - 1,
    Number(value.slice(6, 8)),
  );
};

/** 계획시작일 대비 경과일 (자정 기준 일수 차) */
export const calcWaitingDays = (
  startDate: string | null,
  now: Date,
): number | null => {
  const start = parseYmd(startDate);
  if (!start) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((today.getTime() - start.getTime()) / 86_400_000);
};

/** yyyymmdd → "MM-DD" (형식 불일치 시 원문) */
export const formatYmd = (value: string): string =>
  /^\d{8}$/.test(value) ? `${value.slice(4, 6)}-${value.slice(6, 8)}` : value;

const toCard = (proc: AtProcRow, now: Date): AtWaitingCard => ({
  key: `${proc.prodPlanSeq}:${proc.procLocSeq}:${proc.procSeq ?? proc.procName}`,
  prodPlanSeq: proc.prodPlanSeq,
  model: proc.modelName,
  serialNo: proc.serialNo,
  procName: normalizeProcName(proc.procName),
  prodPlanNo: proc.prodPlanNo,
  plannedQty: proc.plannedQty,
  completedQty: proc.completedQty,
  procTypeProcNo: proc.procTypeProcNo,
  workStatusName: proc.workStatusName,
  procError: proc.procError,
  procLocSeq: proc.procLocSeq,
  startDate: proc.startDate,
  waitingDays: calcWaitingDays(proc.startDate, now),
});

const cardOrder = (a: AtWaitingCard, b: AtWaitingCard): number => {
  const byPlan = a.prodPlanNo.localeCompare(b.prodPlanNo);
  if (byPlan !== 0) return byPlan;
  return Number(a.procTypeProcNo ?? 0) - Number(b.procTypeProcNo ?? 0);
};

/** proc-status → 대기(미진행) 카드 위치별 그룹핑 (매칭 실패는 unmatched 보존) */
export function buildWaitingView(
  procStatus: AtProcStatus | null,
  now: Date = new Date(),
): AtWaitingView {
  const cards = (procStatus?.procs ?? [])
    .filter((proc) => WAITING_STATUSES.includes(proc.workStatusName))
    .map((proc) => toCard(proc, now))
    .sort(cardOrder);

  const knownLocSeqs = new Set(LOCATION_SECTIONS.map((d) => d.procLocSeq));
  const sections = LOCATION_SECTIONS.map((def) => ({
    def,
    cards: cards.filter((card) => card.procLocSeq === def.procLocSeq),
  }));
  const unmatched = cards.filter(
    (card) => !knownLocSeqs.has(card.procLocSeq),
  );

  return {
    sections,
    unmatched,
    totalCount: cards.length,
    carryover: procStatus?.carryover ?? null,
  };
}
