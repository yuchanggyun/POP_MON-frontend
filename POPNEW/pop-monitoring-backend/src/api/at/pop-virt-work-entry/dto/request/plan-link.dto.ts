import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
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
  @IsInt() virtOrderSeq!: number;
  @IsInt() itemSeq!: number;
  @IsNumber() prodQty!: number;
  @Matches(/^\d{8}$/) srtDate!: string;
  @Matches(/^\d{8}$/) endDate!: string;
  @IsOptional() @IsString() @MaxLength(200) remark?: string;
  @IsInt() userSeq!: number;
}
