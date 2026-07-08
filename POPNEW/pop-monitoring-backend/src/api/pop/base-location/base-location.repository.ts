import { Injectable } from '@nestjs/common';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface BizUnitRow {
  BizUnit: number;
  BizUnitName: string;
}

@Injectable()
export class BaseLocationRepository {
  constructor(private readonly mssql: MssqlService) {}

  /** 코드헬프 10003(사업부문) 콤보 소스 — 조회 SP의 조인 대상 _TDABizUnit 직조회 */
  async listBizUnits(): Promise<BizUnitRow[]> {
    const result = await this.mssql
      .request()
      .query('SELECT BizUnit, BizUnitName FROM _TDABizUnit WHERE CompanySeq = 1 ORDER BY BizUnit');
    return (result.recordset ?? []) as BizUnitRow[];
  }
}
