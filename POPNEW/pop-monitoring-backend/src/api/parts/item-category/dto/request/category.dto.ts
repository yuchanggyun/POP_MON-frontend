import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CategoryBodyDto {
  @IsString() @MaxLength(20) categoryCode!: string;
  @IsOptional() @IsString() @MaxLength(100) stockPolicy?: string;
  @IsOptional() @IsString() @MaxLength(50) riskLevel?: string;
  @IsOptional() @IsString() @MaxLength(50) lifeCycle?: string;
  @IsOptional() @IsString() @MaxLength(200) exampleAT?: string;
  @IsOptional() @IsString() @MaxLength(200) exampleDR?: string;
  @IsOptional() @IsString() @MaxLength(200) exampleCP?: string;
  @IsOptional() @IsString() @MaxLength(500) remark?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortSeq?: number;
  @IsOptional() @IsString() @MaxLength(1) isUse?: string; // '1'|'0'
}
