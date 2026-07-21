import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import {
  getRequiredBoolean,
  getRequiredNumber,
} from 'src/common/utils/config.util';
import {
  PopInRateDelayRowDbDto,
  PopInRateQtyRepository,
  PopInRateQtyResultDbDto,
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
    DelvQty DECIMAL(19,5), DelvInQty DECIMAL(19,5), ProdPlanSeq INT, ProdPlanNo NVARCHAR(100),
    -- 구매예정일자 = 공정계획시작일 − 리드타임 (evdm_SPDPBOMALLQuery 산출값 원본 승계)
    RequestDate NVARCHAR(20));

INSERT INTO #TMPPBOM
SELECT A.OrderInfoSeq, A.BizUnit, A.SpecSeq, G.SpecSerl, AA.ModelSeq, AA.SerialNo,
       PBOM.Qty*A.Qty, PBOM.BomQty*A.Qty, PBOM.OrderQty, PBOM.BomOrderSeq, PBOM.BomOrderSerl,
       F.ItemSeq, PBOM.IsStop, PBOM.POYN, 0,0,0,0,0, AA.ProdPlanSeq, AA.ProdPlanNo,
       PBOM.RequestDate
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
       SUM(P.OrderQty) AS NeedQty, SUM(P.DelvQty) AS DelvQty, SUM(P.DelvInQty) AS DelvInQty,
       -- 회사 룰(2026-07-15): 발주 단계 승계 — 미입고는 발주분만, 미발주는 구매예정일로 예상 판정
       SUM(ISNULL(P.POReqQty,0)) AS POReqQty, SUM(ISNULL(P.POQty,0)) AS POQty,
       MIN(NULLIF(P.RequestDate,'')) AS RequestDate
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

/**
 * 기준일(as-of) 변형: 위 QTY_SQL 의 `EXEC EVDM_SPDBOMHubPOTracking` 대신
 * 추적 SP 전체(PASS1 직접 체인 + PASS2 MRP 순차상한 배분)를 셋기반으로 재현하되
 * 요청/발주/납품/입고를 각 헤더 문서일자(nchar 'YYYYMMDD') <= @asOf 로 컷오프한다.
 * 2026-07-21 실DB 검증: @99991231(전 시점) 결과가 원 EXEC 와 전수 394,435행
 * 4필드(POReqQty/POQty/DelvQty/DelvInQty) 0불일치 (2026-07-08 납품/입고 검증의 확장).
 * 불출도 _TPDMMOutM.MatOutDate <= @asOf 로 컷오프.
 */
