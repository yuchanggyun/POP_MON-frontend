import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PopVirtWorkEntryRepository } from './pop-virt-work-entry.repository';
import { PopVirtPlanLinkRepository } from './pop-virt-plan-link.repository';
import { validatePlanDates } from './pop-virt-plan-link.rules.util';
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

@Injectable()
export class PopVirtWorkEntryService {
  constructor(
    private readonly repo: PopVirtWorkEntryRepository,
    private readonly planLinkRepo: PopVirtPlanLinkRepository,
    private readonly config: ConfigService,
  ) {}

  /** 발행·가상 실적 쓰기 게이트 (기본 차단) */
  protected assertWriteEnabled() {
    if (this.config.get('POP_VIRT_WORKENTRY_WRITE_ENABLED') !== 'true') {
      throw new ForbiddenException(
        '가상 실적 쓰기가 비활성화되어 있습니다 (POP_VIRT_WORKENTRY_WRITE_ENABLED).',
      );
    }
  }

  /** 매핑(실테이블 이관) 게이트 (기본 차단) */
  protected assertMapEnabled() {
    if (this.config.get('POP_VIRT_MAPPING_WRITE_ENABLED') !== 'true') {
      throw new ForbiddenException(
        '생산계획 매핑이 비활성화되어 있습니다 (POP_VIRT_MAPPING_WRITE_ENABLED).',
      );
    }
  }

  /** 가상지시 계획연결 원클릭 체인 게이트 (기본 차단) — linkExecute 첫 줄 */
  protected assertPlanLinkEnabled() {
    if (this.config.get('POP_VIRT_PLANLINK_WRITE_ENABLED') !== 'true') {
      throw new ForbiddenException(
        '가상지시 계획연결이 비활성화되어 있습니다 (POP_VIRT_PLANLINK_WRITE_ENABLED).',
      );
    }
  }

  fetchVirtOrders(q: VirtOrdersQueryDto) {
    return this.repo.fetchVirtOrders(q);
  }
  fetchVirtProcs(q: VirtProcsQueryDto) {
    return this.repo.fetchVirtProcs(q);
  }
  fetchVirtWorkers(q: VirtWorkersQueryDto) {
    return this.repo.fetchVirtWorkers(q);
  }
  fetchTemplates(q: TemplatesQueryDto) {
    return this.repo.fetchTemplates(q);
  }
  fetchTemplateProcs(q: TemplateProcsQueryDto) {
    return this.repo.fetchTemplateProcs(q);
  }
  fetchModels(q: ModelsQueryDto) {
    return this.repo.fetchModels(q);
  }
  fetchMapCandidates(q: MapCandidatesQueryDto) {
    return this.repo.fetchMapCandidates(q);
  }

  async issue(dto: VirtIssueDto) {
    this.assertWriteEnabled();
    const procs = await this.repo.fetchTemplateProcs({
      templateSeq: dto.templateSeq,
    });
    if (procs.length === 0) {
      throw new BadRequestException('템플릿에 전개 가능한 공정이 없습니다.');
    }
    return this.repo.issueOrder(dto, procs);
  }
  async cancel(dto: VirtCancelDto) {
    this.assertWriteEnabled();
    await this.repo.cancelOrder(dto);
    return { ok: true };
  }

  async workSave(dto: VirtWorkSaveDto) {
    this.assertWriteEnabled();
    return this.repo.saveWork(dto);
  }
  async workerSave(dto: VirtWorkerSaveDto) {
    this.assertWriteEnabled();
    await this.repo.saveWorker(dto);
    return { ok: true };
  }

  async map(dto: VirtMapDto) {
    this.assertMapEnabled();
    const r = await this.repo.executeMap(dto);
    return { ok: true, ...r };
  }

  /** 조회 전용 — 게이트 무관. itemSeq 지정 시 그 품목 기준으로 유도값 재산출 */
  linkPreview(q: PlanLinkPreviewQueryDto) {
    return this.planLinkRepo.linkPreview(q.virtOrderSeq, q.itemSeq);
  }

  /** 조회 전용 — 게이트 무관 */
  itemSearch(q: ItemSearchQueryDto) {
    return this.planLinkRepo.itemSearch(q.keyword);
  }

  async linkExecute(dto: PlanLinkExecuteDto, userSeq: number) {
    this.assertPlanLinkEnabled();
    // 서버 경계 검증 — DTO @Matches(8자리) 이후 실존 캘린더·종료≥시작 차단(UI 우회 직접호출 방어)
    const dateErr = validatePlanDates(dto.srtDate, dto.endDate);
    if (dateErr) throw new BadRequestException(dateErr);
    // userSeq는 PopSessionGuard가 세션에서 주입(body 미신뢰)
    const r = await this.planLinkRepo.linkExecute(dto, userSeq);
    return { ok: true, ...r };
  }
}
