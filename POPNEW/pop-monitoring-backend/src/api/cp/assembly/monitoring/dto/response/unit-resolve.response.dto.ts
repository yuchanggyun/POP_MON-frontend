import { ApiProperty } from '@nestjs/swagger';

/** 상세조회(units/detail)에 필요한 키 */
export class MonitoringUnitResolveResponseDto {
  @ApiProperty({ type: Number })
  prodPlanSeq!: number;

  @ApiProperty({ type: String })
  prodPlanNo!: string;

  @ApiProperty({ type: Number })
  modelSeq!: number;

  @ApiProperty({ type: String })
  modelName!: string;

  @ApiProperty({ type: String })
  serialNo!: string;

  @ApiProperty({ type: Number })
  factUnit!: number;
}