const QTY_SQL_ASOF = `
SET ANSI_WARNINGS OFF; SET ARITHABORT OFF; SET ARITHIGNORE ON;

DECLARE @bizUnit INT;
SELECT @bizUnit = BizUnit FROM _TDAFactUnit WHERE CompanySeq = 1 AND FactUnit = @factUnit;

CREATE TABLE #TMPPBOM (
    OrderInfoSeq INT, BizUnit INT, SpecSeq INT, SpecSerl INT, ModelSeq INT,
    SerialNo NVARCHAR(200), Qty DECIMAL(19,5), BomQty DECIMAL(19,5), OrderQty DECIMAL(19,5),
    BomOrderSeq INT, BomOrderSerl INT, ItemSeq INT, IsStop NCHAR(2), POYN NCHAR(2),
    DelvQty DECIMAL(19,5), DelvInQty DECIMAL(19,5), ProdPlanSeq INT, ProdPlanNo NVARCHAR(100),
    -- 회사 룰 4종 판정용 (2026-07-15). as-of 경로는 POReqQty/POQty를 0으로 시드하고
    -- 추적 SP 완전 이식(2026-07-21 §7)으로 채운다: 요청(IDOrder=1·ReqDate)/발주(IDOrder=3·PODate)
    -- 시점컷 + PASS2(MRP) 발주 순차상한 배분. 전수 394,435행 SP 대조 0 diff(@99991231).
    -- RequestDate는 계획 기반이라 시점 무관.
    POReqQty DECIMAL(19,5), POQty DECIMAL(19,5), RequestDate NVARCHAR(20));

INSERT INTO #TMPPBOM
SELECT A.OrderInfoSeq, A.BizUnit, A.SpecSeq, G.SpecSerl, AA.ModelSeq, AA.SerialNo,
       PBOM.Qty*A.Qty, PBOM.BomQty*A.Qty, PBOM.OrderQty, PBOM.BomOrderSeq, PBOM.BomOrderSerl,
       F.ItemSeq, PBOM.IsStop, PBOM.POYN, 0, 0, AA.ProdPlanSeq, AA.ProdPlanNo,
       0, 0, PBOM.RequestDate
FROM Evdm_TPDSpecOrderInfoItem A
JOIN Evdm_TPDSpecOrderInfo AA ON A.CompanySeq=AA.CompanySeq AND A.BizUnit=AA.BizUnit AND A.SpecSeq=AA.SpecSeq AND A.OrderInfoSeq=AA.OrderInfoSeq
JOIN Evdm_TPDSpecD G ON A.CompanySeq=G.CompanySeq AND A.SpecSeq=G.SpecSeq AND A.SpecSerl=G.SpecSerl
JOIN evdm_TPDSpecBomOrderBuyReq PBOM ON A.CompanySeq=PBOM.CompanySeq AND A.BizUnit=PBOM.BizUnit AND A.SpecSeq=PBOM.SpecSeq AND A.OrderInfoSeq=PBOM.OrderInfoSeq AND G.SpecSerl=PBOM.SpecSerl
LEFT JOIN _TDAItem F ON PBOM.CompanySeq=F.CompanySeq AND PBOM.ItemNo=F.ItemNo
WHERE A.CompanySeq=1 AND AA.BizUnit=@bizUnit AND ISNULL(A.ReleaseYn,'0')='1';

/* ── 추적 PASS 1: BOMHub 직접 체인 (납품/입고 as-of 컷오프) ── */
CREATE TABLE #TMP_PROGRESSTABLE (IDOrder INT, TABLENAME NVARCHAR(100));
CREATE TABLE #TCOMProgressTracking (IDX_NO INT, IDOrder INT, Seq INT, Serl INT, SubSerl INT,
    Qty DECIMAL(19,5), STDQty DECIMAL(19,5), Amt DECIMAL(19,5), VAT DECIMAL(19,5));
CREATE TABLE #Temp_Order (IDX_NO INT IDENTITY, BomOrderSeq INT, BomOrderSerl INT);

INSERT #TMP_PROGRESSTABLE SELECT 1,'_TPUORDPOReqItem'
UNION ALL SELECT 2,'_TPUORDApprovalReqItem'
UNION ALL SELECT 3,'_TPUORDPOItem'
UNION ALL SELECT 4,'_TPUDelvItem'
UNION ALL SELECT 5,'_TPUDelvInItem';

INSERT INTO #Temp_Order(BomOrderSeq, BomOrderSerl)
SELECT BomOrderSeq, BomOrderSerl FROM #TMPPBOM;

EXEC _SCOMProgressTracking 1, 'evdm_TPDSpecBomOrderBuyReq', '#Temp_Order', 'BomOrderSeq', 'BomOrderSerl', '';

-- 시점 컷오프 (2026-07-21 추적 SP 완전 이식, 조사원장 §7):
-- 요청(1)/발주(3)/납품(4)/입고(5)를 각 헤더 문서일자(ReqDate/PODate/DelvDate/DelvInDate)
-- <= @asOf 로 컷오프해 그 시점을 재현한다. 원SP PASS1의 POReqQty는 원시 SUM(배분 없음)이므로
-- 헤더일자 컷만으로 구조 동형 — 전수 394,435행 SP 대조 0 diff(@99991231 실측).
SELECT B.BomOrderSeq, B.BomOrderSerl,
       SUM(CASE WHEN A.IDOrder=1 AND ISNULL(RQ.ReqDate,'') <= @asOf THEN A.Qty ELSE 0 END) AS POReqQty,
       SUM(CASE WHEN A.IDOrder=3 AND ISNULL(PO.PODate,'') <= @asOf THEN A.Qty ELSE 0 END) AS POQty,
       SUM(CASE WHEN A.IDOrder=4 AND ISNULL(D4.DelvDate,'') <= @asOf THEN A.Qty ELSE 0 END) AS DelvQty,
       SUM(CASE WHEN A.IDOrder=5 AND ISNULL(D5.DelvInDate,'') <= @asOf THEN A.Qty ELSE 0 END) AS DelvInQty
INTO #EmuP1
FROM #TCOMProgressTracking A
JOIN #Temp_Order B ON A.IDX_NO=B.IDX_NO
LEFT JOIN _TPUORDPOReq RQ ON A.IDOrder=1 AND RQ.CompanySeq=1 AND RQ.POReqSeq=A.Seq
LEFT JOIN _TPUORDPO PO ON A.IDOrder=3 AND PO.CompanySeq=1 AND PO.POSeq=A.Seq
LEFT JOIN _TPUDelv D4 ON A.IDOrder=4 AND D4.CompanySeq=1 AND D4.DelvSeq=A.Seq
LEFT JOIN _TPUDelvIn D5 ON A.IDOrder=5 AND D5.CompanySeq=1 AND D5.DelvInSeq=A.Seq
GROUP BY B.BomOrderSeq, B.BomOrderSerl;

/* ── 추적 PASS 2: MRP 체인 + 순차 상한 배분 ── */
TRUNCATE TABLE #TMP_PROGRESSTABLE;
TRUNCATE TABLE #TCOMProgressTracking;
CREATE TABLE #Temp_Order2 (IDX_NO INT IDENTITY, OrderSeq INT, OrderSerl INT, OrderSubSerl INT, Sort INT);

INSERT #TMP_PROGRESSTABLE SELECT 1,'_TPUORDApprovalReqItem'
UNION ALL SELECT 2,'_TPUORDPOItem'
UNION ALL SELECT 3,'_TPUDelvItem'
UNION ALL SELECT 4,'_TPUDelvInItem';

INSERT INTO #Temp_Order2(OrderSeq, OrderSerl, OrderSubSerl, Sort)
SELECT C.OrderSeq, C.OrderSerl, C.OrderSubSerl, C.Sort
FROM EVDM_TPDBomHubMRPBuyReqDetail C
WHERE OrderSeq IN (SELECT A.OrderSeq FROM EVDM_TPDBomHubMRPBuyReqItem A
                    JOIN (SELECT BomOrderSeq FROM #TMPPBOM GROUP BY BomOrderSeq) B ON A.BomOrderSeq=B.BomOrderSeq
                   GROUP BY A.OrderSeq)
GROUP BY C.OrderSeq, C.OrderSerl, C.OrderSubSerl, C.Sort;

EXEC _SCOMProgressTracking 1, 'EVDM_TPDBomHubMRPBuyReqDetail', '#Temp_Order2', 'OrderSeq', 'OrderSerl', 'OrderSubSerl';

-- PASS2도 발주(IDOrder=2·PODate)를 시점컷 — 원SP는 PASS2에서 ApproReq/PO/Delv/DelvIn
-- 4열 전부 순차상한 배분하며, 최종 POQty = PASS1 원시 + PASS2 배분 합산이다(2026-07-21 이식).
SELECT B.OrderSeq, B.OrderSerl, B.Sort,
       SUM(CASE WHEN A.IDOrder=2 AND ISNULL(P2.PODate,'') <= @asOf THEN A.Qty ELSE 0 END) AS POQty,
       SUM(CASE WHEN A.IDOrder=3 AND ISNULL(D3.DelvDate,'') <= @asOf THEN A.Qty ELSE 0 END) AS DelvQty,
       SUM(CASE WHEN A.IDOrder=4 AND ISNULL(D4.DelvInDate,'') <= @asOf THEN A.Qty ELSE 0 END) AS DelvInQty
INTO #Grp2
FROM #TCOMProgressTracking A
JOIN #Temp_Order2 B ON A.IDX_NO=B.IDX_NO
LEFT JOIN _TPUORDPO P2 ON A.IDOrder=2 AND P2.CompanySeq=1 AND P2.POSeq=A.Seq
LEFT JOIN _TPUDelv D3 ON A.IDOrder=3 AND D3.CompanySeq=1 AND D3.DelvSeq=A.Seq
LEFT JOIN _TPUDelvIn D4 ON A.IDOrder=4 AND D4.CompanySeq=1 AND D4.DelvInSeq=A.Seq
GROUP BY B.OrderSeq, B.OrderSerl, B.Sort;

SELECT A.BomOrderSeq, A.BomOrderSerl, A.OrderSeq, A.OrderSerl, A.OrderQty, A.Sort
INTO #MrpLines
FROM EVDM_TPDBomHubMRPBuyReqItem A
JOIN #Grp2 B ON A.OrderSeq=B.OrderSeq AND A.OrderSerl=B.OrderSerl AND A.Sort=B.Sort
GROUP BY A.BomOrderSeq, A.BomOrderSerl, A.OrderSeq, A.OrderSerl, A.OrderQty, A.Sort;

/* 순차 상한 배분: 그룹(OrderSeq,OrderSerl,Sort) 내 (BomOrderSeq,BomOrderSerl) 순 누적 */
SELECT L.BomOrderSeq, L.BomOrderSerl,
       CASE WHEN G.POQty - ISNULL(CB.CumBefore,0) <= 0 THEN 0
            WHEN G.POQty - ISNULL(CB.CumBefore,0) >= L.OrderQty THEN L.OrderQty
            ELSE G.POQty - ISNULL(CB.CumBefore,0) END AS POQty,
       CASE WHEN G.DelvQty - ISNULL(CB.CumBefore,0) <= 0 THEN 0
            WHEN G.DelvQty - ISNULL(CB.CumBefore,0) >= L.OrderQty THEN L.OrderQty
            ELSE G.DelvQty - ISNULL(CB.CumBefore,0) END AS DelvQty,
       CASE WHEN G.DelvInQty - ISNULL(CB.CumBefore,0) <= 0 THEN 0
            WHEN G.DelvInQty - ISNULL(CB.CumBefore,0) >= L.OrderQty THEN L.OrderQty
            ELSE G.DelvInQty - ISNULL(CB.CumBefore,0) END AS DelvInQty
INTO #EmuP2
FROM #MrpLines L
JOIN #Grp2 G ON G.OrderSeq=L.OrderSeq AND G.OrderSerl=L.OrderSerl AND G.Sort=L.Sort
OUTER APPLY (SELECT SUM(L2.OrderQty) AS CumBefore
               FROM #MrpLines L2
              WHERE L2.OrderSeq=L.OrderSeq AND L2.OrderSerl=L.OrderSerl AND L2.Sort=L.Sort
                AND (L2.BomOrderSeq < L.BomOrderSeq
                     OR (L2.BomOrderSeq = L.BomOrderSeq AND L2.BomOrderSerl < L.BomOrderSerl))) CB;

/* 잔량 → 그룹 내 최소 라인 귀속 (원SP #Temp_Update 재현) */
INSERT INTO #EmuP2 (BomOrderSeq, BomOrderSerl, POQty, DelvQty, DelvInQty)
SELECT D.BomOrderSeq, D.BomOrderSerl,
       CASE WHEN C.PORTN > 0 THEN C.PORTN ELSE 0 END,
       CASE WHEN C.DelvRTN > 0 THEN C.DelvRTN ELSE 0 END,
       CASE WHEN C.DelvInRTN > 0 THEN C.DelvInRTN ELSE 0 END
FROM (SELECT G.OrderSeq, G.OrderSerl, G.Sort,
             G.POQty    - ISNULL(T.TotQty,0) AS PORTN,
             G.DelvQty  - ISNULL(T.TotQty,0) AS DelvRTN,
             G.DelvInQty - ISNULL(T.TotQty,0) AS DelvInRTN
        FROM #Grp2 G
        LEFT JOIN (SELECT OrderSeq, OrderSerl, Sort, SUM(OrderQty) AS TotQty
                     FROM #MrpLines GROUP BY OrderSeq, OrderSerl, Sort) T
          ON T.OrderSeq=G.OrderSeq AND T.OrderSerl=G.OrderSerl AND T.Sort=G.Sort) C
JOIN (SELECT A.OrderSeq, A.OrderSerl, A.Sort, A.BomOrderSeq, MIN(A.BomOrderSerl) AS BomOrderSerl
        FROM EVDM_TPDBomHubMRPBuyReqItem A
        JOIN (SELECT OrderSeq, OrderSerl, Sort, MIN(BomOrderSeq) AS BomOrderSeq
                FROM EVDM_TPDBomHubMRPBuyReqItem GROUP BY OrderSeq, OrderSerl, Sort) B
          ON A.OrderSeq=B.OrderSeq AND A.OrderSerl=B.OrderSerl AND A.BomOrderSeq=B.BomOrderSeq AND A.Sort=B.Sort
       GROUP BY A.OrderSeq, A.OrderSerl, A.Sort, A.BomOrderSeq) D
  ON C.OrderSeq=D.OrderSeq AND C.OrderSerl=D.OrderSerl AND C.Sort=D.Sort
WHERE C.PORTN > 0 OR C.DelvRTN > 0 OR C.DelvInRTN > 0;

-- 요청(POReq)은 PASS1 전용(원SP도 PASS2 기여 0). 발주/납품/입고는 PASS1+PASS2 합산.
SELECT BomOrderSeq, BomOrderSerl,
       SUM(POReqQty) AS POReqQty, SUM(POQty) AS POQty,
       SUM(DelvQty) AS DelvQty, SUM(DelvInQty) AS DelvInQty
INTO #EmuFinal
FROM (SELECT BomOrderSeq, BomOrderSerl, POReqQty, POQty, DelvQty, DelvInQty FROM #EmuP1
      UNION ALL
      SELECT BomOrderSeq, BomOrderSerl, 0, POQty, DelvQty, DelvInQty FROM #EmuP2) X
GROUP BY BomOrderSeq, BomOrderSerl;

UPDATE A SET A.DelvQty=B.DelvQty, A.DelvInQty=B.DelvInQty,
             A.POReqQty=B.POReqQty, A.POQty=B.POQty
FROM #TMPPBOM A JOIN #EmuFinal B
  ON A.BomOrderSeq=B.BomOrderSeq AND A.BomOrderSerl=B.BomOrderSerl;

/* ── 공정흐름 매핑 (QTY_SQL 과 동일) ── */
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
       SUM(P.OrderQty) AS NeedQty, SUM(P.DelvQty) AS DelvQty, SUM(P.DelvInQty) AS DelvInQty,
       -- 회사 룰(2026-07-15): 발주 단계 승계 — 미입고는 발주분만, 미발주는 구매예정일로 예상 판정
       SUM(ISNULL(P.POReqQty,0)) AS POReqQty, SUM(ISNULL(P.POQty,0)) AS POQty,
       MIN(NULLIF(P.RequestDate,'')) AS RequestDate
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

/* 불출: MatOutDate <= @asOf 컷오프 (원 QTY_SQL 대비 _TPDMMOutM 조인 추가) */
SELECT W.ModelSeq, W.SerialNo, MA.ItemSeq, SUM(ISNULL(MA.Qty,0)) AS OutQty
INTO #OutSerialItem
FROM _TPDMMOutItem MA
JOIN _TPDMMOutM AM ON AM.CompanySeq=MA.CompanySeq AND AM.MatOutSeq=MA.MatOutSeq
JOIN _TPDSFCWorkOrder MW ON MW.CompanySeq=MA.CompanySeq AND MA.WorkOrderSeq=MW.WorkOrderSeq AND MA.WorkOrderSerl=MW.WorkOrderSerl
JOIN #SerialWO W ON W.WorkOrderNo=RTRIM(MW.WorkOrderNo)
WHERE MA.CompanySeq=1 AND ISNULL(AM.MatOutDate,'') <= @asOf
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

/**
 * RS2: 자재 단위 입고 지연 (QTY_SQL / QTY_SQL_ASOF 뒤에 이어붙이는 공용 블록.
 * 선행 블록이 @refDate NCHAR(8) 를 선언해야 한다).
 *
 * 지연 정의 — **입고 전용 3종** (2026-07-16, 미불출 제외. 이력: 조사원장
 * docs/superpowers/specs/2026-07-15-in-rate-delays-logic-review.md,
 * 입고 전용 재설계 docs/superpowers/specs/2026-07-16-in-rate-delays-inbound-only-perf-design.md):
 * - ① 미입고(unreceived): **발주(POQty>0) 나간 것만** & 입고<소요 & 공정 계획시작 도래.
 *      발주도 안 나간 건은 미입고에서 제외한다(구 로직은 발주 무관 판정 = 결함).
 * - ② 미입고 예상(req_pending/po_pending): 발주 0 & **구매예정일자(RequestDate) 경과**.
 *      RequestDate = 공정계획시작일 − 리드타임(특장 21일/그외 5일 + 도장조정)이라
 *      **공정 시작 전에도 잡혀야 하므로 FlowSrt 도래 조건을 적용하지 않는다**(예방 목적).
 *      구매요청 유무로 조치 주체 구분(요청0=설계/자재, 요청O·발주0=구매).
 * - 제외: 발주 0 & 구매예정일 미도래 = 아직 때가 아님(정상). 목록에 넣지 않는다.
 *   카테고리 분류는 매퍼(mapDelayRow)가 수행한다.
 * - 계획 종료 후 30일 지난 공정은 제외 (fossil 컷 — 취소/설계변경 잔재).
 * - 계획시작일 미도래 호기의 부족은 '예정'이지 지연이 아니므로 제외.
 * - ⚠ 미불출(입고 충족 & 불출<소요)은 이 화면에서 다루지 않는다(입고 전용).
 *   불출 temp(#SerialWO/#OutSerialItem/#ItemTot)는 RS1(quantities)이 계속 사용하므로 유지.
 */
const DELAY_RS2_SQL = `
DECLARE @fossilCut NCHAR(8) =
  CONVERT(NCHAR(8), DATEADD(DAY, -30, CONVERT(DATE, @refDate)), 112);

