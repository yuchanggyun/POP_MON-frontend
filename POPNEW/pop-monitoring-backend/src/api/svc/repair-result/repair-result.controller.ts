import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { RepairResultQueryDto } from './dto/repair-result-query.dto';
import { SvcRepairResultService } from './repair-result.service';
import type { RepairResultWriteInput } from './repair-result.write.repository';

/**
 * 총괄 9회차(R-26 확대 봉쇄) B그룹 — 게이트는 있었으나 **인증이 없었다**.
 * 게이트를 켜는 순간 무인증 개방이 되므로 게이트 앞에 401을 세운다.
 * ⚠ 가드는 **메서드 단위**로만 — 클래스 레벨로 올리면 `@Get` 목록조회가 401로 죽는다.
 */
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
   *
   * ⚠ 9회차: 게이트 앞에 `@UseGuards(PopSessionGuard)`가 섰다. 방어 순서 = 인증(401) →
   *   게이트(403) → workingTag 검증(400). body의 userSeq(감사 귀속)는 여전히 위조 가능하다 —
   *   세션 유도로의 전환은 write repository 계약 변경이라 별도 태스크로 남긴다.
   */
  @Post()
  @UseGuards(PopSessionGuard)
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
