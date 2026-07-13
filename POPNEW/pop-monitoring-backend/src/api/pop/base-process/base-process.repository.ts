import { Injectable } from '@nestjs/common';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface LookupRow {
  seq: number;
  name: string;
}

@Injectable()
export class BaseProcessRepository {
  constructor(private readonly mssql: MssqlService) {}

  /** 생산로케이션 코드헬프(2000140) — EVDM_TPDPOPLocation */
  async listLocations(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .query(
        'SELECT ProcLocSeq AS seq, ProcLocName AS name FROM EVDM_TPDPOPLocation WHERE CompanySeq = 1 ORDER BY ProcLocName',
      );
    return (r.recordset ?? []) as LookupRow[];
  }

  /** 공정흐름 코드헬프(2000139) — EVDM_TPDPOPProcType */
  async listProcTypes(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .query(
        'SELECT ProcTypeSeq AS seq, ProcTypeName AS name FROM EVDM_TPDPOPProcType WHERE CompanySeq = 1 ORDER BY ProcTypeName',
      );
    return (r.recordset ?? []) as LookupRow[];
  }
}
