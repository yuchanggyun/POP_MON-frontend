import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import {
  getRequiredBoolean,
  getRequiredNumber,
} from 'src/common/utils/config.util';
import {
  PopInRateQtyRepository,
  PopInRateQtyRowDbDto,
} from './in-rate-qty.repository';

/** 계산 배치 전용 요청 타임아웃 (mssql 12.1.0은 풀 config 만 유효 — 기본 풀 30s로는 부족) */
const QTY_REQUEST_TIMEOUT_MS = 300_000;

/**
 * 공정흐름별 납품/입고/생산불출 수량 계산 (READ-ONLY, temp 테이블만 기록).
 * 2026-07-07 실DB(.206) 실측 검증:
 * - 납품/입고 = 배치 evdm_SPDBOMHB_ProcInRateBatch 의 셋기반 재현
 *   (EVDM_SPDBOMHubPOTracking EXEC 포함). BizUnit=2 기준 입고/소요가
 *   기존 EVDM_TPDPOPInRate InQty 와 일치 (드리프트 행 제외 2310/3058, EAP28 #0128 전량 일치).
 * - 생산불출 = _TPDMMOutM/Item(자재출고)을 호기 작업지시(RTRIM(WorkOrderNo)) 범위에서
 *   품목(ItemSeq)→공정흐름 귀속으로 집계. 원 ERP 경로(EVDM_PBOMProcTypeSeq 매핑)는
 *   작업지시 공정체계와 교집합 0(죽은 매핑)이라 전부 0을 반환하므로 채택 불가.
 *   한 품목이 복수 흐름에 속하면(#0128 기준 1,054개 중 10개) 소요량 비례 배분.
 */
