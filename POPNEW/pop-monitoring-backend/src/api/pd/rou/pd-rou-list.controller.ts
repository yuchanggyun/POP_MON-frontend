import { Controller, Get, Query } from '@nestjs/common';
import { PdRouListService } from './pd-rou-list.service';

/**
 * ROU 조회 계열 (5402 소요자재조회 · 5403 워크센터조회) — **조회 전용**.
 * 쓰기 엔드포인트가 없으므로 인증을 걸지 않는다(기존 화면 규약).
 *
 * ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 래핑한다.
 */
@Controller('/api/pd/rou')
export class PdRouListController {
  /** 제품별공정별소요자재조회 (5402) */
  @Get('/item-proc-mat/list')
  matList(@Query() q: Record<string, unknown>) {
    return this.service.matList(q);
  }

  /** 제품별공정별워크센터조회 (5403) */
  @Get('/item-proc-wc/list')
  wcList(@Query() q: Record<string, unknown>) {
    return this.service.wcList(q);
  }

  constructor(private readonly service: PdRouListService) {}
}
