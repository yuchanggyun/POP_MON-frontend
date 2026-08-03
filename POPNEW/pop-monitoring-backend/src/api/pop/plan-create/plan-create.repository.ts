import { Injectable } from '@nestjs/common';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface LookupRow { seq: number; name: string; }
export interface TemplateLookupRow extends LookupRow { itemClassSeq: number; }

@Injectable()
export class PlanCreateRepository {
  constructor(private readonly mssql: MssqlService) {}

  /** 코드헬프 60001 — 생산사업장. 화면4 factUnits 선례. */
  async listFactUnits(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      "SELECT FactUnit AS seq, FactUnitName AS name FROM _TDAFactUnit WHERE CompanySeq = 1 AND IsNotUse = '0' ORDER BY FactUnitName");
    return (r.recordset ?? []) as LookupRow[];
  }
  /** 코드헬프 2000141 — POP 템플릿(param=ItemClassSeq는 프론트 필터. ClassSeq=품목중분류). */
  async listTemplates(): Promise<TemplateLookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT TemplateSeq AS seq, TemplateName AS name, ClassSeq AS itemClassSeq FROM EVDM_TPDPOPTemplate WHERE CompanySeq = 1 ORDER BY TemplateName');
    return (r.recordset ?? []) as TemplateLookupRow[];
  }
  /**
   * 코드헬프 18098 — 품목중분류.
   * 원본 코드헬프 도메인 재현으로 사용자 확정(2026-08-03 재확인): `MajorSeq=2002`(품목중분류) 단독 채택.
   * ★구현 실측(ERP-DB-MAIN/EVDM · 2026-08-03 · READ-ONLY, evdm_SPDPOPProcPlanQuery.sql 조인 대조) 상으로는
   * `@ItemClassSeq` 필터 데이터 도메인이 2002(품목중분류, 120,701행)/2005(자재중분류, 802,513행) 두 경로 모두에
   * 걸치나(UMajorItemClass=2001/2004 분기), 목록 밖 값이 이미 저장돼 있어도 필터 SP는 그대로 수용하므로
   * 원본 코드헬프(18098='품목중분류')와 동일하게 2002만 노출한다(원본과 동일 제약).
   * 컬럼명은 브리프 초안의 `UMinorSeq/UMinorName`이 아니라 `_TDAUMinor` 실제 컬럼 `MinorSeq`/`MinorName`을 쓴다
   * (sys.columns 실측 — 그대로 두면 Invalid column name).
   */
  async listItemClasses(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT MinorSeq AS seq, MinorName AS name FROM _TDAUMinor WHERE CompanySeq = 1 AND MajorSeq = 2002 ORDER BY MinorName');
    return (r.recordset ?? []) as LookupRow[];
  }
  /** 코드헬프 2000140 — POP 공정로케이션(SSNew2 편집셀). 화면1 소스. */
  async listProcLocations(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT ProcLocSeq AS seq, ProcLocName AS name FROM EVDM_TPDPOPLocation WHERE CompanySeq = 1 ORDER BY ProcLocName');
    return (r.recordset ?? []) as LookupRow[];
  }
  /**
   * 코드헬프 2000084/2000104 — 기종. 원본 코드헬프 2000084 `CodeHelpParams='2001'` 고정 재현으로
   * 사용자 확정(2026-08-03 재확인): `MajorSeq=2001`(품목소분류) 단독 채택.
   * ★구현 실측(위와 동일 근거) 상으로는 list SP의 `ModelSeq` 컬럼(`MD.MinorSeq`)이 UMajorItemClass 분기에 따라
   * MajorSeq=2001(품목소분류, 120,718행)/2004(자재소분류, 802,514행) 둘 다로 나오나(fan-out 조인, 단일값 아님),
   * 목록 밖 값이 이미 저장돼 있어도 필터 SP는 그대로 수용하므로 원본 코드헬프 도메인(2001 고정)과 동일하게
   * 유지한다(원본과 동일 제약).
   */
  async listModels(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT MinorSeq AS seq, MinorName AS name FROM _TDAUMinor WHERE CompanySeq = 1 AND MajorSeq = 2001 ORDER BY MinorName');
    return (r.recordset ?? []) as LookupRow[];
  }
}
