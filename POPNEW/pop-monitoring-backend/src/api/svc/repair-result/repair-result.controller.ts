import { Body, Controller, ForbiddenException, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RepairResultQueryDto } from './dto/repair-result-query.dto';
import { SvcRepairResultService } from './repair-result.service';

@ApiTags('SVC repair-result')
@Controller('/api/svc/repair-result')
export class SvcRepairResultController {
  constructor(private readonly service: SvcRepairResultService) {}

  @Get()
  list(@Query() query: RepairResultQueryDto) {
    return this.service.list(query);
  }

  /**
   * 서비스정비처리결과 저장 — STEP D 쓰기 게이트 OFF.
   * discovery(2026-07-23-svc-pgmseq.md §11): 대상 테이블 EVDM_TSIASCustWorkOrderResult(Item)
   * INSERT/UPDATE/DELETE 는 활성이나 채번(WorkProgressSeq/WorkProgressSerl) 소스가 Save/Check SP
   * 내부에서 확인되지 않는다(사전 할당 추정, 미검증) — 게이트 개방 전 별도 규명 필수.
   * 이 엔드포인트는 게이트 확인만 하고 그 외 어떤 쓰기도 구현/실행하지 않는다.
   */
  @Post()
  save(@Body() _body: unknown) {
    if (!process.env.SVC_WRITE_ENABLED) {
      throw new ForbiddenException('쓰기 비활성');
    }
    // 채번 소스 미확인 — 게이트가 열려도 실제 저장 로직은 아직 구현하지 않는다.
    throw new ForbiddenException('쓰기 미구현 — 채번 소스 미확인 (discovery §11)');
  }
}
