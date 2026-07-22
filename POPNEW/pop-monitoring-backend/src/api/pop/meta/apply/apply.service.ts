import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { TemplateVerRepository } from '../template-ver/template-ver.repository';
import { validateSchedule } from '../rules/template-rules';
import {
  ClassifierCurrentStep,
  ClassifierNewStep,
  StepClassification,
  classifySteps,
} from './apply-classifier';
import { deriveBaseDate, shiftDates } from './apply-date';
import { ApplyRepository } from './apply.repository';
import {
  ApplyKeysDto,
  ApplyPreview,
  ApplyResult,
  ApplyStepDiff,
  ApplyTargetEntry,
  InsertChangeStep,
  InsertPlanStep,
  validateApplyKeys,
} from './dto/apply.dto';

const WRITE_GATE_ENV_KEY = 'POP_META_APPLY_WRITE_ENABLED';
const DDL_NOT_READY_MESSAGE = 'DDL 백필 필요';
const DIGITS_RE = /^[0-9]+$/;
// M-A(리뷰): R2(template-rules.ts DAY_OFFSET_RE)와 동형 — '0'은 유효한 일차 오프셋이 아니다.
// 예전엔 DIGITS_RE(0 포함)로 조인 소실 가드를 통과시켜 OldWorkStrDay='0'인 구템플릿 행이
// deriveBaseDate까지 흘러가 plain Error → 마스킹된 500을 냈다(옛 템플릿 데이터 실측).
const POSITIVE_DAY_RE = /^[1-9][0-9]*$/;
const SRT_DATE_RE = /^\d{8}$/;

interface CurStep extends ClassifierCurrentStep {
  templateSeq: number;
  templatToProcNo: string | null;
  procTypeToProcNo: string | null;
  procLocSeq: number | null;
  srtDate: string;
  srtTime: string;
  endDate: string;
  endTime: string;
  itemClassSeq: number | null;
  modelSeq: number | null;
  serialNo: string | null;
  workOrderSeq: number | null;
  procName: string | null;
  oldWorkStrDay: string | null;
}

interface NewStep extends ClassifierNewStep {
  templatToProcNo: string | null;
  procTypeToProcNo: string | null;
  procLocSeq: number | null;
  procName: string | null;
  workStrDay: number;
  workEndDay: number;
  workStrTime: string;
  workEndTime: string;
}

interface PreviewContext {
  preview: ApplyPreview;
  cls: StepClassification<CurStep, NewStep>;
  planRows: CurStep[];
  /** 식별키 → 새 일정(전 템플릿 스텝 범위로 주말밀기 계산 — SP의 MIN~MAX 달력과 동일 범위). */
  dateByK: Record<string, { srtDate: string; endDate: string }>;
  base: string;
  maxSerl: number;
}

const stepKey = (s: {
  templatProcNo: string;
  procTypeSeq: number;
  procTypeProcNo: string;
  procSeq: number;
}): string => `${s.templatProcNo}|${s.procTypeSeq}|${s.procTypeProcNo}|${s.procSeq}`;

/**
 * 재적용 백엔드 — 미시작 스텝만 새 템플릿 버전 스텝으로 교체(단일 트랜잭션).
 * 데이터 무결성 원칙:
 * - 시작 스텝(그룹 보수 판정)은 절대 삭제/수정하지 않는다.
 * - 날짜는 실측 검증된 AllSave 공식(45/45 PASS)만 사용 — 추정 변환 금지.
 * - execute는 tx 내부에서 preview와 동일 함수로 재분류, 드리프트 시 409.
 * 실측 근거: docs/pop-meta-improve/probe-apply-basedate.md
 */
