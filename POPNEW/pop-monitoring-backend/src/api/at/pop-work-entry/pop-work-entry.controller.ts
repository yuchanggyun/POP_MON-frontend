import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { AllowKiosk } from '../../../common/auth/allow-kiosk.decorator';
import { PopWorkEntryService } from './pop-work-entry.service';
import {
  PopZonesQueryDto,
  PopWorkersQueryDto,
  PopPlansQueryDto,
  PopProcsQueryDto,
  PopProcWorkersQueryDto,
  PopPbomQueryDto,
  PopProcTypeStatusQueryDto,
  PopProcFlowLookupsQueryDto,
} from './dto/request';
import { PopWorkSaveDto, PopWorkerDeleteDto } from './dto/request/write.dto';
import {
  PopProcFlowChkDeleteDto,
  PopProcFlowChkSaveDto,
  PopProcFlowChkToggleDto,
  PopProcFlowEntriesQueryDto,
  PopProcFlowPlansQueryDto,
} from './dto/request/proc-flow-manage.dto';
import {
  PopProcErrorHistoryQueryDto,
  PopProcErrorSaveDto,
  PopProcErrorCancelDto,
  PopWorkerInfoQueryDto,
  PopWorkerTimeSaveDto,
  PopDownTimeInitQueryDto,
  PopDownTimeSaveDto,
  PopMultiListQueryDto,
  PopMultiProdPlansQueryDto,
  PopMultiProcsQueryDto,
  PopMultiActionDto,
} from './dto/request/popup.dto';

/**
 * POP 공정실적등록(N)_evdm (PgmSeq 2003741) 웹 버전 API.
 * 조회 5종 + 쓰기 2종(시작/종료, 실적삭제 — 2026-07-06 사용자 승인,
 * env POP_WORKENTRY_WRITE_ENABLED=true 게이트).
 *
 * 인증: 쓰기 @Post 10개 전부에 PopSessionGuard를 **메서드 단위**로 건다.
 * 클래스 레벨로 올리면 무인증 조회 규약인 @Get 18개가 전부 죽는다.
 * 방어 순서: 인증(401) → 쓰기게이트(403) → payload 검증(400).
 * 회귀 장치: `pop-work-entry.auth.spec.ts`.
 */
@ApiTags('AT POP Work Entry')
@Controller('/api/at/pop-work-entry')
export class PopWorkEntryController {
  constructor(private readonly service: PopWorkEntryService) {}

  /** 생산사업장 콤보 — POP 구성 사업부 */
  @Get('/fact-units')
  @ApiOperation({ summary: '생산사업장 목록 (POP 작업구역 구성 사업부)' })
  fetchFactUnits() {
    return this.service.fetchFactUnits();
  }

  /** 작업장(구역) 목록 — SS1 */
  @Get('/zones')
  @ApiOperation({ summary: '작업구역 목록 (전체 작업구역 조회)' })
  fetchZones(@Query() query: PopZonesQueryDto) {
    return this.service.fetchZones(query);
  }

  /** 작업자 선택 목록(2단 배치) — SS2 */
  @Get('/workers')
  @ApiOperation({ summary: '작업자 선택 목록 (부서 기준 2단 배치)' })
  fetchWorkers(@Query() query: PopWorkersQueryDto) {
    return this.service.fetchWorkers(query);
  }

  /** 생산계획 목록 — SS6 */
  @Get('/plans')
  @ApiOperation({ summary: '생산계획 목록 (작업구역별)' })
  fetchPlans(@Query() query: PopPlansQueryDto) {
    return this.service.fetchPlans(query);
  }

  /** 공정 목록 — SS3 */
  @Get('/procs')
  @ApiOperation({ summary: '공정 목록 (생산계획별 공정흐름/공정)' })
  fetchProcs(@Query() query: PopProcsQueryDto) {
    return this.service.fetchProcs(query);
  }

  /** 투입 작업자 목록 — SS5 */
  @Get('/proc-workers')
  @ApiOperation({ summary: '투입 작업자 목록 (공정별)' })
  fetchProcWorkers(@Query() query: PopProcWorkersQueryDto) {
    return this.service.fetchProcWorkers(query);
  }

