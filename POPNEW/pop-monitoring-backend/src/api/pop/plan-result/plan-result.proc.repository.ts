import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { PlanResultAuxRowsQueryDto, PlanResultRowsQueryDto } from './dto/request';
import {
  PlanResultAuxRow,
  PlanResultFactUnitRow,
  PlanResultRepository,
  PlanResultRow,
} from './plan-result.repository';
import {
  PLAN_RESULT_PGM_SEQ,
  PLAN_RESULT_SP_WHITELIST,
  PlanResultWhitelistedSp,
  assertPlanResultSpWhitelisted,
  buildEnvelope,
} from './plan-result.util';

@Injectable()
export class PlanResultProcRepository extends PlanResultRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(PlanResultProcRepository.name);
  }

  /** 표준 봉투 SP 실행 (조회 본체 — 브리프 A표 evdm_SPDPOPProcPlanResultQuery/evdm_SPDPOPProcPlanQuery) */
  private async execEnvelopeSp(
    spName: PlanResultWhitelistedSp,
    fields: Record<string, unknown>,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertPlanResultSpWhitelisted(spName);
    const entry = PLAN_RESULT_SP_WHITELIST[spName];
    if (!('serviceSeq' in entry)) {
      throw new Error(`Not an envelope SP: ${spName}`);
    }
    const request = this.mssql.request();
    request.input('xmlDocument', sql.NVarChar(sql.MAX), buildEnvelope(fields));
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, entry.serviceSeq);
    request.input('WorkingTag', sql.NVarChar(10), 'Q');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, PLAN_RESULT_PGM_SEQ);
    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-plan-result.sp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: (result.recordsets as unknown[][]).map((r) => r.length),
      },
      'SP executed',
    );
    return result;
  }

  /**
   * 코드헬프 SP 실행 (표준 코드헬프 시그니처).
   * src/api/pop/proc-type-work/proc-type-work.proc.repository.ts의 구현을 복제한 것
   * (cross-import 금지 규칙 — 브리프 D표 "FactUnit 콤보 소스 미검출" 대응).
   */
  private async execCodeHelpSp(
    spName: PlanResultWhitelistedSp,
    params: { param1?: string; param2?: string },
    defQueryOption = 1,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertPlanResultSpWhitelisted(spName);
    const entry = PLAN_RESULT_SP_WHITELIST[spName];
    if (!('codeHelpSeq' in entry)) {
      throw new Error(`Not a codehelp SP: ${spName}`);
    }
    const request = this.mssql.request();
    request.input('WorkingTag', sql.NVarChar(1), 'Q');
    request.input('LanguageSeq', sql.Int, 1);
    request.input('CodeHelpSeq', sql.Int, entry.codeHelpSeq);
    request.input('DefQueryOption', sql.Int, defQueryOption);
    request.input('CodeHelpType', sql.TinyInt, 1);
    request.input('PageCount', sql.Int, 5000);
    request.input('CompanySeq', sql.Int, 1);
    request.input('Keyword', sql.NVarChar(50), '');
    request.input('Param1', sql.NVarChar(50), params.param1 ?? '');
    request.input('Param2', sql.NVarChar(50), params.param2 ?? '');
    request.input('Param3', sql.NVarChar(50), '');
    request.input('Param4', sql.NVarChar(50), '');

    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-plan-result.codehelp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: result.recordset?.length ?? 0,
      },
      'CodeHelp SP executed',
    );
    return result;
  }

  async fetchFactUnits(): Promise<PlanResultFactUnitRow[]> {
    const result = await this.execCodeHelpSp('_SCACodeHelpFactUnit', {});
    const rows = (result.recordset ?? []) as {
      FactUnit: number;
      FactUnitName: string;
    }[];
    return rows.map((r) => ({
      factUnit: r.FactUnit,
      factUnitName: (r.FactUnitName ?? '').trim(),
    }));
  }

  async fetchRows(query: PlanResultRowsQueryDto): Promise<PlanResultRow[]> {
    // 브리프 B표: 결과 SP는 전부 ISNULL 보유 — 생략분은 SP 기본값(0/''/전체)으로 귀결.
    const result = await this.execEnvelopeSp('evdm_SPDPOPProcPlanResultQuery', {
      ProdPlanNo: query.prodPlanNo ?? '',
      FactUnit: query.factUnit ?? 0,
      SrtDate: query.srtDate ?? '',
      EndDate: query.endDate ?? '',
      TemplateSeq: query.templateSeq ?? 0,
      ProcTypeSeq: query.procTypeSeq ?? 0,
      ifDate: query.ifDate,
    });
    const rows = (result.recordset ?? []) as {
      ProdPlanSeq: number;
      ProdPlanNo: string;
      PoPProcSeq: number;
      ModelName: string;
      SerialNo: string;
      ItemNo: string;
      ItemName: string;
      TemplateSeq: number;
      TemplateName: string;
      TemplatProcNo: number;
      TemplatToProcNo: number;
      ProcTypeSeq: number;
      ProcTypeName: string;
      ProcTypeProcNo: number;
      ProcTypeToProcNo: number;
      ProcSeq: number;
      ProcName: string;
      StdWorkTime: number;
      SrtDate: string;
      SrtTime: string;
      EndDate: string;
      EndTime: string;
      Remark: string;
      ProcLocSeq: number | null;
      ProcLocName: string | null;
    }[];
    return rows.map((r) => ({
      prodPlanSeq: r.ProdPlanSeq ?? 0,
      prodPlanNo: r.ProdPlanNo ?? '',
      poPProcSeq: r.PoPProcSeq ?? 0,
      modelName: r.ModelName ?? '',
      serialNo: r.SerialNo ?? '',
      itemNo: r.ItemNo ?? '',
      itemName: r.ItemName ?? '',
      templateSeq: r.TemplateSeq ?? 0,
      templateName: r.TemplateName ?? '',
      templatProcNo: r.TemplatProcNo ?? 0,
      templatToProcNo: r.TemplatToProcNo ?? 0,
      procTypeSeq: r.ProcTypeSeq ?? 0,
      procTypeName: r.ProcTypeName ?? '',
      procTypeProcNo: r.ProcTypeProcNo ?? 0,
      procTypeToProcNo: r.ProcTypeToProcNo ?? 0,
      procSeq: r.ProcSeq ?? 0,
      procName: r.ProcName ?? '',
      stdWorkTime: r.StdWorkTime ?? 0,
      srtDate: r.SrtDate ?? '',
      srtTime: r.SrtTime ?? '',
      endDate: r.EndDate ?? '',
      endTime: r.EndTime ?? '',
      remark: r.Remark ?? '',
      // FE 스키마상 nullable 확정 항목 — 기존 null 유지 (계약 유지, 변경 금지)
      procLocSeq: r.ProcLocSeq ?? null,
      procLocName: r.ProcLocName ?? null,
    }));
  }

  async fetchAuxRows(query: PlanResultAuxRowsQueryDto): Promise<PlanResultAuxRow[]> {
    // 브리프 B표: 마스터 SP는 FactUnit/ModelSeq/ItemClassSeq에 ISNULL이 없다.
    // 값이 있을 때만 envelope 필드로 채워 "생략 시 NULL" 원 동작을 그대로 재현한다.
    const fields: Record<string, unknown> = {
      ProdPlanNo: query.prodPlanNo ?? '',
      SrtDate: query.srtDate,
      EndDate: query.endDate,
    };
    if (query.factUnit !== undefined) fields.FactUnit = query.factUnit;
    if (query.modelSeq !== undefined) fields.ModelSeq = query.modelSeq;
    if (query.itemClassSeq !== undefined) fields.ItemClassSeq = query.itemClassSeq;

    const result = await this.execEnvelopeSp('evdm_SPDPOPProcPlanQuery', fields);
    const rows = (result.recordset ?? []) as {
      PoPProcSeq: number | null;
      ProdPlanSeq: number;
      ProdPlanNo: string;
      FactUnit: number;
      FactUnitName: string;
      ItemSeq: number;
      ItemNo: string;
      ItemName: string;
      ProdQty: number;
      SrtDate: string;
      EndDate: string;
      ItemClassSeq: number;
      ItemClassMName: string;
      ModelSeq: number;
      ModelName: string;
      SerialNo: string;
      TemplateSeq: number | null;
      TemplateName: string | null;
      ProcSrtDate: string;
      ShipDate: string | null;
    }[];
    return rows.map((r) => ({
      // FE 스키마상 nullable 확정 항목(poPProcSeq/templateSeq/templateName/shipDate) — 기존 null 유지
      poPProcSeq: r.PoPProcSeq ?? null,
      prodPlanSeq: r.ProdPlanSeq ?? 0,
      prodPlanNo: r.ProdPlanNo ?? '',
      factUnit: r.FactUnit ?? 0,
      factUnitName: r.FactUnitName ?? '',
      itemSeq: r.ItemSeq ?? 0,
      itemNo: r.ItemNo ?? '',
      itemName: r.ItemName ?? '',
      prodQty: r.ProdQty ?? 0,
      srtDate: r.SrtDate ?? '',
      endDate: r.EndDate ?? '',
      itemClassSeq: r.ItemClassSeq ?? 0,
      itemClassMName: r.ItemClassMName ?? '',
      modelSeq: r.ModelSeq ?? 0,
      modelName: r.ModelName ?? '',
      serialNo: r.SerialNo ?? '',
      templateSeq: r.TemplateSeq ?? null,
      templateName: r.TemplateName ?? null,
      procSrtDate: r.ProcSrtDate ?? '',
      shipDate: r.ShipDate ?? null,
    }));
  }
}
