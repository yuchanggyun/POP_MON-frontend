import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class MonitoringOverviewItemResponseDto {
  @ApiProperty({ type: String })
  model!: string;

  @ApiProperty({ type: String })
  serialNo!: string;

  @ApiProperty({ type: String })
  processName!: string;

  @ApiProperty({ type: String })
  startTime!: string;

  @ApiProperty({ type: Number })
  workerCount!: number;

  @ApiProperty({ type: Number })
  inputHours!: number;

  @ApiProperty({ type: [String] })
  workers!: string[];

  @ApiPropertyOptional({ type: String })
  status?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  endTime?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  waitingDays?: number | null;
}

export class MonitoringOverviewResponseDto {
  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  driveUnitAssembly!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  corePumpAssembly!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  legAssembly!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  chassisModification!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  mainAssembly!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  chassisMount!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  boomAssembly!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  boomMount!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  test!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  accessory!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  finalInspection!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  confirmInspection!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  painting!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  body!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  electric!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  ladder!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  turntable!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  waterPump!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  breakerAssembly!: MonitoringOverviewItemResponseDto[];

  @ApiProperty({ type: [MonitoringOverviewItemResponseDto] })
  idle!: MonitoringOverviewItemResponseDto[];
}
