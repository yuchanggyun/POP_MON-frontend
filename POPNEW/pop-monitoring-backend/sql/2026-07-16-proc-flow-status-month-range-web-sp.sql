IF OBJECT_ID('evdm_TPDPOPDailyWorkProcTypeWorkEndQuery_WEB') IS NOT NULL
    DROP PROC evdm_TPDPOPDailyWorkProcTypeWorkEndQuery_WEB
GO
-- POP 공정흐름별 완료확인(2003812) 웹 전용 — 원본 evdm_TPDPOPDailyWorkProcTypeWorkEndQuery 포크 + 월 범위 조회조건.
-- (설계: docs/superpowers/specs/2026-07-07-pop-proc-flow-status-web-design.md §7 월 범위)
--
-- 원본 대비 변경은 아래 3가지뿐 — 나머지는 원문 그대로.
--   1) DataBlock1 에 FromYm/ToYm(NVARCHAR(6), 'YYYYMM') 추가
--   2) @FromYmd/@ToYmd 를 월 범위에서 산출. 빈값이면 원본과 동일한 최근 1년 윈도우로 폴백
--      (말일 산출은 compat level 100 안전한 DATEADD 연산 사용 — EOMONTH 미사용)
--   3) 입고일(G.InDate) 윈도우의 하드코딩 1년 리터럴 -> @FromYmd/@ToYmd
--
-- ⚠ 사양: 입고일에도 하한이 걸리므로, 범위 이전에 입고된 완료 호기는 ProdPlanNo 가
--    '1. 생산 중'으로 표시된다 (2026-07-16 사용자 결정. 근거·수치는 스펙 §7 참조).

                    

----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------                    

/************************************************************************************************                                                                                                                                                                                   

                      

                      

FORM NAME           -  evdm_TPDPOPDailyWorkProcTypeWorkEndQuery                                                                                                                                                                                        

 DESCRIPTION        -  evdm_TPDPOPDailyWorkProcTypeWorkEndQuery                                                                                                                                                                                        

 CREAE DATE         -  2025.03.17      CREATE BY: 이호민                                                                                                                                                                                         

 설       명         - 공정흐름 작업종료관리                                                                                                                                                                                                 

*************************************************************************************************/                                  

CREATE   PROC [dbo].[evdm_TPDPOPDailyWorkProcTypeWorkEndQuery_WEB]                               

@xmlDocument NVARCHAR(MAX),                    

@xmlFlags    INT = 0,                    

@ServiceSeq  INT = 0,                    

@WorkingTag  NVARCHAR(10)= '',                    

@CompanySeq  INT = 1,                    

@LanguageSeq INT = 1,                    

@UserSeq     INT = 0,                    

@PgmSeq      INT = 0                    

