import { ApiProperty } from '@nestjs/swagger';
import { AtCarryoverSummaryDto } from '../../../at/assembly/monitoring/dto/response';
import type { Division } from '../division.util';
import type { WaitingCardDto } from '../waiting.util';

export class MonitorWaitingLocationDto {
  @ApiProperty() procLocSeq!: number;
  @ApiProperty() procLocName!: string;
  @ApiProperty({ enum: ['fab', 'asm', 'unknown'] }) division!: Division;
}

export class MonitorWaitingCardDto implements WaitingCardDto {
  @ApiProperty() prodPlanSeq!: number;
  @ApiProperty() prodPlanNo!: string;
  @ApiProperty() modelName!: string;
  @ApiProperty() serialNo!: string;
  @ApiProperty() itemName!: string;
  @ApiProperty() procLocSeq!: number;
  @ApiProperty({ type: Number, nullable: true }) procSeq!: number | null;
  @ApiProperty() procName!: string;
  @ApiProperty() workStatusName!: string;
  @ApiProperty() procError!: boolean;
  @ApiProperty() plannedQty!: number;
  @ApiProperty() completedQty!: number;
  @ApiProperty({ type: String, nullable: true }) lastWorkDate!: string | null;
  @ApiProperty({ type: String, nullable: true }) lastWorkProcName!: string | null;
  @ApiProperty({ type: String, nullable: true }) startDate!: string | null;
  @ApiProperty({ type: Number, nullable: true }) waitingDays!: number | null;
}

export class MonitorWaitingResponseDto {
  @ApiProperty() factUnit!: number;
  @ApiProperty() generatedAt!: string;
  @ApiProperty({ type: [MonitorWaitingLocationDto] })
  locations!: MonitorWaitingLocationDto[];
  @ApiProperty({ type: [MonitorWaitingCardDto] })
  cards!: MonitorWaitingCardDto[];
  @ApiProperty({ type: AtCarryoverSummaryDto, nullable: true })
  carryover!: AtCarryoverSummaryDto | null;
}
