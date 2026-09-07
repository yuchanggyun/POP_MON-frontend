import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional } from 'class-validator';
import { OUTSRC_SLUGS } from '../outsrc.profiles';

/**
 * 외주 실적 쓰기 입력.
 *
 * ★ 원본 `VirtWorkSaveDto` 와 의도적으로 다르다. 없는 필드가 이 설계의 핵심이다:
 *   · `empSeqs`  — 서버가 업체 슬롯을 자동 배정한다. 두면 외주가 **실제 사원 번호**를
 *                  보내 사내 직원을 작업중으로 묶어버릴 수 있다(DoS).
 *   · `userSeq`  — 세션에서 주입한다. body 로 받으면 감사 기록이 위조 가능해진다.
 */
export class OutsrcWorkSaveDto {
  /** 사내 로그인 사용자용 화면 식별자. 외주 세션에서는 무시된다. */
  @IsOptional() @IsIn(OUTSRC_SLUGS as unknown as string[]) slug?: string;
  @IsIn(['start', 'end', 'stop', 'delete'])
  action!: 'start' | 'end' | 'stop' | 'delete';

  @IsInt() virtOrderSeq!: number;
  /** start 외 필수 */
  @IsOptional() @IsInt() virtWorkSeq?: number;
  /** start 필수 */
  @IsOptional() @IsInt() procTypeSeq?: number;
  /** start 필수 */
  @IsOptional() @IsInt() procSeq?: number;
  @IsOptional() @IsInt() stopType?: number;
  @IsOptional() @IsNumber() actualQty?: number;
}

/**
 * 외주 작업자행 수정 입력.
 *
 * ★ `action` 에 `'time'` 이 **없다**. 원본은 `'qty'|'time'` 이지만 외주에는 수량만 연다 —
 *   업체는 공수를 기록하지 않으며(현업 확정), 서버가 관측한 시작·종료 시각은
 *   로그인이 없는 이 구조에서 **위조 불가능한 몇 안 되는 축**이다.
 *   같은 이유로 `workingHourFr`/`workingHourTo` 필드도 두지 않는다.
 */
export class OutsrcWorkerSaveDto {
  /** 사내 로그인 사용자용 화면 식별자. 외주 세션에서는 무시된다. */
  @IsOptional() @IsIn(OUTSRC_SLUGS as unknown as string[]) slug?: string;
  @IsIn(['qty']) action!: 'qty';

  @IsInt() virtWorkSeq!: number;
  @IsInt() workSerl!: number;
  @IsInt() empSeq!: number;
  @IsInt() empSerl!: number;
  @IsOptional() @IsNumber() actualQty?: number;
}

/**
 * **구역 단위 완료** 입력 — 「이 호기의 제관공정이 끝났다」.
 *
 * 공정 하나하나가 아니라 그 지시의 **그 구역 전체**를 한 번에 세운다.
 * 구역은 요청에서 받지 않는다 — 세션(외주) 또는 화면 식별자(사내)가 정한다.
 */
export class OutsrcCompleteDto {
  /** 사내 로그인 사용자용 화면 식별자. 외주 세션에서는 무시된다. */
  @IsOptional() @IsIn(OUTSRC_SLUGS as unknown as string[]) slug?: string;

  @IsInt() virtOrderSeq!: number;
  @IsBoolean() done!: boolean;

  /**
   * 어느 구역을 완료하는가.
   *
   * 구역이 하나뿐인 페이지에서는 생략할 수 있다(서버가 그 구역으로 본다).
   * 강호산업처럼 **한 페이지가 두 구역**을 다루면 필수다 — 담당이 공정별로 달라
   * 기본값을 두면 남의 공정을 대신 완료시킬 수 있다.
   *
   * 값은 그 페이지의 구역 집합 안에 있어야 한다. 밖이면 400 이다.
   */
  @IsOptional() @IsInt() procLocSeq?: number;
}