AS                    

    DECLARE @docHandle   INT,                    

            @FactUnit   INT,                    

            @ProdPlanSeq  INT,                    

            @ProcSeq   INT,                    

            @ModelSeq   INT,                    

            @SerialNo      NVARCHAR(400),                    

            @StartDate   NVARCHAR(16),                    

            @EndDate   NVARCHAR(16),                    

            @FDate    NVARCHAR(16),                                  

            @WorkStatus   INT,                    

   @TDate    NVARCHAR(16),                    

   @SQL    NVARCHAR(MAX),                    

   @CNT    INT,                    

   @RowCounts   INT,                    

   @ModelName   NVARCHAR(100),                    

   @SpecSeq   INT,                    

   @COUNT    INT,                    

   @CNT2     INT,                                  

   @CNT3    INT,                                  

   @TemplateSeq  INT,                                  

   @NUM    INT,                                  

   @Procnt    INT,                                

   @TitleSeq   INT,                                  

   @NUM2    INT,                        

   @WorkingENDDate  NVARCHAR(16),
   @FromYm    NVARCHAR(6),
   @ToYm     NVARCHAR(6)                        

                    

    EXEC sp_xml_preparedocument                                  

      @docHandle OUTPUT,                                  

      @xmlDocument                                  

                                  

    SELECT @FactUnit = ISNULL(FactUnit, 0),                                  

           @ModelSeq = ISNULL(ModelSeq, 0),                                  

           @SerialNo = ISNULL(SerialNo, ''),                                  

     @SpecSeq = ISNULL(SpecSeq, 0),                      

     @WorkingENDDate = ISNULL(WorkingENDDate, ''),
     @FromYm = ISNULL(FromYm, ''),
     @ToYm = ISNULL(ToYm, '')                      

      FROM   OPENXML(@docHandle, N'/ROOT/DataBlock1', @xmlFlags)                                  

                WITH (FactUnit  INT,                                   

                    ModelSeq  INT,                                  

SerialNo  NVARCHAR(400),                                  

     SpecSeq   INT,                      

       WorkingENDDate NVARCHAR(16),
     FromYm   NVARCHAR(6),
     ToYm    NVARCHAR(6))                                  

                                  

   /**************************변동컬럼 정의 Start **********************************/                    

                    

 CREATE TABLE #Temp_Count                    

 (                    

    COLUMNName VARCHAR(100),                     

  COLUMNSeq  INT                    

 )                    

                     

 INSERT INTO #Temp_Count                    

  (COLUMNName, COLUMNSeq)                    

 VALUES                    

   -- ('공정흐름유형', 0)    

                   ('완료일/완료여부', 1)                    

                      

 CREATE TABLE #Temp_NAME                    

    (                    

  COLUMNName VARCHAR(20),                    

  COLUMNSeq   INT                    

   )                                        

   CREATE TABLE #DynamicColunmSet_TMP                    

   (                    

  Title     NVARCHAR(100),                    

  TitleSeq  INT,                    

  Title2    NVARCHAR(100),                    

    TitleSeq2 NVARCHAR(100)                    

 )                    

                      

 CREATE TABLE #DynamicColunmSet_TMP2                    

 (                                      

   Title     NVARCHAR(100),                    

   TitleSeq  INT,                    

   Title2    NVARCHAR(100),                    

     TitleSeq2 NVARCHAR(100)                    

 )                    

                       

   CREATE TABLE #DynamicColunmSet                    

   (                    

  ColIDX    INT IDENTITY(0, 1),                    

  Title     NVARCHAR(100),                    

  TitleSeq  INT,                    

  Title2    NVARCHAR(100),                    

  TitleSeq2 NVARCHAR(100)                    

 )                    

          

	DECLARE @FromYmd CHAR(8) = CASE WHEN @FromYm = ''
	                          THEN CONVERT(CHAR(8), DATEADD(YEAR, -1, GETDATE()), 112)
	                          ELSE @FromYm + '01' END;

	DECLARE @ToYmd   CHAR(8) = CASE WHEN @ToYm = ''
	                          THEN CONVERT(CHAR(8), GETDATE(), 112)
	                          ELSE CONVERT(CHAR(8), DATEADD(DAY, -1, DATEADD(MONTH, 1, CONVERT(DATETIME, @ToYm + '01'))), 112) END;

  

                    

   --제품군별 템플릿 최대 크기 구하기                    

                       

   SELECT                    

                    

                    

    @COUNT = C.MaxCount,                    

    @TemplateSeq = C.TemplateSeq                    

 FROM                    

  (                    

   SELECT                    

    MAX(B.COUNT) AS MaxCount,                    

    B.TemplateSeq,                    

    ROW_NUMBER() OVER(ORDER BY MAX(B.COUNT) DESC) AS ROWNUM                    

   FROM                    

    (                    

     SELECT                    

      COUNT(A.ProcTypeSeq) AS COUNT,                    

      A.TemplateSeq                    

     FROM                    

      (                    

       SELECT                    

        POP.TemplateSeq,                    

        POP.ProcTypeSeq,                     

        PT.ProcTypeName                    

       FROM                    

        EVDM_TPDPOPDailyProdPlan AS POP                    

        JOIN EVDM_TPDPOPTemplate AS TP WITH(NOLOCK)                    

         ON POP.CompanySeq = TP.CompanySeq                    

         AND POP.TemplateSeq = TP.TemplateSeq                    

        JOIN EVDM_TPDPOPTemplateItem AS TI WITH(NOLOCK)                    

         ON POP.CompanySeq = TI.CompanySeq                    

         AND POP.TemplateSeq = TI.TemplateSeq                    

         AND POP.TemplatProcNo = TI.ProcNo --공정                    

        JOIN EVDM_TPDPOPProcType AS PT WITH(NOLOCK)                    

         ON POP.CompanySeq = PT.CompanySeq                    

         AND POP.ProcTypeSeq = PT.ProcTypeSeq                    

        JOIN _TPDMPSDailyProdPlan AS SP WITH(NOLOCK)                    

         ON POP.CompanySeq = SP.CompanySeq                    

         AND POP.ProdPlanSeq = SP.ProdPlanSeq                    

          LEFT OUTER JOIN _TDAUMinor AS MD WITH(NOLOCK)                    

         ON POP.CompanySeq = MD.CompanySeq                    

         AND POP.ModelSeq = MD.MinorSeq                    

       WHERE                    

        POP.CompanySeq = 1                    

        AND (@FactUnit = 0 OR SP.FactUnit = @FactUnit)                    

          AND (@SpecSeq = 0 OR POP.ItemClassSeq = @SpecSeq)                    

        AND (@ModelSeq = 0 OR POP.ModelSeq = @ModelSeq)                    

        AND (@SerialNo = '' OR POP.SerialNo = @SerialNo)    

  -- AND POP.ProcTypeSeq NOT IN ( 270)  

       GROUP BY                    

        POP.TemplateSeq,                    

POP.ProcTypeSeq,                    

        PT.ProcTypeName,                    

        CONVERT(INT, TI.ProcNo),                    

        CONVERT(INT, TI.ToProcNo)                    

      ) AS A                    

     GROUP BY                    

      A.TemplateSeq                    

    ) AS B                    

   GROUP BY                    

B.TemplateSeq                    

  ) C                    

 WHERE                    

  C.ROWNUM = 1                    

                      

 INSERT INTO #DynamicColunmSet_TMP( Title, TitleSeq )                    

                     

                    

 SELECT                    

    '제' + CAST(ROW_NUMBER() OVER(ORDER BY POP.ProcTypeSeq, PT.ProcTypeName, CONVERT(INT, TI.ProcNo), CONVERT(INT, TI.ToProcNo)) AS NVARCHAR(20)) + ' 공정흐름유형' AS Title,                    

  ROW_NUMBER() OVER(ORDER BY POP.ProcTypeSeq, PT.ProcTypeName, CONVERT(INT, TI.ProcNo), CONVERT(INT, TI.ToProcNo)) AS TitleSeq                    

 FROM                    

  EVDM_TPDPOPDailyProdPlan AS POP                    

  JOIN EVDM_TPDPOPTemplate AS TP WITH(NOLOCK)                    

   ON POP.CompanySeq = TP.CompanySeq                    

     AND POP.TemplateSeq = TP.TemplateSeq                    

  JOIN EVDM_TPDPOPTemplateItem AS TI WITH(NOLOCK)                    

   ON POP.CompanySeq = TI.CompanySeq                    

   AND POP.TemplateSeq = TI.TemplateSeq                    

   AND POP.TemplatProcNo = TI.ProcNo --공정                    

  JOIN EVDM_TPDPOPProcType AS PT WITH(NOLOCK)                    

   ON POP.CompanySeq = PT.CompanySeq                    

     AND POP.ProcTypeSeq = PT.ProcTypeSeq                    

  JOIN _TPDMPSDailyProdPlan AS SP WITH(NOLOCK)                    

   ON POP.CompanySeq = SP.CompanySeq                    

   AND POP.ProdPlanSeq = SP.ProdPlanSeq                    

  LEFT OUTER JOIN _TDAUMinor AS MD WITH(NOLOCK)                    

   ON POP.CompanySeq = MD.CompanySeq                    

   AND POP.ModelSeq = MD.MinorSeq                    

 WHERE                    

  POP.CompanySeq = 1                    

  AND (@FactUnit = 0 OR SP.FactUnit = @FactUnit)                    

    AND  (@SpecSeq = 0 OR POP.ItemClassSeq = @SpecSeq)                    

  AND (@ModelSeq = 0 OR POP.ModelSeq = @ModelSeq)                    

  AND (@SerialNo = '' OR POP.SerialNo = @SerialNo)                    

  AND POP.TemplateSeq = @TemplateSeq     



  -- AND POP.ProcTypeSeq NOT IN ( 270 )  

 GROUP BY                    

  POP.ProcTypeSeq,                    

  PT.ProcTypeName,                    

  CONVERT(INT, TI.ProcNo),                     

  CONVERT(INT, TI.ToProcNo)                    

 ORDER BY                    

  TitleSeq,                    

  CONVERT(INT, TI.ProcNo),                    

    CONVERT(INT, TI.ToProcNo)                    

                      

                      

                      

 --SELECT @COUNT = @COUNT * 2                    

                    

 --SELECT @CNT2 = 0, @NUM = 0, @NUM2 = 0                    

                    

 --SELECT @TitleSeq = 1                    

                    

 --WHILE (@CNT2 < 1)                    

 --BEGIN                    

 -- INSERT INTO #DynamicColunmSet_TMP (Title, TitleSeq)                    

 -- SELECT Title, TitleSeq                    

 -- FROM #DynamicColunmSet_TMP                    

 -- ORDER BY TitleSeq, Title                    

          

 -- SET @CNT2 = @CNT2 + 1                    

 --END                    

                    

 INSERT INTO #DynamicColunmSet (Title, TitleSeq)                    

 SELECT Title, TitleSeq                    

 FROM #DynamicColunmSet_TMP                    

   ORDER BY TitleSeq, Title                    

                     

                     

                     

 DECLARE @COLUMNName NVARCHAR(100),                    

        @COLUMNSeq INT,                    

        @TempColIdx INT,                    

          @TmpTitleSeq2 INT                    

                    

 -- 변수 초기화                                  

 SET @CNT3 = 0                    

 SET @NUM = 0                    

 SET @TempColIdx = 0                    

 SET @COUNT = @COUNT / 2                    

                    

                    

 SET @TmpTitleSeq2 = 0                    

                    

 --BEGIN                    

 -- WHILE @CNT3 < @COUNT                    

 -- BEGIN                    

 --  DECLARE CUR CURSOR FOR                    

 --   SELECT COLUMNName,                    

 --         COLUMNSeq                     

 --   FROM #Temp_Count                    

                    

 --  OPEN CUR                    

 --  FETCH NEXT FROM CUR INTO @COLUMNName, @COLUMNSeq                    

                    

 --  WHILE @@FETCH_STATUS = 0                    

 --  BEGIN                    

 --   UPDATE #DynamicColunmSet                    

 --   SET Title2 = @COLUMNName,                    

 --    TitleSeq2 = @TmpTitleSeq2                    

 --   WHERE ColIDX = @TempColIdx                    

                    

 --   SET @TempColIdx = @TempColIdx + 1                    

 --     SET @TmpTitleSeq2 = @TmpTitleSeq2 + 1                    

                    

 --   FETCH NEXT FROM CUR INTO @COLUMNName, @COLUMNSeq                    

 --  END                    

                    

 --  CLOSE CUR                    

 --  DEALLOCATE CUR                    

                    

 --  SET @TmpTitleSeq2 = 0                    

 --  SET @CNT3 = @CNT3 + 1                    

 -- END                    

 --END                    

                    

 SELECT * FROM #DynamicColunmSet                    

 /************************** 변동컬럼 만들기 끝 **********************************/                    

                     

                     

   /**************************고정컬럼 정의 (생산계획번호/기종/호기) Start **********************************/                    

                     

 CREATE TABLE #DynamicFixDataSet                                  

      (                                  

         RowIDX      INT IDENTITY(0, 1),                    

   ProdPlanSeq INT,                    

   ModelSeq  INT,                    

   SerialNo    NVARCHAR(100),                    

   ModelName   NVARCHAR(100),               

   ProdPlanNo  NVARCHAR(100),               

   TotWorkTime   NVARCHAR(100),                          

      )         

	  

	SELECT

	W.CompanySeq,

	W.ProdPlanSeq,

	MAX(G.InDate) AS GoodInDate  -- 가장 최근 입고일

	INTO #GoodInPlan

	FROM _TPDSFCGoodIn     AS G WITH (NOLOCK)

	JOIN _TPDSFCWorkReport AS R WITH (NOLOCK)

	ON R.CompanySeq    = G.CompanySeq

	AND R.WorkReportSeq = G.WorkReportSeq

	JOIN _TPDSFCWorkOrder  AS W WITH (NOLOCK)

	ON W.CompanySeq     = R.CompanySeq

	AND W.WorkOrderSeq   = R.WorkOrderSeq

	AND W.WorkOrderSerl  = R.WorkOrderSerl

	WHERE G.CompanySeq = @CompanySeq

	AND (@FactUnit = 0 OR G.FactUnit = @FactUnit)   -- @FactUnit=0도 허용하려면 이렇게

	AND G.InDate >= @FromYmd

	AND G.InDate <= @ToYmd

	GROUP BY

	W.CompanySeq,

	W.ProdPlanSeq;



                       

   --INSERT INTO #DynamicFixDataSet ( ProdPlanSeq, ModelSeq, SerialNo, ModelName, divSeq, divName)                                  

 SELECT                     

    A.ProdPlanSeq,                      

  A.ModelSeq,                     

  A.SerialNo AS SerialNo,                      

  A.MinorName AS MinorName,                     

  A.ProdPlanNo  AS ProdPlanNo            

  , A.TotWorkTime AS TotWorkTime                                 

 INTO #DynamicFixDataSet_Temp                                  

 FROM (                                       

  SELECT                     

   POP.ProdPlanSeq,               

  

 

+ CASE WHEN ISNULL(STUFF(STUFF(GI.GoodInDate, 5, 0, '-'), 8, 0, '-'), '미완료') = '미완료'

  THEN 	'1. 생산 중 : ' + B.Remark

  ELSE 	'2. 생산 완료 : ' + ISNULL(STUFF(STUFF(GI.GoodInDate, 5, 0, '-'), 8, 0, '-'), '미완료') + ' ' + B.Remark END

AS ProdPlanNo,  -- B.ProdPlanNo,              

   POP.ModelSeq,                     

   REPLACE(POP.SerialNo, '', '0') AS SerialNo,                     

   MD2.MinorName,                          

   CONCAT(                     

    (SUM(CAST(LEFT(WKR.TOTALWORKINGHOUR, 2) AS INT)) + SUM(CAST(SUBSTRING(WKR.TOTALWORKINGHOUR, 4, 2) AS INT)) / 60), '시간 ',                          

      (SUM(CAST(SUBSTRING(WKR.TOTALWORKINGHOUR, 4, 2) AS INT)) % 60),'분'                     

     ) AS TotWorkTime                          

  FROM                     

                     

   EVDM_TPDPOPDailyWork AS WK                               

  LEFT OUTER JOIN                     

   EVDM_TPDPOPDailyWorker AS WKR                     

   ON WK.CompanySeq = WKR.CompanySeq                          

   AND WK.WorkSeq = WKR.WorkSeq                    

   LEFT OUTER JOIN EVDM_TPDPOPDailyProdPlan POP WITH(NOLOCK) ON                  

  WK.ProdPlanSeq =  POP.ProdPlanSeq                        

   AND WK.CompanySeq  =  POP.CompanySeq                       

   AND  WK.ProcTypeSeq =  POP.ProcTypeSeq                       

   AND  WK.ProcSeq    = POP.ProcSeq                   

  LEFT OUTER JOIN                     

     _TPDMPSDailyProdPlan B WITH(NOLOCK)                                  

   ON POP.CompanySeq = B.CompanySeq                                   

     AND POP.ProdPlanSeq = B.ProdPlanSeq                                  

  LEFT OUTER JOIN                     

   _TDAUMinor AS MD2 WITH(NOLOCK)                                  

   ON MD2.CompanySeq = 1                                  

   AND MD2.MinorSeq = POP.ModelSeq                                  

   AND MD2.MajorSeq = 2001 

   LEFT OUTER JOIN _TDAITEM AS ITM WITH(NOLOCK) ON B.CompanySeq = ITM.CompanySeq

   AND B.ItemSeq = ITM.ItemSeq

   LEFT OUTER JOIN #GoodInPlan GI

   ON B.ProdPlanSeq = GI.ProdPlanSeq



  WHERE                     

   (@FactUnit = 0 OR B.FactUnit = @FactUnit)                                  

   AND (@SpecSeq = 0 OR POP.ItemClassSeq = @SpecSeq)                                  

     AND (@ModelSeq = 0 OR POP.ModelSeq = @ModelSeq)                                   

   AND (@SerialNo = '' OR POP.SerialNo = @SerialNo)                       

   --AND (@WorkingENDDate = '' OR SUBSTRING(WKR.WorkingDate, 1, 6) = @WorkingENDDate)    

   AND LEFT(LTRIM(RTRIM(WKR.WorkingDate)), 8) BETWEEN @FromYmd AND @ToYmd

   AND MD2.MinorName <> 'CP_COMMON'





   --AND WK.ProcTypeSeq NOT IN ( 270)  

  GROUP BY                     

   POP.ProdPlanSeq,              

   B.ProdPlanNo,

   B.Remark, GoodInDate,

   ITM.ItemName,

   POP.ModelSeq,                     

     POP.SerialNo,                     

   MD2.MinorName                              

 ) A                              

 ORDER BY                     

  A.ProdPlanNo, A.MinorName, A.SerialNo                                  

                    

 INSERT INTO #DynamicFixDataSet (ProdPlanSeq, ModelSeq, SerialNo, ModelName, ProdPlanNo, TotWorkTime)                                  

 SELECT                     

  ProdPlanSeq,                     

    ModelSeq,                      

  SerialNo,                     

  MinorName,                 

  ProdPlanNo,            

  TotWorkTime                                 

 FROM                     

  #DynamicFixDataSet_Temp                                  

 GROUP BY                     

  ProdPlanSeq,                     

  ModelSeq,                     

  SerialNo,                     

  MinorName,               

  ProdPlanNo,            

  TotWorkTime                                  

 ORDER BY                     

  MinorName, SerialNo    





   /* 1. 공정 단위 표준공수 계산 */              

