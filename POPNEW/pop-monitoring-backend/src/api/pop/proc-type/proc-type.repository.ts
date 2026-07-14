import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface LookupRow {
  seq: number;
  name: string;
}

/**
 * 화면4 lookups 5리스트 + Serl 폴백 재조회.
 * 컬럼명 실측(.206/evdm sys.columns, 2026-07-14):
 *  EVDM_TPDPOPBaseProcess(ProcSeq,ProcName,CompanySeq), _TPDBaseWorkCenter(WorkCenterSeq,WorkCenterName,CompanySeq),
 *  _TDAFactUnit(FactUnit,FactUnitName,CompanySeq,IsNotUse), _TDASMinor(MinorSeq,MinorName,MajorSeq).
 */
@Injectable()
export class ProcTypeRepository {
  constructor(private readonly mssql: MssqlService) {}

  /** 공정 코드헬프(2000136) — EVDM_TPDPOPBaseProcess. 화면3 마스터 테이블(교차화면). */
  async listProcs(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .query(
        'SELECT ProcSeq AS seq, ProcName AS name FROM EVDM_TPDPOPBaseProcess WHERE CompanySeq = 1 ORDER BY ProcName',
      );
    return (r.recordset ?? []) as LookupRow[];
  }

  /** 워크센터 코드헬프(60002) — _TPDBaseWorkCenter. */
  async listWorkCenters(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .query(
        'SELECT WorkCenterSeq AS seq, WorkCenterName AS name FROM _TPDBaseWorkCenter WHERE CompanySeq = 1 ORDER BY WorkCenterName',
      );
    return (r.recordset ?? []) as LookupRow[];
  }

  /** 생산사업장 코드헬프(60001) — _TDAFactUnit. Item.BizUnit = FactUnit 코드(스펙 §9-1). */
  async listFactUnits(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .query(
        "SELECT FactUnit AS seq, FactUnitName AS name FROM _TDAFactUnit WHERE CompanySeq = 1 AND IsNotUse = '0' ORDER BY FactUnit",
      );
    return (r.recordset ?? []) as LookupRow[];
  }

  /** 후속공정이동방법(19998@6028) — _TDASMinor MajorSeq=6028. */
  async listMovTypes(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .input('major', sql.Int, 6028)
      .query(
        'SELECT MinorSeq AS seq, MinorName AS name FROM _TDASMinor WHERE MajorSeq = @major ORDER BY MinorSeq',
      );
    return (r.recordset ?? []) as LookupRow[];
  }

  /** 시간단위(19998@6050) — _TDASMinor MajorSeq=6050. */
  async listTimeUnits(): Promise<LookupRow[]> {
    const r = await this.mssql
      .request()
      .input('major', sql.Int, 6050)
      .query(
        'SELECT MinorSeq AS seq, MinorName AS name FROM _TDASMinor WHERE MajorSeq = @major ORDER BY MinorSeq',
      );
    return (r.recordset ?? []) as LookupRow[];
  }

  /**
   * Serl 피드포워드 폴백용(§4.2). saveItem 출력행이 채번 Serl을 echo하지 않을 경우
   * (ProcTypeSeq,ProcNo)로 재매칭하기 위한 재조회. 실측상 echo되므로(ItemCheck SP L434-440)
   * 활성 경로에서는 미사용 — 방어적 유지. Task 7 NET-ZERO가 echo 최종 확증.
   */
  async listItemsByProcType(
    procTypeSeq: number,
  ): Promise<{ Serl: number; ProcNo: number }[]> {
    const r = await this.mssql
      .request()
      .input('pts', sql.Int, procTypeSeq)
      .query(
        'SELECT Serl, ProcNo FROM EVDM_TPDPOPProcTypeItem WHERE CompanySeq = 1 AND ProcTypeSeq = @pts',
      );
    return (r.recordset ?? []) as { Serl: number; ProcNo: number }[];
  }
}
