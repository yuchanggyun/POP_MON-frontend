/**
 * POP 공정흐름진행관리(PgmSeq 2003810) DTO.
 * 스펙: docs/superpowers/specs/2026-07-07-pop-proc-flow-manage-web-design.md §2.2
 */
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';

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
