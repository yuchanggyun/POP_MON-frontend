import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const toInt = ({ value }: { value: unknown }) =>
  value === undefined || value === '' ? undefined : Number(value);

/** GET /link-preview — 가상지시 헤더 스냅샷 + 연결 기본값 미리보기 (조회 전용, 게이트 무관) */
export class PlanLinkPreviewQueryDto {
  @Transform(toInt) @IsInt() virtOrderSeq!: number;
  /** 담당자가 품목 검색에서 다른 품목을 선택했을 때 그 품목 기준으로 유도값을 재산출(옵션) */
  @Transform(toInt) @IsOptional() @IsInt() itemSeq?: number;
}

/** GET /item-search — 품목 검색 (조회 전용, 게이트 무관) */
export class ItemSearchQueryDto {
  @IsString() @MinLength(1) @MaxLength(100) keyword!: string;
}

/**
 * POST /link-execute — 원클릭 체인 실행 (Check→Save→표적승인→POP계획→매핑).
 * 게이트: assertPlanLinkEnabled (service 첫 줄, POP_VIRT_PLANLINK_WRITE_ENABLED).
 */
export class PlanLinkExecuteDto {
  @IsInt() @IsPositive() virtOrderSeq!: number;
  @IsInt() @IsPositive() itemSeq!: number;
  // prodQty>0 강제 — UI 우회 직접호출 방어(FE validationMessage와 동일 경계, 서버측 재검증)
  @IsNumber() @IsPositive() prodQty!: number;
  // 구조는 8자리, 실존 캘린더·종료≥시작은 service의 validatePlanDates가 별도 차단
  @Matches(/^\d{8}$/) srtDate!: string;
  @Matches(/^\d{8}$/) endDate!: string;
  @IsOptional() @IsString() @MaxLength(200) remark?: string;
  // userSeq는 body가 아니라 PopSessionGuard가 세션에서 주입한다(감사 위조 방지) — DTO에서 제거.
}
