import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcMenuService } from './svc-menu.service';
import { SVC_SCREENS } from './svc-menu.registry';

@ApiTags('SVC Menu')
@Controller('/api/svc/menu')
export class SvcMenuController {
  constructor(private readonly service: SvcMenuService) {}
  @Get()
  async menu(@Query('userSeq') userSeq: string, @Query('companySeq') companySeq: string) {
    const u = Number(userSeq);
    const c = Number(companySeq);
    if (!Number.isFinite(u) || !Number.isFinite(c)) return { items: [] };
    return { items: await this.service.getMenu(u, c, SVC_SCREENS) };
  }
}
