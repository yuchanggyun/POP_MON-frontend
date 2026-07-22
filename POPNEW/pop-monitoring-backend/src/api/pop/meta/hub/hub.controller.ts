import { Controller, Get } from '@nestjs/common';
import { HubRepository } from './hub.repository';

// 컨트롤러 raw 반환. 전역 ResponseInterceptor가 {success,data,meta} 래핑. 조회 전용이라 쓰기 게이트 불요.
@Controller('/api/pop/meta/hub')
export class HubController {
  constructor(private readonly repo: HubRepository) {}

  @Get('/summary')
  summary() {
    return this.repo.summary();
  }
}
