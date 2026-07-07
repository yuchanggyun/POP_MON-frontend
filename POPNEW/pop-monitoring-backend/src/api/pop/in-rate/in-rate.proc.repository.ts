import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { PinoLogger } from 'nestjs-pino';
import {
  PopInRateFindParams,
  PopInRateRepository,
} from './in-rate.repository';
import {
  PopInRateFactUnitDbDto,
  PopInRateFiltersDbDto,
  PopInRateModelDbDto,
  PopInRateRowDbDto,
  PopInRateSpecDbDto,
} from './dto/internal/in-rate-row.db.dto';

/**
 * POP 소요자재 입고정보 직조회 (READ-ONLY).
 * 원SP evdm_SPDPOPInRateQuery(2025-09-26) 의 SELECT 를 동일 조건으로 재현한다
 * (2026-07-07 실DB .206 검증 — 사전집계 EVDM_TPDPOPInRate 871행):
 * - FactUnit → _TDAFactUnit 로 BizUnit 해석 (미존재 FactUnit 이면 NULL → 0건, 원SP 동일)
 * - 원SP는 ORDER BY 가 없어 물리 순서에 의존하나 실측 시 호기 그룹이 흩어져 반환됨
 *   → ERP 그리드의 가시 순서(기종·호기 오름차순 그룹)를 보장하도록 명시 정렬 추가
 */
const ROWS_SQL = `
DECLARE @bizUnit INT;
SELECT @bizUnit = BizUnit
  FROM _TDAFactUnit
 WHERE CompanySeq = 1
   AND FactUnit = @factUnit;

SELECT A.BizUnit, A.SpecSeq, A.ModelSeq, B.MinorName AS ModelName, A.SerialNo,
       A.ProcTypeName1, A.InRate1, A.InQty1,
       A.ProcTypeName2, A.InRate2, A.InQty2,
       A.ProcTypeName3, A.InRate3, A.InQty3,
       A.ProcTypeName4, A.InRate4, A.InQty4,
       A.ProcTypeName5, A.InRate5, A.InQty5
  FROM EVDM_TPDPOPInRate AS A
 INNER JOIN _TDAUMinor AS B
    ON A.ModelSeq = B.MinorSeq
   AND B.CompanySeq = 1
 WHERE (@bizUnit = 0 OR A.BizUnit = @bizUnit)
   AND (@specSeq = 0 OR A.SpecSeq = @specSeq)
   AND (@modelSeq = 0 OR A.ModelSeq = @modelSeq)
   AND (@serialNo = N'' OR A.SerialNo = @serialNo)
 ORDER BY B.MinorName, A.SerialNo
`;

const FILTERS_SQL = `
SELECT FactUnit, FactUnitName, BizUnit
  FROM _TDAFactUnit
 WHERE CompanySeq = 1
 ORDER BY FactUnit;

SELECT DISTINCT A.BizUnit, A.SpecSeq, ISNULL(S.MinorName, '') AS SpecName
  FROM EVDM_TPDPOPInRate AS A
  LEFT JOIN _TDAUMinor AS S
    ON S.MinorSeq = A.SpecSeq
   AND S.CompanySeq = 1
 ORDER BY SpecName;

SELECT DISTINCT A.BizUnit, A.ModelSeq, ISNULL(M.MinorName, '') AS ModelName
  FROM EVDM_TPDPOPInRate AS A
  LEFT JOIN _TDAUMinor AS M
    ON M.MinorSeq = A.ModelSeq
   AND M.CompanySeq = 1
 ORDER BY ModelName;
`;

@Injectable()
export class PopInRateProcRepository extends PopInRateRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(PopInRateProcRepository.name);
  }

  async findRows(params: PopInRateFindParams): Promise<PopInRateRowDbDto[]> {
    this.logger.debug(
      { event: 'db.query.call', operation: 'pop_in_rate_rows', ...params },
      'query in-rate rows',
    );

    const request = this.mssql.request();
    request.input('factUnit', sql.Int, params.factUnit);
    request.input('specSeq', sql.Int, params.specSeq);
    request.input('modelSeq', sql.Int, params.modelSeq);
    request.input('serialNo', sql.NVarChar(200), params.serialNo);

    const result = await request.query(ROWS_SQL);
    const rows = (result.recordset ?? []) as PopInRateRowDbDto[];

    this.logger.debug(
      {
        event: 'db.query.result',
        operation: 'pop_in_rate_rows',
        rowCount: rows.length,
      },
      'query result',
    );

    return rows;
  }

  async findFilters(): Promise<PopInRateFiltersDbDto> {
    const request = this.mssql.request();
    const result = await request.query(FILTERS_SQL);
    const sets = (result.recordsets ?? []) as unknown as [
      PopInRateFactUnitDbDto[],
      PopInRateSpecDbDto[],
      PopInRateModelDbDto[],
    ];

    return {
      factUnits: sets[0] ?? [],
      specs: sets[1] ?? [],
      models: sets[2] ?? [],
    };
  }
}
