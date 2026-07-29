import { Controller, Get, Query } from '@nestjs/common';
import { PdProcTypeEvdmService } from './pd-proc-type-evdm.service';

/**
 * 공정흐름유형등록_evdm (2002658) — **조회 전용**.
 *
 * 표준 145(`/api/pd/proc-type`)와 경로를 나눈다. 마스터 조회 결과가 같더라도
 * **원본이 별개 화면**이고 디테일이 다르므로, 하나로 합치면 나중에 한쪽만 바뀔 때 조용히 어긋난다.
 *
 * 쓰기 엔드포인트는 의도적으로 두지 않았다 — 게이트만 열리면 실행 가능해지는 경로를
 * 미리 만들어 두지 않는다(145에서 확립한 원칙).
 *
 * ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 래핑한다.
 */
@Controller('/api/pd/proc-type/evdm')
export class PdProcTypeEvdmController {
  constructor(private readonly service: PdProcTypeEvdmService) {}

  /** 마스터 — 표준 145와 같은 SP·ServiceSeq(929)를 탄다(registry 주석 참조). */
  @Get('/list')
  list(@Query() q: Record<string, unknown>) {
    return this.service.list(q);
  }

  /** 디테일 — EVDM 확장 컬럼(BizUnit/WC/StdWorkTime)이 여기서만 나온다. `procTypeSeq` 필수. */
  @Get('/detail')
  detail(@Query() q: Record<string, unknown>) {
    return this.service.detail(q);
  }
}
