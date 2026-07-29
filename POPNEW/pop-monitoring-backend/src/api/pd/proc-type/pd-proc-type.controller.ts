import { Controller, Get, Query } from '@nestjs/common';
import { PdProcTypeService } from './pd-proc-type.service';

/**
 * 공정흐름유형등록 (145) — **현재는 조회 전용**.
 *
 * 저장 엔드포인트는 의도적으로 두지 않았다. `_SPDProcTypeSave`가 한 봉투에서
 * DataBlock1/2를 둘 다 읽고 마스터 삭제 시 계단삭제 + `_TPDROUItemProcRev` 갱신까지 하므로,
 * 현재 엔진 계약으로는 원본 동등을 보장할 수 없다(ARCH 판단 대기).
 * 엔드포인트를 미리 만들어 두면 게이트만 열려도 실행 가능해져 위험하다.
 *
 * ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 래핑한다.
 */
@Controller('/api/pd/proc-type')
export class PdProcTypeController {
  constructor(private readonly service: PdProcTypeService) {}

  @Get('/list')
  list(@Query() q: Record<string, unknown>) {
    return this.service.list(q);
  }
}
