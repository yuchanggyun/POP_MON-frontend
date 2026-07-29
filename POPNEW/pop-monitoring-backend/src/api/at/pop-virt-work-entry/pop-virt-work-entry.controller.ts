import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { SessionUserSeq } from '../../../common/auth/session-user.decorator';
import { PopVirtWorkEntryService } from './pop-virt-work-entry.service';
import {
  VirtOrdersQueryDto,
  VirtProcsQueryDto,
  VirtWorkersQueryDto,
  TemplatesQueryDto,
  TemplateProcsQueryDto,
  ModelsQueryDto,
  MapCandidatesQueryDto,
} from './dto/request/query.dto';
import {
  VirtIssueDto,
  VirtCancelDto,
  VirtWorkSaveDto,
  VirtWorkerSaveDto,
  VirtMapDto,
} from './dto/request/write.dto';
import {
  PlanLinkPreviewQueryDto,
  ItemSearchQueryDto,
  PlanLinkExecuteDto,
} from './dto/request/plan-link.dto';

/**
 * POP 가상 작업지시 공정실적등록 + 생산계획 매핑 (웹 전용 신규 화면).
 * 스펙: KSYSTEM_AGENT docs/superpowers/specs/2026-07-21-pop-virt-work-entry-design.md
 */
@ApiTags('AT POP Virt Work Entry')
@Controller('/api/at/pop-virt-work-entry')
export class PopVirtWorkEntryController {
  constructor(private readonly service: PopVirtWorkEntryService) {}

  @Get('/virt-orders')
  @ApiOperation({ summary: '가상 작업지시 목록 (Status 필터, 실적 요약 포함)' })
  fetchVirtOrders(@Query() q: VirtOrdersQueryDto) {
    return this.service.fetchVirtOrders(q);
  }

  @Get('/virt-procs')
  @ApiOperation({ summary: '가상지시 공정 목록 (진행상태 조인)' })
  fetchVirtProcs(@Query() q: VirtProcsQueryDto) {
    return this.service.fetchVirtProcs(q);
  }

  @Get('/virt-workers')
  @ApiOperation({ summary: '가상 실적 투입 작업자' })
  fetchVirtWorkers(@Query() q: VirtWorkersQueryDto) {
    return this.service.fetchVirtWorkers(q);
  }

  @Get('/templates')
  @ApiOperation({ summary: '공정템플릿 목록' })
  fetchTemplates(@Query() q: TemplatesQueryDto) {
    return this.service.fetchTemplates(q);
  }

  @Get('/template-procs')
  @ApiOperation({ summary: '템플릿 공정 전개 (evdm_SPDPOPProcTemplatView)' })
  fetchTemplateProcs(@Query() q: TemplateProcsQueryDto) {
    return this.service.fetchTemplateProcs(q);
  }

  @Get('/models')
  @ApiOperation({ summary: '기종 목록 (템플릿 보유 기종)' })
  fetchModels(@Query() q: ModelsQueryDto) {
    return this.service.fetchModels(q);
  }

  @Get('/map-candidates')
  @ApiOperation({ summary: '실 생산계획 후보 + 공정 전량매칭 판정' })
  fetchMapCandidates(@Query() q: MapCandidatesQueryDto) {
    return this.service.fetchMapCandidates(q);
  }

  // R-32 (2026-07-29 18:5x, 총괄아키텍트): 아래 쓰기 5종은 가드가 없어 운영에서
  // 무인증 도달이 실증됐다(본문 `{}` POST → 400 DTO 검증 응답 = 인증 계층 통과).
  // 대조군 `/api/pd/base/process/save` 는 401. 차이는 @UseGuards 유무 하나였다.
  // 클래스 레벨이 아니라 메서드 단위로 붙인다 — GET 조회 7종은 기존대로 열어 둔다.
  // 프론트 전송층은 이미 `credentials: 'include'`(virt-work-entry/_lib/api.ts:54,68)라
  // 화면 동작에 영향 없음. 원복: 아래 @UseGuards 5줄 삭제.
  @Post('/issue')
  @UseGuards(PopSessionGuard)
  @ApiOperation({ summary: '가상 작업지시 발행 (VAT 채번 + 템플릿 전개)' })
  issue(@Body() dto: VirtIssueDto) {
    return this.service.issue(dto);
  }

  @Post('/cancel')
  @UseGuards(PopSessionGuard)
  @ApiOperation({ summary: '가상 작업지시 취소 (실적 0건일 때만)' })
  cancel(@Body() dto: VirtCancelDto) {
    return this.service.cancel(dto);
  }

  @Post('/work-save')
  @UseGuards(PopSessionGuard)
  @ApiOperation({ summary: '가상 실적 시작/종료/중단/삭제' })
  workSave(@Body() dto: VirtWorkSaveDto) {
    return this.service.workSave(dto);
  }

  @Post('/worker-save')
  @UseGuards(PopSessionGuard)
  @ApiOperation({ summary: '가상 실적 작업자 수량/시간 수정' })
  workerSave(@Body() dto: VirtWorkerSaveDto) {
    return this.service.workerSave(dto);
  }

  @Post('/map')
  @UseGuards(PopSessionGuard)
  @ApiOperation({
    summary: '생산계획 매핑 — 가상 실적을 실테이블로 이관 (단일 트랜잭션)',
  })
  map(@Body() dto: VirtMapDto) {
    return this.service.map(dto);
  }

  @Get('/link-preview')
  @ApiOperation({
    summary: '가상지시 계획연결 미리보기 (헤더 스냅샷 + 연결 기본값)',
  })
  linkPreview(@Query() q: PlanLinkPreviewQueryDto) {
    return this.service.linkPreview(q);
  }

  @Get('/item-search')
  @ApiOperation({ summary: '품목 검색 (계획연결 품목 선택용)' })
  itemSearch(@Query() q: ItemSearchQueryDto) {
    return this.service.itemSearch(q);
  }

  @Post('/link-execute')
  @UseGuards(PopSessionGuard)
  @ApiOperation({
    summary:
      '가상지시 계획연결 원클릭 체인 (Check→Save→표적승인→POP계획→매핑, 단일 트랜잭션)',
  })
  linkExecute(
    @Body() dto: PlanLinkExecuteDto,
    @SessionUserSeq() userSeq: number,
  ) {
    return this.service.linkExecute(dto, userSeq);
  }
}
