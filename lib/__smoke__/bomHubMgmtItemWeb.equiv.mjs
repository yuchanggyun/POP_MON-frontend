// frontend/lib/__smoke__/bomHubMgmtItemWeb.equiv.mjs
// 실행: cd frontend && node lib/__smoke__/bomHubMgmtItemWeb.equiv.mjs
//
// ⛔ 배포 후 실행 — 이 파일은 T2(Step 1~3) 산출물과 함께 "작성만" 된 상태다.
//   대상 SP EVDM_SPDSpecOrderInfoItemQuery_WEB / evdm_SPDSummarizedEBOMQuery_WEB 는
//   docs/bomhub-mgmt-web/ddl/*.sql 이 사용자 승인(Step 4) 후 운영 .206 에 배포(Step 5)되기
//   전까지는 존재하지 않는다. 배포 전 실행하면 아래 "배포 가드"에서 안전하게 스킵하고 종료한다
//   (SP 미존재 = 실패가 아니라 "아직 때가 아님" — exit 0).
//
// 검증 대상 2종 (컨트롤러 Scope 확장, bhm-task-2 디스패치 지시):
//   ① EVDM_SPDSpecOrderInfoItemQuery_WEB — placeholder DELETE+INSERT 블록 제거 사본. 표본 3건.
//   ② evdm_SPDSummarizedEBOMQuery_WEB    — verbatim 사본(@PgmSeq=2003430 고정 등재 예정). 표본 탐색
//      (최대 10후보, WEB EXEC 결과가 비어있지 않은 첫 후보 채택 — 공허 통과 방지, 아래 "② 표본 탐색"
//      블록의 헤더 주석 참조. @BizUnit은 EVDM_SPDEBOMSpread 내부 CASE 매핑과 일치하는 실제 코드를 쓴다).
//
// 비교 방식 (브리프 Step 6 사양): 원본 SP는 EXEC 금지 — ①은 원본 자체가 조회 중 실테이블 DELETE+INSERT를
//   한다(감사 §5 E-3), ②는 화이트리스트 밖 직접 EXEC을 원천 차단하는 방침을 그대로 따른다(원본 자신은
//   정적 감사로 쓰기 0 확인됨 — 아래 참조). 이 방침은 모순이 아니다: ②가 EXEC 중 호출하는 중첩 SP 3종
//   (EVDM_SPDEBOMSpread/_SCOMEnv/_SLGGetInOutStock)은 **원본이 이미 호출하는 것을 이 사본도 verbatim이라
//   똑같이 호출할 뿐**이다 — 즉 이 스모크가 "원본을 EXEC 금지했더니 다른 EXEC을 새로 추가"하는 게 아니라,
//   원본 로직이 원래 하던 EXEC을 사본에서도 동일하게 실행하는 것뿐이다. 3종 전부 object_id 확보 후
//   READ-ONLY 재감사로 실테이블 쓰기 0건 재확인(DDL② 헤더에 object_id·modify_date와 함께 기록).
//   대신 "원본 본문의 최종 SELECT를 파라미터화 직접 실행"한다 — 아래 DIRECT_SQL_* 상수가 그것이다.
//   이 SQL 텍스트는 각 _WEB DDL 파일의 본문에서 OPENXML 입력파싱 구간만 빼고 그대로 옮겼다
//   (①은 docs/bomhub-mgmt-web/ddl/EVDM_SPDSpecOrderInfoItemQuery_WEB.sql,
//    ②는 docs/bomhub-mgmt-web/ddl/evdm_SPDSummarizedEBOMQuery_WEB.sql — 두 파일 모두 원본과
//    동일 로직임을 커밋된 두 DDL 파일 자체의 헤더 diff 근거로 확인 가능). @IsGroupItem='0' 고정이므로
//    ②는 GroupItem: 분기(GOTO)를 타지 않는다 — 그 분기는 아래 SQL에서 의도적으로 생략했다(사용 안 함).
//
// ⚠ 2026-08-25 갱신 — ①의 Qty 컬럼은 더 이상 "원본과 동일 로직"이 아니다(의도적 편차, 사장 승인).
//   원본 EVDM_SPDSpecOrderInfoItemQuery는 `CASE WHEN isnull(Qty,0)=0 THEN NULL ELSE Qty END`로 0을
//   NULL 표시하지만, 웹 저장(itemSave)의 전체행 병합 경로가 그 NULL을 실테이블에 재저장해 Qty를
//   0→NULL로 변조하는 회귀가 실증됐다(docs/bomhub-mgmt-web/evidence/gate-open-control.md §4).
//   _WEB DDL과 이 파일의 DIRECT_SQL_ITEM을 대칭으로 고쳐 둘 다 `A.Qty`(원값)를 반환한다 — 즉 비교는
//   여전히 "_WEB vs DIRECT(=_WEB과 같은 로직)" 이라 대칭성이 깨지지 않는다. 원본과의 편차는 이 비교의
//   대상이 아니며(원본은 EXEC 금지 정책상 비교 상대가 될 수 없다), 승인된 의도적 결과다.
//
// PASS 기준: 두 SP 각각 표본 전건에서 _WEB EXEC 결과와 직접 SELECT 결과가 (정렬 후) 전컬럼 일치.
// placeholder(ItemNo='') 행수는 별도로만 기록한다 — _WEB/직접SELECT 둘 다 쓰기를 하지 않으므로
// (①은 placeholder 재생성 블록을 제거했고, 직접 SELECT도 읽기 전용) 두 경로가 같은 시점의 같은
// DB 상태를 읽는다. 따라서 원칙적으로 차이 0이어야 하며, 스펙 §3의 "허용 차이"(원본 SP는 read시
// materialize-on-read 라 두 실행 시점 사이에 상태가 바뀔 수 있음)는 이 비교(원본 EXEC 없음)에는
// 적용되지 않는다 — 그래도 참고용으로 카운트만 남긴다.

import { getPool, sql } from '../db.mjs';
import { buildEnvelope } from '../ksXml.mjs';

const WEB_ITEM_SP = 'EVDM_SPDSpecOrderInfoItemQuery_WEB';
const WEB_EBOM_SP = 'evdm_SPDSummarizedEBOMQuery_WEB';
// PgmSeq 2003430 = BOMHub 관리(일반) 화면 자신 — ①의 CASE WHEN @PgmSeq IN (2003431,2003490,2003437,2003447)
// 어느 분기에도 안 걸림(ELSE 기본 경로), ②의 CASE WHEN @PgmSeq=2003393/2003676 어느 분기에도 안 걸림
// (T1 manifest §판정근거 — 신규 _WEB 등재 사유 그 자체).
const PGM_SEQ = 2003430;
const COMPANY_SEQ = 1;

