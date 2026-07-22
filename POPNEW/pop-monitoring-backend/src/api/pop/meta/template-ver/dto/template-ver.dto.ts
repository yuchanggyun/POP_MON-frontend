/**
 * TemplateVer/TemplateApply 사이드카 DTO.
 * 테이블은 DDL 게이트 대기 중(미생성, Task 2 작성 시점 기준) — 컬럼 계약은 스펙 확정본을 따른다.
 *
 * EVDM_TPDPOPTemplateVer(VerSeq int IDENTITY PK, CompanySeq int, TemplateSeq int, RootSeq int,
 *   Version int, SourceSeq int NULL, Status nchar(2) 'D'|'A'|'R', RevisionNote nvarchar(400) NULL,
 *   LastUserSeq int, LastDateTime datetime default GETDATE())
 * EVDM_TPDPOPTemplateApply(ApplySeq int IDENTITY PK, CompanySeq int, ProdPlanSeq int, PoPProcSeq int,
 *   FromTemplateSeq int, ToTemplateSeq int, KeptSteps int, ReplacedSteps int, AddedSteps int,
 *   LastUserSeq int, LastDateTime datetime default GETDATE())
 */

/** insertVer가 쓸 수 있는 초기 상태 — D(초안)/A(활성). R(폐기)은 updateStatus 경유만 허용. */
export type TemplateVerInsertStatus = 'D' | 'A';

/** updateStatus가 전이시킬 수 있는 상태 — A(활성화)/R(폐기). */
export type TemplateVerUpdateStatus = 'A' | 'R';

export type TemplateVerStatus = TemplateVerInsertStatus | 'R';

export interface TemplateVerRow {
  VerSeq: number;
  CompanySeq: number;
  TemplateSeq: number;
  RootSeq: number;
  Version: number;
  SourceSeq: number | null;
  Status: TemplateVerStatus;
  RevisionNote: string | null;
}

export interface InsertVerParams {
  templateSeq: number;
  rootSeq: number;
  version: number;
  sourceSeq: number | null;
  status: TemplateVerInsertStatus;
  note: string | null;
  userSeq: number;
}

export interface InsertApplyParams {
  prodPlanSeq: number;
  popProcSeq: number;
  fromTemplateSeq: number;
  toTemplateSeq: number;
  kept: number;
  replaced: number;
  added: number;
  userSeq: number;
}
