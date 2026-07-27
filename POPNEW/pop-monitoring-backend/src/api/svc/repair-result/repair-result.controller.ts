import { BadRequestException, Body, Controller, ForbiddenException, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RepairResultQueryDto } from './dto/repair-result-query.dto';
import { SvcRepairResultService } from './repair-result.service';
import type { RepairResultWriteInput } from './repair-result.write.repository';

@ApiTags('SVC repair-result')
@Controller('/api/svc/repair-result')
export class SvcRepairResultController {
  constructor(private readonly service: SvcRepairResultService) {}

  @Get()
  list(@Query() query: RepairResultQueryDto) {
    return this.service.list(query);
  }

  /**
   * 서비스정비처리결과 저장 — 화면별 쓰기 게이트(SVC_WRITE_ENABLED_REPAIR_RESULT, Task E1).
   * 미설정 시 403(현행 유지). ⚠D1 리뷰: 품목 ItemSave의 UPDATE 분기('U')는 SP 소스가
   * DataBlock3 스키마에 없는 컬럼(CustSeq/UserSeq)을 참조해 SQL 에러 위험이 있다
   * (repair-result.write.repository.ts 클래스 상단 주석 §⑩) — 신규(workingTag='A') INSERT만
   * 허용하고 그 외(U/D)는 헤더·품목 모두 400으로 거부한다. ⚠이 태스크에서는 게이트를 켜지
   * 않는다(env 미설정 유지).
   */
  @Post()
  save(@Body() body: RepairResultWriteInput) {
    if (!process.env.SVC_WRITE_ENABLED_REPAIR_RESULT) {
      throw new ForbiddenException('정비처리결과 쓰기 비활성');
    }
    if (body?.header?.workingTag !== 'A') {
      throw new BadRequestException("정비처리결과: 신규 등록(workingTag='A')만 허용됩니다");
    }
    if ((body.items ?? []).some((item) => item.workingTag !== 'A')) {
      throw new BadRequestException("정비처리결과: 품목도 신규 등록(workingTag='A')만 허용됩니다");
    }
    return this.service.save(body);
  }
}
