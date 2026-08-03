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
   * ★구현자 확정(실측 ERP-DB-MAIN/EVDM · 2026-08-03 · READ-ONLY, evdm_SPDPOPProcPlanQuery.sql 조인 대조):
   * 브리프 가정 `MajorSeq=2004`는 틀렸다 — 2004(자재소분류)는 SP의 중간 조인 단계(MD, item 자체 분류값)일 뿐이고,
   * `@ItemClassSeq`가 실제로 필터하는 컬럼은 그 값을 `_TDAUMinorValue`로 한 번 더 역참조한 IC.MinorSeq다.
   * IC.MinorSeq의 실측 MajorSeq 분포: UMajorItemClass=2001(품목소분류) 경로 → MajorSeq=2002(품목중분류, 120,701행),
   * UMajorItemClass=2004(자재소분류) 경로 → MajorSeq=2005(자재중분류, 802,513행). `_TDAUMajor` 원문 명칭도
   * 2002='품목중분류'/2005='자재중분류'로 확인(코드헬프 라벨 "품목중분류"와 일치하는 쪽은 2002뿐이나,
   * 실제 데이터의 87%는 2005 경로 — 두 경로 모두 실 필터값이라 합집합으로 채택).
   * 컬럼명도 브리프 초안의 `UMinorSeq/UMinorName`은 `_TDAUMinor`에 존재하지 않는다(sys.columns 실측:
   * 실제 컬럼은 `MinorSeq`/`MinorName`) — 그대로 실행 시 Invalid column name.
   */
  async listItemClasses(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT MinorSeq AS seq, MinorName AS name FROM _TDAUMinor WHERE CompanySeq = 1 AND MajorSeq IN (2002, 2005) ORDER BY MinorName');
    return (r.recordset ?? []) as LookupRow[];
  }
  /** 코드헬프 2000140 — POP 공정로케이션(SSNew2 편집셀). 화면1 소스. */
  async listProcLocations(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT ProcLocSeq AS seq, ProcLocName AS name FROM EVDM_TPDPOPLocation WHERE CompanySeq = 1 ORDER BY ProcLocName');
    return (r.recordset ?? []) as LookupRow[];
  }
  /**
   * 코드헬프 2000084/2000104 — 기종. 메타 0행이라 소스 미확정 → 사용자 결정 #5로 `MajorSeq=2001` 채택했으나
   * ★구현자 확정(위와 동일 실측): list SP의 `ModelSeq` 컬럼(`MD.MinorSeq`)은 UMajorItemClass 분기에 따라
   * MajorSeq=2001(품목소분류, 120,718행) 또는 2004(자재소분류, 802,514행) 둘 다로 나온다(fan-out 조인, 단일값 아님).
   * 표본 확인 결과 두 MajorSeq 모두 기종 코드형 값('1088CL' 등 중장비 모델코드)을 담고 있어 결정 #5의 2001 단독
   * 채택은 불완전 — `@ModelSeq` 필터가 실제로 매치하는 도메인 전체(2001∪2004)로 확장 채택한다.
   */
  async listModels(): Promise<LookupRow[]> {
    const r = await this.mssql.request().query(
      'SELECT MinorSeq AS seq, MinorName AS name FROM _TDAUMinor WHERE CompanySeq = 1 AND MajorSeq IN (2001, 2004) ORDER BY MinorName');
    return (r.recordset ?? []) as LookupRow[];
  }
}
