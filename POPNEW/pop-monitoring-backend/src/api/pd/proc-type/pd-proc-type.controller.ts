import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { SessionUserSeq } from '../../../common/auth/session-user.decorator';
import { PdProcTypeService } from './pd-proc-type.service';
import type { SaveMasterBody, SaveItemBody } from './pd-proc-type.service';

/**
 * 공정흐름유형등록 (145) — 조회 + 저장.
 *
 * ── 저장 개방 정책 (ARCH-03) ───────────────────────────────────────────────
 *   게이트 `PD_PROC_TYPE_WRITE_ENABLED`는 **불리언이 아니라 허용 태그 집합**이다.
 *     미설정 → 전부 차단 / `'A'` → 신규만 / `'AD'` → 신규·삭제 / `'ADU'` → 전부
 *   `'true'`는 유효한 태그가 아니라 **차단**된다(다른 화면과 형태가 달라 실패로 알린다).
 *
 *   ⚠ `U` 개방은 **사장 별도 결재** 사항이다 — `_TPDROUItemProcRev.ProcRevName`을
 *     최대 3,435행 덮어쓰고, 이름을 안 바꿔도(Remark만 고쳐도) 실행되며, 가드도 로그도 없다.
 *   ⚠ 969(`PD_ROU_ITEM_PROC_TYPE_WRITE_ENABLED`)와 **동시 개방 금지** — 같은 테이블 락 경합.
 *     서비스가 코드로 거부한다.
 *
 * 마스터와 아이템은 **독립 체인**이라 엔드포인트를 분리했다(원본도 933.M2 / 933.M5로 나뉜다).
 * 하나로 합치면 부분 실패 시 어느 쪽이 커밋됐는지 알 수 없다 —
 * 엔진에 파이프라인 전체 트랜잭션이 없기 때문이다.
 *
 * ⚠ 컨트롤러는 원시(raw) 반환만. 전역 ResponseInterceptor가 래핑한다.
 */
@Controller('/api/pd/proc-type')
export class PdProcTypeController {
  constructor(private readonly service: PdProcTypeService) {}

  @Get('/list')
  list(@Query() q: Record<string, unknown>) {
    return this.service.list(q);
  }

  /**
   * 마스터(공정흐름유형) 저장.
   * `userSeq`는 세션에서만 받는다 — 서버 상수로 기록하면 감사 로그(`LastUserSeq`)에
   * 실제로 조작하지 않은 사람이 남는다(감사 귀속 위조).
   */
  @Post('/master/save')
  @UseGuards(PopSessionGuard)
  saveMaster(@Body() body: SaveMasterBody, @SessionUserSeq() userSeq: number) {
    return this.service.saveMaster(body, userSeq);
  }

  /** 아이템(유형별 공정 순서) 저장 — 봉투가 **DataBlock2**다(마스터와 다르다). */
  @Post('/item/save')
  @UseGuards(PopSessionGuard)
  saveItem(@Body() body: SaveItemBody, @SessionUserSeq() userSeq: number) {
    return this.service.saveItem(body, userSeq);
  }
}
