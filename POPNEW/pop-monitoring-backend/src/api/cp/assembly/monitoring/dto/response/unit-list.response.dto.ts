import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class MonitoringUnitListResponseDto {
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

  @ApiProperty({ type: String })
  prodPlanMonth!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  recentWorkingDate?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  specSeq?: number | null;
}
