import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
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

  @Post('/issue')
  @ApiOperation({ summary: '가상 작업지시 발행 (VAT 채번 + 템플릿 전개)' })
  issue(@Body() dto: VirtIssueDto) { return this.service.issue(dto); }

  @Post('/cancel')
  @ApiOperation({ summary: '가상 작업지시 취소 (실적 0건일 때만)' })
  cancel(@Body() dto: VirtCancelDto) { return this.service.cancel(dto); }

  @Post('/work-save')
  @ApiOperation({ summary: '가상 실적 시작/종료/중단/삭제' })
  workSave(@Body() dto: VirtWorkSaveDto) { return this.service.workSave(dto); }

  @Post('/worker-save')
  @ApiOperation({ summary: '가상 실적 작업자 수량/시간 수정' })
  workerSave(@Body() dto: VirtWorkerSaveDto) { return this.service.workerSave(dto); }

  @Post('/map')
  @ApiOperation({ summary: '생산계획 매핑 — 가상 실적을 실테이블로 이관 (단일 트랜잭션)' })
  map(@Body() dto: VirtMapDto) { return this.service.map(dto); }
}