  /** 부품목록 팝업 — PgmSeq 2003734 */
  @Get('/pbom')
  @ApiOperation({ summary: '부품목록 조회 (POP부품목록조회 팝업)' })
  fetchPbom(@Query() query: PopPbomQueryDto) {
    return this.service.fetchPbom(query);
  }

  /** 공정흐름별 완료확인 팝업 — PgmSeq 2003812 (3결과셋 크로스탭) */
  @Get('/proc-type-status')
  @ApiOperation({ summary: '공정흐름별 완료확인 크로스탭 조회' })
  fetchProcTypeStatus(@Query() query: PopProcTypeStatusQueryDto) {
    return this.service.fetchProcTypeStatus(query);
  }

  /** 사양구조/기종 목록 — 공정흐름별 완료확인 독립화면 (PgmSeq 2003812) */
  @Get('/proc-flow-lookups')
  @ApiOperation({ summary: '사양구조/기종 검색형 드롭다운 목록 (캐스케이드)' })
  fetchProcFlowLookups(@Query() query: PopProcFlowLookupsQueryDto) {
    return this.service.fetchProcFlowLookups(query);
  }

  /** 생산계획 SS1 — 공정흐름진행관리 (PgmSeq 2003810) */
  @Get('/proc-flow-plans')
  @ApiOperation({ summary: '생산계획 목록 (evdm_SPDPOPProdPlanModelSerialQuery)' })
  fetchProcFlowPlans(@Query() query: PopProcFlowPlansQueryDto) {
    return this.service.fetchProcFlowPlans(query);
  }

  /** 실적입력 SS2 — 공정흐름진행관리 (PgmSeq 2003810) */
  @Get('/proc-flow-entries')
  @ApiOperation({ summary: '실적입력 목록 (evdm_SPDPOPProcTypeInfoChkQuery)' })
  fetchProcFlowEntries(@Query() query: PopProcFlowEntriesQueryDto) {
    return this.service.fetchProcFlowEntries(query);
  }

  /** 쓰기 게이트 상태 (POP_WORKENTRY_WRITE_ENABLED) */
  @Get('/proc-flow-write-status')
  @ApiOperation({ summary: '공정흐름진행관리 쓰기 게이트 상태' })
  procFlowWriteStatus() {
    return this.service.procFlowWriteStatus();
  }

  /** 실적저장 — btnSave (2003282/3, A/U 자동판정) */
  @Post('/proc-flow-chk-save')
  @UseGuards(PopSessionGuard)
  @ApiOperation({ summary: '실적입력 일괄 저장 (evdm_SPDPOPProcTypeInfoChkSave)' })
  saveProcFlowChk(@Body() dto: PopProcFlowChkSaveDto) {
    return this.service.saveProcFlowChk(dto);
  }

  /** 완료/해제 토글 — SS2 Check 버튼 (SaveType='Indv') */
  @Post('/proc-flow-chk-toggle')
  @UseGuards(PopSessionGuard)
  @ApiOperation({ summary: '실적입력 완료/해제 단건 토글' })
  toggleProcFlowChk(@Body() dto: PopProcFlowChkToggleDto) {
    return this.service.toggleProcFlowChk(dto);
  }

  /** 실적삭제 — btndelete (WorkingTag='D') */
  @Post('/proc-flow-chk-delete')
  @UseGuards(PopSessionGuard)
  @ApiOperation({ summary: '실적입력 선택 행 삭제' })
  deleteProcFlowChk(@Body() dto: PopProcFlowChkDeleteDto) {
    return this.service.deleteProcFlowChk(dto);
  }

  /** 시작/종료 저장 — Btn_Start/Btn_End (Check→ATSave→IndividualSave 트랜잭션) */
  @Post('/work-save')
  @UseGuards(PopSessionGuard)
  @AllowKiosk() // 라인 전용 페이지 단말세션 허용 (현장 실적 쓰기)
  @ApiOperation({ summary: '작업 시작/종료 저장 (원화면 2003220/4 체인)' })
  saveWork(@Body() dto: PopWorkSaveDto) {
    return this.service.saveWork(dto);
  }