--SELECT               

--    TP.TemplateSeq,              

--    TP.ProcTypeSeq,              

--      TP.ProcSeq,                  CASE               

--        WHEN ISNUMERIC(TP.WorkStrDay)=1 AND ISNUMERIC(TP.WorkEndDay)=1              

--        THEN              

--            CASE               

--                -- ① 같은 날              

--                  WHEN CAST(TP.WorkStrDay AS INT) = CAST(TP.WorkEndDay AS INT)              

--                THEN DATEDIFF(MINUTE, CAST(TP.WorkStrTime AS TIME), CAST(TP.WorkEndTime AS TIME)) * isnull(TP.WorkerQty,1)             

              

--                -- ② 다른 날              

--                ELSE              

--                    -- 중간 풀 근무일 (8h 기준)              

--                    ( ((CAST(TP.WorkEndDay AS INT) - CAST(TP.WorkStrDay AS INT) - 1) * 480)              

--                    -- 첫날 남은 시간              

--                    + (DATEDIFF(MINUTE, CAST(TP.WorkStrTime AS TIME), '18:00'))              

--                    -- 마지막날 사용 시간              

--                      + (DATEDIFF(MINUTE, '08:30', CAST(TP.WorkEndTime AS TIME))) ) * isnull(TP.WorkerQty,1)             

