import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches } from 'class-validator';
import { OUTSRC_SLUGS } from '../outsrc.profiles';

const toInt = ({ value }: { value: unknown }) =>
  value === undefined || value === '' ? undefined : Number(value);

/**
 * 사내 로그인 사용자가 어느 외주 화면을 보는지 알리는 값.
 *
 * ★ 외주 단말 세션에서는 **무시된다** — 그쪽은 세션이 정본이다.
 *   등재된 8종만 허용하므로 임의 값으로 다른 구역을 열 수 없다.
 */
const SLUG_FIELD = OUTSRC_SLUGS;

/**
 * 외주 화면의 조회 입력.
 *
 * ★ `factUnit`·`procLocSeq`·`vendorKey` 는 **여기에 두지 않는다.**
 *   전부 서버 상수 또는 세션에서 온다 — 필드가 있으면 언젠가 쓰이고,
 *   그 순간 외주 화면이 자기 구역 밖을 조회할 수 있게 된다.
 */
export class OutsrcVirtOrdersQueryDto {
  /** 사내 로그인 사용자용 화면 식별자. 외주 세션에서는 무시된다. */
  @IsOptional() @IsIn(SLUG_FIELD as unknown as string[]) slug?: string;
  /** 미지정=OPEN(1) */
  @Transform(toInt) @IsOptional() @IsInt() status?: number;
  @IsOptional() @Matches(/^\d{8}$/) fromDate?: string;
  @IsOptional() @Matches(/^\d{8}$/) toDate?: string;
}

export class OutsrcVirtProcsQueryDto {
  /** 사내 로그인 사용자용 화면 식별자. 외주 세션에서는 무시된다. */
  @IsOptional() @IsIn(SLUG_FIELD as unknown as string[]) slug?: string;
  @Transform(toInt) @IsInt() virtOrderSeq!: number;
}

export class OutsrcVirtWorkersQueryDto {
  /** 사내 로그인 사용자용 화면 식별자. 외주 세션에서는 무시된다. */
  @IsOptional() @IsIn(SLUG_FIELD as unknown as string[]) slug?: string;
  @Transform(toInt) @IsInt() virtWorkSeq!: number;
}

/** 현황 조회 — 구역은 서버 상수이므로 받지 않는다. */
export class OutsrcStatusQueryDto {
  /** 사내 로그인 사용자용 화면 식별자. 외주 세션에서는 무시된다. */
  @IsOptional() @IsIn(SLUG_FIELD as unknown as string[]) slug?: string;
  /** 미지정=OPEN(1) */
  @Transform(toInt) @IsOptional() @IsInt() status?: number;
}
