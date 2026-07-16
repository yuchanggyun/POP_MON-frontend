import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PopWorkEntryRepository } from './pop-work-entry.repository';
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
import {
  PopWorkSaveDto,
  PopWorkerDeleteDto,
  PopProcContextDto,
  PopProcWorkerKeyDto,
} from './dto/request/write.dto';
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
import { PopWriteResultRow } from './pop-work-entry.write.util';
import { buildChkRows, ChkRowInput } from './pop-proc-flow-manage.util';
import { isYmRangeInverted } from './pop-proc-flow.util';
import {
  PopProcFlowChkDeleteDto,
  PopProcFlowChkRowDto,
  PopProcFlowChkSaveDto,
  PopProcFlowChkToggleDto,
  PopProcFlowEntriesQueryDto,
  PopProcFlowPlansQueryDto,
} from './dto/request/proc-flow-manage.dto';

/** 원화면 WorkStatus 코드 */
const WORK_STATUS = { start: 2000278001, end: 2000278004 } as const;
import {
  PopWorkEntryZoneRow,
  PopWorkEntryWorkerPairRow,
  PopWorkEntryPlanRow,
  PopWorkEntryProcRow,
  PopWorkEntryProcWorkerRow,
  PopPbomRow,
  PopProcTypeStatusResult,
  PopProcFlowLookupsResult,
} from './dto/internal';

function toNum(v: unknown): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

@Injectable()
export class PopWorkEntryService {
  constructor(
    private readonly repository: PopWorkEntryRepository,
    private readonly config: ConfigService,
  ) {}

  /** 쓰기 게이트: env POP_WORKENTRY_WRITE_ENABLED=true 일 때만 허용 */
  private assertWriteEnabled(): void {
    if (this.config.get<string>('POP_WORKENTRY_WRITE_ENABLED') !== 'true') {
      throw new ForbiddenException(
        '쓰기 경로가 비활성화되어 있습니다 (POP_WORKENTRY_WRITE_ENABLED).',
      );
    }
  }

  private writeUserSeq(): number {
    return Number(this.config.get<string>('POP_WORKENTRY_USER_SEQ') ?? 603);
  }

  private procFields(proc: PopProcContextDto): Record<string, unknown> {
    return {
      FactUnit: proc.factUnit,
      PoPProcSeq: proc.poPProcSeq,
      ProdPlanSeq: proc.prodPlanSeq,
      ProcTypeSeq: proc.procTypeSeq,
      ProcSeq: proc.procSeq,
      ProcName: proc.procName,
    };
  }

  /** 시작/종료 (원화면 Btn_Start/Btn_End → 2003220/4 체인) */
  async saveWork(
    dto: PopWorkSaveDto,
  ): Promise<{ ok: boolean; rows: PopWriteResultRow[] }> {
    this.assertWriteEnabled();
    const base = {
      ...this.procFields(dto.proc),
      WorkSeq: dto.proc.workSeq,
      ActualQty: dto.proc.actualQty ?? 0,
    };

    let rows: Record<string, unknown>[];
    if (dto.action === 'start') {
      if (!dto.workers?.length) {
        throw new BadRequestException('작업자를 선택하여 주시기 바랍니다.');
      }
      // Lua Btn_Start: State = WorkSeq==0 ? Ins : Upd, WorkStatus=2000278001, 작업자별 1행
      const state = dto.proc.workSeq === 0 ? 'Ins' : 'Upd';
      rows = dto.workers.map((w) => ({
        ...base,
        WorkStatus: WORK_STATUS.start,
        State: state,
        DeptSeq: w.deptSeq,
        EmpSeq: w.empSeq,
        EmpName: w.empName,
      }));
    } else {
      // Lua Btn_End: State='Upd', WorkStatus=2000278004, SS3 현재행 1행
      if (dto.proc.workSeq === 0) {
        throw new BadRequestException(
          '시작되지 않은 작업은 종료 할 수 없습니다',
        );
      }
      rows = [{ ...base, WorkStatus: WORK_STATUS.end, State: 'Upd' }];
    }
    return this.repository.execWriteChain('workSave', rows, this.writeUserSeq());
  }