--            END              

--        ELSE 0              

--    END AS StdWorkTime              

--INTO #StdWorkTimeByProc              

--FROM EVDM_TPDPOPTemplatePlan TP              

--WHERE TP.TemplateSeq IN (              

--    SELECT DISTINCT TemplateSeq              

--    FROM EVDM_TPDPOPDailyProdPlan              

--    WHERE CompanySeq = @CompanySeq              

--)              

--AND TP.CompanySeq = @CompanySeq;      



/* 1. 공정흐름(ProcType) 단위 표준공수(분) 계산  ★패치 */

/* 1. ProcType 단위 표준공수(분) = MIN(시작)~MAX(끝) Span(근무캘린더 반영) */



;WITH X AS

(

    SELECT

        TP.TemplateSeq,

        TP.ProcTypeSeq,



        -- Day/Time이 숫자/시간일 때만 유효

        CASE WHEN ISNUMERIC(TP.WorkStrDay)=1

             THEN CAST(TP.WorkStrDay AS INT) ELSE NULL END AS StrDayInt,

        CASE WHEN ISNUMERIC(TP.WorkEndDay)=1

             THEN CAST(TP.WorkEndDay AS INT) ELSE NULL END AS EndDayInt,



        TP.WorkStrTime,

        TP.WorkEndTime

    FROM EVDM_TPDPOPTemplatePlan TP

    WHERE TP.CompanySeq = @CompanySeq

      AND TP.TemplateSeq IN (

            SELECT DISTINCT TemplateSeq

            FROM EVDM_TPDPOPDailyProdPlan

            WHERE CompanySeq = @CompanySeq

        )

),

Agg AS

(

    SELECT

        TemplateSeq,

        ProcTypeSeq,



        MIN(CASE WHEN StrDayInt IS NOT NULL THEN StrDayInt END) AS MinStrDay,

        MAX(CASE WHEN EndDayInt IS NOT NULL THEN EndDayInt END) AS MaxEndDay,



        -- 같은 Day 안에서의 시간은 MIN/MAX로

        MIN(CASE WHEN StrDayInt IS NOT NULL THEN CAST(WorkStrTime AS TIME) END) AS MinStrTime,

        MAX(CASE WHEN EndDayInt IS NOT NULL THEN CAST(WorkEndTime AS TIME) END) AS MaxEndTime

    FROM X

    GROUP BY TemplateSeq, ProcTypeSeq

)