const QTY_SQL = `
SET ANSI_WARNINGS OFF; SET ARITHABORT OFF; SET ARITHIGNORE ON;

DECLARE @bizUnit INT;
SELECT @bizUnit = BizUnit FROM _TDAFactUnit WHERE CompanySeq = 1 AND FactUnit = @factUnit;

CREATE TABLE #TMPPBOM (
    OrderInfoSeq INT, BizUnit INT, SpecSeq INT, SpecSerl INT, ModelSeq INT,
    SerialNo NVARCHAR(200), Qty DECIMAL(19,5), BomQty DECIMAL(19,5), OrderQty DECIMAL(19,5),
    BomOrderSeq INT, BomOrderSerl INT, ItemSeq INT, IsStop NCHAR(2), POYN NCHAR(2),
    POReqQty DECIMAL(19,5), ApproReqQty DECIMAL(19,5), POQty DECIMAL(19,5),
    DelvQty DECIMAL(19,5), DelvInQty DECIMAL(19,5), ProdPlanSeq INT, ProdPlanNo NVARCHAR(100));

INSERT INTO #TMPPBOM
SELECT A.OrderInfoSeq, A.BizUnit, A.SpecSeq, G.SpecSerl, AA.ModelSeq, AA.SerialNo,
       PBOM.Qty*A.Qty, PBOM.BomQty*A.Qty, PBOM.OrderQty, PBOM.BomOrderSeq, PBOM.BomOrderSerl,
       F.ItemSeq, PBOM.IsStop, PBOM.POYN, 0,0,0,0,0, AA.ProdPlanSeq, AA.ProdPlanNo
FROM Evdm_TPDSpecOrderInfoItem A
JOIN Evdm_TPDSpecOrderInfo AA ON A.CompanySeq=AA.CompanySeq AND A.BizUnit=AA.BizUnit AND A.SpecSeq=AA.SpecSeq AND A.OrderInfoSeq=AA.OrderInfoSeq
JOIN Evdm_TPDSpecD G ON A.CompanySeq=G.CompanySeq AND A.SpecSeq=G.SpecSeq AND A.SpecSerl=G.SpecSerl
JOIN evdm_TPDSpecBomOrderBuyReq PBOM ON A.CompanySeq=PBOM.CompanySeq AND A.BizUnit=PBOM.BizUnit AND A.SpecSeq=PBOM.SpecSeq AND A.OrderInfoSeq=PBOM.OrderInfoSeq AND G.SpecSerl=PBOM.SpecSerl
LEFT JOIN _TDAItem F ON PBOM.CompanySeq=F.CompanySeq AND PBOM.ItemNo=F.ItemNo
WHERE A.CompanySeq=1 AND AA.BizUnit=@bizUnit AND ISNULL(A.ReleaseYn,'0')='1';

CREATE TABLE #Temp_BOMHubPBOM_Tracking (
    BomOrderSeq INT, BomOrderSerl INT, POReqQty DECIMAL(19,5), ApproReqQty DECIMAL(19,5),
    POQty DECIMAL(19,5), DelvQty DECIMAL(19,5), DelvInQty DECIMAL(19,5),
    POReqSeq INT, ApproReqSeq INT, POSeq INT, DelvSeq INT, DelvInSeq INT);
EXEC EVDM_SPDBOMHubPOTracking 1, '#TMPPBOM';

UPDATE A SET A.POReqQty=B.POReqQty, A.ApproReqQty=B.ApproReqQty, A.POQty=B.POQty,
       A.DelvQty=B.DelvQty, A.DelvInQty=B.DelvInQty
FROM #TMPPBOM A JOIN #Temp_BOMHubPBOM_Tracking B
  ON A.BomOrderSeq=B.BomOrderSeq AND A.BomOrderSerl=B.BomOrderSerl;

SELECT C.ProdPlanSeq, A.TemplateSeq, A.ProcTypeSeq AS POPProcTypeSeq, A.ProcNo, B.SpecSerl
INTO #POPTemplate
FROM EVDM_TPDPOPTemplateItem A
JOIN EVDM_TPDPOPProcSpec B ON A.TemplateSeq=B.TemplateSeq AND A.ProcTypeSeq=B.ProcTypeSeq
JOIN (SELECT P.ProdPlanSeq, P.TemplateSeq, P.ProcTypeSeq
        FROM EVDM_TPDPOPDailyProdPlan P
       WHERE P.ProdPlanSeq IN (SELECT ProdPlanSeq FROM #TMPPBOM GROUP BY ProdPlanSeq)
       GROUP BY P.ProdPlanSeq, P.TemplateSeq, P.ProcTypeSeq) C
  ON A.TemplateSeq=C.TemplateSeq AND A.ProcTypeSeq=C.ProcTypeSeq;

SELECT A.OrderInfoSeq, A.ModelSeq, A.SerialNo, A.ProdPlanSeq, A.BomOrderSeq, A.BomOrderSerl,
       B.POPProcTypeSeq, C.ProcTypeName
INTO #POPProcTypeSeq_Result
FROM #TMPPBOM A
OUTER APPLY (SELECT TOP 1 POPProcTypeSeq, ProcNo
               FROM #POPTemplate WHERE ProdPlanSeq=A.ProdPlanSeq AND SpecSerl=A.SpecSerl ORDER BY ProcNo) B
LEFT JOIN EVDM_TPDPOPProcType C ON B.POPProcTypeSeq=C.ProcTypeSeq AND C.CompanySeq=1
GROUP BY A.OrderInfoSeq, A.ModelSeq, A.SerialNo, A.ProdPlanSeq, A.BomOrderSeq, A.BomOrderSerl,
         B.POPProcTypeSeq, C.ProcTypeName;

SELECT P.ModelSeq, P.SerialNo, T.ProcTypeName, P.ItemSeq,
       SUM(P.OrderQty) AS NeedQty, SUM(P.DelvQty) AS DelvQty, SUM(P.DelvInQty) AS DelvInQty
INTO #FlowItem
FROM #TMPPBOM P
JOIN #POPProcTypeSeq_Result T
  ON P.OrderInfoSeq=T.OrderInfoSeq AND P.ProdPlanSeq=T.ProdPlanSeq
 AND P.BomOrderSeq=T.BomOrderSeq AND P.BomOrderSerl=T.BomOrderSerl
WHERE ISNULL(P.IsStop,'0')<>'1' AND ISNULL(P.POYN,'0')='1' AND T.ProcTypeName IS NOT NULL
GROUP BY P.ModelSeq, P.SerialNo, T.ProcTypeName, P.ItemSeq;

SELECT P.ModelSeq, P.SerialNo, RTRIM(B.WorkOrderNo) AS WorkOrderNo
INTO #SerialWO
FROM (SELECT ModelSeq, SerialNo, ProdPlanNo FROM #TMPPBOM GROUP BY ModelSeq, SerialNo, ProdPlanNo) P
JOIN _TPDMPSDailyProdPlan A ON A.CompanySeq=1 AND A.ProdPlanNo=P.ProdPlanNo
JOIN _TPDSFCWorkOrder B ON B.CompanySeq=1 AND A.ProdPlanSeq=B.ProdPlanSeq
JOIN _TPDMPSDailyProdPlan D ON D.CompanySeq=1 AND A.ProdPlanNo=D.ProdPlanNo
JOIN _TDAItem E ON E.CompanySeq=1 AND D.ItemSeq=E.ItemSeq AND E.AssetSeq=2
GROUP BY P.ModelSeq, P.SerialNo, RTRIM(B.WorkOrderNo);

SELECT W.ModelSeq, W.SerialNo, MA.ItemSeq, SUM(ISNULL(MA.Qty,0)) AS OutQty
INTO #OutSerialItem
FROM _TPDMMOutItem MA
JOIN _TPDSFCWorkOrder MW ON MW.CompanySeq=MA.CompanySeq AND MA.WorkOrderSeq=MW.WorkOrderSeq AND MA.WorkOrderSerl=MW.WorkOrderSerl
JOIN #SerialWO W ON W.WorkOrderNo=RTRIM(MW.WorkOrderNo)
WHERE MA.CompanySeq=1
GROUP BY W.ModelSeq, W.SerialNo, MA.ItemSeq;

SELECT ModelSeq, SerialNo, ItemSeq, SUM(NeedQty) AS TotNeed
INTO #ItemTot
FROM #FlowItem GROUP BY ModelSeq, SerialNo, ItemSeq;

SELECT F.ModelSeq, F.SerialNo, F.ProcTypeName,
       SUM(F.NeedQty)   AS NeedQty,
       SUM(F.DelvQty)   AS DelvQty,
       SUM(F.DelvInQty) AS DelvInQty,
       ISNULL(SUM(ISNULL(O.OutQty,0) * F.NeedQty / NULLIF(T.TotNeed,0)), 0) AS OutQty
FROM #FlowItem F
JOIN #ItemTot T ON T.ModelSeq=F.ModelSeq AND T.SerialNo=F.SerialNo AND T.ItemSeq=F.ItemSeq
LEFT JOIN #OutSerialItem O ON O.ModelSeq=F.ModelSeq AND O.SerialNo=F.SerialNo AND O.ItemSeq=F.ItemSeq
GROUP BY F.ModelSeq, F.SerialNo, F.ProcTypeName;
`;

