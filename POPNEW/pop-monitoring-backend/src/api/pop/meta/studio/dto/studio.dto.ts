import { BadRequestException } from '@nestjs/common';
import { RuleViolation } from '../../rules/template-rules';

export type PredecessorAction = 'keep' | 'retire';

const PREDECESSOR_ACTIONS = new Set<string>(['keep', 'retire']);

export interface ReviseDto {
  note: string | null;
  predecessorAction: PredecessorAction;
}

/**
 * revise 요청 본문 검증. predecessorAction은 기본값 없는 필수 필드(스펙 §5.2 구버전 수동 선택) —
 * 누락/유효하지 않은 값은 어떤 DB 접근보다 먼저 400으로 거부한다.
 */
export function validateReviseDto(input: unknown): ReviseDto {
  const r = (input ?? {}) as Record<string, unknown>;
  const action = r.predecessorAction;
  if (typeof action !== 'string' || !PREDECESSOR_ACTIONS.has(action)) {
    throw new BadRequestException(
      "predecessorAction: 'keep'|'retire' 중 하나가 필수입니다 (기본값 없음)",
    );
  }
  const note = r.note == null ? null : String(r.note);
  return { note, predecessorAction: action as PredecessorAction };
}

export interface StudioTemplateVersionEntry {
  templateSeq: number;
  templateName: string;
  version: number;
  status: string;
  sourceSeq: number | null;
  planCount: number;
  startedPlanCount: number;
}

/** 계보(RootSeq) 단위 그룹 — versions는 Version DESC(최신 우선). */
export interface StudioTemplateGroup {
  rootSeq: number;
  latestVersion: number;
  versions: StudioTemplateVersionEntry[];
}

export interface StudioDetailResult {
  items: Record<string, unknown>[];
  schedule: Record<string, unknown>[];
  violations: RuleViolation[];
}

export interface StudioReviseResult {
  newTemplateSeq: number;
  version: number;
}

/** 운영 .206 실측(2026-09-03 10:06): EVDM_TPDPOPTemplate.TemplateName nvarchar(100)·봉투(2003084/DataBlock1) NVARCHAR(200)
 *  → min 100, EVDM_TPDPOPTemplateVer.RevisionNote nvarchar(400). 초과분은 OPENXML이 조용히 절단하므로 여기서 400. */
export const TEMPLATE_NAME_MAX = 100;
export const REVISION_NOTE_MAX = 400;

export interface CloneDto {
  templateName: string;
  note: string | null;
}

/** clone 요청 본문 검증 — templateName 필수(trim 후 1~100자), note 선택(≤400자). 어떤 DB 접근보다 먼저 400. */
export function validateCloneDto(input: unknown): CloneDto {
  const r = (input ?? {}) as Record<string, unknown>;
  const raw = r.templateName;
  const templateName = typeof raw === 'string' ? raw.trim() : '';
  if (templateName === '') {
    throw new BadRequestException('templateName: 새 템플릿명은 필수입니다');
  }
  if (templateName.length > TEMPLATE_NAME_MAX) {
    throw new BadRequestException(`templateName: ${TEMPLATE_NAME_MAX}자 이하여야 합니다`);
  }
  const note = r.note == null ? null : String(r.note);
  if (note !== null && note.length > REVISION_NOTE_MAX) {
    throw new BadRequestException(`note: ${REVISION_NOTE_MAX}자 이하여야 합니다`);
  }
  return { templateName, note };
}

/** 복제 응답 — 개정과 동일 형태(newTemplateSeq, version=1). */
export type StudioCloneResult = StudioReviseResult;
