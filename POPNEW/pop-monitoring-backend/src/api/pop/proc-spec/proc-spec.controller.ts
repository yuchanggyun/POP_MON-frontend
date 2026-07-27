import { Controller, Get, Query } from '@nestjs/common';
import { ProcSpecService } from './proc-spec.service';

// GET 전용(Task 2). 저장 @Post('/save')는 Task 3에서 추가.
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
}