SELECT T.ModelSeq, T.SerialNo, C.ProcTypeName,
       MIN(NULLIF(P.SrtDate,'')) AS FlowSrt, MAX(NULLIF(P.EndDate,'')) AS FlowEnd
INTO #FlowDates
FROM (SELECT ModelSeq, SerialNo, ProdPlanSeq FROM #TMPPBOM GROUP BY ModelSeq, SerialNo, ProdPlanSeq) T
JOIN EVDM_TPDPOPDailyProdPlan P ON P.CompanySeq=1 AND P.ProdPlanSeq=T.ProdPlanSeq
JOIN EVDM_TPDPOPProcType C ON C.CompanySeq=1 AND C.ProcTypeSeq=P.ProcTypeSeq
GROUP BY T.ModelSeq, T.SerialNo, C.ProcTypeName;

-- 호기↔사양 1:1 (probe 실측 291/291). 사양명 표시용 승계.
SELECT ModelSeq, SerialNo, MIN(SpecSeq) AS SpecSeq
INTO #SerialSpec
FROM #TMPPBOM GROUP BY ModelSeq, SerialNo;

SELECT F.ModelSeq, MAX(ISNULL(RTRIM(MN.MinorName),'')) AS ModelName,
       F.SerialNo,
       MAX(SS.SpecSeq) AS SpecSeq,
       MAX(ISNULL(RTRIM(MN2.MinorName),'')) AS SpecName,
       F.ProcTypeName, F.ItemSeq,
       MAX(RTRIM(I.ItemNo)) AS ItemNo, MAX(RTRIM(I.ItemName)) AS ItemName,
       SUM(F.NeedQty) AS NeedQty, SUM(F.DelvQty) AS DelvQty, SUM(F.DelvInQty) AS DelvInQty,
       SUM(ISNULL(F.POReqQty,0)) AS POReqQty, SUM(ISNULL(F.POQty,0)) AS POQty,
       MIN(F.RequestDate) AS RequestDate,
       CASE WHEN MIN(F.RequestDate) IS NULL THEN 0
            ELSE DATEDIFF(DAY, CONVERT(DATE, MIN(F.RequestDate)), CONVERT(DATE, @refDate))
       END AS ReqOverdueDays,
       D.FlowSrt, D.FlowEnd,
       DATEDIFF(DAY, CONVERT(DATE, D.FlowSrt), CONVERT(DATE, @refDate)) AS DelayDays
FROM #FlowItem F
LEFT JOIN _TDAItem I ON I.CompanySeq=1 AND I.ItemSeq=F.ItemSeq
LEFT JOIN _TDAUMinor MN ON MN.CompanySeq=1 AND MN.MinorSeq=F.ModelSeq
LEFT JOIN #SerialSpec SS ON SS.ModelSeq=F.ModelSeq AND SS.SerialNo=F.SerialNo
LEFT JOIN _TDAUMinor MN2 ON MN2.CompanySeq=1 AND MN2.MinorSeq=SS.SpecSeq
JOIN #FlowDates D ON D.ModelSeq=F.ModelSeq AND D.SerialNo=F.SerialNo AND D.ProcTypeName=F.ProcTypeName
WHERE D.FlowEnd >= @fossilCut
GROUP BY F.ModelSeq, F.SerialNo, F.ProcTypeName, F.ItemSeq, D.FlowSrt, D.FlowEnd
HAVING
     -- ① 미입고: 발주분 & 입고 부족 & 공정 시작 도래
     (SUM(ISNULL(F.POQty,0)) > 0 AND SUM(F.DelvInQty) < SUM(F.NeedQty) AND D.FlowSrt <= @refDate)
     -- ② 미입고 예상: 발주 0 & 구매예정일 경과 (공정 시작 전에도 포착)
  OR (SUM(ISNULL(F.POQty,0)) = 0 AND MIN(F.RequestDate) IS NOT NULL AND MIN(F.RequestDate) < @refDate);
`;

/** 현재 시점 경로: 기준일 = 오늘 (DB 서버 시간) */
const QTY_SQL_FULL =
  QTY_SQL +
  `\nDECLARE @refDate NCHAR(8) = CONVERT(NCHAR(8), GETDATE(), 112);\n` +
  DELAY_RS2_SQL;

/** as-of 경로: 기준일 = @asOf (수량 컷오프와 동일 기준일로 지연 판정) */
const QTY_SQL_ASOF_FULL =
  QTY_SQL_ASOF + `\nDECLARE @refDate NCHAR(8) = @asOf;\n` + DELAY_RS2_SQL;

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

  /**
   * @param asOf 'YYYYMMDD' 기준일 (null = 현재/최신, 빠른 EXEC 경로).
   *   지정 시 문서 일자 <= asOf 로 컷오프하는 셋기반 에뮬레이션 경로 (다소 느림).
   */
  async computeQuantities(
    factUnit: number,
    asOf: string | null = null,
  ): Promise<PopInRateQtyResultDbDto> {
    const startedAt = Date.now();
    this.logger.info(
      { event: 'db.query.call', operation: 'pop_in_rate_qty', factUnit, asOf },
      'compute quantities start',
    );

    const pool = await this.getPool();
    const request = pool.request();
    request.input('factUnit', sql.Int, factUnit);
    let query = QTY_SQL_FULL;
    if (asOf) {
      request.input('asOf', sql.NVarChar(8), asOf);
      query = QTY_SQL_ASOF_FULL;
    }
    const result = await request.query(query);
    const flows = (result.recordsets?.[0] ?? []) as PopInRateQtyRowDbDto[];
    const delays = (result.recordsets?.[1] ??
      []) as unknown as PopInRateDelayRowDbDto[];

    this.logger.info(
      {
        event: 'db.query.result',
        operation: 'pop_in_rate_qty',
        factUnit,
        asOf,
        rowCount: flows.length,
        delayCount: delays.length,
        elapsedMs: Date.now() - startedAt,
      },
      'compute quantities done',
    );

    return { flows, delays };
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
      // 무거운(~80초) 계산 전용 풀: max:1 로 직렬화하여 DB 부하·동시성 획득타임아웃 차단.
      // 서로 다른 (factUnit,asOf) 슬롯이 동시 요청돼도 큐잉되어 순차 실행된다.
      pool: {
        max: 1,
        min: 0,
        idleTimeoutMillis: 60_000,
        acquireTimeoutMillis: QTY_REQUEST_TIMEOUT_MS,
      },
      requestTimeout: QTY_REQUEST_TIMEOUT_MS,
    });
    this.pool = await pool.connect();
    return this.pool;
  }
}
