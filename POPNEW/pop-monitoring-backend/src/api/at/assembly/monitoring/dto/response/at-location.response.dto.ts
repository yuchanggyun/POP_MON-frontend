import { ApiProperty } from '@nestjs/swagger';

/**
 * AT 작업로케이션 (EVDM_SPDCodeHelpPOPWorkLocation Param1=factUnit).
 * 실측(FactUnit=4): 36=AT_BREAKER_파워셀조립, 37=AT_BREAKER_BRACKET_조립,
 * 38=AT_BREAKER_사상장, 39=AT_BREAKER_세척장, 40=AT_비가동, 56=AT_기타.
 */
export class AtLocationResponseDto {
  @ApiProperty({ type: Number })
  procLocSeq!: number;

  @ApiProperty({ type: String })
  procLocName!: string;
}
