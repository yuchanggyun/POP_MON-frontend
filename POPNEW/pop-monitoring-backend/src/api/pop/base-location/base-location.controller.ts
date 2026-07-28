import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { BaseLocationService } from './base-location.service';

// ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑한다.
//   여기서 { success, data } 수동 래핑하면 이중 봉투가 되어 프론트 getJson 파싱이 깨진다.
@Controller('/api/pop/base/location')
export class BaseLocationController {
  constructor(private readonly service: BaseLocationService) {}

  @Get('/list')
  async list(
    @Query('procLocName') procLocName = '',
    @Query('bizUnit') bizUnit = '0',
  ) {
    return this.service.list(procLocName, Number(bizUnit));
  }

  @Get('/biz-units')
  async bizUnits() {
    return this.service.bizUnits();
  }

  /**
   * 총괄 8회차 — 무인증 쓰기 경로 봉쇄.
   *
   * 총괄이 운영 :3003에 쿠키·헤더 없이 `POST /api/pop/base/location/save {}`를 직접 때려
   * **400(rows 필수)**를 받았다 = 인증 계층이 없어 DTO 검증까지 도달했다는 런타임 증거다.
   * 대조군 `/api/pd/base/process/save`는 같은 조건에서 401이었고, 차이는 이 데코레이터 하나뿐이다.
   * CORS(R-02)는 막지 못한다 — `Origin` 없는 curl·서버간 호출은 설계상 통과시키기 때문이다.
   * 게다가 POP_META_LOCATION_WRITE_ENABLED=true라 이 경로는 실제로 운영 DB에 쓴다.
   *
   * 표준형은 `pd/base-process/pd-base-process.controller.ts:60`. 조회(@Get)에는 걸지 않는다
   * — 기존 화면 규약이 무인증 조회이고, 걸면 POP 웹 화면이 즉시 죽는다.
   */
  @Post('/save')
  @UseGuards(PopSessionGuard)
  async save(@Body() body: { rows?: unknown }) {
    return this.service.save(body?.rows);
  }
}