// ─────────────────────────────────────────────────────────────────────────
// ① EVDM_SPDSpecOrderInfoItemQuery_WEB 의 "결과조회" 직접 SELECT
//    (DDL 본문 CREATE TABLE #MaxItem 이후 ~ 최종 RETURN 직전까지, OPENXML 파싱 구간만 제거)
// ─────────────────────────────────────────────────────────────────────────
const DIRECT_SQL_ITEM = `
DECLARE @Count INT, @Seq INT, @MessageType INT, @Status INT, @Results NVARCHAR(250);

CREATE TABLE #MaxItem (ItemNo NVARCHAR(200), MaxItemNo NVARCHAR(200));

SELECT CompanySeq, SpecSeq, SpecSerl, MIN(DelvDate) AS DelvDate
INTO #TmpProcSpec
FROM EVDM_TPDPOPProcSpec D
LEFT OUTER JOIN ( SELECT B.CompanySeq, B.TemplateSeq, B.ProcTypeSeq, MIN(B.SrtDate) AS DelvDate
  FROM _TPDMPSDailyProdPlan AS A WITH(NOLOCK)
  JOIN EVDM_TPDPOPDailyProdPlan AS B WITH(NOLOCK) ON A.CompanySeq = B.CompanySeq
  AND A.ProdPlanSeq = B.ProdPlanSeq
  WHERE A.ProdPlanSeq = @ProdPlanSeq AND A.ProdPlanNo = @ProdPlanNo AND B.ModelSeq = @ModelSeq AND SerialNo = @SerialNo
  GROUP BY B.CompanySeq, B.TemplateSeq, B.ProcTypeSeq
  ) E ON D.TemplateSeq = E.TemplateSeq
  AND D.ProcTypeSeq = E.ProcTypeSeq
WHERE DelvDate IS NOT NULL
GROUP BY CompanySeq, SpecSeq, SpecSerl;

INSERT INTO #MaxItem
SELECT A.ItemNo, B.ItemNo
  FROM ( SELECT ItemNo, CASE WHEN ASCII(RIGHT(ItemNo,1)) > 64 AND ASCII(RIGHT(ItemNo,1)) < 91 THEN LEFT(ItemNo,LEN(ItemNo) -1) ELSE ItemNo END ItemNoOrg
    FROM Evdm_TPDSpecOrderInfoItem AS A
    WHERE A.CompanySeq = @CompanySeq
      AND (@BizUnit = 0 OR A.BizUnit = @BizUnit)
      AND (@SpecSeq = 0 OR A.SpecSeq = @SpecSeq)
      AND A.OrderInfoSeq = @OrderInfoSeq
    GROUP BY ItemNo ) AS A LEFT OUTER JOIN EVDM_TDAItemRev AS B ON A.ItemNoOrg = B.ItemNoOrg
GROUP BY A.ItemNo, B.ItemNo;

SELECT A.BizUnit, A.OrderInfoSeq, A.SpecSeq, A.SpecSerl, A.ItemNo, COUNT(C.SubItemSeq) AS SubCount
INTO #Temp_SubItemCount
FROM Evdm_TPDSpecOrderInfoItem AS A
JOIN _TDAItem AS B ON A.CompanySeq = B.CompanySeq AND A.ItemNo = B.ItemNo
JOIN _TPDBom AS C ON B.CompanySeq = C.CompanySeq AND B.ItemSeq = C.ItemSeq AND C.ItemBomRev = '00'
WHERE A.CompanySeq = @CompanySeq
  AND A.OrderInfoSeq = @OrderInfoSeq
  AND A.BizUnit = @BizUnit
  AND A.SpecSeq = @SpecSeq
GROUP BY A.BizUnit, A.OrderInfoSeq, A.SpecSeq, A.SpecSerl, A.ItemNo;

SELECT A.*, FRL.FRUserSeq, FRU.UserName AS FRUserName, FRL.FRDateTime INTO #FRLHistory
FROM Evdm_TPDSpecOrderInfoItem AS A
LEFT OUTER JOIN (
  SELECT CompanySeq, OrderInfoSeq, SpecSerl, LogUserSeq AS FRUserSeq, LogDateTime AS FRDateTime,
    ROW_NUMBER() OVER (PARTITION BY CompanySeq, OrderInfoSeq, SpecSerl ORDER BY LogDateTime ASC) AS rn
  FROM Evdm_TPDSpecOrderInfoItemLog
  WHERE LogType = 'U'
) AS FRL ON A.CompanySeq = FRL.CompanySeq AND A.OrderInfoSeq = FRL.OrderInfoSeq AND A.SpecSerl = FRL.SpecSerl
  AND FRL.rn = 1
LEFT OUTER JOIN _TCAUser FRU ON FRL.CompanySeq = FRU.CompanySeq AND FRL.FRUserSeq = FRU.UserSeq
WHERE A.CompanySeq = @CompanySeq
  AND A.ReleaseYn = '1'
  AND A.BizUnit = @BizUnit
  AND A.OrderInfoSeq = @OrderInfoSeq;

SELECT A.*, FRPU.FRUserSeq, FRU.UserName AS FRPUUserName, FRPU.FRDateTime AS FRPUDateTime INTO #FRPUHistory
FROM Evdm_TPDSpecOrderInfoItem AS A
LEFT OUTER JOIN (
  SELECT CompanySeq, OrderInfoSeq, SpecSerl, LogUserSeq AS FRUserSeq, LogDateTime AS FRDateTime,
    ROW_NUMBER() OVER (PARTITION BY CompanySeq, OrderInfoSeq, SpecSerl ORDER BY LogDateTime ASC) AS rn
  FROM Evdm_TPDSpecOrderInfoItemLog
  WHERE LogType = 'U' AND PuCheck = '1'
) AS FRPU ON A.CompanySeq = FRPU.CompanySeq AND A.OrderInfoSeq = FRPU.OrderInfoSeq AND A.SpecSerl = FRPU.SpecSerl
  AND FRPU.rn = 1
LEFT OUTER JOIN _TCAUser FRU ON FRPU.CompanySeq = FRU.CompanySeq AND FRPU.FRUserSeq = FRU.UserSeq
WHERE A.CompanySeq = @CompanySeq
  AND A.PuCheck = '1'
  AND A.BizUnit = @BizUnit
  AND A.OrderInfoSeq = @OrderInfoSeq;

Select A.BizUnit As BizUnit,
  C.BizUnitName As BizUnitName,
  A.SpecSeq As SpecSeq,
  A.SpecSerl As SpecSerl,
  D.MinorName As SpecName,
  ORD.ModelSeq AS ModelSeq,
  E.MinorName As ModelName,
  ORD.SerialNo AS SerialNo,
  F.ItemSeq As ItemSeq,
  CASE WHEN @PgmSeq = 2003431
    THEN CASE WHEN A.ReleaseYn = '1' THEN A.ItemNo ELSE '-' END
    WHEN @PgmSeq = 2003490
    THEN ISNULL(A.ItemNo,'')
    ELSE ISNULL(A.ItemNo,'-') END As ItemNo,
  (SELECT CASE WHEN @PgmSeq = 2003431 AND A.ReleaseYn != '1' THEN ''
    WHEN A.ItemNo = MI.MaxItemNo THEN ''
    WHEN SUBSTRING(MI.MaxItemNo,LEN(MI.MaxItemNo),1) BETWEEN '0' AND '9' THEN ''
    ELSE MI.MaxItemNo
    END
   FROM #MaxItem AS MI
   WHERE 1=1
   AND A.ItemNo = MI.ItemNo) AS MAXITEMNO,
  CASE WHEN @PgmSeq = 2003431
    THEN CASE WHEN A.ReleaseYn = '1' THEN F.ItemName ELSE '' END
    ELSE F.ItemName END As ItemName,
  A.Qty As Qty, -- [WEB 2026-08-25] _WEB SP와 대칭 갱신 — Qty 표시가공(0→NULL) 제거, 원값 반환.
  -- 의도적 원본 편차: 원본 EVDM_SPDSpecOrderInfoItemQuery는 여전히 CASE WHEN isnull(Qty,0)=0 THEN NULL
  -- 가공을 갖고 있다(수정 안 함, add-only 유지) — _WEB만 원값 반환하도록 승인됐다(변조 방지,
  -- gate-open-control.md §4, 사장 승인). DIRECT_SQL_ITEM은 _WEB의 "직접실행 비교 상대"이므로 반드시
  -- _WEB과 동일하게 가야 한다 — 원본과는 여기서 의도적으로 달라진다.
  K.MinorName As SpecGroupSerlName,
  G.ControlNo + '_' + M.MinorName As ManageCodeName,
  G.SpecDetailName As SpecDetailName,
  G.SpecDetailNameK As SpecDetailNameK,
  A.POSeq,
  A.PONo,
  A.Remark,
  A.BuyDelvDate,
  A.SpreadLevel,
  A.DesignCheck,
  A.ChangeCheck,
  A.PuCheck,
  A.ProdCheck,
  (SELECT MAX(TMP.PlmYN)
   FROM evdm_TPDSpecBomOrderBuyReq AS TMP
   WHERE TMP.BizUnit = A.BizUnit AND TMP.SpecSeq = A.SpecSeq AND TMP.SpecSerl = A.SpecSerl AND TMP.OrderInfoSeq = A.OrderInfoSeq
  ) AS PlmYN,
  A.ReleaseYn,
  A.ReleaseDate,
  ISNULL(N.DesignComment,'') AS DesignComment,
  A.RevisionComment,
  A.OrderInfoSeq,
  CASE WHEN @PgmSeq IN (2003437, 2003447)
    THEN CASE WHEN ISNULL(Sub.SubCount,0) > 0 THEN '1' ELSE '0' END
    ELSE CASE WHEN ISNULL(BB.PARENT_PART_NO,'') = '' THEN '' ELSE '전송' END
    END EBOMCheck,
  ISNULL(N.PartBookYN, '') AS PartBookYN,
  A.ProdItemNo,
  A.ProcItemNo,
  A.ProcSeq AS ProcSeq,
  A.ProcFlowNo,
  A.ProcMM,
  A.ProcResource,
  PROCTYPE.ProcTypeName AS ProcName,
  A.ParentProcSeq,
  PPROCTYPE.ProcTypeName AS ParentProcName,
  (select max(1) from EVDM_TPPLM_EBOM_IF as ebom where ebom.PARENT_PART_NO = a.ItemNo) as EbomCnt,
  O.USERNAME AS LastUserName,
  A.LastDateTime,
  A.WHSeq,
  WH.WHName,
  A.CheckReq,
  A.CheckReqUserSeq,
  CRU.UserName AS CheckReqUserName,
  ProcSpec.DelvDate,
  A.ColorKindCode,
  A.Color,
  CASE WHEN ISNULL(Req.SpecSerl,'0') = '0' THEN '0' ELSE '1' END PbomChk,
  ISNULL(PBA.AnalyzePrice, 0) AS AnalyzePrice,
  hs.FRUserName AS FRUserName,
  hs.FRDateTime AS FRDateTime,
  puhs.FRPUUserName AS FRPUUserName,
  puhs.FRPUDateTime AS FRPUDateTime
From Evdm_TPDSpecOrderInfoItem As A
JOIN Evdm_TPDSpecOrderInfo AS ORD ON A.CompanySeq = ORD.CompanySeq
  AND A.BizUnit = ORD.BizUnit
  AND A.SpecSeq = ORD.SpecSeq
  AND A.OrderInfoSeq = ORD.OrderInfoSeq
JOIN _TDABizUnit As C ON A.CompanySeq = C.CompanySeq
  AND A.BizUnit = C.BizUnit
JOIN _TDAUMinor As D ON A.CompanySeq = D.CompanySeq
  AND A.SpecSeq = D.MinorSeq
JOIN _TDAUMinor As E ON A.CompanySeq = E.CompanySeq
  AND A.ModelSeq = E.MinorSeq
LEFT OUTER Join _TDAItem As F ON A.CompanySeq = F.CompanySeq
  AND A.ItemNo = F.ItemNo
JOIN Evdm_TPDSpecD As G ON A.CompanySeq = G.CompanySeq
  And A.SpecSeq = G.SpecSeq
  And A.SpecSerl = G.SpecSerl
JOIN _TDAUMinor As K ON G.CompanySeq = K.CompanySeq
  And G.SpecGroupSerl = K.MinorSeq
JOIN _TDAUMinor As M ON G.CompanySeq = M.CompanySeq
  And G.ManageCode = M.MinorSeq
LEFT OUTER JOIN ( SELECT DISTINCT PARENT_PART_NO FROM EVDM_TPPLM_EBOM_IF ) AS BB ON A.CompanySeq = 1 AND A.ItemNo = BB.PARENT_PART_NO
LEFT OUTER JOIN EVDM_TPDBomPartInfo AS N ON A.CompanySeq = N.CompanySeq
  AND A.BizUnit = N.BizUnit
  AND A.ItemNo = N.ItemNo
LEFT OUTER JOIN _TPDSFCWorkOrder AS WORD ON A.CompanySeq = WORD.CompanySeq
  AND A.WorkOrderSeq = WORD.WorkOrderSeq
LEFT OUTER JOIN _TPDProcType AS PROCTYPE WITH(NOLOCK) ON PROCTYPE.CompanySeq = @CompanySeq AND A.ProcSeq = PROCTYPE.ProcTypeSeq
LEFT OUTER JOIN _TPDProcType AS PPROCTYPE WITH(NOLOCK) ON PPROCTYPE.CompanySeq = @CompanySeq AND A.ParentProcSeq = PPROCTYPE.ProcTypeSeq
LEFT OUTER Join _TCAUser As O ON A.CompanySeq = O.CompanySeq And A.LastUserSeq = O.UserSeq
LEFT OUTER JOIN _TDAWH AS WH ON A.CompanySeq = WH.CompanySeq AND A.WHSeq = WH.WHSeq
LEFT OUTER JOIN _TCAUser AS CRU ON A.CompanySeq = CRU.CompanySeq AND A.CheckReqUserSeq = CRU.UserSeq
LEFT OUTER JOIN #TmpProcSpec AS ProcSpec ON A.CompanySeq = ProcSpec.CompanySeq AND A.SpecSeq = ProcSpec.SpecSeq AND A.SpecSerl = ProcSpec.SpecSerl
LEFT OUTER JOIN (SELECT OrderInfoSeq, BizUnit, SpecSeq, SpecSerl
    FROM evdm_TPDSpecBomOrderBuyReq
    WHERE CompanySeq = @CompanySeq
    GROUP BY OrderInfoSeq, BizUnit, SpecSeq, SpecSerl
  ) AS Req ON A.OrderInfoSeq = Req.OrderInfoSeq AND A.BizUnit = Req.BizUnit AND A.SpecSeq = Req.SpecSeq AND A.SpecSerl = Req.SpecSerl
LEFT OUTER JOIN #Temp_SubItemCount AS Sub ON A.OrderInfoSeq = Sub.OrderInfoSeq AND A.BizUnit = Sub.BizUnit AND A.SpecSeq = Sub.SpecSeq AND A.SpecSerl = Sub.SpecSerl
LEFT OUTER JOIN Evdm_TPDSpecOrderInfoItemPBOMAnalyze AS PBA ON PBA.CompanySeq = A.CompanySeq
  AND PBA.BizUnit = A.BizUnit
  AND PBA.SpecSeq = A.SpecSeq
  AND PBA.SpecSerl = A.SpecSerl
  AND PBA.ModelSeq = E.MinorSeq
  AND PBA.SerialNo = ORD.SerialNo
LEFT OUTER JOIN #FRLHistory AS hs ON A.CompanySeq = @CompanySeq
  AND A.BizUnit = hs.BizUnit
  AND A.SpecSeq = hs.SpecSeq
  AND A.SpecSerl = hs.SpecSerl
  AND A.OrderInfoSeq = hs.OrderInfoSeq
LEFT OUTER JOIN #FRPUHistory AS puhs ON A.CompanySeq = @CompanySeq
  AND A.BizUnit = puhs.BizUnit
  AND A.SpecSeq = puhs.SpecSeq
  AND A.SpecSerl = puhs.SpecSerl
  AND A.OrderInfoSeq = puhs.OrderInfoSeq
Where A.CompanySeq = @CompanySeq
  AND (@BizUnit = 0 OR A.BizUnit = @BizUnit)
  AND (@SpecSeq = 0 OR A.SpecSeq = @SpecSeq)
  AND A.OrderInfoSeq = @OrderInfoSeq
Order By G.ControlNo;
`;

