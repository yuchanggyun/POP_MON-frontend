import { Injectable } from '@nestjs/common';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface LookupRow { seq: number; name: string; }

@Injectable()
export class PlanPbomLinkRepository {
  constructor(private readonly mssql: MssqlService) {}

  async listTemplates(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT TemplateSeq AS seq, TemplateName AS name FROM EVDM_TPDPOPTemplate WHERE CompanySeq = 1 ORDER BY TemplateName');
    return (r.recordset ?? []) as LookupRow[];
  }
  async listBizUnits(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT BizUnit AS seq, BizUnitName AS name FROM _TDABizUnit WHERE CompanySeq = 1 ORDER BY BizUnitName');
    return (r.recordset ?? []) as LookupRow[];
  }
  /** 코드헬프 소스 — 연결공정 마스터(표준 공정유형). */
  async listProcTypeMaster(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT ProcTypeSeq AS seq, ProcTypeName AS name FROM _TPDProcType WHERE CompanySeq = 1 ORDER BY ProcTypeName');
    return (r.recordset ?? []) as LookupRow[];
  }
}
