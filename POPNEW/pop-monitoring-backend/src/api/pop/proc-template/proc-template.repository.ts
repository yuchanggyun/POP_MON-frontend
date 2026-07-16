import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface LookupRow {
  seq: number;
  name: string;
}

/**
 * 화면5 lookups 2리스트. 컬럼명은 .206/evdm sys.columns 실측(Task 3 Step 1)으로 확정.
 *  _TDAUMinor(MinorSeq,MinorName,MajorSeq,CompanySeq), EVDM_TPDPOPProcType(ProcTypeSeq,ProcTypeName,CompanySeq).
 */
@Injectable()
export class ProcTemplateRepository {
  constructor(private readonly mssql: MssqlService) {}

  /**
   * 중분류 코드헬프(2000084) — 품목중분류 _TDAUMinor MajorSeq=2002.
   * ⚠ 코드헬프 def는 work DB _TCACodeHelpTitle에 부재(EVDMCommon 상주). 도메인 권위는
   *   마스터 Query SP의 조인(A.ClassSeq=B.MinorSeq) + 실측(42템플릿 전량 MajorSeq=2002) — recon §4.
   */
  async listClasses(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .input('major', sql.Int, 2002)
      .query(
        'SELECT MinorSeq AS seq, MinorName AS name FROM _TDAUMinor WHERE CompanySeq = 1 AND MajorSeq = @major ORDER BY MinorName',
      );
    return (r.recordset ?? []) as LookupRow[];
  }

  /** 공정흐름 코드헬프(2000139) — EVDM_TPDPOPProcType(화면4 마스터, 교차화면 의존). */
  async listProcTypes(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .query(
        'SELECT ProcTypeSeq AS seq, ProcTypeName AS name FROM EVDM_TPDPOPProcType WHERE CompanySeq = 1 ORDER BY ProcTypeName',
      );
    return (r.recordset ?? []) as LookupRow[];
  }
}
