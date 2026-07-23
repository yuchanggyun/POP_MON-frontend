import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * GET /rows — 브리프 D표 조회조건.
 * WorkingENDDate(지정년월)/SpecSeq(사양구조)/fltProdPlanSeq는 브리프 H.1(b)(c) dead
 * parameter(최종 출력 경로 미반영 확정) — 게이트 결정에 따라 UI/DTO에 만들지 않는다.
 */
export class StdWorktimeQueryDto {
  @ApiProperty({
    type: Number,
    description:
      '생산사업장 (FactUnit) — 브리프 H.1: 0=전체 전송 시 사실상 0건 유발, 필수값으로 취급',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factUnit!: number;

  @ApiPropertyOptional({ type: Number, description: '기종 (ModelSeq, 0/생략=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  modelSeq?: number;

  @ApiPropertyOptional({ type: String, description: '호기 (SerialNo, 생략=전체)' })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  serialNo?: string;
}