  /** 실적삭제 (원화면 Btn_Del → 2003220/5 체인, State='Del') */
  async deleteWorkers(
    dto: PopWorkerDeleteDto,
  ): Promise<{ ok: boolean; rows: PopWriteResultRow[] }> {
    this.assertWriteEnabled();
    const rows = dto.workers.map((w) => ({
      ...this.procFields(dto.proc),
      State: 'Del',
      WorkSeq: w.workSeq,
      WorkSerl: w.workSerl,
      EmpSeq: w.empSeq,
      EmpSerl: w.empSerl,
      WorkingDate: w.workingDate,
      WorkingHourFr: w.workingHourFr,
      WorkingHourTo: w.workingHourTo,
      ActualQty: w.actualQty,
    }));
    return this.repository.execWriteChain(
      'workerStopSave',
      rows,
      this.writeUserSeq(),
    );
  }

  fetchFactUnits(): Promise<{ FactUnit: number; FactUnitName: string }[]> {
    return this.repository.fetchFactUnits();
  }

  fetchZones(query: PopZonesQueryDto): Promise<PopWorkEntryZoneRow[]> {
    return this.repository.fetchZones(query);
  }

  /** 작업자 2단 배치 — 원화면 Init SP의 절반 분할을 서버에서 재현 */
  async fetchWorkers(
    query: PopWorkersQueryDto,
  ): Promise<PopWorkEntryWorkerPairRow[]> {
    const flat = await this.repository.fetchWorkers(query);
    const half = Math.ceil(flat.length / 2);
    const left = flat.slice(0, half);
    const right = flat.slice(half);
    return left.map((l, i) => ({
      LeftDeptSeq: l.DeptSeq,
      LeftEmpSeq: l.EmpSeq,
      LeftEmpName: l.EmpName,
      RightDeptSeq: right[i]?.DeptSeq ?? null,
      RightEmpSeq: right[i]?.EmpSeq ?? null,
      RightEmpName: right[i]?.EmpName ?? null,
    }));
  }

  async fetchPlans(query: PopPlansQueryDto): Promise<PopWorkEntryPlanRow[]> {
    const rows = await this.repository.fetchPlans(query);
    // decimal(…,5) → number 정규화 (5.00000 → 5)
    return rows.map((r) => ({
      ...r,
      PlannedQty: toNum(r.PlannedQty),
      ActualQty: toNum(r.ActualQty),
    }));
  }

  async fetchProcs(query: PopProcsQueryDto): Promise<PopWorkEntryProcRow[]> {
    const rows = await this.repository.fetchProcs(query);
    return rows.map((r) => ({
      ...r,
      PlannedQty: toNum(r.PlannedQty),
      ActualQty: toNum(r.ActualQty),
      CompletedQty: toNum(r.CompletedQty),
    }));
  }

  async fetchProcWorkers(
    query: PopProcWorkersQueryDto,
  ): Promise<PopWorkEntryProcWorkerRow[]> {
    const rows = await this.repository.fetchProcWorkers(query);
    return rows.map((r) => ({ ...r, ActualQty: toNum(r.ActualQty) }));
  }

  async fetchPbom(query: PopPbomQueryDto): Promise<PopPbomRow[]> {
    const rows = await this.repository.fetchPbom(query);
    return rows.map((r) => ({
      ...r,
      Qty: toNum(r.Qty),
      BomQty: toNum(r.BomQty),
      OrderQty: toNum(r.OrderQty),
    }));
  }

