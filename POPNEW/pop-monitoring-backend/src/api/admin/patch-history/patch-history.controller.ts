import { Controller, Get, Param, Query } from '@nestjs/common';
import { PatchHistoryService } from './patch-history.service';

// ⚠ raw 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑.
@Controller('/api/admin/patch-history')
export class PatchHistoryController {
  constructor(private readonly service: PatchHistoryService) {}

  @Get('/summary')
  summary(@Query('from') from?: string, @Query('to') to?: string, @Query('groupBy') groupBy?: string, @Query('evdmOnly') evdmOnly?: string) {
    return this.service.summary({ from, to, groupBy, evdmOnly: evdmOnly === 'true' });
  }

  @Get('/works')
  works(
    @Query('from') from?: string, @Query('to') to?: string, @Query('module') module?: string,
    @Query('evdmOnly') evdmOnly?: string, @Query('keyword') keyword?: string, @Query('failOnly') failOnly?: string,
  ) {
    return this.service.works({ from, to, module, evdmOnly: evdmOnly === 'true', keyword, failOnly: failOnly === 'true' });
  }

  @Get('/works/:dbPatchSeq/:dbWorkSeq/items')
  items(@Param('dbPatchSeq') dbPatchSeq: string, @Param('dbWorkSeq') dbWorkSeq: string) {
    return this.service.items(Number(dbPatchSeq), Number(dbWorkSeq));
  }

  @Get('/modules')
  modules() { return this.service.modules(); }
}
