import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { MetaCrudExecutor, WriteChainResult } from '../../meta-crud/meta-crud.executor';
import { PROC_TEMPLATE_REGISTRY } from '../../proc-template/proc-template.registry';
import { ProcTemplateService } from '../../proc-template/proc-template.service';
import { ProcTemplatePlanService } from '../../proc-template-plan/proc-template-plan.service';
import { PROC_TEMPLATE_PLAN_REGISTRY } from '../../proc-template-plan/proc-template-plan.registry';
import { HubRepository } from '../hub/hub.repository';
import { TemplateVerRepository } from '../template-ver/template-ver.repository';
import { RuleViolation, validateItems, validateSchedule, versionedName } from '../rules/template-rules';
import {
  ReviseDto,
  StudioCloneResult,
  StudioDetailResult,
  StudioReviseResult,
  StudioTemplateGroup,
  StudioTemplateVersionEntry,
  validateCloneDto,
  validateReviseDto,
} from './dto/studio.dto';

const WRITE_GATE_ENV_KEY = 'POP_META_STUDIO_WRITE_ENABLED';
const DDL_NOT_READY_MESSAGE = 'DDL 백필 필요';
// H-1(리뷰): 스튜디오 개정/승격은 화면5(마스터/Item)·화면6(스케줄) 저장 체인을
// execWriteChain으로 직접 재사용한다 — 그 두 서비스의 자체 게이트를 우회하지 않도록
// 스튜디오 게이트 자신 + 화면5/6 게이트까지 3개 전부를 DB 접근 전에 선행 검증한다.
const REQUIRED_WRITE_GATE_ENV_KEYS = [
  WRITE_GATE_ENV_KEY,
  PROC_TEMPLATE_REGISTRY.writeGateEnvKey,
  PROC_TEMPLATE_PLAN_REGISTRY.writeGateEnvKey,
] as const;

/** 개정·복제 공유 파이프라인 입력(cloneTemplate). */
interface CloneTemplateParams {
  sourceSeq: number;
  /** 새 마스터 이름 — 문자열 또는 원본 마스터명을 받아 만드는 함수(개정: versionedName). */
  newName: string | ((sourceName: string) => string);
  /** 'self' = 새 TemplateSeq 자신이 RootSeq(복제 = 새 계보) / number = 기존 계보 RootSeq(개정). */
  rootSeq: number | 'self';
  version: number;
  note: string | null;
  userSeq: number;
}

/**
 * POP 공정 템플릿 스튜디오 백엔드 — 개정(다음 버전 복제) 플로우.
 * 마스터/Item은 화면5(ProcTemplateService), 스케줄은 화면6(ProcTemplatePlanService)의 기존 저장 경로를
 * 그대로 재사용한다(신규 SP 없음). Ver 사이드카(TemplateVerRepository)로 계보/상태만 별도 관리.
 */
