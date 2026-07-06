import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { PinoLogger } from 'nestjs-pino';
import { TodayGridRepository } from './today-grid.repository';
import { FeTodayGridQueryWithFactUnit } from './dto/request';
import { FeTodayGridRowDbDto } from './dto/internal/today-grid-row.db.dto';

@Injectable()
export class TodayGridProcRepository extends TodayGridRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(TodayGridProcRepository.name);
  }

  /**
   * XML 생성 (구버전 /api/today-grid 시그니처 그대로 — WorkingDate 미포함 = 금일)
   */
  private buildTodayGridXml(factUnit: number): string {
    return (
      `<ROOT><DataBlock1>` +
      `<WorkingTag>A</WorkingTag>` +
      `<IDX_NO>1</IDX_NO>` +
      `<Status>0</Status>` +
      `<DataSeq>1</DataSeq>` +
      `<Selected>1</Selected>` +
      `<TABLE_NAME>DataBlock1</TABLE_NAME>` +
      `<IsChangedMst>0</IsChangedMst>` +
      `<FactUnit>${factUnit}</FactUnit>` +
      `</DataBlock1></ROOT>`
    );
  }

  /**
   * FE 조립 라인 금일 작업 그리드 조회 (Raw 데이터 반환)
   */
  async findTodayGrid(
    req: FeTodayGridQueryWithFactUnit,
  ): Promise<FeTodayGridRowDbDto[]> {
    const factUnit = req.factUnit;

    const xml = this.buildTodayGridXml(factUnit);

    this.logger.debug(
      {
        event: 'db.sp.call',
        operation: 'fe_today_grid',
        sp: 'evdm_TPDPOPDailyWorkProcDailyWorkingQuery',
        factUnit,
      },
      'call sp',
    );

    const request = this.mssql.request();

    request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, 0);
    request.input('WorkingTag', sql.NVarChar(50), '');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, 0);

    const result = await request.execute(
      'evdm_TPDPOPDailyWorkProcDailyWorkingQuery',
    );
    const rows = (result.recordsets?.[0] ??
      result.recordset ??
      []) as FeTodayGridRowDbDto[];

    this.logger.debug(
      {
        event: 'db.sp.result',
        operation: 'fe_today_grid',
        rowCount: rows.length,
      },
      'sp result',
    );

    return rows;
  }
}
