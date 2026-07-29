import { Controller, Get, Query } from '@nestjs/common';
import { PdBomService } from './pd-bom.service';

/**
 * BOM 조회 계열 3화면 (전부 조회 전용 — 쓰기 엔드포인트 없음).
 *
 * 조회는 인증을 걸지 않는다. 기존 화면 규약과 동일하며(`PopSessionGuard`는
 * "신원이 필요한 관리자 쓰기에만 적용"), 이 3화면엔 쓰기 경로 자체가 없다.
 *
 * ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑한다.
 */
@Controller('/api/pd/bom')
export class PdBomController {
  constructor(private readonly service: PdBomService) {}

  /** BOM조회 (3281) — 조건 없이 호출 가능(전 건). 입력은 DTO가 400으로 걸러낸다. */
  @Get('/list')
  list(@Query() q: Record<string, unknown>) {
    return this.service.list(q);
  }

  /** BOM역전개조회 (963) — `itemSeq` 필수 */
  @Get('/revers')
  revers(@Query() q: Record<string, unknown>) {
    return this.service.revers(q);
  }

  /** Summarized BOM조회 (964) — `itemSeq` 필수. 내부 BOM 전개라 응답이 느릴 수 있다 */
  @Get('/summarized')
  summarized(@Query() q: Record<string, unknown>) {
    return this.service.summarized(q);
  }

  /** Summarized BOM조회_evdm (2002937) — `itemSeq` 필수 */
  @Get('/summarized-evdm')
  summarizedEvdm(@Query() q: Record<string, unknown>) {
    return this.service.summarizedEvdm(q);
  }

  /** 생산계획별 발주량산정 BOM조회_evdm (2003227) — `itemSeq` 필수 */
  @Get('/plan-order-qty')
  planOrderQty(@Query() q: Record<string, unknown>) {
    return this.service.planOrderQty(q);
  }

  /** Summarized 설계BOM조회_evdm (2003393) — `itemSeq` 필수. 입력 봉투 DataBlock2 */
  @Get('/summarized-ebom')
  summarizedEbom(@Query() q: Record<string, unknown>) {
    return this.service.summarizedEbom(q);
  }
}
