import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface LookupRow { seq: number; name: string; }
export interface SpecDetailRow {
  SpecSerl: number; ControlNo: string; SpecDetailName: string; SpecDetailNameK: string;
}

@Injectable()
export class ProcSpecRepository {
  constructor(private readonly mssql: MssqlService) {}

  async listTemplates(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT TemplateSeq AS seq, TemplateName AS name FROM EVDM_TPDPOPTemplate WHERE CompanySeq = 1 ORDER BY TemplateName',
    );
    return (r.recordset ?? []) as LookupRow[];
  }

  async listBizUnits(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT BizUnit AS seq, BizUnitName AS name FROM _TDABizUnit WHERE CompanySeq = 1 ORDER BY BizUnitName',
    );
    return (r.recordset ?? []) as LookupRow[];
  }

  /** 코드헬프 2000144 소스 — 선택 사양그룹(SpecSeq)로 필터한 사양세부 카탈로그. */
  async listSpecDetail(specSeq: number): Promise<SpecDetailRow[]> {
    const r = await this.mssql.request()
      .input('spec', sql.Int, specSeq)
      .query(
        `SELECT SpecSerl, ControlNo, SpecDetailName, SpecDetailNameK
           FROM Evdm_TPDSpecD WHERE CompanySeq = 1 AND SpecSeq = @spec ORDER BY SpecSerl`,
      );
    return (r.recordset ?? []) as SpecDetailRow[];
  }
}