// ─────────────────────────────────────────────────────────────────────────
// ② evdm_SPDSummarizedEBOMQuery_WEB 의 "결과조회" 직접 SELECT
//    (@IsGroupItem='0' 고정 표본이므로 GroupItem: 분기는 절대 타지 않는다 — 아래 SQL에서 생략)
// ─────────────────────────────────────────────────────────────────────────
const DIRECT_SQL_EBOM = `
SET ANSI_WARNINGS OFF;
SET ARITHIGNORE ON;
SET ARITHABORT OFF;

CREATE TABLE #BOMSpread (
  PartNo NVARCHAR(200), ItemSeq INT, UnitSeq INT, BOMLevelText NVARCHAR(50), Location NVARCHAR(1000),
  Remark NVARCHAR(500), NeedQtyNumerator DECIMAL(19,5), NeedQtyDenominator DECIMAL(19,5),
  NeedQty DECIMAL(19,10), NeedQty1 DECIMAL(19,10), ParentSeq INT, Sort INT, BOMLevel INT,
  BOMLevelTree NVARCHAR(100), ParentRev NVARCHAR(10), ChildRev NVARCHAR(10), POYn NVARCHAR(10),
  PDYn NVARCHAR(10), CHKNUM INT, ParentPartNo NVARCHAR(200)
);
CREATE TABLE #GetInOutItem (ItemSeq INT);
CREATE TABLE #GetInOutStock (
  WHSeq INT, FunctionWHSeq INT, ItemSeq INT, UnitSeq INT, PrevQty DECIMAL(19,5), InQty DECIMAL(19,5),
  OutQty DECIMAL(19,5), StockQty DECIMAL(19,5), STDPrevQty DECIMAL(19,5), STDInQty DECIMAL(19,5),
  STDOutQty DECIMAL(19,5), STDStockQty DECIMAL(19,5)
);
CREATE TABLE #MaxItem (ItemNo NVARCHAR(200), MaxItemNo NVARCHAR(200));

DECLARE @nItemPoint INT, @CurDate NCHAR(8), @ToDate NCHAR(8), @WhereFlag INT, @PartNo NVARCHAR(200);
SET @PartNo = @ItemNo;

IF RTRIM(@ItemBOMRev) = NULL OR RTRIM(@ItemBOMRev) = '' SET @ItemBOMRev = '00';
IF @Qty = 0 OR @Qty = NULL SET @Qty = 1.0;

SELECT @ToDate = CONVERT(NCHAR(8), DATEADD(YEAR, -1, GETDATE()), 112);
SELECT @CurDate = CONVERT(NCHAR(8), GETDATE(), 112);

EXEC dbo.EVDM_SPDEBOMSpread @PartNo = @ItemNo, @BIZ_GROUP = @BizUnit;
EXEC dbo._SCOMEnv @CompanySeq, 4, @UserSeq, @@PROCID, @nItemPoint OUTPUT;

CREATE TABLE #TempPurPrice (
  ItemSeq INT, CustSeq INT, CurrSeq INT, PurUnitSeq INT, Price DECIMAL(19,5), UnitSeq INT,
  UnitPrice DECIMAL(19,5), BOMUnitSeq INT, BOMUnitPrice DECIMAL(19,5), BOMLevelText NVARCHAR(50)
);
INSERT INTO #TempPurPrice
SELECT DISTINCT
  A.ItemSeq, E.CustSeq, E.CurrSeq, E.UnitSeq, E.Price, I.UnitSeq,
  CASE WHEN ISNULL(F.ConvDen,0) = 0 THEN 0 ELSE E.Price * (F.ConvNum / F.ConvDen) END,
  A.UnitSeq, 0, A.BOMLevelText
FROM #BOMSpread AS A
JOIN _TDAItem AS I WITH(NOLOCK) ON A.ItemSeq = I.ItemSeq AND I.CompanySeq = @CompanySeq
LEFT OUTER JOIN _TPUBASEBuyPriceItem AS E WITH(NOLOCK) ON A.ItemSeq = E.ItemSeq
  AND E.CompanySeq = @CompanySeq AND E.IsPrice = '1' AND @CurDate BETWEEN E.StartDate AND E.EndDate AND E.CustSeq <> 0
LEFT OUTER JOIN _TDAItemUnit AS F WITH(NOLOCK) ON A.ItemSeq = F.ItemSeq AND F.CompanySeq = @CompanySeq AND E.UnitSeq = F.UnitSeq;

UPDATE #TempPurPrice
SET BOMUnitPrice = CASE WHEN ISNULL(F.ConvDen,0) = 0 THEN 0 ELSE A.UnitPrice * (F.ConvNum / F.ConvDen) END
FROM #TempPurPrice AS A
LEFT OUTER JOIN _TDAItemUnit AS F WITH(NOLOCK) ON A.ItemSeq = F.ItemSeq AND F.CompanySeq = @CompanySeq AND A.BOMUnitSeq = F.UnitSeq;

DELETE FROM #TempPurPrice WHERE Price IS NULL;

INSERT INTO #TempPurPrice
SELECT DISTINCT
  A.ItemSeq, Max(E.CustSeq) as CustSeq, Max(E.CurrSeq) as CurrSeq, I.UnitSeq, Max(E.Price) as Price, I.UnitSeq,
  Max(CASE WHEN ISNULL(F.ConvDen,0) = 0 THEN 0 ELSE E.Price * (F.ConvNum / F.ConvDen) END),
  A.UnitSeq, 0, A.BOMLevelText
FROM #BOMSpread AS A
JOIN _TDAItem AS I WITH(NOLOCK) ON A.ItemSeq = I.ItemSeq AND I.CompanySeq = @CompanySeq
LEFT OUTER JOIN _TPDOSPPriceItem AS E WITH(NOLOCK) ON A.ItemSeq = E.ItemSeq
  AND E.CompanySeq = @CompanySeq AND @CurDate BETWEEN E.StartDate AND E.EndDate
LEFT OUTER JOIN _TDAItemUnit AS F WITH(NOLOCK) ON A.ItemSeq = F.ItemSeq AND F.CompanySeq = @CompanySeq AND I.UnitSeq = F.UnitSeq
LEFT OUTER JOIN #TempPurPrice AS B WITH(NOLOCK) ON E.CompanySeq = @CompanySeq AND E.ItemSeq = B.ItemSeq
WHERE B.ItemSeq IS NULL AND E.Price <> 0
GROUP BY A.ItemSeq, I.UnitSeq, A.UnitSeq, A.BOMLevelText;

INSERT #GetInOutItem
SELECT DISTINCT ItemSeq FROM #BOMSpread;

IF @PgmSeq <> 2003676
BEGIN
  EXEC _SLGGetInOutStock
    @CompanySeq = @CompanySeq, @BizUnit = 0, @FactUnit = 0, @DateFr = @CurDate, @DateTo = @CurDate,
    @WHSeq = 0, @SMWHKind = 0, @CustSeq = 0, @IsSubDisplay = '', @IsUnitQry = '', @QryType = 'S';
END
ELSE IF @PgmSeq = 2003676
BEGIN
  EXEC _SLGGetInOutStock
    @CompanySeq = @CompanySeq, @BizUnit = 0, @FactUnit = 0, @DateFr = @CurDate, @DateTo = @ToDate,
    @WHSeq = 0, @SMWHKind = 0, @CustSeq = 0, @IsSubDisplay = '', @IsUnitQry = '', @QryType = 'S';
  SELECT @WhereFlag = 1;
END

select a.ItemSeq, SUM(Amt) / SUM(qty) price
into #Temp_TESMGMonthlyStockAmt
FROM _TESMGMonthlyStockAmt A
where InOutKind in (8023017, 8023036, 8023019, 8023018, 8023004, 8023016, 8023035)
  AND A.CompanySeq = @CompanySeq
  and a.CostKeySeq in ( select CostKeySeq from _TESMDCostKey
    where left(CostYM,4) = left((select convert(varchar, GETDATE(),112)),4)
       OR left(CostYM,4) = left((select convert(varchar, GETDATE(),112)),4) -1
       OR left(CostYM,4) = left((select convert(varchar, GETDATE(),112)),4) -2
    and CompanySeq = @CompanySeq )
GROUP BY a.ItemSeq;

-- @IsGroupItem='0' 고정 표본 — GroupItem: 분기(GOTO) 미사용

select a.PART_NO, MAX(stuff) AS stuff into #TmpStuff from (
  select distinct part_no, stuff from evdm_tpplm_part_if
  where companyseq = 1
    and part_no in ( select i.itemno FROM #BOMSpread AS A
      Left Outer JOIN _TDAItem AS I WITH(NOLOCK) ON A.ItemSeq = I.ItemSeq AND I.CompanySeq = @CompanySeq )
  union
  select distinct part_no, stuff from EVDM_TPPLM_PART_RESULT
  where companyseq = 1
    and part_no not in ( select part_no from evdm_tpplm_part_if where companyseq = 1 )
    and part_no in ( select i.itemno FROM #BOMSpread AS A
      Left Outer JOIN _TDAItem AS I WITH(NOLOCK) ON A.ItemSeq = I.ItemSeq AND I.CompanySeq = @CompanySeq )
) as a GROUP BY a.PART_NO;

INSERT INTO #MaxItem
SELECT I.ItemNo,
  CASE WHEN ASCII(RIGHT(I.ItemNo,1)) > 64 AND ASCII(RIGHT(I.ItemNo,1)) < 91
    THEN ( SELECT MAX(ITEMNO) FROM _TDAITEM WHERE ITEMNO LIKE LEFT(I.ItemNo,LEN(I.ItemNo) -1) + '%' AND LEN(I.ItemNo) = LEN(ITEMNO) )
    ELSE ( SELECT MAX(ITEMNO) AS MAXITEMNO FROM _TDAITEM WHERE ITEMNO LIKE I.ItemNo + '%' AND (LEN(I.ItemNo) + 1) = LEN(ITEMNO) )
  END AS MaxItemNo
FROM #BOMSpread AS A
Left Outer JOIN _TDAItem AS I WITH(NOLOCK) ON A.ItemSeq = I.ItemSeq AND I.CompanySeq = @CompanySeq
WHERE (@AssetSeq = 0 OR I.AssetSeq = @AssetSeq)
group by I.ItemNo;

SELECT ISNULL(A.BOMLevelText, '') AS BOMLevel
, (SELECT CASE WHEN @PgmSeq = 2003393 then MI.MaxItemNo
    WHEN I.ItemNo = MI.MaxItemNo then ''
    WHEN SUBSTRING(MI.MaxItemNo,LEN(MI.MaxItemNo),1) BETWEEN '0' AND '9' THEN ''
    ELSE MI.MaxItemNo
   END
   FROM #MaxItem AS MI
   WHERE 1=1 AND I.ItemNo = MI.ItemNo) AS MAXITEMNO
,I.ItemName
,ISNULL(I.ItemNo, A.PartNo) As ItemNo
,I.Spec
,(SELECT UnitName FROM _TDAUnit WHERE CompanySeq = @CompanySeq AND UnitSeq = A.UnitSeq) AS UnitName
,(SELECT AssetName FROM _TDAItemAsset WHERE CompanySeq = @CompanySeq AND AssetSeq = I.AssetSeq) AS AssetName
,A.NEEDQTY AS NeedQty1
, A.NeedQty AS Qty
,  CASE WHEN ISNULL(EE.Price, 0) > 0 THEN ISNULL(EE.Price, 0) ELSE ISNULL(P.Price,0) END AS Price
,A.NeedQty * @Qty * CASE WHEN ISNULL(EE.Price, 0) > 0 THEN ISNULL(EE.Price, 0) ELSE ISNULL(P.Price,0) end AS Amt
,A.Remark
,I.AssetSeq
,A.UnitSeq
,A.ItemSeq
, E.Price AS PurPrice
, E.Price * A.NeedQty * @Qty AS PurAmt
,(SELECT CustName FROM _TDACust WHERE CustSeq = E.CustSeq AND CompanySeq = @CompanySeq) AS PurCustName
,(SELECT CurrName FROM _TDACurr WHERE CurrSeq = E.CurrSeq AND CompanySeq = @CompanySeq) AS CurrName
,ISNULL(Stuffs.STUFF, '') AS ItemSName
,(SELECT SUM(STDStockQty) FROM #GetInOutStock WHERE ItemSeq = A.ItemSeq) AS StkQty
,ISNULL(Stuffs.STUFF, '') AS LocationNo
, A.Chknum, A.ParentRev, A.ChildRev, A.POYn, A.PDYn, A.ParentPartNo, IIF(ISNULL(PBOOK.ItemNo,'')='', '0', '1') AS PartYN, FigNo.FigNo
FROM #BOMSpread AS A
Left Outer JOIN _TDAItem AS I WITH(NOLOCK) ON A.ItemSeq = I.ItemSeq AND I.CompanySeq = @CompanySeq
LEFT OUTER JOIN #TmpStuff AS Stuffs ON I.ItemNo = Stuffs.PART_NO AND I.CompanySeq = @CompanySeq
LEFT OUTER JOIN _TESMBItemStdPrice AS P WITH(NOLOCK) ON A.ItemSeq = P.ItemSeq AND P.CompanySeq = @CompanySeq
LEFT OUTER JOIN #Temp_TESMGMonthlyStockAmt AS EE ON A.ItemSeq = EE.ItemSeq
LEFT OUTER JOIN #TempPurPrice AS E ON A.ItemSeq = E.ItemSeq AND A.BOMLevelText = E.BOMLevelText
LEFT OUTER JOIN _TDAItemRemark AS C WITH(NOLOCK) ON C.CompanySeq = @CompanySeq AND C.ItemSeq = A.ItemSeq
LEFT OUTER JOIN _TDAUnit AS U WITH(NOLOCK) ON I.CompanySeq = U.CompanySeq AND I.UnitSeq = U.UnitSeq
LEFT OUTER JOIN evdm_TPDSpecBomPartBook AS FigNo WITH(NOLOCK) ON A.PARTNO = FigNo.ItemNo
  AND FigNo.BizUnit = @BizUnit AND FigNo.SpecSeq = @SpecSeq AND FigNo.SpecSerl = @SpecSerl AND FigNo.OrderInfoSeq = @OrderInfoSeq
LEFT OUTER JOIN (SELECT BizUnit, ItemNo FROM evdm_TPDSpecBomPartBook GROUP BY BizUnit, ItemNo) AS PBOOK ON PBOOK.BizUnit = @BizUnit AND A.PARTNO = PBOOK.ItemNo
WHERE (P.LastDateTime IS NULL OR P.LastDateTime = (SELECT MAX(LastDateTime) FROM _TESMBItemStdPrice WHERE CompanySeq = @CompanySeq AND ItemSeq = A.ItemSeq))
  AND (@AssetSeq = 0 OR I.AssetSeq = @AssetSeq)
ORDER BY A.BOMLevelText;
`;

