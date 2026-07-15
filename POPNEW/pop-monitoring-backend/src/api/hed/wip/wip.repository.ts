import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { LocRaw, UnitRaw } from './wip.mapper';

const COMPANY_SEQ = 1;

@Injectable()
export class HedWipRepository {
  constructor(private readonly mssql: MssqlService) {}

  /** 위치 목록 + 호기(로트) 프론티어 — 단일 배치 2 recordsets. READ-ONLY */
  async fetchWip(
    bizUnit: number,
    factUnit: number,
  ): Promise<{ locs: LocRaw[]; units: UnitRaw[] }> {
    const result = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('BizUnit', sql.Int, bizUnit)
      .input('FactUnit', sql.Int, factUnit)
      .query(`
      SELECT ProcLocSeq AS procLocSeq, RTRIM(ProcLocName) AS procLocName
      FROM   EVDM_TPDPOPLocation
      WHERE  CompanySeq = @CompanySeq AND BizUnit = @BizUnit
      ORDER BY ProcLocSeq;

      WITH open_units AS (          -- 모집단: 미완료 착수 작업 보유 호기 (스펙 §5-1. §5-6 완성제외는 게이트1 실측으로 폐기)
        SELECT w.ProdPlanSeq
        FROM   EVDM_TPDPOPDailyWork w
        WHERE  w.CompanySeq = @CompanySeq AND w.FactUnit = @FactUnit
          AND  ISNULL(w.WorkingSTDate, '') <> '' AND ISNULL(w.EndYN, '') <> '1'
        GROUP BY w.ProdPlanSeq
      ),
      acts AS (                     -- 전체 실적 활동(완료 포함) + 활동일 + 위치/기종/호기 (스펙 §5-2·3)
        SELECT w.ProdPlanSeq, w.WorkSeq,
               CASE WHEN ISDATE(NULLIF(w.WorkingENDDate, '')) = 1 THEN RTRIM(w.WorkingENDDate)
                    WHEN ISDATE(NULLIF(w.WorkingSTDate, '')) = 1 THEN RTRIM(w.WorkingSTDate)
               END AS actDate,
               x.ProcLocSeq, x.ModelSeq, x.SerialNo
        FROM   EVDM_TPDPOPDailyWork w
        JOIN   open_units a ON a.ProdPlanSeq = w.ProdPlanSeq
        OUTER APPLY (
          -- ProcLocSeq는 0 센티널로도 적재됨(스펙 §2-10) → NULLIF로 위치없음 통일
          SELECT TOP 1 NULLIF(pp.ProcLocSeq, 0) AS ProcLocSeq, pp.ModelSeq, pp.SerialNo
          FROM   EVDM_TPDPOPDailyProdPlan pp
          WHERE  pp.CompanySeq = w.CompanySeq AND pp.ProdPlanSeq = w.ProdPlanSeq
            AND  pp.PoPProcSeq = w.PoPProcSeq AND pp.ProcSeq = w.ProcSeq
          ORDER BY pp.PoPProcSerl              -- 동률 방어(worker-status 관용구) — TOP 1 결정성 보장
        ) x
        WHERE  w.CompanySeq = @CompanySeq AND w.FactUnit = @FactUnit
          AND  (ISDATE(NULLIF(w.WorkingENDDate, '')) = 1 OR ISDATE(NULLIF(w.WorkingSTDate, '')) = 1)
      ),
      ranked AS (
        -- actDate 문자열 정렬은 'YYYYMMDD' 고정폭 전제(스펙 §2-9 실측). 혼합 형식 유입 시 랭킹 왜곡 가능
        SELECT a.ProdPlanSeq, a.actDate, a.ProcLocSeq, a.ModelSeq, a.SerialNo,
               ROW_NUMBER() OVER (PARTITION BY a.ProdPlanSeq
                 ORDER BY a.actDate DESC, a.WorkSeq DESC) AS rnAll,
               ROW_NUMBER() OVER (PARTITION BY a.ProdPlanSeq
                 ORDER BY CASE WHEN a.ProcLocSeq IS NULL THEN 1 ELSE 0 END,
                          a.actDate DESC, a.WorkSeq DESC) AS rnLoc
        FROM   acts a
      )
      SELECT la.ProdPlanSeq AS prodPlanSeq,
             ll.ProcLocSeq AS procLocSeq,
             ISNULL(um.MinorName, '') AS model,
             RTRIM(ISNULL(ll.SerialNo, '')) AS serialNo,
             RTRIM(ISNULL(mps.ProdPlanNo, '')) AS prodPlanNo,
             la.actDate AS lastActDate,
             DATEDIFF(day, CONVERT(datetime, la.actDate), GETDATE()) AS staleDays
      FROM   (SELECT ProdPlanSeq, actDate FROM ranked WHERE rnAll = 1) la
      JOIN   (SELECT ProdPlanSeq, ProcLocSeq, ModelSeq, SerialNo FROM ranked WHERE rnLoc = 1) ll
             ON ll.ProdPlanSeq = la.ProdPlanSeq
      LEFT JOIN (SELECT MinorSeq, MIN(MinorName) AS MinorName FROM _TDAUMinor GROUP BY MinorSeq) um
             ON um.MinorSeq = ll.ModelSeq
      LEFT JOIN _TPDMPSDailyProdPlan mps
             ON mps.CompanySeq = @CompanySeq AND mps.ProdPlanSeq = la.ProdPlanSeq
      ORDER BY staleDays DESC, la.ProdPlanSeq ASC;
      `);

    const rs = result.recordsets as sql.IRecordSet<Record<string, unknown>>[];
    return {
      locs: rs[0] as unknown as LocRaw[],
      units: rs[1] as unknown as UnitRaw[],
    };
  }
}
