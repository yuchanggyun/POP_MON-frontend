import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { PinoLogger } from 'nestjs-pino';
import {
  TemplateVersionDbDto,
  TemplateItemDbDto,
  ActiveVersionDbDto,
  GetTemplateVersionsQueryDto,
  GetTemplateItemsQueryDto,
  CreateTemplateVersionDto,
  ActivateTemplateVersionDto,
} from './dto/template-version.dto';

@Injectable()
export class TemplateVersionRepository {
  private readonly DEFAULT_COMPANY_SEQ = 1;

  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TemplateVersionRepository.name);
  }

  /**
   * 템플릿의 모든 버전 조회
   */
  async findVersions(
    params: GetTemplateVersionsQueryDto,
  ): Promise<TemplateVersionDbDto[]> {
    const companySeq = params.companySeq ?? this.DEFAULT_COMPANY_SEQ;
    const { templateSeq } = params;

    this.logger.debug(
      {
        event: 'db.query',
        operation: 'find_template_versions',
        companySeq,
        templateSeq,
      },
      'find template versions',
    );

    const request = this.mssql.request();

    request.input('CompanySeq', sql.Int, companySeq);
    request.input('TemplateSeq', sql.Int, templateSeq);

    const result = await request.query(`
      SELECT
        TV.CompanySeq,
        TV.TemplateSeq,
        TV.VersionNo,
        TV.VersionName,
        TV.EffectiveDate,
        TV.Status,
        TV.CreateUserSeq,
        TV.CreateDateTime,
        TV.ApproveUserSeq,
        TV.ApproveDateTime,
        TV.Remark,
        (SELECT COUNT(*) FROM EVDM_TPDPOPTemplateItem TI
         WHERE TI.CompanySeq = TV.CompanySeq
           AND TI.TemplateSeq = TV.TemplateSeq
           AND TI.VersionNo = TV.VersionNo) AS ItemCount,
        (SELECT COUNT(*) FROM EVDM_TPDPOPDailyProdPlan PP
         WHERE PP.CompanySeq = TV.CompanySeq
           AND PP.TemplateSeq = TV.TemplateSeq
           AND PP.TemplateVersionNo = TV.VersionNo) AS UsedInProdPlanCount
      FROM EVDM_TPDPOPTemplateVersion TV
      WHERE TV.CompanySeq = @CompanySeq
        AND TV.TemplateSeq = @TemplateSeq
      ORDER BY TV.VersionNo DESC
    `);

    const rows = (result.recordset ?? []) as TemplateVersionDbDto[];

    this.logger.debug(
      {
        event: 'db.result',
        operation: 'find_template_versions',
        rowCount: rows.length,
      },
      'versions found',
    );

    return rows;
  }

  /**
   * 현재 활성 버전 번호 조회
   */
  async findActiveVersionNo(
    companySeq: number,
    templateSeq: number,
    referenceDate?: string,
  ): Promise<number> {
    const request = this.mssql.request();

    request.input('CompanySeq', sql.Int, companySeq);
    request.input('TemplateSeq', sql.Int, templateSeq);
    request.input(
      'ReferenceDate',
      sql.NChar(8),
      referenceDate ?? this.getTodayString(),
    );

    const result = await request.query(`
      SELECT TOP 1 VersionNo
      FROM EVDM_TPDPOPTemplateVersion
      WHERE CompanySeq = @CompanySeq
        AND TemplateSeq = @TemplateSeq
        AND Status = 'A'
        AND EffectiveDate <= @ReferenceDate
      ORDER BY VersionNo DESC
    `);

    const row = result.recordset?.[0] as ActiveVersionDbDto | undefined;
    return row?.VersionNo ?? 1; // 없으면 기본값 1
  }

  /**
   * 특정 버전의 템플릿 항목 조회
   */
  async findTemplateItems(
    params: GetTemplateItemsQueryDto,
  ): Promise<TemplateItemDbDto[]> {
    const companySeq = params.companySeq ?? this.DEFAULT_COMPANY_SEQ;
    const { templateSeq } = params;

    // 버전 번호가 지정되지 않으면 활성 버전 사용
    const versionNo =
      params.versionNo ??
      (await this.findActiveVersionNo(companySeq, templateSeq));

    this.logger.debug(
      {
        event: 'db.query',
        operation: 'find_template_items',
        companySeq,
        templateSeq,
        versionNo,
      },
      'find template items',
    );

    const request = this.mssql.request();

    request.input('CompanySeq', sql.Int, companySeq);
    request.input('TemplateSeq', sql.Int, templateSeq);
    request.input('VersionNo', sql.Int, versionNo);

    const result = await request.query(`
      SELECT
        TI.CompanySeq,
        TI.TemplateSeq,
        TI.VersionNo,
        TI.Serl,
        TI.ProcTypeSeq,
        PT.ProcTypeName,
        TI.ProcNo,
        TI.IsLastProc,
        TI.ToProcNo,
        TV.VersionName,
        TV.EffectiveDate
      FROM EVDM_TPDPOPTemplateItem TI
      JOIN EVDM_TPDPOPTemplateVersion TV
        ON TI.CompanySeq = TV.CompanySeq
        AND TI.TemplateSeq = TV.TemplateSeq
        AND TI.VersionNo = TV.VersionNo
      LEFT JOIN EVDM_TPDPOPProcType PT
        ON TI.CompanySeq = PT.CompanySeq
        AND TI.ProcTypeSeq = PT.ProcTypeSeq
      WHERE TI.CompanySeq = @CompanySeq
        AND TI.TemplateSeq = @TemplateSeq
        AND TI.VersionNo = @VersionNo
      ORDER BY TI.ProcNo
    `);

    const rows = (result.recordset ?? []) as TemplateItemDbDto[];

    this.logger.debug(
      {
        event: 'db.result',
        operation: 'find_template_items',
        rowCount: rows.length,
      },
      'items found',
    );

    return rows;
  }

  /**
   * 새 버전 생성
   */
  async createVersion(params: CreateTemplateVersionDto): Promise<number> {
    const companySeq = params.companySeq ?? this.DEFAULT_COMPANY_SEQ;
    const { templateSeq, versionName, effectiveDate, createUserSeq, remark } =
      params;

    this.logger.debug(
      {
        event: 'db.sp.call',
        operation: 'create_template_version',
        companySeq,
        templateSeq,
        createUserSeq,
      },
      'create new version',
    );

    const request = this.mssql.request();

    request.input('CompanySeq', sql.Int, companySeq);
    request.input('TemplateSeq', sql.Int, templateSeq);
    request.input('VersionName', sql.NVarChar(100), versionName ?? null);
    request.input(
      'EffectiveDate',
      sql.NChar(8),
      effectiveDate ?? this.getTodayString(),
    );
    request.input('CreateUserSeq', sql.Int, createUserSeq);
    request.input('Remark', sql.NVarChar(500), remark ?? null);
    request.output('NewVersionNo', sql.Int);

    await request.execute('sp_CreateTemplateVersion');

    const newVersionNo = request.parameters.NewVersionNo.value as number;

    this.logger.debug(
      {
        event: 'db.sp.result',
        operation: 'create_template_version',
        newVersionNo,
      },
      'version created',
    );

    return newVersionNo;
  }

  /**
   * 버전 활성화
   */
  async activateVersion(params: ActivateTemplateVersionDto): Promise<void> {
    const companySeq = params.companySeq ?? this.DEFAULT_COMPANY_SEQ;
    const { templateSeq, versionNo, approveUserSeq } = params;

    this.logger.debug(
      {
        event: 'db.sp.call',
        operation: 'activate_template_version',
        companySeq,
        templateSeq,
        versionNo,
        approveUserSeq,
      },
      'activate version',
    );

    const request = this.mssql.request();

    request.input('CompanySeq', sql.Int, companySeq);
    request.input('TemplateSeq', sql.Int, templateSeq);
    request.input('VersionNo', sql.Int, versionNo);
    request.input('ApproveUserSeq', sql.Int, approveUserSeq);

    await request.execute('sp_ActivateTemplateVersion');

    this.logger.debug(
      {
        event: 'db.sp.result',
        operation: 'activate_template_version',
        success: true,
      },
      'version activated',
    );
  }

  /**
   * 오늘 날짜 문자열 (YYYYMMDD)
   */
  private getTodayString(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  }
}
