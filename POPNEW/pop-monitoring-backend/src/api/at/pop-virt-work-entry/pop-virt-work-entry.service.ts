import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PopVirtWorkEntryRepository } from './pop-virt-work-entry.repository';
import {
  VirtOrdersQueryDto,
  VirtProcsQueryDto,
  VirtWorkersQueryDto,
  TemplatesQueryDto,
  TemplateProcsQueryDto,
  ModelsQueryDto,
  MapCandidatesQueryDto,
} from './dto/request/query.dto';

@Injectable()
export class PopVirtWorkEntryService {
  constructor(
    private readonly repo: PopVirtWorkEntryRepository,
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
}
