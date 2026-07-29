import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { SessionUserSeq } from '../../../common/auth/session-user.decorator';
import { PdBaseProcessService } from './pd-base-process.service';
import type { SaveBody } from './pd-base-process.service';

/**
 * 쿼리 파라미터를 문자열로만 받는다 (QA R01 #13 → R02-9 재정정).
 *
 * 쿼리스트링은 `?procName=a&procName=b` → `['a','b']`, `?procName[x]=1` → `{x:'1'}` 로 파싱된다.
 * R02에서 나는 `asText()`로 비문자열을 `''`로 떨어뜨렸는데, **증상만 옮겼을 뿐이다**:
 *   `''` → SP의 `(@ProcName='' OR ProcName LIKE ...)` 분기 → **전 1,325행 반환**
 *   사용자는 "검색이 안 먹었다"고 오인한다. 조용히 잘못된 결과를 주는 쪽이 더 나쁘다.
 * → 비문자열은 **400**으로 명확히 거절한다.
 */
function queryString(v: unknown, name: string, fallback: string): string {
  if (v === undefined || v === null) return fallback;
  if (typeof v === 'string') return v;
  throw new BadRequestException(
    `${name}: 문자열 하나여야 합니다(받은 형태: ${Array.isArray(v) ? 'array' : typeof v})`,
  );
}

// ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑한다.
@Controller('/api/pd/base/process')
export class PdBaseProcessController {
  constructor(private readonly service: PdBaseProcessService) {}

  @Get('/list')
  list(
    @Query('procName') procName?: unknown,
    @Query('withDeletable') withDeletable?: unknown,
  ) {
    return this.service.list(
      queryString(procName, 'procName', ''),
      queryString(withDeletable, 'withDeletable', '1') !== '0',
    );
  }

  /**
   * QA R02-2 — 쓰기 엔드포인트에 인증을 적용한다.
   *
   * R01에서 나는 "프로젝트 전체에 Guard가 0건이라 아키텍처 결정 사항"이라며 미조치했는데
   * **사실이 아니었다**. `PopSessionGuard`는 실재하고 `pop-virt-work-entry.controller.ts:126`의
   * 쓰기 엔드포인트에 이미 적용돼 있으며, 그 주석이 "신원이 필요한 관리자 쓰기에만 적용"이라는
   * 정책까지 못박아 두었다. 공정명 저장은 정확히 그 범주다.
   *
   * `userSeq`는 세션에서만 받는다 — 서버 상수(603=실존 사용자)로 기록하면
   * 누가 지웠든 감사 로그(`_SCOMLog` → `LastUserSeq`)에 그 사람이 남는다(감사 귀속 위조).
   */
  @Post('/save')
  @UseGuards(PopSessionGuard)
  save(@Body() body: SaveBody, @SessionUserSeq() userSeq: number) {
    return this.service.save(body, userSeq);
  }
}
