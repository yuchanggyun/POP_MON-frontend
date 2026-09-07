import {
  Body,
  Controller,
  Get,
  Ip,
  Post,
  Query,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { SessionUserSeq } from 'src/common/auth/session-user.decorator';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PopSessionGuard } from 'src/common/auth/pop-session.guard';
import { AllowOutsrc } from 'src/common/auth/allow-outsrc.decorator';
import { OutsrcCtx } from 'src/common/auth/outsrc-session.decorator';
// 데코레이터 시그니처에 쓰이는 타입은 `import type` 이어야 한다
// (isolatedModules + emitDecoratorMetadata → TS1272).
import type { OutsrcContext } from 'src/common/auth/outsrc-session.decorator';
import { OutsrcService } from './outsrc.service';
import {
  OutsrcVirtOrdersQueryDto,
  OutsrcVirtProcsQueryDto,
  OutsrcVirtWorkersQueryDto,
  OutsrcStatusQueryDto,
} from './dto/outsrc-query.dto';
import {
  OutsrcCompleteDto,
  OutsrcWorkSaveDto,
  OutsrcWorkerSaveDto,
} from './dto/outsrc-write.dto';

/**
 * CP 붐제관 외주업체 전용 API.
 *
 * 설계: `docs/superpowers/specs/2026-09-06-cp-fab-outsourcing-pages-design.md` §4.2
 *
 * ★ 외주 화면의 서버 통신은 **이 컨트롤러로만** 나간다. 기존
 *   `/api/at/pop-work-entry/*` · `/api/at/pop-virt-work-entry/*` 는 정책상 차단이며,
 *   그 강제는 프런트 분리와 경로 리터럴 검사(§6.1 증명 A)가 진다.
 *
 * ★ 가드가 클래스에 걸려 있고 `@AllowOutsrc()` 가 **핸들러마다** 필요하다 — 기본값이 거부다.
 *   새 핸들러를 여기 추가해도 데코레이터를 붙이지 않으면 외주 세션은 401 이다.
 *
 * ⛔ 발행(`/issue`)·취소·매핑·계획연결·템플릿/기종 조회는 **이 컨트롤러에 두지 않는다.**
 *   발행은 사내 관리자가 하고(B-8), 매핑은 하지 않는다(§2.6 (ㄱ)).
 */
@ApiTags('outsrc')
@Controller('/api/outsrc')
@UseGuards(PopSessionGuard)
// 전역 파이프(`main.ts`)는 `{ transform: true }` 뿐이라 **DTO 에 없는 속성이 그대로 통과한다.**
// 외주 경로에서는 그것으로 부족하다 — 요청이 구역·업체·사업부를 주장할 여지를 아예 없앤다.
// 전역을 바꾸면 다른 API 전체가 영향을 받으므로 이 컨트롤러에만 좁게 건다.
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class OutsrcController {
  constructor(private readonly service: OutsrcService) {}

  /**
   * ★ `_ctx` 를 쓰지 않아도 받는다 — 이 경로를 **외주 세션 전용**으로 묶기 위해서다.
   *   가드는 로그인 세션을 통과시키므로(정상 동작), 데코레이터를 빼면 이 경로만
   *   사내 로그인에게 열려 나머지 둘과 계약이 어긋난다. 구역이 정해지지 않은 채
   *   외주 API 가 열리는 것은 전 구역 노출로 이어진다.
   */
  @Get('/virt-orders')
  @AllowOutsrc()
  @ApiOperation({ summary: '가상 작업지시 목록 (사업부는 서버가 CP로 고정)' })
  fetchVirtOrders(
    @OutsrcCtx() ctx: OutsrcContext,
    @Query() q: OutsrcVirtOrdersQueryDto,
  ) {
    return this.service.fetchVirtOrders(ctx, q);
  }

  @Get('/virt-procs')
  @AllowOutsrc()
  @ApiOperation({
    summary: '지시 공정 전개행 (응답을 세션 구역으로 서버 필터)',
  })
  fetchVirtProcs(
    @OutsrcCtx() ctx: OutsrcContext,
    @Query() q: OutsrcVirtProcsQueryDto,
  ) {
    return this.service.fetchVirtProcs(ctx, q);
  }

  @Get('/virt-workers')
  @AllowOutsrc()
  @ApiOperation({ summary: '실적행 투입 작업자 (세션 구역 소속 확인 후 반환)' })
  fetchVirtWorkers(
    @OutsrcCtx() ctx: OutsrcContext,
    @Query() q: OutsrcVirtWorkersQueryDto,
  ) {
    return this.service.fetchVirtWorkers(ctx, q);
  }

  /**
   * 기종별 **단수 마스터** — 읽기 전용.
   *
   * 템플릿은 기종을 가리지 않고 6단을 전개하므로, 「그 기종이 실제로 몇 단인가」를
   * 이 표가 정한다. 채택값과 근거를 함께 돌려주어 현업이 확정할 수 있게 한다.
   */
  @Get('/model-steps')
  @AllowOutsrc()
  @ApiOperation({ summary: '기종별 붐 단수 마스터 (읽기 전용 · 근거 포함)' })
  fetchModelSteps(@OutsrcCtx() _ctx: OutsrcContext) {
    return this.service.fetchModelSteps();
  }

  /**
   * 그 slug 가 속한 family(붐/프레임) 진행현황 — 읽기 전용.
   * 구역 목록은 서버 상수(`OUTSRC_ZONES[family]`)이며 요청에서 받지 않는다.
   */
  @Get('/status-procs')
  @AllowOutsrc()
  @ApiOperation({
    summary: 'family(붐/프레임) 진행현황 (읽기 전용 · 구역 고정집합)',
  })
  fetchStatus(
    @OutsrcCtx() ctx: OutsrcContext,
    @Query() q: OutsrcStatusQueryDto,
  ) {
    return this.service.fetchStatus(ctx, q.status);
  }

  /**
   * 실적 시작·종료·중단·삭제.
   * 투입 작업자는 받지 않는다 — 서버가 업체 슬롯을 배정한다.
   * `userSeq` 도 body 가 아니라 세션에서 온다.
   */
  @Post('/work-save')
  @AllowOutsrc()
  @ApiOperation({ summary: '실적 쓰기 (슬롯 자동배정 · 구역 대조)' })
  workSave(
    @OutsrcCtx() ctx: OutsrcContext,
    @Body() dto: OutsrcWorkSaveDto,
    @SessionUserSeq() userSeq: number,
    @Ip() ip: string,
  ) {
    return this.service.workSave(ctx, dto, userSeq, ip);
  }

  /** 구역 단위 완료 — 「이 호기의 제관공정이 끝났다」. 구역은 세션·화면이 정한다. */
  @Post('/complete')
  @AllowOutsrc()
  @ApiOperation({ summary: '구역 단위 완료 입력 (지시 × 이 화면 구역)' })
  setComplete(
    @OutsrcCtx() ctx: OutsrcContext,
    @Body() dto: OutsrcCompleteDto,
    @SessionUserSeq() userSeq: number,
  ) {
    return this.service.setComplete(ctx, dto, userSeq);
  }

  /** 작업자행 수량 수정. 시간 수정은 DTO 에 없어 400 으로 걸러진다. */
  @Post('/worker-save')
  @AllowOutsrc()
  @ApiOperation({ summary: '작업자행 수량 수정 (시간 수정 불가)' })
  workerSave(
    @OutsrcCtx() ctx: OutsrcContext,
    @Body() dto: OutsrcWorkerSaveDto,
    @SessionUserSeq() userSeq: number,
  ) {
    return this.service.workerSave(ctx, dto, userSeq);
  }
}
