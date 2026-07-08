import { Injectable } from '@nestjs/common';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface LookupRow {
  seq: number;
  name: string;
}

@Injectable()
export class LocationProcTypeRepository {
  constructor(private readonly mssql: MssqlService) {}

  /** 공정 코드헬프(2000136) — EVDM_TPDPOPBaseProcess */
  async listProcs(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .query('SELECT ProcSeq AS seq, ProcName AS name FROM EVDM_TPDPOPBaseProcess WHERE CompanySeq = 1 ORDER BY ProcName');
    return (r.recordset ?? []) as LookupRow[];
  }

  /** 생산로케이션 코드헬프(2000140) — EVDM_TPDPOPLocation. seq 유일, name은 유일 보장 없음 → 코드헬프는 seq 키잉 */
  async listLocations(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .query('SELECT ProcLocSeq AS seq, ProcLocName AS name FROM EVDM_TPDPOPLocation WHERE CompanySeq = 1 ORDER BY ProcLocName');
    return (r.recordset ?? []) as LookupRow[];
  }

  /** 사업부문 코드헬프(10003) — _TDABizUnit */
  async listBizUnits(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .query('SELECT BizUnit AS seq, BizUnitName AS name FROM _TDABizUnit WHERE CompanySeq = 1 ORDER BY BizUnit');
    return (r.recordset ?? []) as LookupRow[];
  }
}
