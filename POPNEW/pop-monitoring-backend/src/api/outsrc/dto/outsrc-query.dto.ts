import { Transform } from 'class-transformer';
import { IsInt, IsOptional, Matches } from 'class-validator';

const toInt = ({ value }: { value: unknown }) =>
  value === undefined || value === '' ? undefined : Number(value);

/**
 * 외주 화면의 조회 입력.
 *
 * ★ `factUnit`·`procLocSeq`·`vendorKey` 는 **여기에 두지 않는다.**
 *   전부 서버 상수 또는 세션에서 온다 — 필드가 있으면 언젠가 쓰이고,
 *   그 순간 외주 화면이 자기 구역 밖을 조회할 수 있게 된다.
 */
export class OutsrcVirtOrdersQueryDto {
  /** 미지정=OPEN(1) */
  @Transform(toInt) @IsOptional() @IsInt() status?: number;
  @IsOptional() @Matches(/^\d{8}$/) fromDate?: string;
  @IsOptional() @Matches(/^\d{8}$/) toDate?: string;
}

export class OutsrcVirtProcsQueryDto {
  @Transform(toInt) @IsInt() virtOrderSeq!: number;
}

export class OutsrcVirtWorkersQueryDto {
  @Transform(toInt) @IsInt() virtWorkSeq!: number;
}

/** 현황 조회 — 구역은 서버 상수이므로 받지 않는다. */
export class OutsrcStatusQueryDto {
  /** 미지정=OPEN(1) */
  @Transform(toInt) @IsOptional() @IsInt() status?: number;
}
