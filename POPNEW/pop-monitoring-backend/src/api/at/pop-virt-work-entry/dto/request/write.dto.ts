import { Type } from 'class-transformer';
import {
  IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, MaxLength,
} from 'class-validator';

export class VirtIssueDto {
  @IsIn([2, 3, 4]) @IsInt() factUnit!: number;
  @IsInt() modelSeq!: number;
  @IsInt() templateSeq!: number;
  @IsOptional() @IsString() @MaxLength(50) serialNo?: string;
  @IsOptional() @IsInt() itemSeq?: number;
  @IsOptional() @IsNumber() plannedQty?: number;
  @IsOptional() @Matches(/^\d{8}$/) srtDate?: string;
  @IsOptional() @Matches(/^\d{8}$/) endDate?: string;
  @IsOptional() @IsString() @MaxLength(200) remark?: string;
  @IsInt() userSeq!: number;
}

export class VirtCancelDto {
  @IsInt() virtOrderSeq!: number;
  @IsInt() userSeq!: number;
}

export class VirtWorkSaveDto {
  @IsIn(['start', 'end', 'stop', 'delete']) action!: 'start' | 'end' | 'stop' | 'delete';
  @IsInt() virtOrderSeq!: number;
  @IsOptional() @IsInt() virtWorkSeq?: number; // start 외 필수 (service에서 검증)
  @IsOptional() @IsInt() procTypeSeq?: number; // start 필수
  @IsOptional() @IsInt() procSeq?: number;     // start 필수
  @IsOptional() @IsInt() stopType?: number;    // stop 시
  @IsOptional() @IsArray() @IsInt({ each: true }) @Type(() => Number) empSeqs?: number[]; // start 시 투입 작업자
  @IsOptional() @IsNumber() actualQty?: number; // end 시
  @IsInt() userSeq!: number;
}

export class VirtWorkerSaveDto {
  @IsIn(['qty', 'time']) action!: 'qty' | 'time';
  @IsInt() virtWorkSeq!: number;
  @IsInt() workSerl!: number;
  @IsInt() empSeq!: number;
  @IsInt() empSerl!: number;
  @IsOptional() @IsNumber() actualQty?: number;
  @IsOptional() @Matches(/^\d{4}$/) workingHourFr?: string;
  @IsOptional() @Matches(/^\d{4}$/) workingHourTo?: string;
  @IsInt() userSeq!: number;
}

export class VirtMapDto {
  @IsInt() virtOrderSeq!: number;
  @IsInt() prodPlanSeq!: number;
  @IsInt() popProcSeq!: number;
  @IsInt() userSeq!: number;
}