SELECT

    A.TemplateSeq,

    A.ProcTypeSeq,

    -- 기준 날짜는 아무거나 잡아도 되는데, 여기선 오늘을 Day=1로 두고 상대 day를 더함

    dbo.fn_WorkMinutesBetween(

        DATEADD(DAY, A.MinStrDay-1, CONVERT(DATETIME, CONVERT(DATE, GETDATE())))

        + CAST(A.MinStrTime AS DATETIME),

        DATEADD(DAY, A.MaxEndDay-1, CONVERT(DATETIME, CONVERT(DATE, GETDATE())))

        + CAST(A.MaxEndTime AS DATETIME)

    ) AS StdWorkTime

INTO #StdWorkTimeByProc

FROM Agg A;





  

 /* =========================================================

   [PATCH v2] 완료예상일 = 현재시각 + (미완 공정 표준소요시간 합)

   - ProcTypeChkInfo.CompleteDate 사용 안함

   - CompleteYN=0(또는 NULL) 인 공정만 남은 공정으로 보고 합산

   ========================================================= */



-- 1) 대상 ProdPlan/Model/Serial/Template/ProcType 목록

SELECT DISTINCT

    POP.ProdPlanSeq,

    POP.ModelSeq,

    POP.SerialNo,

    POP.TemplateSeq,

    POP.ProcTypeSeq

INTO #PlanFlowList

FROM EVDM_TPDPOPDailyProdPlan POP

JOIN _TPDMPSDailyProdPlan SP WITH(NOLOCK)

  ON POP.CompanySeq = SP.CompanySeq

 AND POP.ProdPlanSeq = SP.ProdPlanSeq

WHERE POP.CompanySeq = @CompanySeq

  AND (@FactUnit = 0 OR SP.FactUnit = @FactUnit)

  AND (@SpecSeq = 0 OR POP.ItemClassSeq = @SpecSeq)

  AND (@ModelSeq = 0 OR POP.ModelSeq = @ModelSeq)

  AND (@SerialNo = '' OR POP.SerialNo = @SerialNo);



-- 2) 미완 ProcType 남은시간(분) = 템플릿 계획 StdWorkTime 합

SELECT

    L.ProdPlanSeq,

    L.ModelSeq,

    L.SerialNo,

    SUM(S.StdWorkTime) AS TotalRemainingMin

INTO #RemainMinByPlan

FROM #PlanFlowList L

JOIN #StdWorkTimeByProc S

  ON S.TemplateSeq = L.TemplateSeq

 AND S.ProcTypeSeq = L.ProcTypeSeq

LEFT JOIN EVDM_TPDPOPProcTypeChkInfo CI WITH(NOLOCK)

  ON CI.CompanySeq  = @CompanySeq

 AND CI.ProdPlanSeq = L.ProdPlanSeq

 AND CI.TemplateSeq = L.TemplateSeq

 AND CI.ProcTypeSeq = L.ProcTypeSeq

WHERE ISNULL(CI.CompleteYN,'0') = '0'   -- 미완만

GROUP BY L.ProdPlanSeq, L.ModelSeq, L.SerialNo;



-- 4) #DynamicFixDataSet 업데이트

--+ CASE WHEN ISNULL(STUFF(STUFF(GI.GoodInDate, 5, 0, '-'), 8, 0, '-'), '미완료') = '미완료'

--  THEN 	'1. 생산 중 : ' + B.Remark

--  ELSE 	'2. 생산 완료 : ' + ISNULL(STUFF(STUFF(GI.GoodInDate, 5, 0, '-'), 8, 0, '-'), '미완료') + ' ' + B.Remark END

--AS ProdPlanNo,  -- B.ProdPlanNo,  

-- 3) 고정열(ProdPlanNo)에 완료예정일 표시 (현재시각 기준)









UPDATE F

SET F.ProdPlanNo =

    CASE

        WHEN LEFT(ISNULL(F.ProdPlanNo,''), 1) = '1'

        THEN ISNULL(F.ProdPlanNo,'')

             + ' ★생산 완료예정일 : '

             + CONVERT(VARCHAR(10),

                 dbo.fn_AddWorkMinutes(

                     GETDATE(),                   -- 기준 시작일: 무조건 현재

                     ISNULL(R.TotalRemainingMin,0)

                 ),

                 23                               -- YYYY-MM-DD

               ) + '★'

        ELSE F.ProdPlanNo

    END

FROM #DynamicFixDataSet F

LEFT JOIN #RemainMinByPlan R

  ON R.ProdPlanSeq = F.ProdPlanSeq

 AND R.ModelSeq    = F.ModelSeq

 AND R.SerialNo    = F.SerialNo;



                    

 SELECT *                                  

 FROM #DynamicFixDataSet AS A

 ORDER BY A.ProdPlanNo, A.ModelName, A.SerialNo



 

                    

                    

 /**************************고정컬럼 정의 (생산계획번호/기종/호기) End **********************************/                                  

                                  

                                

                                  

           

/**************************결과 산출 Start **********************************/                                  

 --결과 테이블 생성                                  

 CREATE TABLE #RESULT_FI                    

 (                    

  ProdPlanSeq INT,                                  

  ModelSeq INT,                                  

                    

                    

  SerialNo NVARCHAR(100),                                  

  StatusValue NVARCHAR(4000),                                  

  TitleSeq INT,                                  

  TitleSeq2 INT                                  

   )                    

               

               

                

        

              

/* 2. 공정흐름 단위 표준공수 합산 */              

SELECT               

      TemplateSeq,              

    ProcTypeSeq,              

    SUM(StdWorkTime)/60.0 AS StdWorkHour              

INTO #StdWorkTimeByFlow              

FROM #StdWorkTimeByProc              

GROUP BY TemplateSeq, ProcTypeSeq;              

              

                    

