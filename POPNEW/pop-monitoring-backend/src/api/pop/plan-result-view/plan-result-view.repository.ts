import { Injectable } from '@nestjs/common';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface LookupRow { seq: number; name: string; }
export interface TemplateLookupRow extends LookupRow { itemClassSeq: number; }

@Injectable()
export class PlanResultViewRepository {
  constructor(private readonly mssql: MssqlService) {}

  /** 코드헬프 60001 — 생산사업장(화면9 재사용). */
  async listFactUnits(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      "SELECT FactUnit AS seq, FactUnitName AS name FROM _TDAFactUnit WHERE CompanySeq = 1 AND IsNotUse = '0' ORDER BY FactUnitName");
    return (r.recordset ?? []) as LookupRow[];
  }
  /** 코드헬프 2000141 — POP 템플릿(화면9 재사용). */
  async listTemplates(): Promise<TemplateLookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT TemplateSeq AS seq, TemplateName AS name, ClassSeq AS itemClassSeq FROM EVDM_TPDPOPTemplate WHERE CompanySeq = 1 ORDER BY TemplateName');
    return (r.recordset ?? []) as TemplateLookupRow[];
  }
  /** 코드헬프 2000139 — 공정흐름(신규, 2필드형 ProcTypeSeq/ProcTypeName — recon §6). */
  async listProcTypes(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT ProcTypeSeq AS seq, ProcTypeName AS name FROM EVDM_TPDPOPProcType WHERE CompanySeq = 1 ORDER BY ProcTypeName');
    return (r.recordset ?? []) as LookupRow[];
  }
}
