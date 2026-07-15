-- EVDM_TPDOSPWorkLogPause : OSP 작업 세션의 일시중단 구간 (자식). 멱등.
IF OBJECT_ID(N'dbo.EVDM_TPDOSPWorkLogPause', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.EVDM_TPDOSPWorkLogPause (
    PauseSeq    int IDENTITY(1,1) NOT NULL,
    CompanySeq  int           NOT NULL CONSTRAINT DF_OSPPause_Company DEFAULT (1),
    LogSeq      int           NOT NULL,          -- EVDM_TPDOSPWorkLog.LogSeq
    PauseStart  datetime      NOT NULL,
    PauseEnd    datetime      NULL,              -- NULL = 현재 중단중
    Reason      nvarchar(50)  NULL,              -- 점심/휴식/타작업/퇴근/기타값
    RegDate     datetime      NOT NULL CONSTRAINT DF_OSPPause_RegDate DEFAULT (GETDATE()),
    CONSTRAINT PK_EVDM_TPDOSPWorkLogPause PRIMARY KEY CLUSTERED (PauseSeq)
  );
  CREATE INDEX IX_OSPPause_Log ON dbo.EVDM_TPDOSPWorkLogPause (CompanySeq, LogSeq, PauseEnd);
END
