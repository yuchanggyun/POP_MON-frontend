import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';

/** NCHAR 컬럼 후행 공백 제거 (DB 왕복 값 재전송 대응) */
const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
import {
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
  ArrayMinSize,
  ArrayMaxSize,
} from 'class-validator';

/** SS3 공정 행 컨텍스트 (Lua SetDataColFill 대상 필드) */
export class PopProcContextDto {
  @ApiProperty({ example: 4 })
  @Type(() => Number)
  @IsInt()
  factUnit!: number;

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

  @ApiProperty()
  @IsString()
  @MaxLength(50)
  procName!: string;

  @ApiProperty({ description: '기존 실적코드 (미시작=0)' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  workSeq!: number;

  @ApiPropertyOptional({ description: '실적수량 (SS3 편집값)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  actualQty?: number;
}

/** SS4(선택 작업자) 행 */
export class PopWorkerDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  empSeq!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  deptSeq!: number;

  @ApiProperty()
  @IsString()
  @MaxLength(20)
  empName!: string;
}

/** POST /work-save — 원화면 Btn_Start(시작)/Btn_End(종료) */
export class PopWorkSaveDto {
  @ApiProperty({ enum: ['start', 'end'] })
  @IsIn(['start', 'end'])
  action!: 'start' | 'end';

  @ApiProperty({ type: PopProcContextDto })
  @Type(() => PopProcContextDto)
  @ValidateNested()
  proc!: PopProcContextDto;

  @ApiPropertyOptional({
    type: [PopWorkerDto],
    description: 'start 시 투입할 작업자 (SS2 체크)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @Type(() => PopWorkerDto)
  @ValidateNested({ each: true })
  workers?: PopWorkerDto[];
}

/** SS5(투입 작업자) 행 키 */
export class PopProcWorkerKeyDto {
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

  @ApiPropertyOptional({ description: 'YYYYMMDD' })
  @IsOptional()
  @trim()
  @Matches(/^\d{8}$/)
  workingDate?: string;

  @ApiPropertyOptional({ description: 'HH:MM' })
  @IsOptional()
  @trim()
  @Matches(/^\d{1,2}:\d{2}$/)
  workingHourFr?: string;

  @ApiPropertyOptional({ description: 'HH:MM' })
  @IsOptional()
  @trim()
  @Matches(/^\d{1,2}:\d{2}$/)
  workingHourTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  actualQty?: number;
}

/** POST /worker-delete — 원화면 Btn_Del(실적삭제, State='Del') */
export class PopWorkerDeleteDto {
  @ApiProperty({ type: PopProcContextDto })
  @Type(() => PopProcContextDto)
  @ValidateNested()
  proc!: PopProcContextDto;

  @ApiProperty({ type: [PopProcWorkerKeyDto], description: 'SS5 체크 행' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @Type(() => PopProcWorkerKeyDto)
  @ValidateNested({ each: true })
  workers!: PopProcWorkerKeyDto[];
}
