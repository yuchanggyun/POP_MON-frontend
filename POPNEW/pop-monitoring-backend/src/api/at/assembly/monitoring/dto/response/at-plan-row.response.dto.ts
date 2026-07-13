import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AtPlanDeliveryRiskDto } from './at-delivery.response.dto';

/**
 * AT 활성 생산계획 행 (evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery, ProcLocSeq별).
 * plannedQty=작업지시 OrderQty(계획수량), actualQty=공정별 완성수량 MIN(실적수량),
 * workStatusName=해당 로케이션 내 공정 종합상태.
 */
export class AtPlanRowResponseDto {
  @ApiProperty({ type: Number })
  prodPlanSeq!: number;

  @ApiProperty({ type: String })
  prodPlanNo!: string;

  @ApiProperty({ type: Number })
  procLocSeq!: number;

  @ApiProperty({ type: Number })
  modelSeq!: number;

  @ApiProperty({ type: String })
  modelName!: string;

  @ApiProperty({ type: String })
  serialNo!: string;

  @ApiPropertyOptional({ type: Number, nullable: true })
  itemSeq!: number | null;

  @ApiProperty({ type: String })
  itemNo!: string;

  @ApiProperty({ type: String })
  itemName!: string;

  @ApiProperty({ type: Number, description: '계획수량 (작업지시 OrderQty)' })
  plannedQty!: number;

  @ApiProperty({ type: Number, description: '실적수량 (공정별 완성수량 MIN)' })
  actualQty!: number;

  @ApiProperty({ type: String, description: '종합 진행상태 (해당 로케이션)' })
  workStatusName!: string;

  @ApiPropertyOptional({
    type: AtPlanDeliveryRiskDto,
    description: '납기 지연 리스크 (규칙 v1) — proc-status 응답에서만 부착',
  })
  deliveryRisk?: AtPlanDeliveryRiskDto;
}