  fetchProcTypeStatus(
    query: PopProcTypeStatusQueryDto,
  ): Promise<PopProcTypeStatusResult> {
    // 역전 범위는 SP에서 조용히 0행이 되므로 여기서 걸러 사용자에게 알린다.
    if (isYmRangeInverted(query.fromYm, query.toYm)) {
      throw new BadRequestException(
        '조회 시작월이 종료월보다 뒤입니다. 월 범위를 확인해 주세요.',
      );
    }
    return this.repository.fetchProcTypeStatus(query);
  }

  fetchProcFlowLookups(
    query: PopProcFlowLookupsQueryDto,
  ): Promise<PopProcFlowLookupsResult> {
    return this.repository.fetchProcFlowLookups(query);
  }

  fetchProcFlowPlans(
    query: PopProcFlowPlansQueryDto,
  ): Promise<Record<string, unknown>[]> {
    return this.repository.fetchProcFlowPlans(query);
  }

  fetchProcFlowEntries(
    query: PopProcFlowEntriesQueryDto,
  ): Promise<Record<string, unknown>[]> {
    return this.repository.fetchProcFlowEntries(query);
  }

  /** 쓰기 게이트 상태 — 프론트 배지/버튼 비활성용 (boolean만 노출) */
  procFlowWriteStatus(): { enabled: boolean } {
    return {
      enabled:
        this.config.get<string>('POP_WORKENTRY_WRITE_ENABLED') === 'true',
    };
  }

  private toChkInputs(rows: PopProcFlowChkRowDto[]): ChkRowInput[] {
    return rows.map((r) => ({
      prodPlanSeq: r.prodPlanSeq,
      templateSeq: r.templateSeq,
      procTypeSeq: r.procTypeSeq,
      modelSeq: r.modelSeq,
      serialNo: r.serialNo,
      workingIssue: r.workingIssue ?? null,
      remark: r.remark ?? null,
      completeDate: r.completeDate ?? null,
      completeYN: r.completeYN,
    }));
  }

  /** 실적저장 (원화면 btnSave → 2003282/3, A/U 자동판정) */
  async saveProcFlowChk(dto: PopProcFlowChkSaveDto) {
    this.assertWriteEnabled();
    const rows = buildChkRows('save', this.toChkInputs(dto.rows));
    return this.repository.execWriteChain(
      'procFlowChkWrite',
      rows,
      this.writeUserSeq(),
    );
  }

  /** 완료/해제 토글 (원화면 SS2 Check 버튼 → SaveType='Indv') */
  async toggleProcFlowChk(dto: PopProcFlowChkToggleDto) {
    this.assertWriteEnabled();
    const rows = buildChkRows('toggle', this.toChkInputs([dto.row]));
    return this.repository.execWriteChain(
      'procFlowChkWrite',
      rows,
      this.writeUserSeq(),
    );
  }

  /** 실적삭제 (원화면 btndelete → WorkingTag='D') — D행만 봉투 적재 (스펙 §1.6 함정①) */
  async deleteProcFlowChk(dto: PopProcFlowChkDeleteDto) {
    this.assertWriteEnabled();
    const rows = buildChkRows('delete', this.toChkInputs(dto.rows));
    return this.repository.execWriteChain(
      'procFlowChkWrite',
      rows,
      this.writeUserSeq(),
    );
  }

  /* ---------------- 팝업 조회 ---------------- */

  fetchProcErrorHistory(q: PopProcErrorHistoryQueryDto) {
    return this.repository.fetchPopupRows('evdm_SPDPOPProcErrorQuery', {
      WorkSeq: q.workSeq,
      WorkSerl: q.workSerl,
      EmpSeq: q.empSeq,
      EmpSerl: q.empSerl,
    });
  }

  fetchWorkerInfo(q: PopWorkerInfoQueryDto) {
    return this.repository.fetchPopupRows('evdm_SPDPOPWorkerInfoQry', {
      WorkSeq: q.workSeq,
      WorkSerl: q.workSerl,
      EmpSeq: q.empSeq,
      EmpSerl: q.empSerl,
    });
  }

