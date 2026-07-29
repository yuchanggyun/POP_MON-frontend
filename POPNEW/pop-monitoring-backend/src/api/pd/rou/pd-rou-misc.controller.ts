import { Controller, Get, Query } from '@nestjs/common';
import { PdRouMiscService } from './pd-rou-misc.service';

/**
 * PD 조회 3화면 — **조회 전용**(저장 미구현). 쓰기 경로가 없어 인증을 걸지 않는다.
 * ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 래핑한다.
 */
@Controller('/api/pd')
export class PdRouMiscController {
  constructor(private readonly service: PdRouMiscService) {}

  /** 생산사업장별생산품목등록 (970) */
  @Get('/rou/fact-unit-item/list')
  factUnitItem(@Query() q: Record<string, unknown>) {
    return this.service.factUnitItem(q);
  }

  // ── BOM 권한 (4959·4960) ────────────────────────────────────────────────
  // 같은 SP를 쓰지만 `@WorkingTag`로 **결과셋이 완전히 갈린다** → 엔드포인트 3개다.
  // 이전 판의 단일 `/bom/authority/list`는 tag 없이 호출해 **항상 0건**이었다(QA R04 C-1).

  /** 권한 등록된 부서 (tag `D` · 4960 좌측) */
  @Get('/bom/authority/depts')
  bomAuthorityDepts(@Query() q: Record<string, unknown>) {
    return this.service.bomAuthorityDepts(q);
  }

  /** 권한 등록된 품목 (tag `I` · 4959 좌측) */
  @Get('/bom/authority/items')
  bomAuthorityItems(@Query() q: Record<string, unknown>) {
    return this.service.bomAuthorityItems(q);
  }

  /** 전체 품목 후보 (tag `G`) — ⚠ 권한 테이블을 타지 않는다. "등록된 권한"이 아니다 */
  @Get('/bom/authority/candidates')
  bomAuthorityCandidates(@Query() q: Record<string, unknown>) {
    return this.service.bomAuthorityCandidates(q);
  }

  /** 제품별공정별워크센터(간편) (6611) */
  @Get('/rou/item-proc-wc-single/list')
  wcSingle(@Query() q: Record<string, unknown>) {
    return this.service.wcSingle(q);
  }
}
