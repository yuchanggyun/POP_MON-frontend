import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface LookupRow {
  seq: number;
  name: string;
}

/**
 * 화면6 lookups 5리스트. 컬럼명은 .206/evdm sys.columns 실측(Task 2 Step 1)으로 확정.
 * EVDM_TPDPOPTemplate(TemplateSeq,TemplateName), EVDM_TPDPOPLocation(ProcLocSeq,ProcLocName),
 * _TDAFactUnit(FactUnit,FactUnitName,IsNotUse), _TDAUMinor(MinorSeq,MinorName,MajorSeq).
 * ⚠ Model MajorSeq=2001(품목소분류) — Task2 Step1 실측 근거: 후보조회 SP(evdm_SPDPOPProcPlanQuery)의
 *   ModelSeq는 _TDAItemClass.UMajorItemClass IN (2001,2004) 경유 _TDAUMinor 조인(동적, 고정 도메인 아님).
 *   이름이 "모델"인 MajorSeq=8011(모델특성규격종류)은 3행뿐(Size/Color/aaa — 속성타입일 뿐 모델아님).
 *   반면 2001(품목소분류)은 .206 실측 4,847행이 크레인 모델코드 패턴(09SR/1044B/1088CL 등)과 정확히 일치 —
 *   이 화면의 Item(AssetSeq=2) 컨텍스트에서 실질적 "모델" 도메인으로 확정.
 */
@Injectable()
export class ProcTemplatePlanRepository {
  constructor(private readonly mssql: MssqlService) {}

  async listTemplates(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .query(
        'SELECT TemplateSeq AS seq, TemplateName AS name FROM EVDM_TPDPOPTemplate WHERE CompanySeq = 1 ORDER BY TemplateName',
      );
    return (r.recordset ?? []) as LookupRow[];
  }

  async listProcLocs(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .query(
        'SELECT ProcLocSeq AS seq, ProcLocName AS name FROM EVDM_TPDPOPLocation WHERE CompanySeq = 1 ORDER BY ProcLocName',
      );
    return (r.recordset ?? []) as LookupRow[];
  }

  async listFactUnits(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .query(
        "SELECT FactUnit AS seq, FactUnitName AS name FROM _TDAFactUnit WHERE CompanySeq = 1 AND IsNotUse = '0' ORDER BY FactUnitName",
      );
    return (r.recordset ?? []) as LookupRow[];
  }

  /** Model — _TDAUMinor MajorSeq=2001(품목소분류, Task2 Step1 실측 확정. 상단 클래스 주석 참조). */
  async listModels(majorSeq: number): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .input('major', sql.Int, majorSeq)
      .query(
        'SELECT MinorSeq AS seq, MinorName AS name FROM _TDAUMinor WHERE CompanySeq = 1 AND MajorSeq = @major ORDER BY MinorName',
      );
    return (r.recordset ?? []) as LookupRow[];
  }

  /** ItemClass — _TDAUMinor MajorSeq=2002(품목중분류, 화면5 확정 재사용). */
  async listItemClasses(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .input('major', sql.Int, 2002)
      .query(
        'SELECT MinorSeq AS seq, MinorName AS name FROM _TDAUMinor WHERE CompanySeq = 1 AND MajorSeq = @major ORDER BY MinorName',
      );
    return (r.recordset ?? []) as LookupRow[];
  }
}
