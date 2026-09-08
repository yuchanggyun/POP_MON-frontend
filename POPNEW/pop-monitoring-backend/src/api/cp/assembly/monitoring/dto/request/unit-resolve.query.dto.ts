import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { MonitoringBaseQueryDto } from './base.query.dto';

const trim = ({ value }: { value: unknown }): string =>
  typeof value === 'string' ? value.trim() : String(value ?? '').trim();

/**
 * 화면 카드의 표시 텍스트(모델명 + 호기)로 상세조회 키를 역해석하기 위한 질의.
 *
 * `units` 목록(evdm_SPDPOPModelSerialDailyQuery)은 "미입고·미출고 진행중 호기"만
 * 돌려주므로(SP 본문 #GoodInPlan / DvDate / MinorName 제외 조건), 이미 입고·출고된
 * 계획의 카드는 그 목록으로 해석되지 않는다. 이 질의는 그 제외 조건 없이
 * 계획 원장을 직접 조회한다. (FE 실측 2026-09-08: 목록 미매칭 3건 → 전부 해석됨)
 */
export class MonitoringUnitResolveQueryDto extends MonitoringBaseQueryDto {
  @ApiProperty({ type: String, example: 'EAP28' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  modelName!: string;

  /** 호기. AT 라인처럼 호기가 없는 경우 '0000' 또는 빈 문자열이 올 수 있다. */
  @ApiProperty({ type: String, example: '2025002' })
  @Transform(trim)
  @IsString()
  @MaxLength(400)
  serialNo!: string;
}

export type MonitoringUnitResolveQueryWithDefaults =
  MonitoringUnitResolveQueryDto & { factUnit: number };