@Injectable()
export class ApplyService {
  constructor(
    private readonly repo: ApplyRepository,
    private readonly verRepo: TemplateVerRepository,
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ApplyService.name);
  }

  /** 구버전 템플릿 사용 + 미시작 스텝 ≥1 계획 목록 (조회 전용, 게이트 무관). */
  async targets(): Promise<ApplyTargetEntry[]> {
    if (!(await this.verRepo.tableExists())) {
      throw new BadRequestException(DDL_NOT_READY_MESSAGE);
    }
    return this.repo.loadTargets();
  }

  /** 미리보기 (조회 전용, 게이트 무관). */
  async preview(query: unknown): Promise<ApplyPreview> {
    const dto = validateApplyKeys(query);
    const ctx = await this.buildPreview(dto);
    return ctx.preview;
  }

  /**
   * 실행 — 게이트(403, DB 접근 전) → 활성 버전/계보 검증 → 사전 preview →
   * 트랜잭션: 재분류(드리프트 409) → 불변 가드 → DELETE(4열 PK) → INSERT(MAX+n) →
   * Change 이력(전역 MAX+1) → insertApply(tx) → 사후 검증 → commit.
   */
  async execute(body: unknown): Promise<ApplyResult> {
    this.assertWriteEnabled();
    const dto = validateApplyKeys(body);

    const toVer = await this.verRepo.findByTemplate(dto.toTemplateSeq);
    if (!toVer || toVer.Status !== 'A') {
      throw new BadRequestException(
        `대상 템플릿(TemplateSeq=${dto.toTemplateSeq})이 활성(A) 버전이 아닙니다`,
      );
    }

    const pre = await this.buildPreview(dto);
    const fromTemplateSeq = pre.preview.fromTemplateSeq;
    if (fromTemplateSeq === dto.toTemplateSeq) {
      throw new BadRequestException('현재 계획이 이미 대상 템플릿을 사용 중입니다');
    }
    const fromVer = await this.verRepo.findByTemplate(fromTemplateSeq);
    if (fromVer && fromVer.RootSeq !== toVer.RootSeq) {
      throw new BadRequestException(
        `대상 템플릿이 같은 계보(RootSeq)가 아닙니다 — from RootSeq=${fromVer.RootSeq}, to RootSeq=${toVer.RootSeq}`,
      );
    }

    const userSeq = this.writeUserSeq();
    const tx = this.repo.beginTransaction();
    await tx.begin();
    try {
      const result = await this.executeInTransaction(tx, dto, pre, fromTemplateSeq, userSeq);
      await tx.commit();
      this.logger.info(
        {
          event: 'svc.apply.executed',
          ...dto,
          fromTemplateSeq,
          applySeq: result.applySeq,
          kept: result.kept,
          replaced: result.replaced,
          added: result.added,
          dropped: result.dropped,
        },
        '재적용 완료',
      );
      return result;
    } catch (e) {
      try {
        await tx.rollback();
      } catch (rollbackErr) {
        this.logger.error(
          { event: 'svc.apply.rollback_failed', ...dto, err: rollbackErr },
          '재적용 롤백 실패 — 원 예외를 그대로 전파합니다',
        );
      }
      throw e;
    }
  }

  private async executeInTransaction(
    tx: sql.Transaction,
    dto: ApplyKeysDto,
    pre: PreviewContext,
    fromTemplateSeq: number,
    userSeq: number,
  ): Promise<ApplyResult> {
    // ① 실행 시점 재분류 — preview와 동일 함수(buildPreview) 사용, 달라졌으면 409
    const cur = await this.buildPreview(dto, tx);
    if (JSON.stringify(pre.preview) !== JSON.stringify(cur.preview)) {
      throw new ConflictException(
        '미리보기 이후 계획 또는 템플릿이 변경되었습니다 — 미리보기를 다시 실행하세요',
      );
    }

    // ② 불변 가드(방어선): 삭제 대상에 시작 스텝/작업지시 연결 스텝이 있으면 전체 거부
    const del = cur.cls.deleteRows;
    if (del.some((r) => r.started)) {
      throw new ConflictException('시작된 스텝이 삭제 대상에 포함되어 전체 거부합니다');
    }
    if (del.some((r) => (r.workOrderSeq ?? 0) !== 0)) {
      throw new ConflictException('작업지시가 연결된 스텝은 삭제할 수 없습니다 — 전체 거부');
    }
    if (del.length === 0 && cur.cls.insertSteps.length === 0) {
      throw new BadRequestException('적용할 변경이 없습니다');
    }

    // ③ 미시작 행 DELETE — 4열 PK 지정, 영향 행수 = 기대치 검증
    const serls = del.map((r) => r.poPProcSerl);
    const deleted = await this.repo.deletePlanRows(tx, dto.popProcSeq, dto.prodPlanSeq, serls);
    if (deleted !== serls.length) {
      throw new Error(`DELETE 영향 행수 불일치 — 기대 ${serls.length}, 실제 ${deleted}`);
    }

    // ④ 새 스텝 INSERT — PoPProcSerl = 기존 MAX + n, TemplateSeq = 새 버전
    const planConst = cur.planRows[0];
    const insertRows: InsertPlanStep[] = cur.cls.insertSteps.map((s, i) => {
      const dates = cur.dateByK[stepKey(s)];
      if (!dates) throw new Error(`새 스텝 일자 계산 누락: ${stepKey(s)}`);
      return {
        poPProcSerl: cur.maxSerl + i + 1,
        templateSeq: dto.toTemplateSeq,
        templatProcNo: s.templatProcNo,
        templatToProcNo: s.templatToProcNo,
        procTypeSeq: s.procTypeSeq,
        procTypeProcNo: s.procTypeProcNo,
        procTypeToProcNo: s.procTypeToProcNo,
        procSeq: s.procSeq,
        procLocSeq: s.procLocSeq,
        srtDate: dates.srtDate,
        srtTime: s.workStrTime,
        endDate: dates.endDate,
        endTime: s.workEndTime,
        itemClassSeq: planConst.itemClassSeq,
        modelSeq: planConst.modelSeq,
        serialNo: planConst.serialNo,
      };
    });
    const inserted = await this.repo.insertPlanRows(
      tx,
      { popProcSeq: dto.popProcSeq, prodPlanSeq: dto.prodPlanSeq },
      insertRows,
      userSeq,
    );
    if (inserted !== insertRows.length) {
      throw new Error(`INSERT 영향 행수 불일치 — 기대 ${insertRows.length}, 실제 ${inserted}`);
    }

    // ⑤ 변경 전 자료 이력 — ResultChkProcUpdate 채번 규칙(전역 MAX+1, Serl 1..n) 그대로
    const nextByK = new Map(
      cur.cls.replace.map((r) => [stepKey(r.next), r.next] as const),
    );
    const changeRows: InsertChangeStep[] = del.map((old) => {
      const next = nextByK.get(stepKey(old));
      const dates = next ? cur.dateByK[stepKey(next)] : undefined;
      return {
        poPProcSerl: old.poPProcSerl,
        templateSeq: old.templateSeq,
        templatProcNo: old.templatProcNo,
        templatToProcNo: old.templatToProcNo,
        procTypeSeq: old.procTypeSeq,
        procTypeProcNo: old.procTypeProcNo,
        procTypeToProcNo: old.procTypeToProcNo,
        procSeq: old.procSeq,
        // replace: 새 값 / drop: 후속이 없으므로 이전값 그대로(Prev_*가 원본 보존)
        procLocSeq: next ? next.procLocSeq : old.procLocSeq,
        prevProcLocSeq: old.procLocSeq,
        srtDate: dates ? dates.srtDate : old.srtDate,
        srtTime: next ? next.workStrTime : old.srtTime,
        endDate: dates ? dates.endDate : old.endDate,
        endTime: next ? next.workEndTime : old.endTime,
        prevSrtDate: old.srtDate,
        prevSrtTime: old.srtTime,
        prevEndDate: old.endDate,
        prevEndTime: old.endTime,
      };
    });
    const changeSeq = await this.repo.nextChangeSeq(tx);
    const changeInserted = await this.repo.insertChangeRows(
      tx,
      changeSeq,
      changeRows,
      { popProcSeq: dto.popProcSeq, prodPlanSeq: dto.prodPlanSeq },
      userSeq,
    );
    if (changeInserted !== changeRows.length) {
      throw new Error(`Change 이력 행수 불일치 — 기대 ${changeRows.length}, 실제 ${changeInserted}`);
    }

    // ⑥ 적용 이력 사이드카 (동일 트랜잭션)
    await this.verRepo.insertApply(
      {
        prodPlanSeq: dto.prodPlanSeq,
        popProcSeq: dto.popProcSeq,
        fromTemplateSeq,
        toTemplateSeq: dto.toTemplateSeq,
        kept: cur.preview.kept,
        replaced: cur.preview.replaced,
        added: cur.preview.added,
        userSeq,
      },
      tx,
    );

    // ⑦ 사후 검증 — keep 행 불변 + 총 행수/신규 행 정합. 불일치면 롤백.
    const post = await this.repo.loadPlanKeyRows(tx, dto.popProcSeq, dto.prodPlanSeq);
    const postBySerl = new Map(post.map((r) => [r.PoPProcSerl, r]));
    for (const k of cur.cls.keep) {
      const row = postBySerl.get(k.poPProcSerl);
      if (!row || row.TemplateSeq !== k.templateSeq || row.SrtDate !== k.srtDate || row.EndDate !== k.endDate) {
        throw new Error(`사후 검증 실패 — keep 행(Serl=${k.poPProcSerl})이 변경/소실되었습니다`);
      }
    }
    if (post.length !== cur.cls.keep.length + insertRows.length) {
      throw new Error(
        `사후 검증 실패 — 총 행수 불일치(기대 ${cur.cls.keep.length + insertRows.length}, 실제 ${post.length})`,
      );
    }
    for (const ins of insertRows) {
      const row = postBySerl.get(ins.poPProcSerl);
      if (!row || row.TemplateSeq !== dto.toTemplateSeq || row.SrtDate !== ins.srtDate || row.EndDate !== ins.endDate) {
        throw new Error(`사후 검증 실패 — 신규 행(Serl=${ins.poPProcSerl}) 정합 오류`);
      }
    }

    const applySeq = await this.repo.latestApplySeq(tx, {
      popProcSeq: dto.popProcSeq,
      prodPlanSeq: dto.prodPlanSeq,
      toTemplateSeq: dto.toTemplateSeq,
    });
    return { ...cur.preview, applySeq };
  }

  /**
   * preview·execute 공용 분류 — 반드시 이 단일 경로를 통해서만 분류/일자 계산한다.
   * tx 지정 시 모든 조회가 트랜잭션 내부에서 수행된다(실행 시점 재판정).
   */
  private async buildPreview(dto: ApplyKeysDto, tx?: sql.Transaction): Promise<PreviewContext> {
    const rawPlan = await this.repo.loadPlanSteps(dto.popProcSeq, dto.prodPlanSeq, tx);
    if (rawPlan.length === 0) {
      throw new NotFoundException(
        `계획을 찾을 수 없습니다 — PoPProcSeq=${dto.popProcSeq}, ProdPlanSeq=${dto.prodPlanSeq}`,
      );
    }

    // 새 템플릿 일정 오염값(R2 + 빈값) 선검증 — 추정 변환 금지, 위반 행 목록으로 400
    const schedule = await this.repo.loadTemplateSchedule(dto.toTemplateSeq, tx);
    if (schedule.length === 0) {
      throw new BadRequestException(
        `새 템플릿(TemplateSeq=${dto.toTemplateSeq})에 일정(TemplatePlan)이 없습니다`,
      );
    }
    // WorkerQty는 재적용 산식/INSERT에 쓰이지 않으므로 null로 넘겨 R2의 일차(WorkStrDay/WorkEndDay)
    // 검증만 활용한다(.206 실측: WorkerQty<=0 템플릿 9종 — 그것 때문에 재적용을 막으면 과차단).
    const violations = validateSchedule(
      schedule.map((r) => ({
        WorkStrDay: String(r.WorkStrDay ?? ''),
        WorkEndDay: String(r.WorkEndDay ?? ''),
        WorkerQty: null,
      })),
    );
    const emptyRows = schedule
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => !DIGITS_RE.test(String(r.WorkStrDay ?? '')) || !DIGITS_RE.test(String(r.WorkEndDay ?? '')))
      .map(({ r, i }) => ({
        row: i + 1,
        templatProcNo: r.TemplatProcNo,
        procTypeProcNo: r.ProcTypeProcNo,
        workStrDay: r.WorkStrDay,
        workEndDay: r.WorkEndDay,
      }));
    if (violations.length > 0 || emptyRows.length > 0) {
      throw new BadRequestException({
        message: `새 템플릿(TemplateSeq=${dto.toTemplateSeq}) 일정에 오염값이 있어 재적용할 수 없습니다 — 화면6에서 정정 후 다시 시도하세요`,
        violations,
        invalidRows: emptyRows,
      });
    }

    const rawTemplate = await this.repo.loadNewTemplateSteps(dto.toTemplateSeq, tx);
    if (rawTemplate.length === 0) {
      throw new BadRequestException(
        `새 템플릿(TemplateSeq=${dto.toTemplateSeq})의 공정 구성(Item 조인)이 비었습니다`,
      );
    }

    const planRows: CurStep[] = rawPlan.map((r) => ({
      poPProcSerl: r.PoPProcSerl,
      templateSeq: r.TemplateSeq,
      templatProcNo: r.TemplatProcNo ?? '',
      templatToProcNo: r.TemplatToProcNo,
      procTypeSeq: r.ProcTypeSeq,
      procTypeProcNo: r.ProcTypeProcNo ?? '',
      procTypeToProcNo: r.ProcTypeToProcNo,
      procSeq: r.ProcSeq,
      procLocSeq: r.ProcLocSeq,
      srtDate: r.SrtDate,
      srtTime: r.SrtTime,
      endDate: r.EndDate,
      endTime: r.EndTime,
      itemClassSeq: r.ItemClassSeq,
      modelSeq: r.ModelSeq,
      serialNo: r.SerialNo,
      workOrderSeq: r.WorkOrderSeq,
      procName: r.ProcName,
      oldWorkStrDay: r.OldWorkStrDay,
      started: r.Started === 1,
    }));
    const newSteps: NewStep[] = rawTemplate.map((r) => ({
      templatProcNo: r.TemplatProcNo ?? '',
      templatToProcNo: r.TemplatToProcNo,
      procTypeSeq: r.ProcTypeSeq,
      procTypeProcNo: r.ProcTypeProcNo ?? '',
      procTypeToProcNo: r.ProcTypeToProcNo,
      procSeq: r.ProcSeq,
      procLocSeq: r.ProcLocSeq,
      procName: r.ProcName,
      workStrDay: Number(r.WorkStrDay),
      workEndDay: Number(r.WorkEndDay),
      workStrTime: r.WorkStrTime,
      workEndTime: r.WorkEndTime,
    }));

    let cls: StepClassification<CurStep, NewStep>;
    try {
      cls = classifySteps(planRows, newSteps);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }

    // 미시작 스텝(=삭제 대상) 0건이면 재적용 대상이 아니다
    if (cls.deleteRows.length === 0) {
      throw new BadRequestException('미시작 스텝이 없어 재적용할 수 없습니다(전 스텝 시작됨)');
    }
    const fromSet = [...new Set(cls.deleteRows.map((r) => r.templateSeq))];
    if (fromSet.length > 1) {
      throw new BadRequestException(
        `미시작 스텝의 템플릿이 혼합 상태(${fromSet.join(',')})라 재적용할 수 없습니다`,
      );
    }
    const fromTemplateSeq = fromSet[0];

    // 기준일 역산 — 45/45 실측 검증은 "전 행이 구템플릿 일정과 조인되는" 계획만 커버한다.
    // 부분조인(일부만 조인 성립)이면 MIN(WorkStrDay)가 소실행 때문에 오판되어 전체 일정이
    // 조용히 밀릴 수 있으므로, 단 1건이라도 조인이 소실되면 검증 도메인 밖으로 간주해 거부한다.
    const unjoined = planRows.filter(
      (r) => r.oldWorkStrDay == null || !POSITIVE_DAY_RE.test(r.oldWorkStrDay),
    );
    if (unjoined.length > 0) {
      throw new BadRequestException(
        `기준일 역산 불가: 템플릿계획 조인 소실 행 ${unjoined.length}건 — 재적용 불가(실측 검증 도메인 밖)`,
      );
    }

    // Task9 통합검증 발견 결함: 계획행 SrtDate(nchar(16) 우측패딩)가 'yyyyMMdd' 8자리가
    // 아니면(빈값/공백/오염) deriveBaseDate→toUtc가 plain Error를 던져 전역 필터가 500(메시지
    // 마스킹)으로 노출된다(실계획 848/551310). 날짜 산술 진입 전 선검증해 400으로 전환한다.
    const badSrtDate = planRows.filter((r) => !SRT_DATE_RE.test((r.srtDate ?? '').trim()));
    if (badSrtDate.length > 0) {
      throw new BadRequestException(
        `기준일 역산 불가: SrtDate 비정상 행 ${badSrtDate.length}건 — 재적용 불가`,
      );
    }
    const base = deriveBaseDate(
      planRows.map((r) => ({ srtDate: r.srtDate, workStrDay: Number(r.oldWorkStrDay) })),
    );

    // 새 일정 계산 — SP와 동일하게 전 템플릿 스텝의 MIN~MAX 범위로 달력 매핑
    const dates = shiftDates(
      base,
      newSteps.map((s) => ({ strDay: s.workStrDay, endDay: s.workEndDay })),
    );
    const dateByK: Record<string, { srtDate: string; endDate: string }> = {};
    newSteps.forEach((s, i) => {
      dateByK[stepKey(s)] = dates[i];
    });

    const preview = this.toPreview(dto, fromTemplateSeq, base, cls, dateByK);
    const maxSerl = Math.max(...planRows.map((r) => r.poPProcSerl));
    return { preview, cls, planRows, dateByK, base, maxSerl };
  }

  private toPreview(
    dto: ApplyKeysDto,
    fromTemplateSeq: number,
    base: string,
    cls: StepClassification<CurStep, NewStep>,
    dateByK: Record<string, { srtDate: string; endDate: string }>,
  ): ApplyPreview {
    const newDate = (n: NewStep): string | undefined => dateByK[stepKey(n)]?.srtDate;
    const currentDiffs: ApplyStepDiff[] = [
      ...cls.keep.map((r): ApplyStepDiff => ({
        kind: 'keep',
        procTypeSeq: r.procTypeSeq,
        procSeq: r.procSeq,
        templatProcNo: r.templatProcNo,
        procName: r.procName ?? undefined,
        oldSrtDate: r.srtDate,
        popProcSerl: r.poPProcSerl,
      })),
      ...cls.replace.flatMap((pair) =>
        pair.current.map((r): ApplyStepDiff => ({
          kind: 'replace',
          procTypeSeq: r.procTypeSeq,
          procSeq: r.procSeq,
          templatProcNo: r.templatProcNo,
          procName: pair.next.procName ?? r.procName ?? undefined,
          oldSrtDate: r.srtDate,
          newSrtDate: newDate(pair.next),
          popProcSerl: r.poPProcSerl,
        })),
      ),
      ...cls.drop.map((r): ApplyStepDiff => ({
        kind: 'drop',
        procTypeSeq: r.procTypeSeq,
        procSeq: r.procSeq,
        templatProcNo: r.templatProcNo,
        procName: r.procName ?? undefined,
        oldSrtDate: r.srtDate,
        popProcSerl: r.poPProcSerl,
      })),
    ].sort((a, b) => (a.popProcSerl ?? 0) - (b.popProcSerl ?? 0));
    const addDiffs: ApplyStepDiff[] = cls.add.map((n): ApplyStepDiff => ({
      kind: 'add',
      procTypeSeq: n.procTypeSeq,
      procSeq: n.procSeq,
      templatProcNo: n.templatProcNo,
      procName: n.procName ?? undefined,
      newSrtDate: newDate(n),
    }));

    return {
      baseDate: base,
      fromTemplateSeq,
      toTemplateSeq: dto.toTemplateSeq,
      kept: cls.keep.length,
      replaced: cls.replace.reduce((sum, pair) => sum + pair.current.length, 0),
      added: cls.add.length,
      dropped: cls.drop.length,
      steps: [...currentDiffs, ...addDiffs],
    };
  }

  private assertWriteEnabled(): void {
    if (this.config.get<string>(WRITE_GATE_ENV_KEY) !== 'true') {
      throw new ForbiddenException(`쓰기 경로가 비활성화되어 있습니다 (${WRITE_GATE_ENV_KEY}).`);
    }
  }

  private writeUserSeq(): number {
    return Number(this.config.get<string>('POP_META_USER_SEQ') ?? 603);
  }
}