  /** 실적삭제 — Btn_Del (StopSave→IndividualSave 트랜잭션, State='Del') */
  @Post('/worker-delete')
  @UseGuards(PopSessionGuard)
  @AllowKiosk() // 라인 전용 페이지 단말세션 허용 (현장 실적 쓰기)
  @ApiOperation({ summary: '투입 작업자 실적삭제 (원화면 2003220/5 체인)' })
  deleteWorkers(@Body() dto: PopWorkerDeleteDto) {
    return this.service.deleteWorkers(dto);
  }

  /* ---------------- 팝업 (2단계) ---------------- */

  @Get('/proc-error-history')
  @ApiOperation({ summary: '공정이상 이력 조회 (팝업 2003747)' })
  fetchProcErrorHistory(@Query() query: PopProcErrorHistoryQueryDto) {
    return this.service.fetchProcErrorHistory(query);
  }

  @Post('/proc-error')
  @UseGuards(PopSessionGuard)
  @AllowKiosk() // 라인 전용 페이지 단말세션 허용 (현장 실적 쓰기)
  @ApiOperation({ summary: '공정이상 발생 등록 (작업중단 동반 선택)' })
  saveProcError(@Body() dto: PopProcErrorSaveDto) {
    return this.service.saveProcError(dto);
  }

  @Post('/proc-error-cancel')
  @UseGuards(PopSessionGuard)
  @AllowKiosk() // 라인 전용 페이지 단말세션 허용 (현장 실적 쓰기)
  @ApiOperation({ summary: '공정이상 해제' })
  cancelProcError(@Body() dto: PopProcErrorCancelDto) {
    return this.service.cancelProcError(dto);
  }

  @Get('/worker-info')
  @ApiOperation({ summary: '투입 작업자 단건 조회 (시간수정 팝업 2003750)' })
  fetchWorkerInfo(@Query() query: PopWorkerInfoQueryDto) {
    return this.service.fetchWorkerInfo(query);
  }

  @Post('/worker-time')
  @UseGuards(PopSessionGuard)
  @AllowKiosk() // 라인 전용 페이지 단말세션 허용 (현장 실적 쓰기)
  @ApiOperation({ summary: '작업 시간/실적 수정 (State=Edit)' })
  saveWorkerTime(@Body() dto: PopWorkerTimeSaveDto) {
    return this.service.saveWorkerTime(dto);
  }

  @Get('/downtime-init')
  @ApiOperation({ summary: '비가동 초기 조회 (공통 생산계획/공정, 팝업 2003806)' })
  fetchDownTimeInit(@Query() query: PopDownTimeInitQueryDto) {
    return this.service.fetchDownTimeInit(query);
  }

  @Post('/downtime')
  @UseGuards(PopSessionGuard)
  @AllowKiosk() // 라인 전용 페이지 단말세션 허용 (현장 실적 쓰기)
  @ApiOperation({ summary: '비가동(생산외) 등록 (4단 체인, WorkStatus=2000278005)' })
  saveDownTime(@Body() dto: PopDownTimeSaveDto) {
    return this.service.saveDownTime(dto);
  }

  @Get('/multi/list')
  @ApiOperation({ summary: '멀티작업 목록 (팝업 2003759)' })
  fetchMultiList(@Query() query: PopMultiListQueryDto) {
    return this.service.fetchMultiList(query);
  }

  @Get('/multi/prod-plans')
  @ApiOperation({ summary: '멀티작업 생산계획 조회' })
  fetchMultiProdPlans(@Query() query: PopMultiProdPlansQueryDto) {
    return this.service.fetchMultiProdPlans(query);
  }

  @Get('/multi/procs')
  @ApiOperation({ summary: '멀티작업 공정 조회' })
  fetchMultiProcs(@Query() query: PopMultiProcsQueryDto) {
    return this.service.fetchMultiProcs(query);
  }

  @Post('/multi/action')
  @UseGuards(PopSessionGuard)
  @AllowKiosk() // 라인 전용 페이지 단말세션 허용 (현장 실적 쓰기)
  @ApiOperation({ summary: '멀티작업 시작/중단/종료/실적수정/그룹삭제' })
  multiAction(@Body() dto: PopMultiActionDto) {
    return this.service.multiAction(dto);
  }
}
