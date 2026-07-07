import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class PopInRateQueryDto {
  @ApiPropertyOptional({
    type: Number,
    description:
      '생산사업장 FactUnit (_TDAFactUnit, 기본 3=특장). 원SP처럼 미존재 값이면 0건.',
    example: 3,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factUnit?: number = 3;

  @ApiPropertyOptional({
    type: Number,
    description: '사양구조 SpecSeq (_TDAUMinor, 0 = 전체)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  specSeq?: number = 0;

  @ApiPropertyOptional({
    type: Number,
    description: '기종 ModelSeq (_TDAUMinor, 0 = 전체)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  modelSeq?: number = 0;

  @ApiPropertyOptional({
    type: String,
    description: "호기 SerialNo (원SP와 동일한 정확 일치, '' = 전체)",
    example: '#0128',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  serialNo?: string = '';
}
