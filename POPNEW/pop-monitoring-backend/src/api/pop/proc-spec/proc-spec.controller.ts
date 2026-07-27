import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ProcSpecService } from './proc-spec.service';
import type { SaveBody } from './proc-spec.service';

@Controller('/api/pop/base/proc-spec')
export class ProcSpecController {
  constructor(private readonly service: ProcSpecService) {}

  @Get('/list')
  list(@Query('templateSeq') templateSeq = '0', @Query('bizUnit') bizUnit = '0') {
    return this.service.list(Number(templateSeq), Number(bizUnit));
  }
  @Get('/proc-types')
  procTypes(@Query('templateSeq') templateSeq = '0') {
    return this.service.procTypes(Number(templateSeq));
  }
  @Get('/items')
  items(@Query('templateSeq') templateSeq = '0', @Query('procTypeSeq') procTypeSeq = '0') {
    return this.service.items(Number(templateSeq), Number(procTypeSeq));
  }
  @Get('/lookups')
  lookups() { return this.service.lookups(); }
  @Get('/spec-detail')
  specDetail(@Query('specSeq') specSeq = '0') { return this.service.specDetail(Number(specSeq)); }

  @Post('/save')
  save(@Body() body: SaveBody) { return this.service.save(body); }
}