--공정흐름유형구하기                                  

  SELECT                

  B.FactUnit,                    

  B.ProdPlanSeq,                    

  B.PoPProcSeq,                    

    B.ItemClassSeq,                     

  B.ModelSeq,                    

  B.SerialNo,                    

  B.ProcTypeSeq,                    

  B.ProcTypeName,                    

  DENSE_RANK() OVER (                    

   PARTITION BY B.ProdPlanSeq, B.ModelSeq, B.SerialNo                     

   ORDER BY                     

    B.ProdPlanSeq,                     

    B.ModelSeq,                     

    B.SerialNo,                     

    CONVERT(INT, B.TIProcNo),                     

    CONVERT(INT, B.TIToProcNo),                    

    B.ProcTypeName                    

  ) AS Serl,                    

  B.TIProcNo,                    

  B.TIToProcNo,                    

  0 AS TitleSeq2                    

 INTO #RESULT_ProcTypeName                    

 FROM (                    

  SELECT                     

   SP.FactUnit,                    

   POP.ProdPlanSeq,                    

   POP.PoPProcSeq,                    

   POP.ProcTypeSeq,                    

   POP.ItemClassSeq,                    

   POP.ModelSeq,                    

   POP.SerialNo,                    

   PT.ProcTypeName /* + ' / ' + ISNULL(CAST(FLOOR(STD.StdWorkHour) AS varchar),'0분') + '시간'*/ as ProcTypeName ,                    

   CONVERT(INT, TI.ProcNo) AS TIProcNo,                    

   CONVERT(INT, TI.ToProcNo) AS TIToProcNo,                    

   CONVERT(INT, PI.ProcNo) AS ProcNo,                    

   CONVERT(INT, PI.ToProcNo) AS ToProcNo                    

  FROM                     

   EVDM_TPDPOPDailyProdPlan AS POP                    

  JOIN                     

   EVDM_TPDPOPTemplate AS TP WITH(NOLOCK)                    

   ON POP.CompanySeq = TP.CompanySeq                    

   AND POP.TemplateSeq = TP.TemplateSeq                    

  JOIN                     

   EVDM_TPDPOPTemplateItem AS TI WITH(NOLOCK)                    

   ON POP.CompanySeq = TI.CompanySeq                    

   AND POP.TemplateSeq = TI.TemplateSeq                    

   AND POP.TemplatProcNo = TI.ProcNo -- 공정                    

  JOIN                     

     EVDM_TPDPOPProcType AS PT WITH(NOLOCK)                     

   ON POP.CompanySeq = PT.CompanySeq                    

     AND POP.ProcTypeSeq = PT.ProcTypeSeq                    

  JOIN                     

   EVDM_TPDPOPProcTypeItem AS PI WITH(NOLOCK)                    

   ON POP.CompanySeq = PI.CompanySeq                    

   AND POP.ProcTypeSeq = PI.ProcTypeSeq                    

   AND POP.ProcTypeProcNo = PI.ProcNo                    

  JOIN                     

   EVDM_TPDPOPBaseProcess AS BP WITH(NOLOCK)                    

   ON POP.CompanySeq = BP.CompanySeq                    

   AND POP.ProcSeq = BP.ProcSeq                    

  JOIN                     

   _TPDMPSDailyProdPlan AS SP WITH(NOLOCK)                    

   ON POP.CompanySeq = SP.CompanySeq                    

     AND POP.ProdPlanSeq = SP.ProdPlanSeq                    

  LEFT OUTER JOIN                     

   _TDAUMinor AS MD WITH(NOLOCK)                    

   ON POP.CompanySeq = MD.CompanySeq                    

   AND POP.ModelSeq = MD.MinorSeq                

     LEFT OUTER JOIN #StdWorkTimeByFlow AS STD ON POP.TemplateSeq = STD.TemplateSeq AND POP.ProcTypeSeq = STD.ProcTypeSeq               

  WHERE                     

   POP.CompanySeq = @CompanySeq                    

   AND (@FactUnit = 0 OR SP.FactUnit = @FactUnit)                    

   AND (@SpecSeq = 0 OR POP.ItemClassSeq = @SpecSeq)                    

     AND (@ModelSeq = 0 OR POP.ModelSeq = @ModelSeq)                    

   AND (@SerialNo = '' OR POP.SerialNo = @SerialNo)                    

   --AND BP.ProcSeq != 108           

   --AND POP.ProcTypeSeq NOT IN ( 270)  

 ) B                    

 GROUP BY                     

  B.FactUnit,                     

  B.ProdPlanSeq,                     

  B.PoPProcSeq,                     

  B.ItemClassSeq,                     

  B.ModelSeq,                     

  B.SerialNo,                     

  B.ProcTypeSeq,                     

  B.ProcTypeName,                     

  CONVERT(INT, B.TIProcNo),                     

  CONVERT(INT, B.TIToProcNo),                     

  CONVERT(INT, B.ProcNo),                     

  CONVERT(INT, B.ToProcNo)                    

 ORDER BY                     

  B.ProdPlanSeq,                     

  B.ModelSeq,                     

  B.SerialNo,                     

  CONVERT(INT, B.TIProcNo),                     

  CONVERT(INT, B.TIToProcNo),                     

    CONVERT(INT, B.ProcNo),                     

 CONVERT(INT, B.ToProcNo)                    

                      

                     

 --INSERT INTO #RESULT_FI (ProdPlanSeq, ModelSeq, SerialNo, TitleSeq, TitleSeq2, StatusValue)                    

                     

 --SELECT                     

 -- A.ProdPlanSeq,                    

 -- A.ModelSeq,                    

 -- A.SerialNo,                    

 -- A.Serl AS TitleSeq,                    

 -- A.TitleSeq2,                    

 -- A.ProcTypeName                    

 --FROM                     

 -- #RESULT_ProcTypeName A                    

                    

 -- 작업공수 구하기                    

 --SELECT                     

 -- B.FactUnit,                    

 --   B.ProdPlanSeq,                     

 -- B.ProdPlanSeq AS PoPProcSeq,                    

 -- POP.ModelSeq,                    

 -- POP.SerialNo,                    

 -- B.ProcTypeSeq,                    

 -- --C.TOTALWORKINGHOUR                    

 -- CONCAT(                     

 --   (SUM(CAST(LEFT(C.TOTALWORKINGHOUR, 2) AS INT)) + SUM(CAST(SUBSTRING(C.TOTALWORKINGHOUR, 4, 2) AS INT)) / 60), ':',                          

 -- -- (SUM(CAST(SUBSTRING(C.TOTALWORKINGHOUR, 4, 2) AS INT)) % 60)              

 --  RIGHT('00' + CAST(              

 --         SUM(CAST(SUBSTRING(C.TOTALWORKINGHOUR, 4, 2) AS INT)) % 60              

 --       AS VARCHAR(2)              

 --   ), 2)                     

 --  )  AS TotWorkTime              

 -- --, DENSE_RANK() OVER(PARTITION BY B.ProdPlanSeq, POP.ModelSeq, POP.SerialNo ORDER BY B.ProdPlanSeq, CONVERT(INT, POP.TIProcNo), CONVERT(INT, POP.TIToProcNo), POP.ProcTypeName) AS Serl                    

   --INTO                      

 -- #TEMP_StdWorkTime0                    

 --FROM                     

 -- EVDM_TPDPOPDailyWork B                    

 --JOIN                     

 -- EVDM_TPDPOPDailyWorker AS C ON B.WorkSeq = C.WorkSeq                    

 --LEFT OUTER JOIN                     

 -- EVDM_TPDPOPDailyProdPlan AS POP ON B.ProdPlanSeq = POP.ProdPlanSeq                     

 -- --AND B.FactUnit = POP.FactUnit                     

 -- --AND B.PoPProcSeq = POP.PoPProcSeq                    

 -- AND B.ProcTypeSeq = POP.ProcTypeSeq                

 -- AND  B.ProcSeq    = POP.ProcSeq               

 --LEFT OUTER JOIN                     

 --   _TPDMPSDailyProdPlan AS SP WITH(NOLOCK) ON B.ProdPlanSeq = SP.ProdPlanSeq                    

 --WHERE                     

 -- B.CompanySeq = @CompanySeq                    

 -- AND (@FactUnit = 0 OR SP.FactUnit = @FactUnit)                    

 -- AND (@SpecSeq = 0 OR POP.ItemClassSeq = @SpecSeq)                    

 -- AND (@ModelSeq = 0 OR POP.ModelSeq = @ModelSeq)               

 --   AND (@SerialNo = '' OR POP.SerialNo = @SerialNo)                    

 -- AND (@WorkingENDDate = '' OR SUBSTRING(C.WorkingDate, 1, 6) = @WorkingENDDate)                    

 --GROUP BY                     

 --B.FactUnit,                    

 -- B.ProdPlanSeq,                    

   -- --B.ProdPlanSeq AS PoPProcSeq,                    

 -- POP.ModelSeq,                    

 -- POP.SerialNo,                    

 -- B.ProcTypeSeq              

  --B.FactUnit, B.ProdPlanSeq, /*B.PoPProcSeq,*/ POP.ModelSeq, POP.SerialNo, B.ProcTypeSeq,                     

  --CONVERT(INT, POP.TIProcNo), CONVERT(INT, POP.TIToProcNo), POP.ProcTypeName, C.EmpSeq -- , C.TOTALWORKINGHOUR                    

                    

        

  SELECT  A.ProdPlanSeq,                      

     A.ProdPlanNo,                      

     B.PoPProcSeq,                      

     D.FactUnit,                      

     D.FactUnitName,                      

     C.ItemNo,                      

     G.MinorSeq AS ModelSeq,                      

     G.MinorName AS ModelName,                      

     B.SerialNo,                      

     A.ItemSeq,            

        B.ProcTypeSeq,            

     H.ProcTypeName,            

     B.SrtDate AS PlannedDate,            

     B.TemplateSeq,            

     I.CompleteDate,            

     I.WorkingIssue,            

     I.Remark,            

     ISNULL(I.CompleteYN, '0') AS CompleteYN,        

     B.TemplatProcNo ,      

     CASE WHEN ISNULL(I.CompleteYN, '0') = '0' THEN '미완' ELSE '완료' END + ' / ' + ISNULL(I.CompleteDate,'')  +  char(10) +  char(10) + replace(H.ProcTypeName,'CP_','')   AS TotWorkTime      

        

     INTO         

        #TEMP_StdWorkTime0       

   FROM _TPDMPSDailyProdPlan AS A                                          

     JOIN (SELECT CompanySeq, PoPProcSeq, ItemClassSeq, ProdPlanSeq, ModelSeq, SerialNo, TemplateSeq, ProcTypeSeq, MIN(SrtDate) AS SrtDate,TemplatProcNo                                         

     FROM EVDM_TPDPOPDailyProdPlan WHERE CompanySeq = 1                         

     GROUP BY CompanySeq, PoPProcSeq, ItemClassSeq, ProdPlanSeq, ModelSeq, SerialNo, TemplateSeq, ProcTypeSeq, TemplatProcNo                          

   ) AS B ON A.CompanySeq = B.CompanySeq AND A.ProdPlanSeq = B.ProdPlanSeq                                             

   JOIN _TDAItem AS C WITH(NOLOCK) ON A.CompanySeq = C.CompanySeq AND A.ItemSeq = C.ItemSeq                                           

   JOIN _TDAFactUnit AS D WITH(NOLOCK) ON A.CompanySeq = D.CompanySeq AND A.FactUnit = D.FactUnit                                          

   LEFT OUTER JOIN _TDAUMinor AS G WITH(NOLOCK) ON B.CompanySeq = G.CompanySeq AND B.ModelSeq = G.MinorSeq                 

      LEFT OUTER JOIN EVDM_TPDPOPProcType AS H WITH(NOLOCK) ON H.CompanySeq = @CompanySeq AND H.ProcTypeSeq = B.ProcTypeSeq            

   LEFT OUTER JOIN EVDM_TPDPOPProcTypeChkInfo AS I WITH(NOLOCK) ON I.CompanySeq =  @CompanySeq            

   AND I.ProdPlanSeq = B.ProdPlanSeq            

     AND I.TemplateSeq = B.TemplateSeq            

   AND I.ProcTypeSeq = B.ProcTypeSeq        

   WHERE A.CompanySeq = @CompanySeq                             

   --AND A.FactUnit = @FactUnit              

   --AND A.ProdPlanNo = @ProdPlanNo         

 AND (@FactUnit = 0 OR A.FactUnit = @FactUnit)                    

 AND (@SpecSeq = 0 OR B.ItemClassSeq = @SpecSeq)                    

 AND (@ModelSeq = 0 OR B.ModelSeq = @ModelSeq)               

 AND (@SerialNo = '' OR B.SerialNo = @SerialNo)     

  

 --AND (@WorkingENDDate = '' OR SUBSTRING(C.WorkingDate, 1, 6) = @WorkingENDDate)                    

      

        

                

              