@Injectable()
export class StudioService {
  constructor(
    private readonly executor: MetaCrudExecutor,
    private readonly procTemplateService: ProcTemplateService,
    private readonly procTemplatePlanService: ProcTemplatePlanService,
    private readonly hub: HubRepository,
    private readonly verRepo: TemplateVerRepository,
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StudioService.name);
  }

  /** 계보(RootSeq) 그룹핑 목록 — 허브 usage(planCount 등) 재사용 + Ver(RootSeq/Version/Status) 조인. */
  async templates(): Promise<StudioTemplateGroup[]> {
    if (!(await this.verRepo.tableExists())) {
      throw new BadRequestException(DDL_NOT_READY_MESSAGE);
    }
    const [hubSummary, verRows] = await Promise.all([
      this.hub.summary(),
      this.verRepo.listAll(),
    ]);
    const verByTemplateSeq = new Map(verRows.map((v) => [v.TemplateSeq, v]));
    const groups = new Map<number, StudioTemplateVersionEntry[]>();

    for (const usage of hubSummary.usage) {
      const ver = verByTemplateSeq.get(usage.templateSeq);
      const rootSeq = ver?.RootSeq ?? usage.templateSeq;
      const entry: StudioTemplateVersionEntry = {
        templateSeq: usage.templateSeq,
        templateName: usage.templateName,
        version: ver?.Version ?? 1,
        status: ver?.Status ?? 'D',
        sourceSeq: ver?.SourceSeq ?? null,
        planCount: usage.planCount,
        startedPlanCount: usage.startedPlanCount,
      };
      const list = groups.get(rootSeq);
      if (list) list.push(entry);
      else groups.set(rootSeq, [entry]);
    }

    return [...groups.entries()]
      .map(([rootSeq, versions]) => {
        const sorted = [...versions].sort((a, b) => b.version - a.version);
        return { rootSeq, latestVersion: sorted[0]?.version ?? 0, versions: sorted };
      })
      .sort((a, b) => a.rootSeq - b.rootSeq);
  }

  /** Item(화면5 detail 재사용) + 스케줄(화면6 schedule 재사용) + R1/R2 위반 목록. */
  async detail(templateSeq: number): Promise<StudioDetailResult> {
    const [items, schedule] = await Promise.all([
      this.procTemplateService.detail(templateSeq),
      this.procTemplatePlanService.schedule(templateSeq),
    ]);
    const violations: RuleViolation[] = [
      ...validateItems(
        items.map((r) => ({
          ProcNo: Number(r.ProcNo),
          ToProcNo: Number(r.ToProcNo),
          IsLastProc: String(r.IsLastProc ?? ''),
        })),
      ),
      ...validateSchedule(
        schedule.map((r) => ({
          WorkStrDay: String(r.WorkStrDay ?? ''),
          WorkEndDay: String(r.WorkEndDay ?? ''),
          WorkerQty: r.WorkerQty == null ? null : Number(r.WorkerQty),
        })),
      ),
    ];
    return { items, schedule, violations };
  }

  /**
   * 개정: 마스터 A복제(채번) → Item 전행 복제(화면5 save 재사용) → Ver INSERT(status='D')
   * → 스케줄 복제(화면6 save 재사용) → predecessorAction 처리.
   * Ver INSERT를 스케줄 복제보다 앞세운 이유(리뷰 High 대응): 동시 개정 레이스로 UQ_TemplateVer_RootVer
   * 위반이 나면 스케줄행이 아직 없는 시점에 실패하므로, "그 레이스"에 한해서는 화면5 계단삭제 보상만으로
   * EVDM_TPDPOPTemplatePlan 고아행이 발생하지 않는다(그 테이블엔 삭제 경로가 없음 — MERGE-only).
   * ⚠ 정정(리뷰 Medium): 이 순서가 모든 고아행 경로를 막는 것은 아니다 — cloneSchedule() 도중(스케줄행 일부만
   * INSERT된 상태) 실패하면, 그 스케줄행들은 이미 계단삭제(D)된 신규 TemplateSeq에 종속된 채 테이블에
   * 남는다. 조회 경로(schedule/hub 등)는 살아있는 TemplateSeq만 보므로 이 잔존행은 조용히 보이지 않게 될
   * 뿐 자동으로 지워지지 않는다(수동 정리만 가능) — "고아행 절대 불가"는 동시 레이스 케이스에 한정된다.
   * Item/Ver 실패 시 보상 = 신규 템플릿 화면5 계단삭제(WorkingTag='D')만.
   * 스케줄 복제 실패 시(Ver INSERT는 이미 성공한 뒤) 보상 = 계단삭제 + verRepo.deleteVer(Status='D' 한정)로
   * 사이드카 잔존 초안행도 제거한다. 보상 자체가 실패해도 로그만 남기고 원 예외를 그대로 던진다.
   */
  async revise(templateSeq: number, body: unknown): Promise<StudioReviseResult> {
    this.assertWriteEnabled();
    const dto: ReviseDto = validateReviseDto(body);
    const userSeq = this.writeUserSeq();

    if (!(await this.verRepo.tableExists())) {
      throw new BadRequestException(DDL_NOT_READY_MESSAGE);
    }
    const cur = await this.verRepo.findByTemplate(templateSeq);
    if (!cur) {
      // 테이블은 존재하지만(DDL 백필 완료) 이 템플릿의 버전행이 없는 경우 — DDL 문제가 아니라 대상 부재.
      throw new NotFoundException(`TemplateSeq=${templateSeq}에 해당하는 버전 정보가 없습니다`);
    }

    // H-2(리뷰): version = cur.Version + 1을 계보 최신 버전 확인 없이 계산하면, 옛 버전을 개정하는
    // (정상 UI 경로에서도 발생 가능한) 경우 UQ(CompanySeq,RootSeq,Version) 위반으로 masked 500이 난다.
    // 계보(RootSeq) 전체를 조회해 cur가 최신이 아니면 즉시 400으로 차단한다.
    const lineage = await this.verRepo.findLineage(cur.RootSeq);
    const maxVersion = lineage.reduce((m, v) => Math.max(m, v.Version), 0);
    if (cur.Version !== maxVersion) {
      throw new BadRequestException(`최신 버전(v${maxVersion})에서만 개정할 수 있습니다`);
    }

    const newSeq = await this.cloneTemplate({
      sourceSeq: templateSeq,
      newName: (sourceName) => versionedName(sourceName, cur.Version + 1),
      rootSeq: cur.RootSeq,
      version: cur.Version + 1,
      note: dto.note,
      userSeq,
    });

    if (dto.predecessorAction === 'retire') {
      await this.verRepo.updateStatus(templateSeq, 'R', userSeq);
    }

    return { newTemplateSeq: newSeq, version: cur.Version + 1 };
  }

  /**
   * 복제(2026-09-03 스펙 §2.2): 선택 버전을 **새 계보**(RootSeq=신규 TemplateSeq, v1, 초안 D)로 통째 복사한다.
   * 개정과의 차이 — 최신 버전 제약(H-2) 없음(어느 버전이든 복제 가능), 구버전 처리(predecessorAction) 없음,
   * 이름은 사용자 입력(화면5 Check SP가 중복 차단 → mres.ok=false → 400). 파이프라인·보상은 cloneTemplate 공유.
   */
  async clone(templateSeq: number, body: unknown): Promise<StudioCloneResult> {
    this.assertWriteEnabled();
    const dto = validateCloneDto(body);
    const userSeq = this.writeUserSeq();

    if (!(await this.verRepo.tableExists())) {
      throw new BadRequestException(DDL_NOT_READY_MESSAGE);
    }
    const cur = await this.verRepo.findByTemplate(templateSeq);
    if (!cur) {
      throw new NotFoundException(`TemplateSeq=${templateSeq}에 해당하는 버전 정보가 없습니다`);
    }

    const newSeq = await this.cloneTemplate({
      sourceSeq: templateSeq,
      newName: dto.templateName,
      rootSeq: 'self',
      version: 1,
      note: dto.note,
      userSeq,
    });
    return { newTemplateSeq: newSeq, version: 1 };
  }

  /**
   * 개정·복제 공유 파이프라인 — ① 마스터 복제(saveMaster A, Check SP 채번) → ② Item 복제 → ③ Ver INSERT(status='D')
   * → ④ 스케줄 복제. 순서·보상 근거는 revise() 도크 참조(Ver INSERT를 스케줄보다 앞세워 레이스 고아행 방지).
   * ②~④ 실패 시 compensateRevise(계단삭제 + 조건부 deleteVer) 후 원 예외를 그대로 던진다.
   */
  private async cloneTemplate(p: CloneTemplateParams): Promise<number> {
    const masterRows = await this.executor.execQuery(
      PROC_TEMPLATE_REGISTRY,
      'masterList',
      { TemplateName: '' },
      p.userSeq,
    );
    const master = masterRows.find((r) => Number(r['TemplateSeq']) === p.sourceSeq);
    if (!master) throw new BadRequestException('template not found');

    const sourceName = String(master['TemplateName']);
    const newName = typeof p.newName === 'function' ? p.newName(sourceName) : p.newName;

    const mres = await this.executor.execWriteChain(
      PROC_TEMPLATE_REGISTRY,
      'saveMaster',
      [
        {
          WorkingTag: 'A',
          TemplateSeq: 0,
          ClassSeq: master['ClassSeq'],
          ClassName: master['ClassName'],
          TemplateName: newName,
          Remark: master['Remark'] ?? '',
        },
      ],
      p.userSeq,
    );
    if (!mres.ok) {
      throw new BadRequestException(`마스터 복제 실패: ${JSON.stringify(mres.rows)}`);
    }
    const newSeq = this.pickAssignedSeq(mres, 'TemplateSeq');

    let verInserted = false;
    try {
      await this.cloneItems(p.sourceSeq, newSeq);
      await this.verRepo.insertVer({
        templateSeq: newSeq,
        rootSeq: p.rootSeq === 'self' ? newSeq : p.rootSeq,
        version: p.version,
        sourceSeq: p.sourceSeq,
        status: 'D',
        note: p.note,
        userSeq: p.userSeq,
      });
      verInserted = true;
      await this.cloneSchedule(p.sourceSeq, newSeq);
    } catch (e) {
      await this.compensateRevise(newSeq, verInserted, p.userSeq);
      throw e;
    }
    return newSeq;
  }

  /**
   * 개정 중간 실패 보상 — 신규 템플릿 화면5 계단삭제(WorkingTag='D') + (insertVer가 이미 성공했다면)
   * Ver 사이드카 초안행 삭제(deleteVer, Status='D' 한정 가드). 각 단계는 독립 try/catch로 감싸 하나가
   * 실패해도 나머지를 시도하며, 보상 실패는 로그만 남기고 절대 던지지 않는다(원 예외 보존은 호출부 책임).
   */
  private async compensateRevise(
    newSeq: number,
    verInserted: boolean,
    userSeq: number,
  ): Promise<void> {
    try {
      await this.executor.execWriteChain(
        PROC_TEMPLATE_REGISTRY,
        'saveMaster',
        [
          {
            WorkingTag: 'D',
            TemplateSeq: newSeq,
            ClassSeq: 0,
            ClassName: '',
            TemplateName: '',
            Remark: '',
          },
        ],
        userSeq,
      );
    } catch (compErr) {
      this.logger.error(
        {
          event: 'svc.studio.revise_compensation_failed',
          step: 'master_d_chain',
          newTemplateSeq: newSeq,
          err: compErr,
        },
        '개정 보상(화면5 계단삭제) 실패 — 원 예외를 그대로 전파합니다',
      );
    }

    if (verInserted) {
      try {
        await this.verRepo.deleteVer(newSeq);
      } catch (compErr) {
        this.logger.error(
          {
            event: 'svc.studio.revise_compensation_failed',
            step: 'delete_ver',
            newTemplateSeq: newSeq,
            err: compErr,
          },
          '개정 보상(Ver 사이드카 삭제) 실패 — 원 예외를 그대로 전파합니다',
        );
      }
    }
  }

  /** A 승격 — 현재(신규 버전) Item/스케줄이 R1/R2를 통과해야만 status='A'로 전이한다. */
  async activate(templateSeq: number): Promise<{ activated: true }> {
    this.assertWriteEnabled();
    const userSeq = this.writeUserSeq();
    if (!(await this.verRepo.tableExists())) {
      throw new BadRequestException(DDL_NOT_READY_MESSAGE);
    }
    const { violations } = await this.detail(templateSeq);
    if (violations.length > 0) {
      throw new BadRequestException({
        message: 'R1/R2 위반이 있어 활성화할 수 없습니다',
        violations,
      });
    }
    await this.verRepo.updateStatus(templateSeq, 'A', userSeq);
    return { activated: true };
  }

  /** Item 복제 — 화면5 detail 조회 결과를 전행 WorkingTag='A'로 재구성해 save()에 위임(selectedTemplateSeq=newSeq 시드). */
  private async cloneItems(sourceSeq: number, newSeq: number): Promise<void> {
    const items = await this.procTemplateService.detail(sourceSeq);
    if (items.length === 0) return;
    const detail = items.map((r) => ({
      WorkingTag: 'A' as const,
      Serl: 0,
      ProcTypeSeq: Number(r['ProcTypeSeq']),
      ProcTypeName: String(r['ProcTypeName'] ?? ''),
      ProcNo: Number(r['ProcNo']),
      IsLastProc: String(r['IsLastProc'] ?? '').trim() === '1' ? '1' : '0',
      ToProcNo: Number(r['ToProcNo']),
    }));
    const res = await this.procTemplateService.save({
      master: [],
      detail,
      selectedTemplateSeq: newSeq,
    });
    if (!res.ok) {
      throw new Error(`Item 복제 실패: ${JSON.stringify(res.results)}`);
    }
  }

  /** 스케줄 복제 — 화면6 schedule(TemplateSeq=구) 결과에서 ProcTypeSeq<=0 제외(silent-drop trap 선반영) 후 TemplateSeq만 newSeq로 치환. */
  private async cloneSchedule(sourceSeq: number, newSeq: number): Promise<void> {
    const rows = await this.procTemplatePlanService.schedule(sourceSeq);
    const cloned = rows
      .filter((r) => Number(r['ProcTypeSeq']) > 0)
      .map((r) => ({
        TemplateSeq: newSeq,
        TemplatProcNo: String(r['TemplatProcNo'] ?? ''),
        ProcTypeSeq: Number(r['ProcTypeSeq']),
        ProcTypeProcNo: String(r['ProcTypeProcNo'] ?? ''),
        ProcSeq: Number(r['ProcSeq']),
        ProcLocSeq: Number(r['ProcLocSeq'] ?? 0),
        WorkStrDay: String(r['WorkStrDay'] ?? ''),
        WorkStrTime: String(r['WorkStrTime'] ?? ''),
        WorkEndDay: String(r['WorkEndDay'] ?? ''),
        WorkEndTime: String(r['WorkEndTime'] ?? ''),
        WorkerQty: Number(r['WorkerQty'] ?? 0),
      }));
    if (cloned.length === 0) return;
    const res = await this.procTemplatePlanService.save({ rows: cloned });
    if (!res.ok) {
      throw new Error('스케줄 복제 실패');
    }
  }

  /** 출력행 중 WorkingTag==='A' && Number(field)>0 첫 행에서 채번 키를 뽑는다(파이프라인 extractScalar와 동형). */
  private pickAssignedSeq(result: WriteChainResult, field: string): number {
    const found = result.rows.find((r) => r.WorkingTag === 'A' && Number(r[field]) > 0);
    if (!found) {
      throw new BadRequestException(`마스터 복제 실패 — ${field} 채번 확인 불가`);
    }
    return Number(found[field]);
  }

  /** H-1: 스튜디오·화면5·화면6 3게이트 전부 'true'여야 통과 — 하나라도 누락이면 그 이름을 특정해 403. */
  private assertWriteEnabled(): void {
    const missing = REQUIRED_WRITE_GATE_ENV_KEYS.filter(
      (key) => this.config.get<string>(key) !== 'true',
    );
    if (missing.length > 0) {
      throw new ForbiddenException(
        `쓰기 경로가 비활성화되어 있습니다 (${missing.join(', ')}).`,
      );
    }
  }

  private writeUserSeq(): number {
    return Number(this.config.get<string>('POP_META_USER_SEQ') ?? 603);
  }
}
