import { BadRequestException } from '@nestjs/common';

/**
 * 재적용(Task 6) DTO/행 계약.
 * 실측 근거: docs/pop-meta-improve/probe-apply-basedate.md (.206, 2026-07-22)
 * - EVDM_TPDPOPDailyProdPlan PK = (CompanySeq, PoPProcSeq, PoPProcSerl, ProdPlanSeq)
 * - 날짜류 컬럼은 nchar(16) — 조회 SQL에서 RTRIM 필수
 */

export interface ApplyStepDiff {
  kind: 'keep' | 'replace' | 'add' | 'drop';
  procTypeSeq: number;
  procSeq: number;
  templatProcNo: string;
  procName?: string;
  oldSrtDate?: string;
  newSrtDate?: string;
  popProcSerl?: number;
}

export interface ApplyPreview {
  baseDate: string;
  fromTemplateSeq: number;
  toTemplateSeq: number;
  kept: number;
  replaced: number;
  added: number;
  dropped: number;
  steps: ApplyStepDiff[];
}

export interface ApplyResult extends ApplyPreview {
  applySeq: number;
}

/** preview 쿼리·execute body 공통 키. */
export interface ApplyKeysDto {
  prodPlanSeq: number;
  popProcSeq: number;
  toTemplateSeq: number;
}

export function validateApplyKeys(body: unknown): ApplyKeysDto {
  const b = (body ?? {}) as Record<string, unknown>;
  const toInt = (name: string): number => {
    const v = Number(b[name]);
    if (!Number.isInteger(v) || v <= 0) {
      throw new BadRequestException(`${name}은(는) 양의 정수여야 합니다 — 입력값: ${String(b[name])}`);
    }
    return v;
  };
  return {
    prodPlanSeq: toInt('prodPlanSeq'),
    popProcSeq: toInt('popProcSeq'),
    toTemplateSeq: toInt('toTemplateSeq'),
  };
}

/** 현행 계획 스텝 행 (구템플릿 일정 LEFT JOIN + DailyWork EXISTS 시작 판정 포함). */
export interface PlanStepRow {
  PoPProcSerl: number;
  TemplateSeq: number;
  TemplatProcNo: string;
  TemplatToProcNo: string | null;
  ProcTypeSeq: number;
  ProcTypeProcNo: string;
  ProcTypeToProcNo: string | null;
  ProcSeq: number;
  ProcLocSeq: number | null;
  SrtDate: string;
  SrtTime: string;
  EndDate: string;
  EndTime: string;
  ItemClassSeq: number | null;
  ModelSeq: number | null;
  SerialNo: string | null;
  WorkOrderSeq: number | null;
  ProcName: string | null;
  /** 구템플릿(TemplatePlan) 조인 성립 시 WorkStrDay — 기준일 역산용. 미성립이면 null. */
  OldWorkStrDay: string | null;
  Started: 0 | 1;
}

/** 새 템플릿 일정 원시 행 — 오염값(R2) 선검증용(조인 없이 TemplatePlan만). */
export interface TemplateScheduleRow {
  TemplatProcNo: string;
  ProcTypeSeq: number;
  ProcTypeProcNo: string;
  ProcSeq: number;
  WorkStrDay: string;
  WorkEndDay: string;
  WorkerQty: number | null;
}

/** 새 템플릿 스텝 행 — AllSave #TMP_Template 조인 충실 이식(Item·ProcTypeItem·BaseProcess·LocationProc 디폴트). */
export interface TemplateStepRow {
  TemplatProcNo: string;
  TemplatToProcNo: string | null;
  ProcTypeSeq: number;
  ProcTypeProcNo: string;
  ProcTypeToProcNo: string | null;
  ProcSeq: number;
  ProcLocSeq: number | null;
  ProcName: string | null;
  WorkStrDay: string;
  WorkStrTime: string;
  WorkEndDay: string;
  WorkEndTime: string;
}

/** targets 응답 행. */
export interface ApplyTargetEntry {
  popProcSeq: number;
  prodPlanSeq: number;
  templateSeq: number;
  templateName: string;
  rootSeq: number;
  version: number;
  latestTemplateSeq: number;
  latestVersion: number;
  steps: number;
  startedSteps: number;
  unstartedSteps: number;
  minSrtDate: string;
  maxEndDate: string;
}

/** execute가 INSERT할 계획행 (실측 24컬럼 계약 중 값 지정분). */
export interface InsertPlanStep {
  poPProcSerl: number;
  templateSeq: number;
  templatProcNo: string;
  templatToProcNo: string | null;
  procTypeSeq: number;
  procTypeProcNo: string;
  procTypeToProcNo: string | null;
  procSeq: number;
  procLocSeq: number | null;
  srtDate: string;
  srtTime: string;
  endDate: string;
  endTime: string;
  itemClassSeq: number | null;
  modelSeq: number | null;
  serialNo: string | null;
}

/** Change 이력 INSERT 행 — evdm_SPDPOPProcPlanResultChkProcUpdate 25컬럼 계약 이식. */
export interface InsertChangeStep {
  poPProcSerl: number;
  templateSeq: number;
  templatProcNo: string;
  templatToProcNo: string | null;
  procTypeSeq: number;
  procTypeProcNo: string;
  procTypeToProcNo: string | null;
  procSeq: number;
  procLocSeq: number | null;
  prevProcLocSeq: number | null;
  srtDate: string;
  srtTime: string;
  endDate: string;
  endTime: string;
  prevSrtDate: string;
  prevSrtTime: string;
  prevEndDate: string;
  prevEndTime: string;
}

/** 사후 검증용 최소 행. */
export interface PlanKeyRow {
  PoPProcSerl: number;
  TemplateSeq: number;
  SrtDate: string;
  EndDate: string;
}