SELECT                     

  A.FactUnit,                    

  A.ProdPlanSeq,                    

  A.PoPProcSeq,                    

  A.ModelSeq,                    

  A.SerialNo,                    

  A.ProcTypeSeq,                    

  A.TotWorkTime AS StatusValue                    

 INTO                     

  #TEMP_StdWorkTime                    

 FROM                     

  #TEMP_StdWorkTime0 A                    

 GROUP BY                     

  A.FactUnit, A.ProdPlanSeq, A.PoPProcSeq, A.ModelSeq, A.SerialNo, A.ProcTypeSeq , A.TotWorkTime                   

                    

 SELECT                     

  B.TemplateSeq,              

  B.ProdPlanSeq,                    

  B.ModelSeq,                    

  B.SerialNo,                    

  B.StatusValue,                    

  DENSE_RANK() OVER (                    

     PARTITION BY B.ProdPlanSeq, B.ModelSeq, B.SerialNo                     

   ORDER BY                     

B.ProdPlanSeq,                     

    B.ModelSeq,                     

    B.SerialNo,                     

    CONVERT(INT, B.TIProcNo),                     

    CONVERT(INT, B.TIToProcNo)                    

  ) AS TitleSeq,                    

  1 AS TitleSeq2                    

 INTO                     

  #RESULT_StdWorkTime                    

 FROM (                    

  SELECT                 

   POP.TemplateSeq,              

   POP.ProdPlanSeq,                    

   POP.ModelSeq,                    

   POP.SerialNo,                    

   ISNULL(TEMP.StatusValue, '') AS StatusValue, --+ ' / ' + ISNULL(CAST(FLOOR(STD.StdWorkHour) AS varchar),'0') + '시간'  AS StatusValue,                    

   CONVERT(INT, TI.ProcNo) AS TIProcNo,                    

     CONVERT(INT, TI.ToProcNo) AS TIToProcNo                    

  FROM                     

   EVDM_TPDPOPDailyProdPlan AS POP                    

  JOIN                     

   EVDM_TPDPOPTemplate AS TP WITH(NOLOCK) ON POP.CompanySeq = TP.CompanySeq AND POP.TemplateSeq = TP.TemplateSeq                    

  JOIN                     

   EVDM_TPDPOPTemplateItem AS TI WITH(NOLOCK) ON POP.CompanySeq = TI.CompanySeq                     

   AND POP.TemplateSeq = TI.TemplateSeq AND POP.TemplatProcNo = TI.ProcNo -- 공정                    

  JOIN                     

   EVDM_TPDPOPProcType AS PT WITH(NOLOCK) ON POP.CompanySeq = PT.CompanySeq AND POP.ProcTypeSeq = PT.ProcTypeSeq                    

  JOIN                     

       EVDM_TPDPOPBaseProcess AS BP WITH(NOLOCK) ON POP.CompanySeq = BP.CompanySeq AND POP.ProcSeq = BP.ProcSeq                    

  JOIN                     

     _TPDMPSDailyProdPlan AS SP WITH(NOLOCK) ON POP.CompanySeq = SP.CompanySeq AND POP.ProdPlanSeq = SP.ProdPlanSeq                    

  LEFT OUTER JOIN                     

   _TDAUMinor AS MD WITH(NOLOCK) ON POP.CompanySeq = MD.CompanySeq AND POP.ModelSeq = MD.MinorSeq                    

  LEFT OUTER JOIN                     

   #TEMP_StdWorkTime AS TEMP WITH(NOLOCK) ON SP.FactUnit = TEMP.FactUnit                     

   AND POP.ProdPlanSeq = TEMP.ProdPlanSeq                    

   -- AND POP.PoPProcSeq = TEMP.PoPProcSeq                    

   AND POP.ModelSeq = TEMP.ModelSeq                     

   AND POP.SerialNo = TEMP.SerialNo                     

     AND POP.ProcTypeSeq = TEMP.ProcTypeSeq               

     --LEFT OUTER JOIN #StdWorkTimeByFlow AS STD ON POP.TemplateSeq = STD.TemplateSeq AND POP.ProcTypeSeq = STD.ProcTypeSeq              

  WHERE                     

   POP.CompanySeq = @CompanySeq                    

   AND (@FactUnit = 0 OR SP.FactUnit = @FactUnit)                    

   AND (@SpecSeq = 0 OR POP.ItemClassSeq = @SpecSeq)                    

   AND (@ModelSeq = 0 OR POP.ModelSeq = @ModelSeq)                    

   AND (@SerialNo = '' OR POP.SerialNo = @SerialNo)                    

   AND BP.ProcSeq != 108                    

 ) B                    

 GROUP BY                     

  B.ProdPlanSeq, B.ModelSeq, B.SerialNo, B.StatusValue, B.TIProcNo, B.TIToProcNo , B.TemplateSeq                   

                    

   ORDER BY                      

  B.ProdPlanSeq, B.ModelSeq, B.SerialNo, CONVERT(INT, B.TIProcNo), CONVERT(INT, B.TIToProcNo)               

              

              

                    

 INSERT INTO #RESULT_FI (ProdPlanSeq, ModelSeq, SerialNo, TitleSeq, TitleSeq2, StatusValue)                    

 SELECT                     

  A.ProdPlanSeq,                    

  A.ModelSeq,                    

  A.SerialNo,                    

  A.TitleSeq AS TitleSeq,                    

  A.TitleSeq,                    

  A.StatusValue                    

 FROM                     

  #RESULT_StdWorkTime A                    

 /**************************결과 산출  End **********************************/                                   

                                  

 /**************************행/열 매핑 Start ********************************/                                  

  CREATE TABLE #DynamicDataSet (                    

  RowIDX INT,                    

  ColIDX INT,                    

    StatusValue NVARCHAR(4000)                    

 )                    

                    

 -- Insert data into #DynamicDataSet                    

 INSERT INTO #DynamicDataSet (RowIDX, ColIDX, StatusValue)                    

 SELECT                     

  B.RowIDX,                     

  C.ColIDX,                     

  A.StatusValue                    

 FROM                     

  #Result_Fi AS A                    

 LEFT OUTER JOIN                     

  #DynamicFixDataSet AS B                    

  ON A.ModelSeq = B.ModelSeq                    

  AND A.SerialNo = B.SerialNo                    

 LEFT OUTER JOIN                     

  #DynamicColunmSet AS C                    

  ON    A.TitleSeq = C.TitleSeq                    

  --and      

  --A.TitleSeq2 = C.TitleSeq     

      

  --select * from #RESULT_FI    

                    

                    

   -- Select all rows from #DynamicDataSet where RowIDX is not null                     

 SELECT *                    

 FROM #DynamicDataSet                    

 WHERE RowIDX IS NOT NULL                    

/**************************행/열 매핑 End **********************************/                                  

                    

RETURN                      

                    

    

