/**
 * 템플릿 버전 관리 DTO
 */

// ============================================================================
// Request DTOs
// ============================================================================

export class GetTemplateVersionsQueryDto {
  companySeq?: number;
  templateSeq: number;
}

export class GetTemplateItemsQueryDto {
  companySeq?: number;
  templateSeq: number;
  versionNo?: number; // null이면 최신 활성 버전
}

export class CreateTemplateVersionDto {
  companySeq?: number;
  templateSeq: number;
  versionName?: string;
  effectiveDate?: string; // YYYYMMDD
  createUserSeq: number;
  remark?: string;
}

export class ActivateTemplateVersionDto {
  companySeq?: number;
  templateSeq: number;
  versionNo: number;
  approveUserSeq: number;
}

// ============================================================================
// Response DTOs
// ============================================================================

export class TemplateVersionResponseDto {
  companySeq: number;
  templateSeq: number;
  versionNo: number;
  versionName: string | null;
  effectiveDate: string;
  status: 'A' | 'I' | 'D';
  statusName: string;
  createUserSeq: number;
  createDateTime: Date;
  approveUserSeq: number | null;
  approveDateTime: Date | null;
  remark: string | null;
  itemCount: number;
  usedInProdPlanCount: number;
}

export class TemplateItemResponseDto {
  companySeq: number;
  templateSeq: number;
  versionNo: number;
  serl: number;
  procTypeSeq: number;
  procTypeName: string | null;
  procNo: number;
  isLastProc: string;
  toProcNo: number;
  versionName: string | null;
  effectiveDate: string;
}

export class CreateTemplateVersionResponseDto {
  success: boolean;
  newVersionNo: number;
  message: string;
}

// ============================================================================
// DB DTOs (Internal)
// ============================================================================

export interface TemplateVersionDbDto {
  CompanySeq: number;
  TemplateSeq: number;
  VersionNo: number;
  VersionName: string | null;
  EffectiveDate: string;
  Status: string;
  CreateUserSeq: number;
  CreateDateTime: Date;
  ApproveUserSeq: number | null;
  ApproveDateTime: Date | null;
  Remark: string | null;
  ItemCount?: number;
  UsedInProdPlanCount?: number;
}

export interface TemplateItemDbDto {
  CompanySeq: number;
  TemplateSeq: number;
  VersionNo: number;
  Serl: number;
  ProcTypeSeq: number;
  ProcTypeName: string | null;
  ProcNo: number;
  IsLastProc: string;
  ToProcNo: number;
  VersionName: string | null;
  EffectiveDate: string;
}

export interface ActiveVersionDbDto {
  VersionNo: number;
}
