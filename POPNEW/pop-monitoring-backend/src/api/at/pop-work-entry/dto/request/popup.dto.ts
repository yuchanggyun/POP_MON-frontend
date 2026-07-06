import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PopProcContextDto, PopProcWorkerKeyDto } from './write.dto';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** GET /proc-error-history — evdm_SPDPOPProcErrorQuery (키 4종, 다중 행) */
export class PopProcErrorHistoryQueryDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  workSeq!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  workSerl!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  empSeq!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  empSerl!: number;
}

/** POST /proc-error — 팝업 2003747 발생 등록 (Check→Save [+작업중단]) */
export class PopProcErrorSaveDto {
  @ApiProperty({ type: PopProcContextDto })
  @Type(() => PopProcContextDto)
  @ValidateNested()
  proc!: PopProcContextDto;

  @ApiProperty({ type: [PopProcWorkerKeyDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @Type(() => PopProcWorkerKeyDto)
  @ValidateNested({ each: true })
  workers!: PopProcWorkerKeyDto[];

  @ApiProperty({ description: 'StopType (2000293001~003, 해제 2000293004 금지)' })
  @Type(() => Number)
  @IsIn([2000293001, 2000293002, 2000293003])
  stopType!: number;

  @ApiPropertyOptional({ description: '공정이상 발생사유' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  stopRemark?: string;

  @ApiPropertyOptional({ description: '비고' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  remark?: string;

  @ApiProperty({ description: 'true=작업중단 동반(notSave=0), false=이상만(notSave=1)' })
  @IsBoolean()
  withWorkStop!: boolean;
}

/** POST /proc-error-cancel — 해제 (ProcErrorCancel='1' 경로) */
export class PopProcErrorCancelDto {
  @ApiProperty({ type: PopProcContextDto })
  @Type(() => PopProcContextDto)
  @ValidateNested()
  proc!: PopProcContextDto;

  @ApiProperty({ type: [PopProcWorkerKeyDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @Type(() => PopProcWorkerKeyDto)
  @ValidateNested({ each: true })
  workers!: PopProcWorkerKeyDto[];
}

/** GET /worker-info — evdm_SPDPOPWorkerInfoQry (시간수정 단건) */
export class PopWorkerInfoQueryDto extends PopProcErrorHistoryQueryDto {}

/** POST /worker-time — 팝업 2003750 수정하기 (State='Edit') */
export class PopWorkerTimeSaveDto {
  @ApiProperty({ type: PopProcContextDto })
  @Type(() => PopProcContextDto)
  @ValidateNested()
  proc!: PopProcContextDto;

  @ApiProperty({ type: PopProcWorkerKeyDto })
  @Type(() => PopProcWorkerKeyDto)
  @ValidateNested()
  worker!: PopProcWorkerKeyDto;

  @ApiProperty({ description: 'HH:MM' })
  @trim()
  @Matches(/^\d{1,2}:\d{2}$/)
  workingHourFr!: string;

  @ApiPropertyOptional({ description: 'HH:MM (진행중 작업은 빈값)' })
  @IsOptional()
  @trim()
  @Matches(/^(\d{1,2}:\d{2})?$/)
  workingHourTo?: string;

  @ApiPropertyOptional({ description: 'HH:MM' })
  @IsOptional()
  @trim()
  @Matches(/^(\d{1,2}:\d{2})?$/)
  totalWorkingHour?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  actualQty?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  workingIssue?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  remark?: string;
}

/** GET /downtime-init — evdm_SPDPOPDownTimeinitQuery */
export class PopDownTimeInitQueryDto {
  @ApiPropertyOptional({ description: '생산사업장 (기본 4=ATT)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  factUnit?: number;
}

/** POST /downtime — 팝업 2003806 비가동 등록 (4단 체인) */
export class PopDownTimeSaveDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  factUnit!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  poPProcSeq!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  prodPlanSeq!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  procTypeSeq!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  procSeq!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  modelSeq?: number;

  @ApiProperty({ description: 'YYYYMMDD (기본 당일)' })
  @trim()
  @Matches(/^\d{8}$/)
  workingDate!: string;

  @ApiProperty({ description: 'HH:MM' })
  @trim()
  @Matches(/^\d{1,2}:\d{2}$/)
  workingHourFr!: string;

  @ApiPropertyOptional({ description: 'HH:MM (빈값 허용 — 진행형 비가동)' })
  @IsOptional()
  @trim()
  @Matches(/^(\d{1,2}:\d{2})?$/)
  workingHourTo?: string;

  @ApiPropertyOptional({ description: 'HH:MM' })
  @IsOptional()
  @trim()
  @Matches(/^(\d{1,2}:\d{2})?$/)
  totalWorkingHour?: string;

  @ApiProperty({ description: '작업내용(비가동사유)' })
  @IsString()
  @MaxLength(200)
  workingIssue!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  remark?: string;

  @ApiProperty({ type: () => [Object], description: '작업자 [{empSeq, deptSeq, empName}]' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  workers!: { empSeq: number; deptSeq: number; empName: string }[];
}

/* ---------------- 멀티작업관리 (2003759) ---------------- */

/** GET /multi/list — evdm_SPDNewPOPDailyMultiWorkerListQuery */
export class PopMultiListQueryDto {
  @ApiPropertyOptional({ description: '생산사업장 (기본 4)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  factUnit?: number;

  @ApiPropertyOptional({ description: '멀티작업진행일 From YYYYMMDD' })
  @IsOptional()
  @trim()
  @Matches(/^\d{8}$/)
  workingDateFr?: string;

  @ApiPropertyOptional({ description: '멀티작업진행일 To YYYYMMDD' })
  @IsOptional()
  @trim()
  @Matches(/^\d{8}$/)
  workingDateTo?: string;

  @ApiPropertyOptional({ description: '작업자명 (부분일치)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  empName?: string;

  @ApiPropertyOptional({ description: "'1'=진행중+중단만" })
  @IsOptional()
  @IsIn(['0', '1'])
  runOnly?: string;
}

/** GET /multi/prod-plans — evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery */
export class PopMultiProdPlansQueryDto {
  @ApiPropertyOptional({ description: '생산사업장 (기본 4)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  factUnit?: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  procLocSeq!: number;

  @ApiProperty({ description: 'YYYYMMDD' })
  @trim()
  @Matches(/^\d{8}$/)
  startDate!: string;

  @ApiProperty({ description: 'YYYYMMDD' })
  @trim()
  @Matches(/^\d{8}$/)
  endDate!: string;
}

/** GET /multi/procs — evdm_SPDPOPDailyMultiWorkProcQuery */
export class PopMultiProcsQueryDto {
  @ApiPropertyOptional({ description: '생산사업장 (기본 4)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  factUnit?: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  procLocSeq!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  prodPlanSeq!: number;
}

/** 멀티작업 행 (시작/중단/종료/수정/삭제 공용 키 필드) */
export class PopMultiRowDto {
  @ApiProperty({ description: '생산사업장' })
  @Type(() => Number)
  @IsInt()
  factUnit!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  multiWorkSeq?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  multiWorkSerl?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  workSeq?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  workSerl?: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  empSeq!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  empSerl?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  deptSeq?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  empName?: string;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  prodPlanSeq!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  poPProcSeq!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  procTypeSeq!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  procSeq!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  procName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  actualQty?: number;

  @ApiPropertyOptional({ description: '시작 시 신규행 작업일자 YYYYMMDD' })
  @IsOptional()
  @trim()
  @Matches(/^\d{8}$/)
  workingDate?: string;
}

/** POST /multi/action — 멀티작업 시작/중단/종료/실적수정/그룹삭제 */
export class PopMultiActionDto {
  @ApiProperty({ enum: ['start', 'stop', 'end', 'qtyUpdate', 'delete'] })
  @IsIn(['start', 'stop', 'end', 'qtyUpdate', 'delete'])
  action!: 'start' | 'stop' | 'end' | 'qtyUpdate' | 'delete';

  @ApiProperty({ type: [PopMultiRowDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @Type(() => PopMultiRowDto)
  @ValidateNested({ each: true })
  rows!: PopMultiRowDto[];
}