function normVal(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'number') return Number(v.toFixed(6)); // 드라이버 DECIMAL 부동소수 오차 흡수
  return v;
}

/** 두 recordset을 정렬 후 전컬럼 비교. 정렬키가 유일하지 않으면 인덱스 비교(표본이 좁혀졌다는 전제). */
function compareRowsets(webRows, directRows, sortKeys) {
  const sortFn = (a, b) => {
    for (const k of sortKeys) {
      const av = a[k], bv = b[k];
      if (av === bv) continue;
      if (av === null || av === undefined) return -1;
      if (bv === null || bv === undefined) return 1;
      return av < bv ? -1 : av > bv ? 1 : 0;
    }
    return 0;
  };
  const w = [...webRows].sort(sortFn);
  const d = [...directRows].sort(sortFn);
  const diffs = [];
  if (w.length !== d.length) {
    diffs.push(`행수 불일치: WEB=${w.length} DIRECT=${d.length}`);
    return diffs;
  }
  const cols = new Set([...w.flatMap((r) => Object.keys(r)), ...d.flatMap((r) => Object.keys(r))]);
  for (let i = 0; i < w.length; i++) {
    for (const c of cols) {
      const wv = normVal(w[i][c]);
      const dv = normVal(d[i][c]);
      if (wv !== dv) diffs.push(`row[${i}] col=${c}: WEB=${JSON.stringify(wv)} DIRECT=${JSON.stringify(dv)}`);
    }
  }
  return diffs;
}

