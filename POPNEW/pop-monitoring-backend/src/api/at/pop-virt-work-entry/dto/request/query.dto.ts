import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const toInt = ({ value }: { value: unknown }) =>
  value === undefined || value === '' ? undefined : Number(value);

export class VirtOrdersQueryDto {
  @Transform(toInt) @IsInt() factUnit!: number;
  @Transform(toInt) @IsOptional() @IsInt() status?: number; // 미지정=OPEN(1)
  @IsOptional() @Matches(/^\d{8}$/) fromDate?: string;
  @IsOptional() @Matches(/^\d{8}$/) toDate?: string;
}

export class VirtProcsQueryDto {
  @Transform(toInt) @IsInt() virtOrderSeq!: number;
}

export class VirtWorkersQueryDto {
  @Transform(toInt) @IsInt() virtWorkSeq!: number;
}

export class TemplatesQueryDto {
  @Transform(toInt) @IsOptional() @IsInt() factUnit?: number;
  @IsOptional() @IsString() @MaxLength(100) keyword?: string;
}

export class TemplateProcsQueryDto {
  @Transform(toInt) @IsInt() templateSeq!: number;
}

export class ModelsQueryDto {
  @Transform(toInt) @IsOptional() @IsInt() factUnit?: number;
  @IsOptional() @IsString() @MaxLength(100) keyword?: string;
}

export class MapCandidatesQueryDto {
  @Transform(toInt) @IsInt() virtOrderSeq!: number;
  @Transform(toInt) @IsOptional() @IsInt() factUnit?: number;
  @IsOptional() @Matches(/^\d{8}$/) fromDate?: string;
  @IsOptional() @Matches(/^\d{8}$/) toDate?: string;
  @IsOptional() @IsString() @MaxLength(50) prodPlanNo?: string;
}
