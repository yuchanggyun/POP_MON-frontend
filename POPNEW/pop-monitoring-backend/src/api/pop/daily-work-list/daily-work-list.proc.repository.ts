import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import {
  DailyWorkListTab1QueryDto,
  DailyWorkListTab2QueryDto,
} from './dto/request';
import { DailyWorkListRepository, FactUnitRow } from './daily-work-list.repository';
import {
  assembleDailyWorkListPivot,
  assertDailyWorkListSpWhitelisted,
  buildEnvelope,
  DAILY_WORK_LIST_PGM_SEQ,
  DAILY_WORK_LIST_SP_WHITELIST,
  DailyWorkListWhitelistedSp,
  mergeProdPlanNo,
  PivotResult,
  RawCellRow,
  RawColumnRow,
  RawFixedRow,
} from './daily-work-list.util';

const COMPANY_SEQ = 1;
/** SQL Server 파라미터 상한(2100) 대비 여유 청크 크기 — 화면11 리뷰 픽스 보조조회 */
const PRODPLANNO_CHUNK_SIZE = 1000;

@Injectable()
export class DailyWorkListProcRepository extends DailyWorkListRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(DailyWorkListProcRepository.name);
  }

  /** 표준 봉투 SP 실행 (조회 본체 — Tab1/Tab2) */
  private async execEnvelopeSp(
    spName: DailyWorkListWhitelistedSp,
    fields: Record<string, unknown>,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertDailyWorkListSpWhitelisted(spName);
    const entry = DAILY_WORK_LIST_SP_WHITELIST[spName];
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
    request.input('PgmSeq', sql.Int, DAILY_WORK_LIST_PGM_SEQ);

    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-daily-work-list.sp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: (result.recordsets as unknown[][]).map((r) => r.length),
      },
      'SP executed',
    );
    return result;
  }

  /** 코드헬프 SP 실행 (생산사업장 콤보 — proc-type-work 모듈과 동일 표준 시그니처) */
  private async execCodeHelpSp(
    spName: DailyWorkListWhitelistedSp,
    params: { param1?: string },
  ): Promise<sql.IProcedureResult<unknown>> {
    assertDailyWorkListSpWhitelisted(spName);
    const entry = DAILY_WORK_LIST_SP_WHITELIST[spName];
    if (!('codeHelpSeq' in entry)) {
      throw new Error(`Not a codehelp SP: ${spName}`);
    }
    const request = this.mssql.request();
    request.input('WorkingTag', sql.NVarChar(1), 'Q');
    request.input('LanguageSeq', sql.Int, 1);
    request.input('CodeHelpSeq', sql.Int, entry.codeHelpSeq);
    request.input('DefQueryOption', sql.Int, 1);
    request.input('CodeHelpType', sql.TinyInt, 1);
    request.input('PageCount', sql.Int, 5000);
    request.input('CompanySeq', sql.Int, 1);
    request.input('Keyword', sql.NVarChar(50), '');
    request.input('Param1', sql.NVarChar(50), params.param1 ?? '');
    request.input('Param2', sql.NVarChar(50), '');
    request.input('Param3', sql.NVarChar(50), '');
    request.input('Param4', sql.NVarChar(50), '');

    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-daily-work-list.codehelp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: result.recordset?.length ?? 0,
      },
      'CodeHelp SP executed',
    );
    return result;
  }

  async fetchFactUnits(): Promise<FactUnitRow[]> {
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

  async fetchTab1(query: DailyWorkListTab1QueryDto): Promise<PivotResult> {
    const result = await this.execEnvelopeSp('evdm_TPDPOPDailyWorkQuery', {
      FactUnit: query.factUnit,
      SpecSeq: query.specSeq ?? 0,
      ModelSeq: query.modelSeq ?? 0,
      SerialNo: query.serialNo ?? '',
    });
    return this.assembleWithProdPlanNo(result);
  }

  async fetchTab2(query: DailyWorkListTab2QueryDto): Promise<PivotResult> {
    const result = await this.execEnvelopeSp(
      'evdm_TPDPOPDailyWorkProdPlanQuery',
      {
        FactUnit: query.factUnit,
        SpecSeq: query.specSeq ?? 0,
        ModelSeq: query.modelSeq ?? 0,
        SerialNo: query.serialNo ?? '',
      },
    );
    return this.assembleWithProdPlanNo(result);
  }

  private assembleFromResult(
    result: sql.IProcedureResult<unknown>,
  ): PivotResult {
    const [columnRows, fixedRows, cellRows] = result.recordsets as unknown as [
      RawColumnRow[] | undefined,
      RawFixedRow[] | undefined,
      RawCellRow[] | undefined,
    ];
    return assembleDailyWorkListPivot(
      columnRows ?? [],
      fixedRows ?? [],
      cellRows ?? [],
    );
  }

  /**
   * 리뷰 픽스(2026-08-25): 조회 SP는 ProdPlanNo를 출력하지 않는다(#DynamicFixDataSet엔
   * ProdPlanSeq만 존재, recon §7). 라벨 "생산계획번호"=값 ProdPlanSeq는 오답이므로
   * distinct ProdPlanSeq로 _TPDMPSDailyProdPlan을 별도 READ-ONLY 조회해 ProdPlanNo를
   * 채운다. SP·서비스(Svc2003127) 무변경 — 이 조회는 그 바깥의 순수 보조 조회다.
   */
  private async assembleWithProdPlanNo(
    result: sql.IProcedureResult<unknown>,
  ): Promise<PivotResult> {
    const pivot = this.assembleFromResult(result);
    const prodPlanNoBySeq = await this.fetchProdPlanNoMap(
      pivot.rows.map((r) => r.prodPlanSeq),
    );
    return { columns: pivot.columns, rows: mergeProdPlanNo(pivot.rows, prodPlanNoBySeq) };
  }

  /** distinct ProdPlanSeq → ProdPlanNo. 청크 분할(파라미터 상한 대비) + 파라미터화 IN. */
  private async fetchProdPlanNoMap(
    prodPlanSeqs: number[],
  ): Promise<Map<number, string>> {
    const uniqueSeqs = Array.from(
      new Set(prodPlanSeqs.filter((n) => Number.isInteger(n) && n > 0)),
    );
    const map = new Map<number, string>();
    if (uniqueSeqs.length === 0) return map;

    for (let i = 0; i < uniqueSeqs.length; i += PRODPLANNO_CHUNK_SIZE) {
      const chunk = uniqueSeqs.slice(i, i + PRODPLANNO_CHUNK_SIZE);
      const request = this.mssql.request();
      request.input('CompanySeq', sql.Int, COMPANY_SEQ);
      const placeholders = chunk.map((seq, idx) => {
        const paramName = `s${idx}`;
        request.input(paramName, sql.Int, seq);
        return `@${paramName}`;
      });
      const startedAt = Date.now();
      const result = await request.query(`
        SELECT ProdPlanSeq, ProdPlanNo
        FROM _TPDMPSDailyProdPlan WITH(NOLOCK)
        WHERE CompanySeq = @CompanySeq AND ProdPlanSeq IN (${placeholders.join(', ')})
      `);
      this.logger.debug(
        {
          event: 'pop-daily-work-list.prodplanno',
          chunkSize: chunk.length,
          elapsedMs: Date.now() - startedAt,
          rows: result.recordset?.length ?? 0,
        },
        'ProdPlanNo lookup executed',
      );
      for (const row of (result.recordset ?? []) as {
        ProdPlanSeq: number;
        ProdPlanNo: string | null;
      }[]) {
        map.set(row.ProdPlanSeq, (row.ProdPlanNo ?? '').trim());
      }
    }
    return map;
  }
}
