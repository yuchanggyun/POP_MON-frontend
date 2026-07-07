/**
 * POP 공정흐름진행관리(PgmSeq 2003810) DTO.
 * 스펙: docs/superpowers/specs/2026-07-07-pop-proc-flow-manage-web-design.md §2.2
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';

/** GET /proc-flow-plans — 생산계획(SS1). SP 실사용 필터는 FactUnit뿐 (스펙 §1.3) */
export class PopProcFlowPlansQueryDto {
  @ApiProperty({ description: '생산사업장 (필수, CPT=2)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factUnit!: number;
}

/** GET /proc-flow-entries — 실적입력(SS2). SS1 선택행의 ProdPlanNo 필수 (스펙 §1.7) */
export class PopProcFlowEntriesQueryDto {
  @ApiProperty({ description: '생산사업장 (필수)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factUnit!: number;

  @ApiProperty({ description: '생산계획번호 (SS1 선택행)' })
  @IsString()
  @IsNotEmpty()
  prodPlanNo!: string;
}

/** 실적입력 행 (EVDM_TPDPOPProcTypeChkInfo 키 + 저장 4컬럼) */
export class PopProcFlowChkRowDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  prodPlanSeq!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  templateSeq!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  procTypeSeq!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  modelSeq!: number;

  @ApiProperty()
  @IsString()
  serialNo!: string;

  @ApiPropertyOptional({ description: '지연사유' })
  @IsOptional()
  @IsString()
  workingIssue?: string;

  @ApiPropertyOptional({ description: '비고' })
  @IsOptional()
  @IsString()
  remark?: string;

  @ApiPropertyOptional({ description: "완료일 'YYYYMMDD' — 토글 시 원행 값 재전송(스펙 §1.6 함정②)" })
  @IsOptional()
  @Matches(/^(\d{8})?$/, { message: 'completeDate는 YYYYMMDD 8자리 또는 빈 값이어야 합니다' })
  completeDate?: string;

  @ApiProperty({ enum: ['0', '1'] })
  @IsIn(['0', '1'])
  completeYN!: '0' | '1';
}

/** POST /proc-flow-chk-save — 일괄 저장 (WorkingTag A, SP가 A/U 재판정) */
export class PopProcFlowChkSaveDto {
  @ApiProperty({ type: [PopProcFlowChkRowDto] })
  @ValidateNested({ each: true })
  @Type(() => PopProcFlowChkRowDto)
  @ArrayMinSize(1)
  rows!: PopProcFlowChkRowDto[];
}

/** POST /proc-flow-chk-toggle — 완료/해제 단건 토글 (WorkingTag U + SaveType Indv) */
export class PopProcFlowChkToggleDto {
  @ApiProperty({ type: PopProcFlowChkRowDto })
  @ValidateNested()
  @Type(() => PopProcFlowChkRowDto)
  row!: PopProcFlowChkRowDto;
}

/** POST /proc-flow-chk-delete — 선택 행 삭제 (WorkingTag D만 봉투에 적재) */
export class PopProcFlowChkDeleteDto {
  @ApiProperty({ type: [PopProcFlowChkRowDto] })
  @ValidateNested({ each: true })
  @Type(() => PopProcFlowChkRowDto)
  @ArrayMinSize(1)
  rows!: PopProcFlowChkRowDto[];
}