/** #3: 서버/DB 단언 — 다른 DB에서 실행되면 즉시 throw. prod_readonly.py의 assert_prod()와 동일 취지를
 *  Node 경로에도 강제한다(정본은 core/prod_readonly.py 이지만 이 스크립트는 frontend/lib/db.mjs 경유라
 *  별도 단언이 필요하다). */
async function assertServer(pool) {
  const r = await pool.request().query(`SELECT @@SERVERNAME AS srv, DB_NAME() AS db`);
  const { srv, db } = r.recordset[0];
  if (srv !== 'ERP-DB-MAIN' || db !== 'EVDM') {
    throw new Error(`서버 단언 실패 — 이 스크립트는 ERP-DB-MAIN/EVDM 전용이다. 현재 접속: ${srv}/${db}`);
  }
  const ts = new Date().toISOString();
  console.log(`측정: ${srv}/${db} · ${ts} · READ-ONLY`);
  return { srv, db, ts };
}

async function main() {
  const pool = await getPool();
  try {
    await runChecks(pool);
  } finally {
    // #9: throw 경로(표본 0건 등)에서도 커넥션 누수 없이 항상 닫는다.
    await pool.close();
  }
}

async function runChecks(pool) {
  const allDiffs = [];
  let anyRan = false;

  // ── #3: 서버 단언 — ERP-DB-MAIN/EVDM 아니면 즉시 throw ──────────────────
  await assertServer(pool);

  // ── 배포 가드: 두 SP 존재 확인. 미배포면 안전 스킵(exit 0) ──────────────
  const existRows = (
    await pool.request()
      .input('a', sql.NVarChar(400), WEB_ITEM_SP)
      .input('b', sql.NVarChar(400), WEB_EBOM_SP)
      .query(`SELECT name FROM sys.objects WHERE name IN (@a,@b) AND type='P'`)
  ).recordset.map((r) => r.name);
  const itemDeployed = existRows.includes(WEB_ITEM_SP);
  const ebomDeployed = existRows.includes(WEB_EBOM_SP);
  console.log(`배포 상태: ${WEB_ITEM_SP}=${itemDeployed ? '존재' : '미배포'} / ${WEB_EBOM_SP}=${ebomDeployed ? '존재' : '미배포'}`);
  if (!itemDeployed && !ebomDeployed) {
    console.log('두 SP 모두 미배포 — Step 4(승인)·Step 5(배포) 전이다. 배포 후 재실행하십시오. (스킵, exit 0)');
    return;
  }

  // ── ① EVDM_SPDSpecOrderInfoItemQuery_WEB — 표본 3건 ─────────────────────
  if (itemDeployed) {
    anyRan = true;
    console.log('\n=== ① EVDM_SPDSpecOrderInfoItemQuery_WEB — 표본 3건 (OrderInfoSeq 오름차순, 마스터 조인 가능) ===');
    console.log('  의도적 원본 편차: Qty는 원값 반환(변조 방지 — 사장 승인, gate-open-control.md §4). 원본 SP는 미수정.');
    const samples = (
      await pool.request().input('cs', sql.Int, COMPANY_SEQ).query(`
        SELECT DISTINCT TOP 3 A.OrderInfoSeq, A.BizUnit, A.SpecSeq
        FROM Evdm_TPDSpecOrderInfoItem AS A
        JOIN Evdm_TPDSpecOrderInfo AS ORD ON A.CompanySeq = ORD.CompanySeq AND A.BizUnit = ORD.BizUnit
          AND A.SpecSeq = ORD.SpecSeq AND A.OrderInfoSeq = ORD.OrderInfoSeq
        JOIN _TDABizUnit AS C ON A.CompanySeq = C.CompanySeq AND A.BizUnit = C.BizUnit
        JOIN _TDAUMinor AS D ON A.CompanySeq = D.CompanySeq AND A.SpecSeq = D.MinorSeq
        JOIN _TDAUMinor AS E ON A.CompanySeq = E.CompanySeq AND A.ModelSeq = E.MinorSeq
        JOIN Evdm_TPDSpecD AS G ON A.CompanySeq = G.CompanySeq AND A.SpecSeq = G.SpecSeq AND A.SpecSerl = G.SpecSerl
        JOIN _TDAUMinor AS K ON G.CompanySeq = K.CompanySeq AND G.SpecGroupSerl = K.MinorSeq
        JOIN _TDAUMinor AS M ON G.CompanySeq = M.CompanySeq AND G.ManageCode = M.MinorSeq
        WHERE A.CompanySeq = @cs
        ORDER BY A.OrderInfoSeq ASC`)
    ).recordset;
    if (samples.length === 0) throw new Error('①: 표본 0건 — 마스터 조인 가능한 사양품번 행이 없다(공허 통과 방지: 실패로 처리)');
    console.log(`  표본: ${samples.map((s) => `OrderInfoSeq=${s.OrderInfoSeq}(BizUnit=${s.BizUnit},SpecSeq=${s.SpecSeq})`).join(', ')}`);

    for (const s of samples) {
      const xml = buildEnvelope('DataBlock4', {
        BizUnit: s.BizUnit, SpecSeq: s.SpecSeq, ModelSeq: 0, SerialNo: '',
        OrderInfoSeq: s.OrderInfoSeq, ProdPlanSeq: 0, ProdPlanNo: '',
      });
      const webReq = pool.request();
      webReq.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
      webReq.input('xmlFlags', sql.Int, 2);
      webReq.input('ServiceSeq', sql.Int, 2002732);
      webReq.input('WorkingTag', sql.NVarChar(10), 'Q');
      webReq.input('CompanySeq', sql.Int, COMPANY_SEQ);
      webReq.input('LanguageSeq', sql.Int, 1);
      webReq.input('UserSeq', sql.Int, 0);
      webReq.input('PgmSeq', sql.Int, PGM_SEQ);
      // #4: WEB/DIRECT 양쪽 다 "마지막 recordset"으로 통일한다. execute()의 .recordset 은
      //   recordsets[0] 인데, DIRECT_SQL_ITEM 처럼 여러 SELECT 문(중간 #temp 빌드용)이 섞인 배치와
      //   같은 규칙으로 비교하려면 항상 "최종 결과 SELECT"인 마지막 recordset을 써야 비대칭이 없다.
      const webResult = await webReq.execute(WEB_ITEM_SP);
      const webRows = webResult.recordsets[webResult.recordsets.length - 1] ?? [];

      const directReq = pool.request();
      directReq.input('BizUnit', sql.Int, s.BizUnit);
      directReq.input('SpecSeq', sql.Int, s.SpecSeq);
      directReq.input('ModelSeq', sql.Int, 0);
      directReq.input('SerialNo', sql.NVarChar(250), '');
      directReq.input('OrderInfoSeq', sql.Int, s.OrderInfoSeq);
      directReq.input('ProdPlanSeq', sql.Int, 0);
      directReq.input('ProdPlanNo', sql.NVarChar(200), '');
      directReq.input('CompanySeq', sql.Int, COMPANY_SEQ);
      directReq.input('PgmSeq', sql.Int, PGM_SEQ);
      const directResult = await directReq.query(DIRECT_SQL_ITEM);
      const directRows = directResult.recordsets[directResult.recordsets.length - 1] ?? [];

      const placeholderWeb = webRows.filter((r) => (r.ItemNo ?? '') === '' || r.ItemNo === '-').length;
      const diffs = compareRowsets(webRows, directRows, ['SpecSerl']);
      console.log(`  OrderInfoSeq=${s.OrderInfoSeq}: WEB=${webRows.length}행(recordsets=${webResult.recordsets.length}) DIRECT=${directRows.length}행(recordsets=${directResult.recordsets.length}) placeholder(WEB)=${placeholderWeb}건 → ${diffs.length === 0 ? 'OK' : 'FAIL'}`);
      if (diffs.length) allDiffs.push({ sp: WEB_ITEM_SP, sample: s, diffs: diffs.slice(0, 20) });
    }
  } else {
    console.log(`\n① ${WEB_ITEM_SP} 미배포 — 스킵`);
  }

  // ── ② evdm_SPDSummarizedEBOMQuery_WEB — 표본 탐색(공허 통과 방지) ─────────
  // 컨트롤러 지적: ItemNo만으로 표본을 고르고 @BizUnit=''(빈값)으로 EXEC하면 EVDM_SPDEBOMSpread 내부의
  //   `SELECT @BIZ_GROUP = CASE WHEN @BIZ_GROUP='1' THEN '2000' ... ELSE '' END` 매핑이 ELSE(빈값)로
  //   빠져 EVDM_TPPLM_EBOM_IF.BIZ_GROUP='' 인 행(운영 실측 5건뿐)만 걸린다 — 사실상 항상 0행이 나와
  //   WEB=0/DIRECT=0 "일치"라는 공허 통과(R6)가 난다. 실측(READ-ONLY)으로 원인을 확인했다:
  //   BIZ_GROUP 실제 분포는 2000(482,684)/5000(409,646)/7000(256,140)/1000(101,006)/3000(51,749)/
  //   9000(20,946)/10000(3,878)/12000(3,327)/13000(2,274)/''(5) — 반드시 EVDM_SPDEBOMSpread의 CASE가
  //   출력하는 코드와 같아야 매칭된다. 이 CASE를 역매핑해 실제 데이터가 있는 BIZ_GROUP에 대응하는
  //   입력 @BizUnit 코드('1'/'2'/'5'/'6'/'7'/'8'/'9'/'10'/'11'/'17'/'25')를 함께 표본에 실어야 한다.
  const BIZ_GROUP_TO_INPUT_CODE = {
    '2000': '1', '5000': '2', '1000': '5', '3000': '6', '7000': '7',
    '6000': '8', '4000': '9', '9000': '10', '10000': '11', '12000': '17', '13000': '25',
  };
  if (ebomDeployed) {
    anyRan = true;
    console.log('\n=== ② evdm_SPDSummarizedEBOMQuery_WEB — 표본 탐색(최대 10후보, 비어있지 않은 결과가 나올 때까지) ===');
    const candidates = (
      await pool.request().query(`
        SELECT DISTINCT TOP 10 EB.PARENT_PART_NO AS ItemNo, EB.BIZ_GROUP, I.ItemSeq
        FROM EVDM_TPPLM_EBOM_IF AS EB
        JOIN _TDAItem AS I ON I.ItemNo = EB.PARENT_PART_NO
        WHERE ISNULL(EB.PARENT_PART_NO,'') <> ''
          AND EB.BIZ_GROUP IN ('2000','5000','1000','3000','7000','6000','4000','9000','10000','12000','13000')
        ORDER BY EB.PARENT_PART_NO ASC`)
    ).recordset;
    if (candidates.length === 0) throw new Error('②: 후보 0건 — EBOM 인터페이스에 마스터 조인 가능한 PARENT_PART_NO가 없다(공허 통과 방지: 실패로 처리)');

    const ASSET_SEQ_FIXED = 0; // #10: 실제 AssetSeq 대신 0(무필터) 고정 — 표본 안정성 보장
    let chosen = null;
    let chosenWebRows = null;
    const triedLog = [];

    for (const c of candidates) {
      const bizUnitCode = BIZ_GROUP_TO_INPUT_CODE[c.BIZ_GROUP];
      if (!bizUnitCode) { triedLog.push(`  SKIP ItemNo=${c.ItemNo} BIZ_GROUP=${c.BIZ_GROUP} — 역매핑 코드 없음`); continue; }
      const xml = buildEnvelope('DataBlock2', {
        ItemSeq: c.ItemSeq, ItemNo: c.ItemNo, ItemBomRev: '00', Qty: 1, AssetSeq: ASSET_SEQ_FIXED,
        IsGroupItem: '0', BizUnit: bizUnitCode, SerialNo: '', SpecSeq: 0, SpecSerl: 0, ModelSeq: 0, OrderInfoSeq: 0,
      });
      const webReq = pool.request();
      webReq.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
      webReq.input('xmlFlags', sql.Int, 2);
      webReq.input('ServiceSeq', sql.Int, 2002876);
      webReq.input('WorkingTag', sql.NVarChar(10), 'Q');
      webReq.input('CompanySeq', sql.Int, COMPANY_SEQ);
      webReq.input('LanguageSeq', sql.Int, 1);
      webReq.input('UserSeq', sql.Int, 0);
      webReq.input('PgmSeq', sql.Int, PGM_SEQ);
      const webResult = await webReq.execute(WEB_EBOM_SP);
      const webRows = webResult.recordsets[webResult.recordsets.length - 1] ?? [];
      triedLog.push(`  후보 ItemNo=${c.ItemNo} BizUnit=${bizUnitCode}(BIZ_GROUP=${c.BIZ_GROUP}): WEB=${webRows.length}행`);
      if (webRows.length > 0 && !chosen) {
        chosen = { ...c, bizUnitCode };
        chosenWebRows = webRows;
        // 계속 순회해 나머지 후보의 0/비0 여부도 부차 증거로 로그에 남긴다(단, EXEC은 이미 마쳤으므로 비용 없음).
      }
    }
    console.log(triedLog.join('\n'));

    if (!chosen) {
      throw new Error(`②: 후보 ${candidates.length}건 전부 0행 — 공허 통과 방지 단언 실패. @BizUnit 역매핑 또는 EVDM_SPDEBOMSpread 로직을 재확인할 것.`);
    }
    console.log(`  선정: ItemNo=${chosen.ItemNo} BizUnit=${chosen.bizUnitCode} (BIZ_GROUP=${chosen.BIZ_GROUP}) → WEB=${chosenWebRows.length}행 (rows>0 확인됨, 공허 통과 아님)`);

    const directReq = pool.request();
    directReq.input('ItemSeq', sql.Int, chosen.ItemSeq);
    directReq.input('ItemNo', sql.NVarChar(200), chosen.ItemNo);
    directReq.input('ItemBomRev', sql.NChar(2), '00');
    directReq.input('Qty', sql.Decimal(19, 10), 1);
    directReq.input('AssetSeq', sql.Int, ASSET_SEQ_FIXED);
    directReq.input('IsGroupItem', sql.NChar(1), '0');
    directReq.input('BizUnit', sql.NVarChar(50), chosen.bizUnitCode);
    directReq.input('SerialNo', sql.NVarChar(200), '');
    directReq.input('SpecSeq', sql.Int, 0);
    directReq.input('SpecSerl', sql.Int, 0);
    directReq.input('ModelSeq', sql.Int, 0);
    directReq.input('OrderInfoSeq', sql.Int, 0);
    directReq.input('CompanySeq', sql.Int, COMPANY_SEQ);
    directReq.input('UserSeq', sql.Int, 0);
    directReq.input('PgmSeq', sql.Int, PGM_SEQ);
    const directResult = await directReq.query(DIRECT_SQL_EBOM);
    const directRows = directResult.recordsets[directResult.recordsets.length - 1] ?? [];

    // #11: ItemSeq+BOMLevel만으로는 유일하지 않다 — 같은 품목이 여러 상위 경로(ParentPartNo)로
    //   여러 번 등장할 수 있고(BOM은 다대다 전개), 같은 레벨에서도 필요수량(NeedQty)이 다를 수 있다.
    //   보조 정렬키를 더해 동률 재배열로 인한 오탐(false FAIL)을 줄인다.
    const diffs = compareRowsets(chosenWebRows, directRows, ['ItemSeq', 'BOMLevel', 'ParentPartNo', 'NeedQty1', 'Qty']);
    console.log(`  ItemNo=${chosen.ItemNo}: WEB=${chosenWebRows.length}행(recordsets=${1}) DIRECT=${directRows.length}행(recordsets=${directResult.recordsets.length}) rows>0 → ${diffs.length === 0 ? 'OK' : 'FAIL'}`);
    if (diffs.length) allDiffs.push({ sp: WEB_EBOM_SP, sample: chosen, diffs: diffs.slice(0, 20) });
  } else {
    console.log(`\n② ${WEB_EBOM_SP} 미배포 — 스킵`);
  }

  // pool.close()는 main()의 finally에서 항상 호출된다(#9) — 여기서는 닫지 않는다.

  if (!anyRan) {
    console.log('\n실행된 검증이 없다 — 스킵됨.');
    return;
  }
  if (allDiffs.length > 0) {
    console.error('\nFAILURES:', JSON.stringify(allDiffs, null, 1));
    process.exitCode = 1;
    return;
  }
  console.log('\n== EQUIV ALL PASS ==');
}

main().catch((e) => {
  console.error('스모크 실행 중 오류:', e);
  process.exitCode = 1;
});
