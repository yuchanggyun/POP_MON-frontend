-- EVDM_TPDOSPWorkLog : 외주공정 작업 시작/종료 로그 (신규 격리 테이블, ERP 무접촉)
-- 대상: .206/EVDM (호환성 100). 적용은 DBA/패치 절차.
IF OBJECT_ID(N'dbo.EVDM_TPDOSPWorkLog', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.EVDM_TPDOSPWorkLog (
    LogSeq       int IDENTITY(1,1) NOT NULL,
    CompanySeq   int            NOT NULL CONSTRAINT DF_OSPWorkLog_Company DEFAULT (1),
    ProdPlanNo   nvarchar(30)   NOT NULL,
    WanNo        nvarchar(40)   NULL,
    WanItemSeq   int            NULL,
    ProcSeq      int            NOT NULL,          -- 256/257/258
    Qty          int            NOT NULL,
    StartTime    datetime       NOT NULL,
    EndTime      datetime       NULL,              -- NULL = 진행중
    Note         nvarchar(200)  NULL,
    RegUser      nvarchar(30)   NULL,
    RegDate      datetime       NOT NULL CONSTRAINT DF_OSPWorkLog_RegDate DEFAULT (GETDATE()),
    CustSeq      int            NULL,              -- 외주업체 격리 기준(_TDACust.CustSeq)
    CONSTRAINT PK_EVDM_TPDOSPWorkLog PRIMARY KEY CLUSTERED (LogSeq)
  );
  CREATE INDEX IX_OSPWorkLog_Active ON dbo.EVDM_TPDOSPWorkLog (CompanySeq, WanNo, ProcSeq, EndTime);
  CREATE INDEX IX_OSPWorkLog_Plan   ON dbo.EVDM_TPDOSPWorkLog (CompanySeq, ProdPlanNo, ProcSeq);
END