  fetchDownTimeInit(q: PopDownTimeInitQueryDto) {
    return this.repository.fetchPopupRows('evdm_SPDPOPDownTimeinitQuery', {
      FactUnit: q.factUnit ?? 4,
    });
  }

  fetchMultiList(q: PopMultiListQueryDto) {
    return this.repository.fetchPopupRows(
      'evdm_SPDNewPOPDailyMultiWorkerListQuery',
      {
        FactUnit: q.factUnit ?? 4,
        ProdPlanDate: '',
        MultiWorkEndYN: q.runOnly ?? '0',
        WorkingSTDate: q.workingDateFr ?? '',
        WorkingENDDate: q.workingDateTo ?? '',
        EmpName: q.empName ?? '',
      },
    );
  }

  fetchMultiProdPlans(q: PopMultiProdPlansQueryDto) {
    return this.repository.fetchPopupRows(
      'evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery',
      {
        FactUnit: q.factUnit ?? 4,
        ProcLocSeq: q.procLocSeq,
        ModelSeq: 0,
        ItemSeq: 0,
        ProdPlanNo: '',
        StartDate: q.startDate,
        EndDate: q.endDate,
      },
    );
  }

  fetchMultiProcs(q: PopMultiProcsQueryDto) {
    return this.repository.fetchPopupRows('evdm_SPDPOPDailyMultiWorkProcQuery', {
      FactUnit: q.factUnit ?? 4,
      ProcLocSeq: q.procLocSeq,
      ProdPlanSeq: q.prodPlanSeq,
      ProcSeq: 0,
      ModelSeq: 0,
      SerialNo: '',
    });
  }

  /* ---------------- 팝업 쓰기 ---------------- */

  private workerKeyFields(w: PopProcWorkerKeyDto): Record<string, unknown> {
    return {
      WorkSeq: w.workSeq,
      WorkSerl: w.workSerl,
      EmpSeq: w.empSeq,
      EmpSerl: w.empSerl,
    };
  }

  /** 공정이상 발생 — 팝업 2003747 btnSave/btnSave3 (Check→Save [+부모 PEIn 작업중단]) */
  async saveProcError(dto: PopProcErrorSaveDto) {
    this.assertWriteEnabled();
    const userSeq = this.writeUserSeq();
    // 1) 공정이상 등록 (2003220/13: ProcErrorCheck → ProcErrorSave)
    const errorRows = dto.workers.map((w) => ({
      WorkingTag: 'A',
      ...this.workerKeyFields(w),
      StopType: dto.stopType,
      StopRemark: dto.stopRemark ?? '',
      Remark: dto.remark ?? '',
    }));
    const errorResult = await this.repository.execWriteChain(
      'procErrorSave',
      errorRows,
      userSeq,
    );
    if (!errorResult.ok || !dto.withWorkStop) {
      return { ...errorResult, workStopped: false };
    }
    // 2) 작업중단 동반 (부모 PEIn: State='Stop', WorkStatus=2000278002, ProcErrorYN='1')
    const stopRows = dto.workers.map((w) => ({
      ...this.procFields(dto.proc),
      ...this.workerKeyFields(w),
      WorkStatus: 2000278002,
      State: 'Stop',
      ProcErrorYN: '1',
      Remark: dto.remark ?? '',
      StopType: dto.stopType,
    }));
    const stopResult = await this.repository.execWriteChain(
      'workerStopSave',
      stopRows,
      userSeq,
    );
    return { ...stopResult, workStopped: stopResult.ok };
  }

  /** 공정이상 해제 — 팝업 2003747 btnSave2 → 부모 PEIn (ProcErrorCancel='1') */
  async cancelProcError(dto: PopProcErrorCancelDto) {
    this.assertWriteEnabled();
    const rows = dto.workers.map((w) => ({
      ...this.procFields(dto.proc),
      ...this.workerKeyFields(w),
      WorkStatus: 2000278002,
      State: 'Stop',
      ProcErrorYN: '0',
      Remark: '',
      StopType: 0,
    }));
    return this.repository.execWriteChain(
      'workerStopSave',
      rows,
      this.writeUserSeq(),
    );
  }

