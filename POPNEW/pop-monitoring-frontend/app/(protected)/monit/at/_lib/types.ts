// app/(protected)/monit/at/_lib/types.ts

import type { AtLocationDef } from "./constants";

/** 백엔드 raw row: PROC_N 컬럼 → 카드 텍스트 | 행번호 | null */
export type AtGridRow = Record<string, string | number | null>;

export type AtLocation = {
  procLocSeq: number;
  procLocName: string;
};

/**
 * 납기 지연 리스크 (규칙 v1, 2026-07-13 — 백엔드 산출):
 * 기준선 T=18일(완주 소요일 P90 실측 n=361) × 스텝진행률 2차원 판정.
 * level null = 산정 제외(완료행). 구백엔드 응답엔 없어 optional.
 */
export type AtDeliveryRiskLevel = "risk" | "warn" | "ok";
export type AtPlanDeliveryRisk = {
  level: AtDeliveryRiskLevel | null;
  elapsedDays: number;
  doneSteps: number;
  totalSteps: number;
  /** v2: 로트수량 · 표준공수 기대일 · 표준 대비 배수 · 우선순위 점수 (구백엔드는 미포함) */
  lotQty?: number;
  stdExpectedDays?: number | null;
  stdRatio?: number | null;
  priorityScore?: number;
};

export type AtDeliverySummary = {
  baselineDays: { median: number; p80: number; p90: number; sampleN: number };
  thresholdDays: number;
  riskCounts: { risk: number; warn: number; ok: number; excluded: number };
};

/** 활성 생산계획 (로케이션별) — plannedQty=계획, actualQty=실적(완성단위 MIN) */
export type AtPlanRow = {
  prodPlanSeq: number;
  prodPlanNo: string;
  procLocSeq: number;
  modelSeq: number;
  modelName: string;
  serialNo: string;
  itemSeq: number | null;
  itemNo: string;
  itemName: string;
  plannedQty: number;
  actualQty: number;
  workStatusName: string;
  deliveryRisk?: AtPlanDeliveryRisk;
};

/** 공정별 수량/상태 — plannedQty=계획, completedQty=완성 */
export type AtProcRow = {
  prodPlanSeq: number;
  prodPlanNo: string;
  procLocSeq: number;
  modelSeq: number;
  modelName: string;
  serialNo: string;
  procTypeProcNo: string | null;
  procTypeSeq: number | null;
  procTypeName: string;
  procSeq: number | null;
  procName: string;
  workStatusName: string;
  procError: boolean;
  workingStDate: string | null;
  workingEndDate: string | null;
  startDate: string | null;
  totalWorkingHour: string | null;
  plannedQty: number;
  completedQty: number;
};

/**
 * 이월 처리 요약 (사용자 결정 2026-07-13: 60일 무활동 fossil 컷).
 * 기준일(마지막 POP 작업활동일, 없으면 계획일)이 컷 이내면 살아있는 이월로
 * 대기 뷰 포함, 넘으면 fossil — 카운트/목록만 노출. 구백엔드 응답엔 없어
 * optional.
 */
export type AtCarryoverSummary = {
  freshWindowDays: number;
  idleCutoffDays: number;
  cutoffYmd: string;
  carryoverLivePlanCount: number;
  fossilPlanCount: number;
  fossilRowCount: number;
};

/** fossil 플랜 목록 행 (distinct 플랜 — 대기 뷰 토글 목록) */
export type AtFossilPlan = {
  prodPlanSeq: number;
  prodPlanNo: string;
  planDate: string | null;
  modelName: string;
  serialNo: string;
  plannedQty: number;
  workStatusName: string;
  lastActivityDate: string | null;
  idleDays: number;
  procLocSeqs: number[];
};

export type AtProcStatus = {
  generatedAt: string;
  windowStart: string;
  windowEnd: string;
  locations: AtLocation[];
  plans: AtPlanRow[];
  procs: AtProcRow[];
  carryover?: AtCarryoverSummary;
  delivery?: AtDeliverySummary;
};

/**
 * 금일 작업자 세션 시각 행 (work-times — 개인 작업일지 기반, 실측 2026-07-06).
 * workingHourFr/To='HH:mm', 진행중 세션은 workingHourTo가 빈 문자열.
 * 카드 시각은 (prodPlanNo, 정규화 procName) 그룹의 MIN(Fr)/MAX(To) 집계.
 */
export type AtWorkTimeRow = {
  workSeq: number;
  prodPlanSeq: number;
  prodPlanNo: string;
  procTypeSeq: number | null;
  procTypeName: string;
  procSeq: number | null;
  procName: string;
  workingDate: string;
  workingHourFr: string;
  workingHourTo: string;
  totalWorkingHour: string;
  empName: string;
  workStatus: number;
};

/** 카드 텍스트 파싱 결과 (1줄=모델/품번/품명, 2줄=세부공정) */
export type AtParsedCard = {
  model: string;
  itemNo: string;
  itemName: string;
  /** AT_ 접두 제거 정규화 공정명 */
  procName: string;
  /** 원문 공정명 */
  rawProcName: string;
  /** live 카드의 시작시간 (없으면 '') */
  startTime: string;
  /** 표시용 문자열 — 추출 실패 시 "-" */
  workers: string;
  /** 표시용 문자열 — 추출 실패 시 "-" */
  hours: string;
  workerNames: string[];
};

/** 수량 병합 결과 (proc-status 매칭 성공 시) */
export type AtCardQuantity = {
  plannedQty: number;
  /** 플랜 레벨 실적수량 — 플랜 미매칭 시 null */
  actualQty: number | null;
  completedQty: number;
  statusName: string;
  procError: boolean;
  prodPlanNo: string;
};

/**
 * 공정 이력 상세 조회 키.
 * AT 카드 첫 줄은 `모델 / 품번 / 품명` 이라 호기(시리얼)가 없다 — 실측 2026-09-08:
 * AT 호기 21대의 SerialNo 가 전부 '0000' 이고 EH22 는 중복. 따라서 모델+시리얼로는
 * 특정할 수 없어, proc-status 가 들고 있는 계획 키를 카드에 실어 나른다.
 */
export type AtUnitKey = {
  prodPlanSeq: number;
  modelSeq: number;
  serialNo: string;
};

/** 병합 완료 카드 (위치 배치 + 수량) */
export type AtCard = AtParsedCard & {
  isLive: boolean;
  sourceKey: string;
  quantity: AtCardQuantity | null;
  /** 매칭된 공정 행의 ProcLocSeq — 미매칭 시 null */
  procLocSeq: number | null;
  /** 금일 첫 세션 시작 'HH:mm' (work-times 집계) — 미매칭 시 '' */
  todayStart: string;
  /** 금일 마지막 세션 종료 'HH:mm' — 진행중 세션 존재/미매칭 시 '' */
  todayEnd: string;
  /** 상세 이력 조회 키 — proc-status 미매칭 시 null (클릭 비활성) */
  unitKey: AtUnitKey | null;
};

export type AtSectionVM = {
  def: AtLocationDef;
  cards: AtCard[];
};

export type AtMergeCounts = {
  cardCount: number;
  liveCount: number;
  procRowCount: number;
  matchedCount: number;
  unmatchedCount: number;
};

export type AtMergeResult = {
  sections: AtSectionVM[];
  unmatched: AtCard[];
  counts: AtMergeCounts;
};
