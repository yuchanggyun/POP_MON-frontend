import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { TemplateVersionRepository } from './template-version.repository';
import {
  TemplateVersionResponseDto,
  TemplateItemResponseDto,
  CreateTemplateVersionResponseDto,
  GetTemplateVersionsQueryDto,
  GetTemplateItemsQueryDto,
  CreateTemplateVersionDto,
  ActivateTemplateVersionDto,
  TemplateVersionDbDto,
  TemplateItemDbDto,
} from './dto/template-version.dto';

@Injectable()
export class TemplateVersionService {
  constructor(
    private readonly repository: TemplateVersionRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TemplateVersionService.name);
  }

  /**
   * 템플릿의 모든 버전 조회
   */
  async getVersions(
    params: GetTemplateVersionsQueryDto,
  ): Promise<TemplateVersionResponseDto[]> {
    this.logger.debug(
      {
        event: 'svc.template_version.get_versions',
        templateSeq: params.templateSeq,
      },
      'get versions',
    );

    const dbRows = await this.repository.findVersions(params);
    return dbRows.map((row) => this.mapVersionToDto(row));
  }

  /**
   * 현재 활성 버전 번호 조회
   */
  async getActiveVersionNo(
    companySeq: number,
    templateSeq: number,
    referenceDate?: string,
  ): Promise<number> {
    return this.repository.findActiveVersionNo(
      companySeq,
      templateSeq,
      referenceDate,
    );
  }

  /**
   * 특정 버전의 템플릿 항목 조회
   */
  async getTemplateItems(
    params: GetTemplateItemsQueryDto,
  ): Promise<TemplateItemResponseDto[]> {
    this.logger.debug(
      {
        event: 'svc.template_version.get_items',
        templateSeq: params.templateSeq,
        versionNo: params.versionNo,
      },
      'get template items',
    );

    const dbRows = await this.repository.findTemplateItems(params);
    return dbRows.map((row) => this.mapItemToDto(row));
  }

  /**
   * 새 버전 생성
   */
  async createVersion(
    params: CreateTemplateVersionDto,
  ): Promise<CreateTemplateVersionResponseDto> {
    this.logger.debug(
      {
        event: 'svc.template_version.create',
        templateSeq: params.templateSeq,
        createUserSeq: params.createUserSeq,
      },
      'create new version',
    );

    try {
      const newVersionNo = await this.repository.createVersion(params);

      this.logger.info(
        {
          event: 'svc.template_version.created',
          templateSeq: params.templateSeq,
          newVersionNo,
        },
        'version created successfully',
      );

      return {
        success: true,
        newVersionNo,
        message: `버전 ${newVersionNo} 생성 완료`,
      };
    } catch (error) {
      this.logger.error(
        {
          event: 'svc.template_version.create_error',
          templateSeq: params.templateSeq,
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        'failed to create version',
      );

      return {
        success: false,
        newVersionNo: 0,
        message: `버전 생성 실패: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  /**
   * 버전 활성화
   */
  async activateVersion(
    params: ActivateTemplateVersionDto,
  ): Promise<{ success: boolean; message: string }> {
    this.logger.debug(
      {
        event: 'svc.template_version.activate',
        templateSeq: params.templateSeq,
        versionNo: params.versionNo,
      },
      'activate version',
    );

    try {
      await this.repository.activateVersion(params);

      this.logger.info(
        {
          event: 'svc.template_version.activated',
          templateSeq: params.templateSeq,
          versionNo: params.versionNo,
        },
        'version activated successfully',
      );

      return {
        success: true,
        message: `버전 ${params.versionNo} 활성화 완료`,
      };
    } catch (error) {
      this.logger.error(
        {
          event: 'svc.template_version.activate_error',
          templateSeq: params.templateSeq,
          versionNo: params.versionNo,
          error: error instanceof Error ? error.message : 'Unknown error',
        },
        'failed to activate version',
      );

      return {
        success: false,
        message: `버전 활성화 실패: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  /**
   * 버전 비교 (두 버전 간 차이점)
   */
  async compareVersions(
    templateSeq: number,
    fromVersionNo: number,
    toVersionNo: number,
    companySeq?: number,
  ): Promise<{
    added: TemplateItemResponseDto[];
    removed: TemplateItemResponseDto[];
    modified: Array<{
      from: TemplateItemResponseDto;
      to: TemplateItemResponseDto;
    }>;
  }> {
    const fromItems = await this.repository.findTemplateItems({
      companySeq,
      templateSeq,
      versionNo: fromVersionNo,
    });

    const toItems = await this.repository.findTemplateItems({
      companySeq,
      templateSeq,
      versionNo: toVersionNo,
    });

    const fromMap = new Map(fromItems.map((item) => [item.Serl, item]));
    const toMap = new Map(toItems.map((item) => [item.Serl, item]));

    const added: TemplateItemResponseDto[] = [];
    const removed: TemplateItemResponseDto[] = [];
    const modified: Array<{
      from: TemplateItemResponseDto;
      to: TemplateItemResponseDto;
    }> = [];

    // 추가된 항목
    for (const [serl, item] of toMap) {
      if (!fromMap.has(serl)) {
        added.push(this.mapItemToDto(item));
      }
    }

    // 삭제된 항목
    for (const [serl, item] of fromMap) {
      if (!toMap.has(serl)) {
        removed.push(this.mapItemToDto(item));
      }
    }

    // 수정된 항목
    for (const [serl, fromItem] of fromMap) {
      const toItem = toMap.get(serl);
      if (toItem && this.isItemModified(fromItem, toItem)) {
        modified.push({
          from: this.mapItemToDto(fromItem),
          to: this.mapItemToDto(toItem),
        });
      }
    }

    return { added, removed, modified };
  }

  /**
   * DB Row -> Response DTO 변환 (Version)
   */
  private mapVersionToDto(row: TemplateVersionDbDto): TemplateVersionResponseDto {
    const statusNames: Record<string, string> = {
      A: '활성',
      I: '비활성',
      D: '초안',
    };

    return {
      companySeq: row.CompanySeq,
      templateSeq: row.TemplateSeq,
      versionNo: row.VersionNo,
      versionName: row.VersionName,
      effectiveDate: row.EffectiveDate,
      status: row.Status as 'A' | 'I' | 'D',
      statusName: statusNames[row.Status] ?? row.Status,
      createUserSeq: row.CreateUserSeq,
      createDateTime: row.CreateDateTime,
      approveUserSeq: row.ApproveUserSeq,
      approveDateTime: row.ApproveDateTime,
      remark: row.Remark,
      itemCount: row.ItemCount ?? 0,
      usedInProdPlanCount: row.UsedInProdPlanCount ?? 0,
    };
  }

  /**
   * DB Row -> Response DTO 변환 (Item)
   */
  private mapItemToDto(row: TemplateItemDbDto): TemplateItemResponseDto {
    return {
      companySeq: row.CompanySeq,
      templateSeq: row.TemplateSeq,
      versionNo: row.VersionNo,
      serl: row.Serl,
      procTypeSeq: row.ProcTypeSeq,
      procTypeName: row.ProcTypeName,
      procNo: row.ProcNo,
      isLastProc: row.IsLastProc,
      toProcNo: row.ToProcNo,
      versionName: row.VersionName,
      effectiveDate: row.EffectiveDate,
    };
  }

  /**
   * 두 항목이 다른지 비교
   */
  private isItemModified(
    from: TemplateItemDbDto,
    to: TemplateItemDbDto,
  ): boolean {
    return (
      from.ProcTypeSeq !== to.ProcTypeSeq ||
      from.ProcNo !== to.ProcNo ||
      from.ToProcNo !== to.ToProcNo ||
      from.IsLastProc !== to.IsLastProc
    );
  }
}