  /** 시간수정 — 팝업 2003750 수정하기 → 부모 DTIn (State='Edit') */
  async saveWorkerTime(dto: PopWorkerTimeSaveDto) {
    this.assertWriteEnabled();
    const rows = [
      {
        ...this.procFields(dto.proc),
        ...this.workerKeyFields(dto.worker),
        WorkStatus: 2000278002,
        State: 'Edit',
        WorkingHourFr: dto.workingHourFr,
        WorkingHourTo: dto.workingHourTo ?? '',
        TotalWorkingHour: dto.totalWorkingHour ?? '',
        ActualQty: dto.actualQty,
        WorkingIssue: dto.workingIssue ?? '',
        Remark: dto.remark ?? '',
      },
    ];
    return this.repository.execWriteChain(
      'workerStopSave',
      rows,
      this.writeUserSeq(),
    );
  }

  /** 비가동(생산외) 등록 — 팝업 2003806 (4단 체인, WorkStatus=2000278005) */
  async saveDownTime(dto: PopDownTimeSaveDto) {
    this.assertWriteEnabled();
    const rows = dto.workers.map((w) => ({
      WorkingTag: 'A',
      WorkSeq: 0,
      FactUnit: dto.factUnit,
      PoPProcSeq: dto.poPProcSeq,
      ProdPlanSeq: dto.prodPlanSeq,
      ProcTypeSeq: dto.procTypeSeq,
      ModelSeq: dto.modelSeq ?? 0,
      ProcSeq: dto.procSeq,
      WorkStatus: 2000278005,
      WorkingDate: dto.workingDate,
      WorkingHourFr: dto.workingHourFr,
      WorkingHourTo: dto.workingHourTo ?? '',
      TotalWorkingHour: dto.totalWorkingHour ?? '',
      WorkingIssue: dto.workingIssue,
      Remark: dto.remark ?? '',
      WorkType: '',
      EmpSeq: w.empSeq,
      EmpName: w.empName,
      DeptSeq: w.deptSeq,
    }));
    return this.repository.execWriteChain(
      'downTimeSave',
      rows,
      this.writeUserSeq(),
    );
  }

  /** 멀티작업 액션 — 팝업 2003759 (시작/중단/종료/실적수정/그룹삭제) */
  async multiAction(dto: PopMultiActionDto) {
    this.assertWriteEnabled();
    const chainByAction = {
      start: { chain: 'multiStart', tag: 'A' },
      stop: { chain: 'multiStop', tag: 'U' },
      end: { chain: 'multiEnd', tag: 'U' },
      qtyUpdate: { chain: 'multiQtyUpdate', tag: 'U' },
      delete: { chain: 'multiDelete', tag: 'D' },
    } as const;
    const { chain, tag } = chainByAction[dto.action];
    const rows = dto.rows.map((r) => ({
      WorkingTag: tag,
      FactUnit: r.factUnit,
      MultiWorkSeq: r.multiWorkSeq ?? 0,
      MultiWorkSerl: r.multiWorkSerl ?? 0,
      WorkSeq: r.workSeq ?? 0,
      WorkSerl: r.workSerl ?? 0,
      EmpSeq: r.empSeq,
      EmpSerl: r.empSerl ?? 0,
      DeptSeq: r.deptSeq,
      EmpName: r.empName,
      ProdPlanSeq: r.prodPlanSeq,
      PoPProcSeq: r.poPProcSeq,
      ProcTypeSeq: r.procTypeSeq,
      ProcSeq: r.procSeq,
      ProcName: r.procName,
      ActualQty: r.actualQty,
      WorkingDate: r.workingDate,
    }));
    return this.repository.execWriteChain(
      chain,
      rows,
      this.writeUserSeq(),
    );
  }
}
