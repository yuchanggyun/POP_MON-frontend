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