@Injectable()
export class PopInRateQtyProcRepository
  extends PopInRateQtyRepository
  implements OnApplicationShutdown
{
  private pool: sql.ConnectionPool | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(PopInRateQtyProcRepository.name);
  }

  async computeQuantities(factUnit: number): Promise<PopInRateQtyRowDbDto[]> {
    const startedAt = Date.now();
    this.logger.info(
      { event: 'db.query.call', operation: 'pop_in_rate_qty', factUnit },
      'compute quantities start',
    );

    const pool = await this.getPool();
    const request = pool.request();
    request.input('factUnit', sql.Int, factUnit);
    const result = await request.query(QTY_SQL);
    const rows = (result.recordset ?? []) as PopInRateQtyRowDbDto[];

    this.logger.info(
      {
        event: 'db.query.result',
        operation: 'pop_in_rate_qty',
        factUnit,
        rowCount: rows.length,
        elapsedMs: Date.now() - startedAt,
      },
      'compute quantities done',
    );

    return rows;
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.pool) {
      await this.pool.close();
      this.pool = null;
    }
  }

  /** 지연 초기화 전용 풀 — requestTimeout 300s (기본 풀은 30s) */
  private async getPool(): Promise<sql.ConnectionPool> {
    if (this.pool) {
      return this.pool;
    }
    const pool = new sql.ConnectionPool({
      server: this.config.getOrThrow<string>('MSSQL_HOST'),
      port: getRequiredNumber(this.config, 'MSSQL_PORT'),
      user: this.config.getOrThrow<string>('MSSQL_USER'),
      password: this.config.getOrThrow<string>('MSSQL_PASSWORD'),
      database: this.config.getOrThrow<string>('MSSQL_DB'),
      options: {
        encrypt: getRequiredBoolean(this.config, 'MSSQL_ENCRYPT'),
        trustServerCertificate: getRequiredBoolean(
          this.config,
          'MSSQL_TRUST_CERT',
        ),
        enableArithAbort: false,
      },
      pool: { max: 2, min: 0, idleTimeoutMillis: 60_000 },
      requestTimeout: QTY_REQUEST_TIMEOUT_MS,
    });
    this.pool = await pool.connect();
    return this.pool;
  }
}
